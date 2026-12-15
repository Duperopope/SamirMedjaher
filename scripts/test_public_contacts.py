"""Regression checks for public contact redaction using synthetic documents."""
import hashlib
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import fitz
import redact_public_contacts as privacy


class PublicContactsTest(unittest.TestCase):
    def test_phone_presentations(self):
        for value in (
            '06 12 34 56 78', '+33 6 12 34 56 78', '+33612345678',
            '0033 6 12 34 56 78', '+33 (0)6 12 34 56 78',
            '+33\u00a06\u202f12\u202f34\u202f56\u202f78',
            '06.12.34.56.78', '06-12-34-56-78', '+33\n6 12 34 56 78',
        ):
            with self.subTest(value=value):
                self.assertIn('phone', privacy.contact_labels(value))

    def test_non_contacts(self):
        for value in ('2026-12-13', '69000 Lyon', '2025–2026', privacy.CONTACT_URL):
            self.assertEqual(privacy.contact_labels(value), [])

    def test_encoded_contacts(self):
        for value in ('tel%3A%2B33612345678', 'mailto&#58;person@example.com',
                      'https://wa.me/33612345678', '+33&nbsp;6 12 34 56 78'):
            self.assertTrue(privacy.contact_labels(value))

    def test_pdf_redaction_is_complete_and_idempotent(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            path = root / 'synthetic.pdf'
            with fitz.open() as doc:
                for number in ('+33 6 12 34 56 78', '06.12.34.56.78'):
                    page = doc.new_page()
                    page.insert_text((50, 50), 'Synthetic CV')
                    page.insert_text((50, 75), number)
                    page.insert_text((50, 100), 'person@example.com')
                    page.insert_link({'kind': fitz.LINK_URI, 'from': fitz.Rect(50, 65, 200, 80),
                                      'uri': 'tel:+33612345678'})
                doc.set_metadata({'author': 'person@example.com'})
                doc.save(path)
            self.assertTrue(privacy.audit_pdfs(root))
            self.assertTrue(privacy.redact_pdf(path))
            self.assertEqual(privacy.audit_pdfs(root), [])
            with fitz.open(path) as doc:
                for page in doc:
                    self.assertIn('Synthetic CV', page.get_text())
                    self.assertIn(privacy.CONTACT_URL, page.get_text())
                    self.assertTrue(any(link.get('uri') == privacy.CONTACT_URL for link in page.get_links()))
            before = path.read_bytes()
            self.assertFalse(privacy.redact_pdf(path))
            self.assertEqual(before, path.read_bytes())

    def test_nested_assets_and_manifest_entries(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory).resolve()
            (root / "scripts").mkdir()
            (root / "documents").mkdir()
            (root / "assets/icons").mkdir(parents=True)
            (root / "scripts/public-files.txt").write_text("documents/test.PDF\n")
            (root / "assets/icons/profile.svg").write_text('<svg><a href="mailto%3Atest%40example.org"/></svg>')
            with fitz.open() as doc:
                doc.new_page().insert_text((50, 50), "+33 6 12 34 56 78")
                doc.save(root / "documents/test.PDF")
            self.assertTrue(any("assets/icons/profile.svg" in f for f in privacy.audit_text_files(root)))
            self.assertTrue(any("documents/test.PDF" in f for f in privacy.audit_pdfs(root)))

    def test_manifest_cannot_read_outside_root(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory).resolve()
            (root / "scripts").mkdir()
            (root / "scripts/public-files.txt").write_text("../outside.txt\n")
            with self.assertRaises(ValueError):
                privacy.audit_text_files(root)

    def test_check_does_not_change_pdfs(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            scripts = root / 'scripts'
            scripts.mkdir()
            script = scripts / 'redact_public_contacts.py'
            shutil.copyfile(privacy.__file__, script)
            pdf = root / 'synthetic.pdf'
            with fitz.open() as doc:
                page = doc.new_page()
                page.insert_text((50, 50), '+33 6 12 34 56 78')
                doc.save(pdf)
            before = hashlib.sha256(pdf.read_bytes()).digest()
            result = subprocess.run([sys.executable, str(script), '--check'],
                                    capture_output=True, check=False)
            self.assertEqual(result.returncode, 1)
            self.assertIn(b'phone', result.stdout)
            self.assertEqual(before, hashlib.sha256(pdf.read_bytes()).digest())



if __name__ == '__main__':
    unittest.main()

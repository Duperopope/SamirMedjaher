from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from package_site import prepare


class PublicSite(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.out = self.root / 'out'
        (self.root / 'index.html').write_text('<h1>CV</h1>')
        (self.root / 'notes.html').write_text('private')

    def test_only_listed_files(self):
        prepare(self.root, ['index.html'], self.out)
        self.assertEqual(list(self.out.iterdir()), [self.out / 'index.html'])

    def test_private_redirect_and_symlinks(self):
        (self.root / 'app.js').write_text('location.href="https://example.workers.dev/"')
        (self.root / 'alias.html').symlink_to(self.root / 'notes.html')
        for path in ('alias.html', 'app.js', '../bad.html', 'missing.pdf'):
            with self.subTest(path=path), self.assertRaises(ValueError):
                prepare(self.root, [path], self.out)

    def test_never_mix_builds(self):
        self.out.mkdir()
        with self.assertRaises(ValueError):
            prepare(self.root, ['index.html'], self.out)

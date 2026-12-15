#!/usr/bin/env python3
# privacy-audit-version: 3
"""Remove direct contact details from public PDFs, or audit without writing."""
from __future__ import annotations

import argparse
import html
import re
from pathlib import Path
from urllib.parse import unquote

import fitz

ROOT = Path(__file__).resolve().parents[1]
CONTACT_URL = "https://duperopope.github.io/SamirMedjaher/contact.html"
EMAIL_RE = re.compile(r"[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}", re.I)
# PDF extraction may introduce newlines, NBSP or narrow NBSP between groups.
SEP = r"[\s.\-‐‑–]*"
PHONE_RE = re.compile(
    rf"(?<![\w+])(?:(?:\+33|0033){SEP}(?:\(0\){SEP})?|0)[1-9](?:{SEP}\d{{2}}){{4}}(?!\d)"
)
DIRECT_URI_RE = re.compile(
    r"(?:mailto:|tel:|sms:|https?://(?:www\.)?(?:wa\.me|(?:api\.|web\.)?whatsapp\.com)/)", re.I
)
TEXT_SUFFIXES = {".html", ".js", ".css", ".json", ".xml", ".txt", ".svg", ".mjs", ".webmanifest"}


def decoded(value: str) -> str:
    return html.unescape(unquote(value))


def contact_labels(value: str) -> list[str]:
    value = decoded(value)
    return [label for label, pattern in (
        ("email", EMAIL_RE), ("phone", PHONE_RE), ("direct contact link", DIRECT_URI_RE)
    ) if pattern.search(value)]


def redact_pdf(path: Path) -> bool:
    changed = False
    with fitz.open(path) as doc:
        for page in doc:
            text = page.get_text("text")
            page_changed = False
            for pattern in (EMAIL_RE, PHONE_RE):
                for match in pattern.finditer(text):
                    # search_for normalizes PDF whitespace, including line breaks.
                    for rect in page.search_for(match.group()):
                        page.add_redact_annot(rect, fill=(1, 1, 1))
                        page_changed = True
            for link in list(page.get_links()):
                if contact_labels(str(link.get("uri") or "")):
                    page.delete_link(link)
                    changed = True
            if page_changed:
                page.apply_redactions()
                changed = True
            if CONTACT_URL not in text:
                footer = f"Contact professionnel : {CONTACT_URL}"
                baseline = max(10, page.rect.height - 13)
                page.insert_text((24, baseline), footer, fontsize=6.5, color=(.35, .35, .35))
                changed = True
            # The replacement contact route should also be clickable in PDF readers.
            if not any(link.get("uri") == CONTACT_URL for link in page.get_links()):
                for rect in page.search_for(CONTACT_URL):
                    page.insert_link({"kind": fitz.LINK_URI, "from": rect, "uri": CONTACT_URL})
                    changed = True
        metadata = doc.metadata.copy()
        for key, value in metadata.items():
            if value and contact_labels(value):
                metadata[key] = ""
                changed = True
        if changed:
            doc.set_metadata(metadata)
            tmp = path.with_suffix(path.suffix + ".tmp")
            doc.save(tmp, garbage=4, deflate=True, clean=True)
    if changed:
        tmp.replace(path)
    return changed


def audit_files(root: Path, suffixes: set[str]):
    # Also inspect nested assets even before they enter the release manifest.
    # Do not follow symbolic links or walk development dependencies.
    paths = set(root.iterdir())
    assets = root / "assets"
    if assets.is_dir() and not assets.is_symlink():
        paths.update(assets.rglob("*"))
    manifest = root / "scripts" / "public-files.txt"
    if manifest.is_file():
        paths.update(root / name for name in manifest.read_text(encoding="utf-8").splitlines())
    for path in sorted(paths):
        if path.suffix.lower() not in suffixes:
            continue
        if not path.is_relative_to(root) or path.resolve() != path:
            raise ValueError(f"Untrusted path: {path.name}")
        if path.is_file():
            yield path


def audit_text_files(root: Path = ROOT) -> list[str]:
    findings = []
    for path in audit_files(root, TEXT_SUFFIXES):
        for label in contact_labels(path.read_text(encoding="utf-8")):
            findings.append(f"{path.relative_to(root)}: {label}")
    return findings


def audit_pdfs(root: Path = ROOT) -> list[str]:
    findings = []
    for path in audit_files(root, {".pdf"}):
        name = path.relative_to(root)
        with fitz.open(path) as doc:
            for key, value in doc.metadata.items():
                if value and contact_labels(value):
                    findings.append(f"{name}: contact in metadata {key}")
            for i, page in enumerate(doc):
                for label in contact_labels(page.get_text("text")):
                    findings.append(f"{name} page {i+1}: {label}")
                for link in page.get_links():
                    if contact_labels(str(link.get("uri") or "")):
                        findings.append(f"{name} page {i+1}: direct contact link")
    return findings


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Audit only, without modifying any file")
    args = parser.parse_args()
    if not args.check:
        changed = [path.name for path in sorted(ROOT.glob("*.pdf")) if redact_pdf(path)]
        print("Sanitized PDFs:", ", ".join(changed) if changed else "none")
    findings = audit_text_files() + audit_pdfs()
    if findings:
        print("Privacy audit failed:")
        for item in findings:
            print(" -", item)
        return 1
    print("Public contact privacy audit: PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

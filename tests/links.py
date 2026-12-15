#!/usr/bin/env python3
"""Check local public HTML links and assets without contacting external services."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit
import sys

ROOT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]
class Document(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()
        self.references = []
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get('id'):
            self.ids.add(attrs['id'])
        for attribute in ('href', 'src'):
            value = attrs.get(attribute)
            if value and not value.startswith(('data:', 'javascript:')):
                self.references.append((tag, value))

documents = {}
for path in ROOT.glob('*.html'):
    document = Document()
    document.feed(path.read_text(encoding='utf-8'))
    documents[path] = document

failures = [] if ROOT / 'index.html' in documents else ['No index.html in directory']
checked = 0
for source, document in documents.items():
    for tag, reference in document.references:
        url = urlsplit(reference)
        if url.scheme or url.netloc:
            continue
        target = (source.parent / unquote(url.path)).resolve() if url.path else source
        if target.is_dir():
            target /= 'index.html'
        if not target.is_relative_to(ROOT):
            failures.append(f'{source.name}: link escapes site directory: {reference}')
            continue
        checked += 1
        if not target.is_file():
            failures.append(f'{source.name}: missing local file: {reference}')
        elif tag == 'a' and url.fragment and target in documents and unquote(url.fragment) not in documents[target].ids:
            failures.append(f'{source.name}: missing anchor: {reference}')
for failure in failures:
    print(f'FAIL {failure}')
print(f'Local links checked: {checked}; failures: {len(failures)}')
sys.exit(bool(failures))

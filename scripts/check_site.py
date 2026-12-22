"""Static checks for all published HTML pages (no third-party dependencies)."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit, unquote
import json
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
PAGES = [ROOT / x for x in ('index.html', 'aromat-innovaciy.html', 'privacy.html', '404.html')]

class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids, self.references, self.errors, self.jsonld = set(), [], [], []
        self.main_count = self.h1_count = 0
        self.schema = None
    def handle_starttag(self, tag, raw):
        attrs = dict(raw)
        if 'id' in attrs:
            if attrs['id'] in self.ids:
                self.errors.append('duplicate ID ' + attrs['id'])
            self.ids.add(attrs['id'])
        if tag == 'main': self.main_count += 1
        if tag == 'h1': self.h1_count += 1
        if 'style' in attrs or tag == 'style': self.errors.append('inline style')
        if tag == 'img' and ('alt' not in attrs or 'width' not in attrs or 'height' not in attrs):
            self.errors.append('image needs alt/width/height')
        for key in ('href', 'src'):
            if key in attrs:
                self.references.append(attrs[key])
        for item in attrs.get('srcset', '').split(','):
            if item.strip(): self.references.append(item.strip().split()[0])
        if tag == 'script' and attrs.get('type') == 'application/ld+json':
            self.schema = ''
    def handle_data(self, data):
        if self.schema is not None: self.schema += data
    def handle_endtag(self, tag):
        if tag == 'script' and self.schema is not None:
            try: self.jsonld.append(json.loads(self.schema))
            except ValueError: self.errors.append('invalid JSON-LD')
            self.schema = None
    def handle_startendtag(self, tag, attrs): self.handle_starttag(tag, attrs)

parsed = {}
for path in PAGES:
    parser = Page()
    parser.feed(path.read_text(encoding='utf-8'))
    parsed[path.resolve()] = parser
errors = []
for path, page in parsed.items():
    errors.extend(f'{path.name}: {e}' for e in page.errors)
    if page.main_count != 1 or page.h1_count != 1:
        errors.append(f'{path.name}: expected one main and h1')
    for ref in page.references:
        url = urlsplit(ref)
        if url.scheme or url.netloc: continue
        target = ((ROOT / unquote(url.path.lstrip('/'))) if url.path.startswith('/') else (path.parent / unquote(url.path))) if url.path else path
        if target.is_dir(): target = target / 'index.html'
        target = target.resolve()
        if not target.is_file():
            errors.append(f'{path.name}: broken local reference {ref}')
        elif url.fragment and target in parsed and unquote(url.fragment) not in parsed[target].ids:
            errors.append(f'{path.name}: broken anchor {ref}')
sitemap = ET.parse(ROOT / 'sitemap.xml')
for loc in sitemap.findall('.//{http://www.sitemaps.org/schemas/sitemap/0.9}loc'):
    url = urlsplit(loc.text)
    target = ROOT / (url.path.lstrip('/') or 'index.html')
    if not target.is_file(): errors.append('sitemap: missing ' + loc.text)
if errors:
    raise SystemExit('\n'.join(errors))
print(f'OK: {len(parsed)} pages, local links/assets, image attributes, one main/h1, no inline CSS, JSON-LD, sitemap')

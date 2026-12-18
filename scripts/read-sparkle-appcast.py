#!/usr/bin/env python3
"""Extract one unambiguous Sparkle enclosure for an expected build."""
import json
import sys
import xml.etree.ElementTree as ET

if len(sys.argv) != 4:
    raise SystemExit('Expected download URL, build number, and file size')
url, version, size = sys.argv[1:]
data = sys.stdin.buffer.read(2_000_001)
try:
    text = data.decode('utf-8')
except UnicodeDecodeError as error:
    raise SystemExit('Appcast must be UTF-8') from error
if len(data) > 2_000_000 or '<!DOCTYPE' in text.upper():
    raise SystemExit('Invalid appcast size or document type')
try:
    root = ET.fromstring(data)
except ET.ParseError as error:
    raise SystemExit(f'Invalid appcast XML: {error}') from error
if root.tag != 'rss':
    raise SystemExit('Expected an RSS appcast')
ns = '{http://www.andymatuschak.org/xml-namespaces/sparkle}'
matches = []
for item in root.findall('./channel/item'):
    item_version = item.findtext(ns + 'version')
    for enclosure in item.findall('enclosure'):
        attribute_version = enclosure.get(ns + 'version')
        if item_version and attribute_version and item_version != attribute_version:
            raise SystemExit('Conflicting Sparkle build numbers')
        if (item_version or attribute_version) == version:
            matches.append(enclosure)
if len(matches) != 1:
    raise SystemExit('Expected exactly one enclosure for the build')
enclosure = matches[0]
signature = enclosure.get(ns + 'edSignature')
if enclosure.get('url') != url or enclosure.get('length') != size or not signature:
    raise SystemExit('Appcast enclosure does not match the release')
print(json.dumps({'signature': signature}))

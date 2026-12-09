#!/usr/bin/env python3
"""Laver en markdown-kopi af et Claude Docs-dokument ud fra et gemt svar fra dokumentets read-værktøj
(hele dokumentet, uden payload). Kun nødvendig, hvis rapportens kilde er et Claude Docs-dokument.

Brug:
  python3 -I eksport_rapport.py <gemt-read-fil> <ud.md> [--billeder <mappe>] [--billedkort <fil.json>]

Billeder:
  Et billede i dokumentet er kun et <media blob='blob/...' alt='...'/>. Dokumentet oplyser hverken filnavn
  eller bytes, så scriptet kan IKKE hente billedet. Det finder i stedet filen i projektets billedmappe:
    1. står blob-id'et i --billedkort (JSON: {"blob/7566256c-7721": "side1-cookie-fokus.png"}), bruges det filnavn;
    2. ellers en fil i mappen, hvis navn (uden endelse, små bogstaver, æøå omskrevet, bindestreger) er lig alt-teksten
       lavet på samme måde, eller alt-teksten selv, hvis den er et filnavn;
    3. ellers skrives en pladsholder, så intet går tabt: ![alt](MANGLER-billedfil blob/...) og en advarsel.
  Billedstien i markdown er relativ til ud.md (standardmappen er 'skaermbilleder' ved siden af ud.md, ellers projektets
  'skaermbilleder' en mappe over, som når rapporten ligger i rapport/).
"""
import argparse, datetime, json, os, re, sys
import xml.etree.ElementTree as ET

ap = argparse.ArgumentParser()
ap.add_argument('src')
ap.add_argument('out')
ap.add_argument('--billeder', default=None, help='mappe med billedfiler (standard: skaermbilleder/ ved siden af ud.md)')
ap.add_argument('--billedkort', default=None, help='JSON med blob-id -> filnavn')
a = ap.parse_args()

outdir = os.path.dirname(os.path.abspath(a.out))
# Standard: skaermbilleder/ ved siden af ud.md, ellers projektets skaermbilleder/ (rapporten ligger i rapport/).
bdir = a.billeder or next((d for d in (os.path.join(outdir, 'skaermbilleder'), os.path.join(outdir, '..', 'skaermbilleder')) if os.path.isdir(d)), os.path.join(outdir, 'skaermbilleder'))
kort = json.load(open(a.billedkort)) if a.billedkort and os.path.exists(a.billedkort) else {}
filer = {}
if os.path.isdir(bdir):
    for f in os.listdir(bdir):
        if f.lower().endswith(('.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg')):
            filer[f.lower()] = f


def slug(s):
    s = s.lower()
    for fra, til in (('æ', 'ae'), ('ø', 'oe'), ('å', 'aa')):
        s = s.replace(fra, til)
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


slugs = {slug(os.path.splitext(f)[0]): f for f in filer.values()}
manglende = []


def billede(c):
    blob, alt = c.get('blob') or '', c.get('alt') or ''
    fil = kort.get(blob)
    if fil and fil.lower() in filer:
        fil = filer[fil.lower()]
    elif alt.lower() in filer:
        fil = filer[alt.lower()]
    else:
        fil = slugs.get(slug(os.path.splitext(alt)[0]))
    if fil:
        rel = os.path.relpath(os.path.join(bdir, fil), outdir)
        return f'![{alt}]({rel})'
    manglende.append((blob, alt))
    return f'![{alt}](MANGLER-billedfil {blob})'


raw = json.load(open(a.src))
rev, xml = '?', None
for part in raw:
    t = part.get('text', '')
    if t.lstrip().startswith('{"verdict"'):
        j = json.loads(t)
        xml = j['data']['xml']
        rev = j['data'].get('rev', '?')
if xml is None:
    sys.exit('Fandt ikke dokumentets XML i filen')
root = ET.fromstring(xml)


def inline(e):
    s = ''
    if e.text and e.tag != 'doc':
        s += e.text
    for c in e:
        if c.tag == 'text':
            s += inline(c)
        elif c.tag == 'bold':
            t = inline(c)
            s += f'**{t}**' if t.strip() else t
        elif c.tag == 'italic':
            t = inline(c)
            s += f'*{t}*' if t.strip() else t
        elif c.tag == 'link':
            s += f"[{inline(c)}]({c.get('href')})"
        elif c.tag == 'date':
            s += c.get('value', '')
        elif c.tag == 'mention':
            s += '@' + (c.get('name') or '')
        elif c.tag == 'media':
            s += billede(c)
        elif c.tag == 'comment':
            pass
        else:
            s += inline(c)
        if c.tail:
            s += c.tail
    return s


def block(e):
    lines = []
    if e.tag == 'paragraph':
        h = e.get('heading')
        t = inline(e).strip()
        if h:
            lines.append('#' * int(h) + ' ' + t)
        elif t:
            lines.append(t)
    elif e.tag == 'media':
        lines.append(billede(e))
    elif e.tag == 'list':
        kind = e.get('kind')
        for i, li in enumerate(e.findall('listItem'), 1):
            mark = f'{i}.' if kind == 'ordered' else '-'
            first = ' '.join(inline(p).strip() for p in li if p.tag == 'paragraph')
            lines.append(f'{mark} {first}')
    elif e.tag == 'table':
        rows = []
        for r in e.findall('row'):
            rows.append([' '.join(inline(p).strip() for p in c.iter('paragraph')) for c in r.findall('cell')])
        if rows:
            lines.append('| ' + ' | '.join(rows[0]) + ' |')
            lines.append('| ' + ' | '.join('---' for _ in rows[0]) + ' |')
            for r in rows[1:]:
                lines.append('| ' + ' | '.join(r) + ' |')
    elif e.tag == 'pending':
        lines.append(f"*(Ikke udfyldt: {e.get('intent')})*")
    return lines


out_lines = [f'<!-- Kopi af Claude Docs-dokumentet, rev {rev}, lavet {datetime.date.today()}. Dokumentet er kilden. -->', '']
for e in root:
    b = block(e)
    if b:
        out_lines.extend(b)
        out_lines.append('')
open(a.out, 'w').write('\n'.join(out_lines).rstrip() + '\n')
print('Skrev', a.out, 'rev', rev, len(out_lines), 'linjer')
if manglende:
    print(f'ADVARSEL: {len(manglende)} billede(r) uden fil i {bdir}:', file=sys.stderr)
    for blob, alt in manglende:
        print(f'  {blob}  alt="{alt}"', file=sys.stderr)
    print('Læg filen i billedmappen med et navn svarende til alt-teksten, eller tilføj blob-id til --billedkort.', file=sys.stderr)

"""Read-only audit of real UI downloads against their independently downloaded TXT."""
from pathlib import Path
import argparse
import json
import re
import zipfile
from xml.etree import ElementTree as ET
import pypdfium2 as pdfium

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('directory', nargs='?', type=Path, default=Path(__file__).resolve().parents[2] / 'target/.v314-ui-preview')
parser.add_argument('--kinds', nargs='+', default=['zhufang', 'dongya', 'india', 'transformchart', 'zodiacsystems', 'mundane', 'babylon', 'acg'])
parser.add_argument('--report', default='export-ordered-content-report.json')
args = parser.parse_args()
ROOT = args.directory.resolve()
KINDS = args.kinds
NS = {'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}

def norm(text):
    return re.sub(r'\s+', '', text).replace('\u200b', '')

def plain(text):
    text = re.sub(r'\\([\\`*_{}\[\]()#+.!~|<>$-])', r'\1', text)
    text = re.sub(r'\*\*([^*]+)\*\*|`([^`]+)`|~~([^~]+)~~', lambda m: next(g for g in m.groups() if g is not None), text)
    return text

def cells(line):
    return [plain(s.strip()) for s in re.split(r'(?<!\\)\|', line.strip().strip('|'))]

def is_separator(line):
    fields = cells(line)
    return len(fields) >= 2 and all(re.fullmatch(r':?-{2,}:?', f) for f in fields)

def source_tables(lines):
    tables = []
    active = None
    for i, line in enumerate(lines):
        if is_separator(line):
            active = [cells(lines[i - 1])]
            tables.append(active)
        elif line.lstrip().startswith('|'):
            if i + 1 < len(lines) and is_separator(lines[i + 1]):
                active = None
            elif active is not None:
                active.append(cells(line))
        else:
            active = None
    return tables

report = []
for kind in KINDS:
    source = (ROOT / f'export-{kind}.txt').read_text(encoding='utf-8-sig')
    lines = source.splitlines()
    expected = source_tables(lines)
    with zipfile.ZipFile(ROOT / f'export-{kind}.docx') as package:
        xml = ET.fromstring(package.read('word/document.xml'))
    tables = xml.findall('.//w:tbl', NS)
    actual = [[[''.join(t.text or '' for t in cell.findall('.//w:t', NS))
                for cell in row.findall('./w:tc', NS)]
               for row in table.findall('./w:tr', NS)] for table in tables]
    errors = []
    if len(actual) != len(expected):
        errors.append({'type': 'table-count', 'expected': len(expected), 'actual': len(actual)})
    checked_cells = 0
    for ti, (want, got) in enumerate(zip(expected, actual)):
        if len(want) != len(got):
            errors.append({'type': 'table-rows', 'table': ti, 'expected': len(want), 'actual': len(got)})
        for ri, (wr, gr) in enumerate(zip(want, got)):
            if [norm(c) for c in wr] != [norm(c) for c in gr]:
                errors.append({'type': 'table-row-content', 'table': ti, 'row': ri, 'expected': wr, 'actual': gr})
            checked_cells += len(wr)
    repeat_headers = sum(table.find('./w:tr/w:trPr/w:tblHeader', NS) is not None for table in tables)
    if repeat_headers != len(tables):
        errors.append({'type': 'repeat-headers', 'tables': len(tables), 'headers': repeat_headers})
    word_text = '\n'.join(''.join(t.text or '' for t in p.findall('.//w:t', NS)) for p in xml.findall('.//w:p', NS))
    (ROOT / f'export-{kind}-word.txt').write_text(word_text, encoding='utf-8')

    pdf = pdfium.PdfDocument(ROOT / f'export-{kind}.pdf')
    pdf_pages = []
    bounds = []
    bad_glyphs = 0
    for pi, page in enumerate(pdf):
        textpage = page.get_textpage()
        text = textpage.get_text_bounded(left=0, bottom=40, right=page.get_width(), top=810)
        pdf_pages.append(text)
        bad_glyphs += text.count('\ufffd')
        for ci in range(textpage.count_chars()):
            char = textpage.get_text_range(ci, 1)
            if not char.strip():
                continue
            l, b, r, t = textpage.get_charbox(ci)
            if t < 40:
                continue
            if l < 39 or r > 557 or b < 39 or t > 810:
                bounds.append({'page': pi + 1, 'char': char, 'bounds': [l, b, r, t]})
        textpage.close()
        page.close()
    pdf_text = '\n'.join(pdf_pages)
    (ROOT / f'export-{kind}-pdf-body.txt').write_text(pdf_text, encoding='utf-8')
    cursor = 0
    ordered_cells = 0
    pnorm = norm(pdf_text)
    for ti, table in enumerate(expected):
        for ri, row in enumerate(table):
            for ci, cell in enumerate(row):
                target = norm(cell)
                if not target:
                    continue
                found = pnorm.find(target, cursor)
                if found < 0:
                    errors.append({'type': 'pdf-cell-order', 'table': ti, 'row': ri, 'cell': ci, 'text': cell})
                else:
                    cursor = found + len(target)
                    ordered_cells += 1
    # Check every non-table source line too, rather than trusting a cell-only audit.
    paragraph_errors = []
    word_paragraph_errors = []
    wnorm = norm(word_text)
    body_started = False
    for line in lines:
        if '判读文本' in line:
            body_started = True
            continue
        if not body_started or not line.strip() or line.lstrip().startswith('|'):
            continue
        target = plain(line.strip())
        if re.fullmatch(r'\[.*\]|【.*】', target):
            target = target[1:-1]
        target = re.sub(r'^(?:#{1,6}\s+|◆\s+|[-*+]\s+)', '', target)
        if norm(target) not in pnorm:
            paragraph_errors.append(target)
        if norm(target) not in wnorm:
            word_paragraph_errors.append(target)
    entry = dict(kind=kind, characters=len(source), tables=len(expected), cells=checked_cells,
                 repeatHeaders=repeat_headers, pdfPages=len(pdf), orderedPdfCells=ordered_cells,
                 replacementCharacters=bad_glyphs, outOfBounds=bounds, paragraphErrors=paragraph_errors,
                 wordParagraphErrors=word_paragraph_errors,
                 errors=errors)
    report.append(entry)
    print(json.dumps({k: (len(v) if isinstance(v, list) else v) for k, v in entry.items()}, ensure_ascii=False), flush=True)
    pdf.close()
(ROOT / args.report).write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')

if any(row[key] for row in report for key in ('errors', 'outOfBounds', 'paragraphErrors', 'wordParagraphErrors', 'replacementCharacters')):
    raise SystemExit(1)

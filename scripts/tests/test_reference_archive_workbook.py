import base64
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import unittest
from xml.etree import ElementTree as ET
from zipfile import ZIP_DEFLATED, ZipFile
from _loader import load_script_module

SCRIPT = Path(__file__).parents[1] / "audit" / "reference-archive-workbook.py"
FIXTURE = Path(__file__).with_name("fixtures") / "reference-archive-v315-export.json"
SHEET = "xl/worksheets/sheet1.xml"
STRINGS = "xl/sharedStrings.xml"
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"

def load_verifier():
    module = load_script_module("reference_archive_workbook", SCRIPT)
    return module

def repack(raw, changes):
    output = io.BytesIO()
    with ZipFile(io.BytesIO(raw)) as source, ZipFile(output, "w", ZIP_DEFLATED) as target:
        for name in reversed(source.namelist()):
            change = changes.get(name)
            content = source.read(name)
            target.writestr(name, change(content) if change else content)
    return output.getvalue()

class ReferenceArchiveWorkbookTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fixture = json.loads(FIXTURE.read_text(encoding="utf-8"))
        cls.raw = base64.b64decode(cls.fixture["exported"]["bytesBase64"])

    def test_reads_actual_http_export(self):
        verifier = load_verifier()
        checked = verifier.validate_recording(self.fixture)
        self.assertEqual(checked["status"], "reference-valid")
        self.assertEqual(checked["rows"], 2)
        self.assertEqual(checked["columns"], 20)
        self.assertEqual(checked["reference"]["sha256"], hashlib.sha256(self.raw).hexdigest())
        rows = verifier.workbook_rows(self.raw)
        self.assertEqual(rows[0][0:4], ("name", "birth", "zone", "lon"))
        self.assertEqual(rows[0][-1], "memoSuZhan")
        self.assertEqual(rows[1][0:3], ("合成档案 A", "1990/05/18 09:10:11", "+08:00"))
        self.assertEqual(rows[1][10], '"核对组","天文"')
        self.assertEqual(rows[2][10], '"核对组"')
        self.assertEqual(rows[2][12], "")

    def test_xml_encoding_and_zip_metadata_do_not_change_the_cells(self):
        def inline_content(data):
            sheet = ET.fromstring(data)
            for cell in sheet.findall(f".//{NS}c"):
                if cell.attrib["r"] != "A2":
                    continue
                cell.clear()
                cell.attrib.update(r="A2", t="inlineStr")
                ET.SubElement(ET.SubElement(cell, NS + "is"), NS + "t").text = "合成档案 A"
            return ET.tostring(sheet, encoding="utf-8")

        candidate = repack(self.raw, {SHEET: inline_content})
        self.assertNotEqual(candidate, self.raw)
        result = load_verifier().validate_recording(self.fixture, candidate)
        self.assertEqual(result["status"], "match")
        self.assertEqual(result["differences"], [])

    def test_reports_exact_cells_and_preserves_memo_newlines(self):
        def change(data):
            sheet = ET.fromstring(data)
            cell = next(cell for cell in sheet.findall(f".//{NS}c") if cell.attrib["r"] == "M3")
            cell.clear()
            cell.attrib.update(r="M3", t="inlineStr")
            ET.SubElement(ET.SubElement(cell, NS + "is"), NS + "t").text = "第一行\n第二行"
            return ET.tostring(sheet, encoding="utf-8")

        candidate = repack(self.raw, {SHEET: change})
        result = load_verifier().validate_recording(self.fixture, candidate)
        self.assertEqual(result["status"], "different")
        self.assertEqual(result["differences"], [
            {"cell": "M3", "column": "memoAstro", "expected": "", "actual": "第一行\n第二行"},
        ])

    def test_rejects_formulas_and_incomplete_or_duplicate_coordinates(self):
        def corrupt(op):
            def change(data):
                sheet = ET.fromstring(data)
                row = sheet.findall(f".//{NS}row")[1]
                if op == "formula":
                    ET.SubElement(row[0], NS + "f").text = "1+1"
                if op == "missing":
                    row.remove(row[0])
                if op == "duplicate":
                    row[1].set("r", row[0].get("r"))
                return ET.tostring(sheet, encoding="utf-8")
            return change

        verifier = load_verifier()
        for corruption in ("formula", "missing", "duplicate"):
            with self.subTest(corruption=corruption):
                with self.assertRaisesRegex(ValueError, "cell"):
                    verifier.workbook_rows(repack(self.raw, {SHEET: corrupt(corruption)}))

    def test_detects_wrong_provenance_and_malformed_headings(self):
        verifier = load_verifier()
        invalid = {**self.fixture, "exported": {**self.fixture["exported"], "sha256": "0" * 64}}
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            verifier.validate_recording(invalid)
        with self.assertRaisesRegex(ValueError, "heading"):
            verifier.workbook_rows(repack(self.raw, {
                STRINGS: lambda data: data.replace(b">name<", b">label<", 1),
            }))

if __name__ == "__main__":
    unittest.main()

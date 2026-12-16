"""Compare the text cells of a recorded Starque archive XLSX and a candidate."""
import argparse
import base64
import binascii
import gzip
import hashlib
from io import BytesIO
import json
from pathlib import Path, PurePosixPath
import re
from xml.etree import ElementTree as ET
from zipfile import BadZipFile, ZipFile


NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PACKAGE_REL = "{http://schemas.openxmlformats.org/package/2006/relationships}"
MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
COLUMNS = (
    "name", "birth", "zone", "lon", "lat", "gpsLon", "gpsLat", "pos", "gender",
    "isPub", "group", "cid", "memoAstro", "memoBaZi", "memoZiWei", "memo74",
    "memoGua", "memoLiuReng", "memoQiMeng", "memoSuZhan",
)
LETTERS = "ABCDEFGHIJKLMNOPQRST"
MAX_INPUT = 16 * 1024 * 1024
MAX_XML = 64 * 1024 * 1024


def sha256(raw):
    return hashlib.sha256(raw).hexdigest()


def read_xml(package, name):
    data = package.read(name).decode("utf-8-sig")
    if "<!DOCTYPE" in data or "<!ENTITY" in data:
        raise ValueError(f"DTD or entity declaration in {name}")
    return ET.fromstring(data)


def related_part(relationship):
    target = relationship.get("Target", "")
    path = PurePosixPath(target.lstrip("/") if target.startswith("/") else "xl/" + target)
    if (not target or relationship.get("TargetMode", "Internal") != "Internal"
            or ".." in path.parts or any(char in target for char in "\\:%?#")):
        raise ValueError("invalid workbook relationship target")
    return path.as_posix()


def workbook_parts(package):
    book = read_xml(package, "xl/workbook.xml")
    sheets = book.find(f"{NS}sheets")
    if sheets is None or len(sheets) != 1 or sheets[0].tag != NS + "sheet" or sheets[0].get("name") != "Sheet1":
        raise ValueError("expected a single worksheet named Sheet1")
    links = read_xml(package, "xl/_rels/workbook.xml.rels")
    ids = set()
    sheet = strings = None
    for rel in links.findall(f"{PACKAGE_REL}Relationship"):
        relation_id = rel.get("Id")
        if not relation_id or relation_id in ids:
            raise ValueError("missing or duplicate workbook relationship ID")
        ids.add(relation_id)
        kind = rel.get("Type")
        if relation_id == sheets[0].get(f"{{{REL}}}id") and kind == f"{REL}/worksheet":
            sheet = related_part(rel)
        if kind == f"{REL}/sharedStrings":
            if strings is not None:
                raise ValueError("duplicate shared-string relationship")
            strings = related_part(rel)
    if sheet is None:
        raise ValueError("missing worksheet relationship")
    return sheet, strings


def string_text(item):
    fragments = item.findall(f"{NS}t") or item.findall(f"{NS}r/{NS}t")
    if not fragments:
        raise ValueError("cell string has no text element")
    return "".join(
        re.sub(r"_x([0-9A-Fa-f]{4})_", lambda match: chr(int(match[1], 16)), fragment.text or "")
        for fragment in fragments
    )


def cell_value(cell, strings, coordinate):
    kind = cell.get("t")
    if kind == "s" and len(cell) == 1 and cell[0].tag == NS + "v":
        index = cell[0].text or ""
        if re.fullmatch(r"[0-9]{1,8}", index) and int(index) < len(strings):
            return strings[int(index)]
    if kind == "inlineStr" and len(cell) == 1 and cell[0].tag == NS + "is":
        return string_text(cell[0])
    raise ValueError(f"cell {coordinate} must contain a text value")


def workbook_rows(raw):
    if not raw.startswith(b"PK\x03\x04") or len(raw) > MAX_INPUT:
        raise ValueError("expected bounded XLSX bytes")
    try:
        with ZipFile(BytesIO(raw)) as package:
            parts = package.infolist()
            names = {part.filename for part in parts}
            if (len(parts) != len(names) or len(parts) > 256
                    or sum(part.file_size for part in parts) > MAX_XML):
                raise ValueError("invalid XLSX package size or duplicate part")
            sheet, strings_path = workbook_parts(package)
            strings = () if strings_path is None else tuple(
                string_text(item) for item in read_xml(package, strings_path).findall(f"{NS}si")
            )
            table = read_xml(package, sheet).find(f"{NS}sheetData")
    except (BadZipFile, ET.ParseError, KeyError, RuntimeError, NotImplementedError) as error:
        raise ValueError(f"invalid XLSX package: {error}") from error

    if table is None:
        raise ValueError("worksheet data missing")
    rows = []
    for number, row in enumerate(table, 1):
        if row.tag != NS + "row" or row.get("r") != str(number):
            raise ValueError(f"missing, duplicate or out-of-order row {number}")
        if len(row) != len(COLUMNS):
            raise ValueError(f"row {number} cell count differs")
        values = []
        for column, cell in zip(LETTERS, row):
            coordinate = f"{column}{number}"
            if cell.tag != NS + "c" or cell.get("r") != coordinate:
                raise ValueError(f"invalid or out-of-order cell {coordinate}")
            values.append(cell_value(cell, strings, coordinate))
        rows.append(tuple(values))
    if not rows or rows[0] != COLUMNS:
        raise ValueError("archive sheet heading differs")
    return rows


def validate_recording(receipt, candidate=None, export_key="exported"):
    if not isinstance(receipt, dict) or receipt.get("version") != 1 or not re.fullmatch(
        r"[0-9a-f]{40}", str(receipt.get("referenceRevision", ""))
    ):
        raise ValueError("invalid reference recording version or revision")
    export = receipt.get(export_key)
    if (not isinstance(export, dict) or export.get("status") != 200 or export.get("format") != "xlsx"
            or str(export.get("contentType", "")).split(";")[0].strip().lower() != MIME):
        raise ValueError("recording lacks a successful XLSX export")
    encoded = export.get("bytesBase64")
    if not isinstance(encoded, str) or len(encoded) > (MAX_INPUT + 2) // 3 * 4:
        raise ValueError("missing or oversized workbook bytes")
    try:
        reference = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error) as error:
        raise ValueError("invalid base64 workbook") from error
    digest = sha256(reference)
    if digest != export.get("sha256"):
        raise ValueError("reference workbook SHA-256 differs")
    expected = workbook_rows(reference)
    report = {
        "status": "reference-valid",
        "rows": len(expected) - 1,
        "columns": len(COLUMNS),
        "reference": {"revision": receipt["referenceRevision"], "sha256": digest, "export": export_key},
    }
    if candidate is None:
        return report
    actual = workbook_rows(candidate)
    differences = []
    if len(expected) != len(actual):
        differences.append({"field": "rows", "expected": len(expected) - 1, "actual": len(actual) - 1})
    for number, (left, right) in enumerate(zip(expected[1:], actual[1:]), 2):
        for letter, column, a, b in zip(LETTERS, COLUMNS, left, right):
            if a != b:
                differences.append({"cell": f"{letter}{number}", "column": column, "expected": a, "actual": b})
    return {
        **report, "status": "different" if differences else "match",
        "candidate": {"sha256": sha256(candidate), "rows": len(actual) - 1}, "differences": differences,
    }


def bounded_read(path, limit, opener=open):
    with opener(path, "rb") as stream:
        raw = stream.read(limit + 1)
    if len(raw) > limit:
        raise ValueError(f"input exceeds {limit} bytes")
    return raw


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--recording", type=Path, required=True)
    parser.add_argument("--recording-sha256", required=True)
    parser.add_argument("--export-key", choices=("exported", "exportedBeforeMemo"), default="exported")
    parser.add_argument("--candidate", type=Path)
    parser.add_argument("--order-fixture", type=Path, help="verify the committed name-order rows and their source workbook")
    args = parser.parse_args()
    try:
        raw = bounded_read(args.recording, MAX_INPUT)
        if sha256(raw) != args.recording_sha256:
            raise ValueError("recording SHA-256 differs")
        if raw.startswith(b"\x1f\x8b"):
            with gzip.GzipFile(fileobj=BytesIO(raw)) as stream:
                raw = stream.read(MAX_XML + 1)
            if len(raw) > MAX_XML:
                raise ValueError("uncompressed recording is too large")
        candidate = None if args.candidate is None else bounded_read(args.candidate, MAX_INPUT)
        receipt = json.loads(raw)
        report = validate_recording(receipt, candidate, args.export_key)
        if args.order_fixture:
            fixture = json.loads(bounded_read(args.order_fixture, MAX_INPUT))
            exported = receipt[args.export_key]
            if (fixture.get("referenceRevision") != receipt["referenceRevision"]
                    or fixture.get("xlsxSha256") != exported["sha256"]):
                raise ValueError("archive order fixture source identity differs")
            reference_rows = workbook_rows(base64.b64decode(exported["bytesBase64"], validate=True))[1:]
            if fixture.get("rows") != [list(row) for row in reference_rows]:
                raise ValueError("archive order fixture rows differ from the reference workbook")
            names = {row[11]: row[0] for row in reference_rows}
            order = fixture.get("archiveOrder", [])
            if len(names) != len(reference_rows) or sorted(order) != sorted(names):
                raise ValueError("archive order fixture input IDs differ from the exported archive IDs")
            seed_lines = [archive_id.encode("utf-8") + b"\t" + base64.b64encode(names[archive_id].encode("utf-8"))
                          for archive_id in order]
            expected_seed = receipt.get("seededInputSha256")
            if not any(sha256(separator.join([*seed_lines, b""])) == expected_seed
                       for separator in (b"\n", b"\r\n")):
                raise ValueError("archive order fixture differs from the reference input sequence")
    except (ValueError, OSError, EOFError) as error:
        parser.exit(2, f"{error}\n")
    print(json.dumps(report, ensure_ascii=True, indent=2))
    return 1 if report["status"] == "different" else 0


if __name__ == "__main__":
    raise SystemExit(main())

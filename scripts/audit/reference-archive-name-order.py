"""Verify or regenerate the archive name sort keys using a pinned StarQue runtime."""

import argparse
import hashlib
import os
from pathlib import Path
import re
import subprocess
import tempfile


ROOT = Path(__file__).resolve().parents[2]
TABLE = ROOT / "rust/xuanyu-service/data/reference/pinyin4j-first-readings.tsv"
EVIDENCE = ROOT / "target/workspace-test-artifacts/backend-source-cases"
REFERENCE = {
    "lib/boundless-1.2.1.2.jar": "3d8a8a09c1f6a1092e9220f8b7b1928b0993ae3d1242e41b380fb3c40e72f719",
    "lib/pinyin4j-2.5.1.jar": "b8f9cf0578f6ad01acee51f48cb1e1027d3a016ad946ae298ab6e9331ac49273",
}
DUMP = r"""
import boundless.utility.StringUtility;
import java.io.PrintWriter;
import java.nio.charset.StandardCharsets;

class ArchiveNameOrder {
    public static void main(String[] args) {
        var output = new PrintWriter(System.out, false, StandardCharsets.UTF_8);
        for (int i = 0; i <= 0xffff; i++) {
            char character = (char) i;
            var raw = Character.toString(character);
            var reading = StringUtility.toPinYin(raw);
            if (!reading.equals(raw)) output.printf("%04x\t%s\n", i, reading);
        }
        output.flush();
    }
}
"""


def export_table(java, javac, runtime, scratch):
    def verify():
        for name, expected in REFERENCE.items():
            actual = hashlib.sha256((runtime / name).read_bytes()).hexdigest()
            if actual != expected:
                raise ValueError(f"Reference dependency SHA-256 differs: {name}")

    verify()
    classpath = str(runtime / "lib/*")
    with tempfile.TemporaryDirectory(prefix="archive-name-", dir=scratch) as folder:
        source = Path(folder) / "ArchiveNameOrder.java"
        source.write_text(DUMP, encoding="utf-8")
        if javac:
            subprocess.run(
                [javac, "--release", "17", "-proc:none", "-cp", classpath, "-d", folder, str(source)],
                check=True, timeout=45,
            )
            args = ["-cp", folder + os.pathsep + classpath, "ArchiveNameOrder"]
        else:
            args = ["-cp", classpath, str(source)]
        output = subprocess.check_output([java, *args], timeout=45)
    verify()
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runtime", type=Path, required=True, help="StarQue BOOT-INF directory")
    parser.add_argument("--java", default="java")
    parser.add_argument("--javac", help="Compile with this JDK for a distribution without javac")
    parser.add_argument("--write", action="store_true", help="Refresh the checked-in compatibility table")
    args = parser.parse_args()
    EVIDENCE.mkdir(parents=True, exist_ok=True)
    table = export_table(args.java, args.javac, args.runtime.resolve(strict=True), EVIDENCE)
    rows = table.splitlines()
    if not rows or any(not re.fullmatch(rb"[0-9a-f]{4}\t[a-z]+\^?", row) for row in rows):
        raise ValueError("Unexpected archive-sort reference output")
    units = [int(row.partition(b"\t")[0], 16) for row in rows]
    if units != sorted(set(units)) or any(0xD800 <= unit <= 0xDFFF for unit in units):
        raise ValueError("Expected strictly ascending UTF-16 units without mapped surrogates")
    if args.write:
        TABLE.write_bytes(table)
    elif TABLE.read_bytes() != table:
        raise ValueError("Archive name order table differs from the reference")
    print(f"Verified {len(units)} reference sort keys, SHA-256 {hashlib.sha256(table).hexdigest()}")


if __name__ == "__main__":
    main()

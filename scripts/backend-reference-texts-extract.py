"""Extract the three reference data resources without importing app code.

The Java resources are copied byte-for-byte. The Python YIYU_TEXTS assignment
is read using ast.literal_eval, preserving its document and section order.
This extracts production data independently of the live-response fixtures
recorded by backend-reference-texts-record.mjs.
"""
import argparse
import ast
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_REFERENCE = ROOT.parent / "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, default=DEFAULT_REFERENCE)
    args = parser.parse_args()
    reference = args.reference_root.resolve()
    java_dir = reference / "astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper"
    for name in ("zwrules.json", "zwrulesihua.json"):
        source = java_dir / name
        data = source.read_bytes()
        if not isinstance(json.loads(data), dict):
            raise ValueError(f"Expected object in {source}")
        target = ROOT / "rust/astrostudycn/data" / name
        target.write_bytes(data)
        print(f"{source.name} SHA-256 {sha(data)} -> {target}")

    source = reference / "astropy/astrostudy/cetian_yiyu_texts.py"
    source_bytes = source.read_bytes()
    tree = ast.parse(source_bytes.decode("utf-8"), filename=str(source))
    assignments = [node for node in tree.body if isinstance(node, ast.Assign)
                   and any(isinstance(target, ast.Name) and target.id == "YIYU_TEXTS" for target in node.targets)]
    if len(assignments) != 1:
        raise ValueError("Expected exactly one YIYU_TEXTS assignment")
    texts = ast.literal_eval(assignments[0].value)
    if not isinstance(texts, dict) or not texts:
        raise ValueError("Expected nonempty YIYU_TEXTS dictionary")
    for key, text in texts.items():
        if not isinstance(key, str) or not isinstance(text, dict) or not isinstance(text.get("title"), str) or not isinstance(text.get("sections"), list):
            raise ValueError(f"Invalid text record: {key!r}")
        if any(not isinstance(section, dict) or not isinstance(section.get("subtitle"), str)
               or not isinstance(section.get("body"), str) for section in text["sections"]):
            raise ValueError(f"Invalid text section: {key!r}")
    output = (json.dumps(texts, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    target = ROOT / "rust/horosa-cnyibu/resources/cetian-yiyu-texts-original.json"
    target.write_bytes(output)
    print(f"{source.name} SHA-256 {sha(source_bytes)}; extracted SHA-256 {sha(output)} -> {target}")


if __name__ == "__main__":
    main()

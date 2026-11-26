"""Read-only source inventory. Extracted methods are pending, never proof of parity."""
import argparse
import ast
import hashlib
import json
from pathlib import Path
import re

REPO = Path(__file__).resolve().parents[2]
DEFAULT_SOURCE = REPO.parent / "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c"
DEFAULT_OUTPUT = REPO / "docs/verification/reference-backend-inventory.json"
ANCHORS = ("id", "language", "source", "symbol", "paths", "mapping")


def _row(root, path, language, symbol, line, paths=None, mapping=None):
    relative = path.relative_to(root).as_posix()
    return {
        "id": f"{language}:{relative}:{symbol}",
        "language": language,
        "source": {"path": relative, "sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "line": line},
        "symbol": symbol,
        "paths": paths or [],
        "mapping": mapping,
        "implementation": {"status": "pending", "engine": [], "entrypoints": [], "tests": [], "reports": [], "notes": "Source declaration only; runtime behavior has not been reviewed."},
    }


def extract(root):
    root = Path(root).resolve()
    rows = []
    for path in sorted((root / "astropy/websrv").glob("web*.py")):
        tree = ast.parse(path.read_text(encoding="utf-8-sig"), filename=str(path))
        for cls in (node for node in tree.body if isinstance(node, ast.ClassDef)):
            for node in cls.body:
                if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and any(
                    isinstance(decorator, ast.Attribute) and decorator.attr == "expose"
                    for decorator in node.decorator_list
                ):
                    rows.append(_row(root, path, "python", f"{cls.name}.{node.name}", node.lineno))
    # Preserve the full annotation as evidence. Paths with dynamic expressions remain
    # explicitly empty; they must be reviewed, rather than inferred from file names.
    annotation = re.compile(r"@(?:RequestMapping|GetMapping|PostMapping|PutMapping|DeleteMapping|PatchMapping)\s*\(([^)]*)\)")
    declaration = re.compile(r"\b(?:public|protected|private)\s+(?:final\s+)?(?:class\s+(\w+)|[\w<>?,.\[\]\s]+?\s+(\w+)\s*\()")
    comments = re.compile(r'''"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|//[^\n]*|/\*[\s\S]*?\*/''')
    for path in sorted((root / "astrostudysrv").rglob("*Controller.java")):
        if "/src/main/java/" not in path.as_posix():
            continue
        text = path.read_text(encoding="utf-8-sig")
        text = comments.sub(lambda match: re.sub(r"[^\n]", " ", match.group(0)) if match.group(0).startswith("/") else match.group(0), text)
        base = [""]
        cls = path.stem
        for match in annotation.finditer(text):
            after = declaration.search(text, match.end())
            if after is None:
                raise ValueError(f"unresolved Java mapping: {path}:{text[:match.start()].count(chr(10)) + 1}")
            next_mapping = annotation.search(text, match.end())
            if next_mapping and next_mapping.start() < after.start():
                raise ValueError(f"multiple unresolved Java mappings before declaration: {path}")
            paths = re.findall(r'"([^"\n]*)"', match.group(1))
            if after.group(1):
                cls = after.group(1)
                base = paths or [""]
                continue
            routes = ["/" + "/".join(filter(None, (prefix.strip("/"), suffix.strip("/")))) for prefix in base for suffix in paths]
            rows.append(_row(root, path, "java", f"{cls}.{after.group(2)}", text[:after.start()].count("\n") + 1, routes, match.group(0)))
    rows.sort(key=lambda row: row["id"])
    ids = [row["id"] for row in rows]
    if len(ids) != len(set(ids)):
        raise ValueError("duplicate source operation identity")
    if not rows:
        raise ValueError("source contains no exposed backend methods")
    return rows


def check(inventory, current, repo=REPO):
    entries = inventory.get("entries", [])
    if inventory.get("schemaVersion") != 1 or len({row["id"] for row in entries}) != len(entries):
        raise ValueError("invalid inventory schema or duplicate identities")
    anchors = lambda rows: [{key: row[key] for key in ANCHORS} for row in rows]
    if anchors(entries) != anchors(current):
        raise ValueError("source drift: review changed/new/removed methods and preserve existing evidence")
    for row in entries:
        implementation = row["implementation"]
        state = implementation.get("status")
        if state not in ("pending", "identified", "in-progress", "verified", "out-of-scope"):
            raise ValueError(f"invalid status: {row['id']}")
        if state == "out-of-scope" and not implementation.get("notes", "").strip():
            raise ValueError(f"out-of-scope needs a reason: {row['id']}")
        if state != "verified":
            continue
        for key in ("engine", "entrypoints", "tests", "reports"):
            evidence = implementation.get(key)
            if not evidence:
                raise ValueError(f"verified method missing {key} evidence: {row['id']}")
            for item in evidence:
                target = (repo / item["path"]).resolve()
                if not target.is_relative_to(repo.resolve()) or not target.is_file() or hashlib.sha256(target.read_bytes()).hexdigest() != item.get("sha256"):
                    raise ValueError(f"invalid {key} evidence: {row['id']}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-root", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    rows = extract(args.source_root)
    if args.check:
        check(json.loads(args.output.read_text(encoding="utf-8")), rows)
    else:
        output = args.output.resolve()
        if not output.is_relative_to(REPO) or output.is_relative_to(args.source_root.resolve()):
            raise ValueError("output must stay in this repository and outside the reference tree")
        output.parent.mkdir(parents=True, exist_ok=True)
        with output.open("x", encoding="utf-8", newline="\n") as handle:
            json.dump({"schemaVersion": 1, "sourceRoot": str(args.source_root.resolve()), "notice": "Static source inventory; pending is not a missing-algorithm claim. Each equivalent engine and runtime workflow needs review.", "entries": rows}, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
    print(json.dumps({"check": args.check, "entries": len(rows), "python": sum(row["language"] == "python" for row in rows), "java": sum(row["language"] == "java" for row in rows)}, ensure_ascii=False))


if __name__ == "__main__":
    main()

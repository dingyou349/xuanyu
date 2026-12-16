"""Package an existing native service with immutable data and license notices.

No build, process changes, user database access or replacement of old packages.
"""
import argparse
import hashlib
import json
from pathlib import Path
import shutil

REPO = Path(__file__).resolve().parents[1]


def assemble(output, files):
    output = Path(output).absolute()
    if output.exists() or output.is_symlink():
        raise FileExistsError(f"Package destination already exists: {output}")
    checked = []
    seen = set()
    for source, relative in files:
        source = Path(source)
        relative = Path(relative)
        if relative.is_absolute() or ".." in relative.parts or not relative.parts or relative in seen:
            raise ValueError(f"Invalid or duplicate package path: {relative}")
        if not source.is_file() or source.is_symlink():
            raise FileNotFoundError(f"Missing regular source file: {source}")
        seen.add(relative)
        checked.append((source, relative))
    if not checked:
        raise ValueError("A package cannot be empty")
    output.mkdir(parents=True, exist_ok=False)
    receipt = []
    for source, relative in checked:
        destination = output / relative
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, destination)
        digest = hashlib.sha256(destination.read_bytes()).hexdigest()
        if digest != hashlib.sha256(source.read_bytes()).hexdigest():
            raise ValueError(f"Source changed while packaging: {source}")
        receipt.append({"path": relative.as_posix(), "bytes": destination.stat().st_size, "sha256": digest})
    (output / "package-manifest.json").write_text(json.dumps({"files": receipt}, indent=2) + "\n", encoding="utf-8")
    return receipt


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--profile", choices=["debug", "release"], default="release")
    args = parser.parse_args()
    binary_name = "xuanyu-service.exe" if __import__("os").name == "nt" else "xuanyu-service"
    data = REPO / "rust/xuanyu-core/resources/xuanshi"
    source_manifest = json.loads((data / "source-manifest.json").read_text(encoding="utf-8"))
    for entry in source_manifest["files"]:
        path = data / entry["path"]
        if path.stat().st_size != entry["bytes"] or hashlib.sha256(path.read_bytes()).hexdigest() != entry["sha256"]:
            raise ValueError(f"XuanShi resource hash mismatch (restore Git LFS): {path}")
    files = [(REPO / "target" / args.profile / binary_name, binary_name)]
    files += [(path, "resources/xuanshi/" + path.name) for path in sorted(data.iterdir()) if path.is_file()]
    files += [
        (REPO / "rust/xuanyu-core/src/xuanshi/opencc/LICENSE.txt", "licenses/OpenCC-APACHE-2.0.txt"),
        (REPO / "rust/xuanyu-core/src/xuanshi/opencc/README.md", "licenses/OpenCC-SOURCE.md"),
        (REPO / "web/public/data/planetarium/bsc5-LICENSE.txt", "licenses/BSC5-MIT.txt"),
        (REPO / "OPEN_SOURCE_NOTICES.md", "licenses/OPEN_SOURCE_NOTICES.md"),
        (REPO / "docs/deployment/native-service-resources.md", "README.md"),
    ]
    ephe = REPO / "web/src-tauri/resources/ephe"
    if not ephe.is_dir():
        raise FileNotFoundError("Packaged Swiss ephemeris directory is missing")
    files += [(path, "resources/ephe/" + path.relative_to(ephe).as_posix()) for path in sorted(ephe.rglob("*")) if path.is_file()]
    bundle = REPO / "target" / args.profile / "ai-material-runtime"
    java_name = "java.exe" if __import__("os").name == "nt" else "java"
    if not (bundle / "material-extractor.jar").is_file() or not (bundle / "java/bin" / java_name).is_file():
        parser.error("run scripts/build-ai-material-runtime.py for this profile before packaging")
    files += [(path, path.relative_to(bundle.parent)) for path in sorted(bundle.rglob("*")) if path.is_file()]
    receipt = assemble(args.output, files)
    print(json.dumps({"output": str(args.output.absolute()), "files": len(receipt)}, ensure_ascii=False))


if __name__ == "__main__":
    main()

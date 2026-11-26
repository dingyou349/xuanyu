"""Import an installed Horosa runtime into an immutable, independent snapshot.

This copies files; it never launches or modifies the source runtime. The
manifest detects accidental changes, not the authenticity of an untrusted
source. Import only a runtime whose origin you have verified.
"""

import argparse
import hashlib
import json
import os
import shutil
import stat
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path, PurePosixPath


IGNORED_DIRS = {"__pycache__", ".pytest_cache", ".git", "logs", ".cache"}
IGNORED_SUFFIXES = {".pyc", ".pyo", ".log", ".pid"}
MAPPINGS = (
    ("project/astropy", "project/astropy"),
    ("project/flatlib-ctrad2", "project/flatlib-ctrad2"),
    ("project/vendor", "project/vendor"),
    ("project/THIRD_PARTY_NOTICES.md", "project/THIRD_PARTY_NOTICES.md"),
    ("rt/python", "python"),
    ("rt/bundle/astrostudyboot-exploded/BOOT-INF/horosa-uber.jar", "java/horosa-core.jar"),
)


def is_link(path):
    info = path.lstat()
    return path.is_symlink() or bool(getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT)


def reject_link_ancestors(path):
    absolute = Path(os.path.abspath(path))
    # Inspect lexical ancestors first: resolving a mapped root beforehand would
    # hide intermediate junctions and traverse outside the declared runtime.
    for item in (*reversed(absolute.parents), absolute):
        if os.path.lexists(item) and is_link(item):
            raise ValueError(f"link or junction is not allowed: {item}")


def contained_runtime_path(root, path):
    absolute = Path(os.path.abspath(path))
    if not absolute.is_relative_to(root):
        raise ValueError("runtime path must be contained in its root")
    reject_link_ancestors(absolute)
    if not absolute.resolve().is_relative_to(root):
        raise ValueError("resolved runtime path escapes its root")
    return absolute


def sha256_file(path):
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def inventory_files(root):
    """Walk only regular files, excluding bytecode and transient caches."""
    if is_link(root):
        raise ValueError(f"link is not allowed: {root}")
    if root.is_file():
        yield root
        return
    for directory, dirs, files in os.walk(root, followlinks=False):
        directory = Path(directory)
        for name in dirs + files:
            if is_link(directory / name):
                raise ValueError(f"link is not allowed: {directory / name}")
        dirs[:] = sorted(name for name in dirs if name not in IGNORED_DIRS)
        for name in sorted(files):
            path = directory / name
            if path.suffix.lower() in IGNORED_SUFFIXES:
                continue
            if not path.is_file():
                raise ValueError(f"non-regular file is not allowed: {path}")
            yield path


def identity(entries):
    content = json.dumps(entries, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    return hashlib.sha256(content.encode("utf-8")).hexdigest()


def safe_manifest_path(value):
    if not isinstance(value, str) or "\\" in value or ":" in value:
        raise ValueError("invalid manifest path")
    path = PurePosixPath(value)
    if path.is_absolute() or not path.parts or any(item in {".", ".."} for item in path.parts):
        raise ValueError("invalid manifest path")
    if path.parts[0] not in {"project", "python", "java"}:
        raise ValueError("invalid manifest path root")
    return path


def verify_snapshot(snapshot):
    snapshot = Path(snapshot)
    reject_link_ancestors(snapshot)
    manifest_path = snapshot / "manifest.json"
    if not manifest_path.is_file() or is_link(manifest_path):
        raise ValueError("missing or invalid snapshot manifest")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    entries = manifest.get("files")
    if manifest.get("schemaVersion") != 1 or not isinstance(entries, list) or not entries:
        raise ValueError("invalid snapshot manifest schema")
    paths = []
    for entry in entries:
        path = safe_manifest_path(entry["path"])
        paths.append(path.as_posix())
        copied = contained_runtime_path(snapshot.resolve(), snapshot.joinpath(*path.parts))
        if not copied.is_file() or is_link(copied):
            raise ValueError(f"snapshot integrity failure: {path}")
        if copied.stat().st_size != entry["size"] or sha256_file(copied) != entry["sha256"]:
            raise ValueError(f"snapshot integrity failure: {path}")
    if paths != sorted(set(paths)) or identity(entries) != manifest.get("fingerprint"):
        raise ValueError("snapshot integrity failure: invalid manifest identity")
    actual = []
    for name in ("project", "python", "java"):
        root = snapshot / name
        if root.exists():
            actual.extend(path.relative_to(snapshot).as_posix() for path in inventory_files(root))
    if sorted(actual) != paths:
        raise ValueError("snapshot inventory failure: added or missing runtime files")
    return manifest


def import_runtime(source, destination, workspace):
    source, destination, workspace = (Path(item).absolute() for item in (source, destination, workspace))
    for item in (source, destination, workspace):
        reject_link_ancestors(item)
    source, destination, workspace = (item.resolve() for item in (source, destination, workspace))
    if destination == workspace or not destination.is_relative_to(workspace):
        raise ValueError("destination must be inside the new workspace")
    if destination.is_relative_to(source) or source.is_relative_to(destination):
        raise ValueError("source and destination cannot intersect")
    if not source.is_dir():
        raise ValueError("missing source runtime directory")
    required = (source / "rt/python/python.exe", source / "project/astropy/websrv/webchartsrv.py")
    for item in required:
        contained_runtime_path(source, item)
        if not item.is_file():
            raise ValueError(f"missing required runtime file: {item.relative_to(source)}")
    roots = {}
    for source_name, _ in MAPPINGS:
        root = contained_runtime_path(source, source / source_name)
        if not root.exists():
            raise ValueError(f"missing runtime component: {source_name}")
        roots[source_name] = root
    entries, copy_paths = [], {}
    for source_name, target_name in MAPPINGS:
        root = roots[source_name]
        for original in inventory_files(root):
            contained_runtime_path(source, original)
            relative = Path(target_name) if root.is_file() else Path(target_name) / original.relative_to(root)
            name = relative.as_posix()
            entry = {"path": name, "size": original.stat().st_size, "sha256": sha256_file(original)}
            entries.append(entry)
            copy_paths[name] = original
    entries.sort(key=lambda item: item["path"])
    fingerprint = identity(entries)
    snapshot = destination / fingerprint
    if snapshot.exists():
        manifest = verify_snapshot(snapshot)
        if manifest["files"] != entries:
            raise ValueError("snapshot integrity failure: identity collision")
        return snapshot
    destination.mkdir(parents=True, exist_ok=True)
    staging = destination / (".import-" + uuid.uuid4().hex)
    staging.mkdir()
    for entry in entries:
        copied = staging / entry["path"]
        copied.parent.mkdir(parents=True, exist_ok=True)
        original = contained_runtime_path(source, copy_paths[entry["path"]])
        shutil.copy2(original, copied, follow_symlinks=False)
    manifest = {
        "schemaVersion": 1,
        "fingerprint": fingerprint,
        "importedAt": datetime.now(timezone.utc).isoformat(),
        "origin": {"type": "installed-runtime", "directory": str(source), "runtimeId": source.name},
        "files": entries,
    }
    (staging / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    verify_snapshot(staging)
    staging.rename(snapshot)
    return snapshot


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="installed embedded-runtime/<runtime-id> directory")
    parser.add_argument("--verify", type=Path, help="verify an existing snapshot without importing")
    parser.add_argument("--workspace", type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    if bool(args.source) == bool(args.verify):
        parser.error("choose exactly one of --source or --verify")
    if args.verify:
        manifest = verify_snapshot(args.verify)
        print(json.dumps({"verified": True, "fingerprint": manifest["fingerprint"], "files": len(manifest["files"])}))
    else:
        snapshot = import_runtime(args.source, args.workspace / ".runtime/core", args.workspace)
        active_path = args.workspace / ".runtime/active-core.json"
        active_path.write_text(json.dumps({"fingerprint": snapshot.name}) + "\n", encoding="utf-8")
        print(str(snapshot))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, KeyError, json.JSONDecodeError) as exc:
        print(f"Runtime import refused: {exc}", file=sys.stderr)
        raise SystemExit(1)

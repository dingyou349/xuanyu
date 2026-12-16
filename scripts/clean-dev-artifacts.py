"""Reclaim regenerable development output in this Windows checkout."""

import argparse
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import time
from collections import defaultdict
from dataclasses import dataclass

if __name__ == "__main__":
    sys.dont_write_bytecode = True

from dev_artifact_safety import (
    COMPILERS, checked_stat, file_accepts_exclusive_read, ignored_paths,
    process_record, same_file, verify_workspace, windows_processes,
)


DAY = 24 * 60 * 60
RUST_DEPS = Path("target/debug/deps")
RUST_INCREMENTAL = Path("target/debug/incremental")
FINGERPRINTS = Path("target/debug/.fingerprint")
WORKSPACE_TEST_ARTIFACTS = Path("target/workspace-test-artifacts")
ACTIVE_RELEASE_MANIFEST = Path("scripts/audit/manifests/backend-active-release.json")
PROTECTED_WORKSPACE_ARTIFACT_PREFIXES = (
    "target/workspace-test-artifacts/backend-source-cases",
)
CHROME_PROFILE = Path(".artifacts/site-check/chrome-profile")
VITE_CACHE_PARENT = Path("web/node_modules")
LIUYAO_TEST_CACHE = re.compile(r"\.liuyao-layout-vite-[A-Za-z0-9]{6}")
CACHE_DIRS = (
    Path("target/metro-cache"),
    Path("target/node-compile-cache"),
    Path(".artifacts/tmp/node-compile-cache"),
    *(Path("web/node_modules") / name for name in (
        ".vite-geomancy-cast-preview", ".vite-geomancy-planetary-preview",
        ".vite-geomancy-preview", ".vite-suzhan-case-preview",
    )),
    *(Path(".artifacts/test-maintenance") / f"cache-{name}" for name in (
        "ai-diagnosis", "egypt-audit", "egypt-browser", "help-audit", "lazy-audit",
    )),
    *(CHROME_PROFILE / name for name in (
        "Default/Cache", "Default/Code Cache", "Default/GPUCache",
        "Default/DawnGraphiteCache", "Default/DawnWebGPUCache",
        "ShaderCache", "GrShaderCache", "GraphiteDawnCache", "GPUPersistentCache",
    )),
)
# (relative_parent, routine_keep_latest, routine_old_days, routine_latest_days)
WORKSPACE_ARTIFACT_GROUPS = (
    (Path("target/workspace-test-artifacts/technique-consumers"), 1, 2, 14),
    (Path("target/workspace-test-artifacts/reference-test-workflow/runs"), 3, 2, 14),
    (Path("target/workspace-test-artifacts/http-behaviors"), 1, 2, 14),
    (Path("target/workspace-test-artifacts/backend-techniques"), 1, 2, 14),
    (Path("target/workspace-test-artifacts/workbench-choices"), 1, 2, 14),
)
SOURCE_PACKS_DIR = Path("target/workspace-test-artifacts/source-packs")
DESKTOP_IPC_SNAPSHOT = re.compile(r"desktop-(?:current-)?ipc-.+")
RUST_HASH = re.compile(r"-([0-9a-f]{16})$")
TEST_BINARY = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_-]*-([0-9a-f]{16})\.exe")
RUSTC_CRATE = re.compile(r"([A-Za-z0-9_]+)-[a-z0-9]{13}")
RUSTC_SESSION = re.compile(r"(s-[a-z0-9]+-[a-z0-9]+)-[a-z0-9]{25}")
RUSTC_OBJECT = re.compile(r"[a-z0-9]{25}\.(?:o|obj|bc)")
RUSTC_INDEX = {"dep-graph.bin", "query-cache.bin", "work-products.bin"}
VITE_TEST = re.compile(
    r"vitest(?:\.[cm]?js|[\\/])|playwright[\\/](?:cli|lib)[\\/.]", re.IGNORECASE
)
WORKSPACE_ARTIFACT_RUNNER = re.compile(
    r"(?:reference-test-workflow|replay-technique-consumers|current-source-packs"
    r"|http-behaviors|verify-techniques|replay-active-techniques|desktop-consumer)",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class Batch:
    kind: str
    path: Path
    files: dict[Path, os.stat_result]
    directories: tuple[Path, ...] = ()
    latest_mtime: float | None = None

    @property
    def latest(self):
        timestamps = [info.st_mtime for info in self.files.values()]
        if self.latest_mtime is not None:
            timestamps.append(self.latest_mtime)
        return max(timestamps) if timestamps else 0.0

    def describe(self, root):
        return {
            "kind": self.kind,
            "path": self.path.relative_to(root).as_posix(),
            "files": len(self.files),
            "bytes": sum(info.st_size for info in self.files.values()),
        }


def rust_test_batches(root, now, deep):
    fingerprints, deps = root / FINGERPRINTS, root / RUST_DEPS
    if not fingerprints.exists() or not deps.exists():
        return
    checked_stat(root, fingerprints)
    checked_stat(root, deps)
    by_hash = {}
    for folder in fingerprints.iterdir():
        match = RUST_HASH.search(folder.name)
        if match:
            digest = match[1]
            by_hash[digest] = None if digest in by_hash else folder
    generations = defaultdict(list)
    for binary in deps.iterdir():
        match = TEST_BINARY.fullmatch(binary.name)
        folder = by_hash.get(match[1]) if match else None
        if folder is None:
            continue
        try:
            if not stat.S_ISDIR(checked_stat(root, folder).st_mode):
                continue
            markers = list(folder.glob("test-*.json"))
            if len(markers) != 1 or not stat.S_ISREG(checked_stat(root, markers[0]).st_mode):
                continue
            metadata = json.loads(markers[0].read_bytes())
            configuration = tuple(metadata[key] for key in (
                "rustc", "features", "target", "profile", "path", "compile_kind",
            ))
            if any(value is None for value in configuration):
                continue
            key = json.dumps((
                folder.name[:-17], markers[0].name, configuration,
                metadata.get("rustflags"), metadata.get("config"),
            ), sort_keys=True)
            files = {binary: checked_stat(root, binary)}
            symbols = binary.with_suffix(".pdb")
            if os.path.lexists(symbols):
                files[symbols] = checked_stat(root, symbols)
            if not all(stat.S_ISREG(info.st_mode) for info in files.values()):
                continue
        except (OSError, ValueError, KeyError, TypeError):
            # A missing, incomplete, or unexpected fingerprint cannot establish ownership.
            continue
        generations[key].append(Batch("rust-test", binary, files))
    for variants in generations.values():
        variants.sort(key=lambda batch: (batch.latest, batch.path.name), reverse=True)
        for index, batch in enumerate(variants):
            age = DAY if deep else (3 * DAY if index else 14 * DAY)
            if now - batch.latest >= age:
                yield batch


def rust_incremental_batches(root, now, deep, skip):
    incremental = root / RUST_INCREMENTAL
    if not os.path.lexists(incremental):
        return
    try:
        if not stat.S_ISDIR(checked_stat(root, incremental).st_mode):
            skip(incremental, "Expected an incremental output directory")
            return
    except (OSError, ValueError) as exc:
        skip(incremental, str(exc))
        return

    by_crate = defaultdict(list)
    for crate in sorted(incremental.iterdir()):
        crate_match = RUSTC_CRATE.fullmatch(crate.name)
        if not crate_match:
            continue
        try:
            if not stat.S_ISDIR(checked_stat(root, crate).st_mode):
                continue
        except (OSError, ValueError) as exc:
            skip(crate, str(exc))
            continue

        for session in sorted(crate.iterdir()):
            session_match = RUSTC_SESSION.fullmatch(session.name)
            if not session_match:
                continue
            try:
                session_info = checked_stat(root, session)
                if not stat.S_ISDIR(session_info.st_mode):
                    continue
                lock = crate / (session_match[1] + ".lock")
                if not os.path.lexists(lock) or not stat.S_ISREG(checked_stat(root, lock).st_mode):
                    continue
                files = {}
                valid = True
                for member in sorted(session.iterdir()):
                    member_info = checked_stat(root, member)
                    if not stat.S_ISREG(member_info.st_mode):
                        valid = False
                        break
                    if member.name not in RUSTC_INDEX and not RUSTC_OBJECT.fullmatch(member.name):
                        valid = False
                        break
                    files[member] = member_info
                if not valid or not files:
                    continue
            except (OSError, ValueError) as exc:
                skip(session, str(exc))
                continue
            by_crate[crate_match[1]].append(
                Batch("rust-incremental", session, files, (session,), latest_mtime=session_info.st_mtime)
            )

    for sessions in by_crate.values():
        sessions.sort(key=lambda batch: (batch.latest, batch.path.name), reverse=True)
        for index, batch in enumerate(sessions):
            age = DAY if deep else (2 * DAY if index else 7 * DAY)
            if now - batch.latest >= age:
                yield batch


def cache_batch(root, path, cutoff):
    files, directories, pending = {}, [], [path]
    while pending:
        entry = pending.pop()
        info = checked_stat(root, entry)
        if entry.name.casefold() in {".git", ".data", "node_modules"}:
            raise ValueError(f"Protected path: {entry}")
        if info.st_mtime > cutoff:
            return None
        if stat.S_ISDIR(info.st_mode):
            directories.append(entry)
            pending.extend(entry.iterdir())
        elif stat.S_ISREG(info.st_mode):
            files[entry] = info
        else:
            raise ValueError(f"Non-regular cache entry: {entry}")
    return Batch("isolated-cache", path, files, tuple(reversed(directories)))


def _collect_manifest_artifact_paths(value, found):
    if isinstance(value, str):
        normalized = value.replace("\\", "/").lstrip("./")
        if normalized.startswith("target/workspace-test-artifacts/"):
            found.add(normalized.rstrip("/"))
    elif isinstance(value, dict):
        for item in value.values():
            _collect_manifest_artifact_paths(item, found)
    elif isinstance(value, list):
        for item in value:
            _collect_manifest_artifact_paths(item, found)


def protected_workspace_artifacts(root):
    protected = {prefix.casefold() for prefix in PROTECTED_WORKSPACE_ARTIFACT_PREFIXES}
    manifest = root / ACTIVE_RELEASE_MANIFEST
    if not os.path.lexists(manifest):
        return protected
    info = checked_stat(root, manifest)
    if not stat.S_ISREG(info.st_mode):
        raise ValueError(f"Unexpected release manifest entry: {manifest}")
    data = json.loads(manifest.read_text(encoding="utf-8"))
    found = set()
    _collect_manifest_artifact_paths(data, found)
    protected.update(item.casefold() for item in found)
    return protected


def _is_protected_artifact(rel_posix, protected):
    key = rel_posix.rstrip("/").casefold()
    for target in protected:
        if key == target or key.startswith(target + "/") or target.startswith(key + "/"):
            return True
    return False


def collect_artifact_batch(root, path, protected):
    info = checked_stat(root, path)
    rel = path.relative_to(root).as_posix()
    if _is_protected_artifact(rel, protected):
        return None
    if stat.S_ISREG(info.st_mode):
        return Batch("workspace-test-artifact", path, {path: info}, (), latest_mtime=info.st_mtime)
    if not stat.S_ISDIR(info.st_mode):
        raise ValueError(f"Non-regular artifact entry: {path}")

    files, directories, pending = {}, [], [path]
    latest_mtime = info.st_mtime
    while pending:
        entry = pending.pop()
        entry_info = checked_stat(root, entry)
        if entry.name.casefold() in {".git", ".data", "node_modules"}:
            raise ValueError(f"Protected path: {entry}")
        entry_rel = entry.relative_to(root).as_posix()
        if _is_protected_artifact(entry_rel, protected):
            return None
        if entry_info.st_mtime > latest_mtime:
            latest_mtime = entry_info.st_mtime
        if stat.S_ISDIR(entry_info.st_mode):
            directories.append(entry)
            pending.extend(sorted(entry.iterdir()))
        elif stat.S_ISREG(entry_info.st_mode):
            files[entry] = entry_info
        else:
            raise ValueError(f"Non-regular artifact entry: {entry}")
    return Batch(
        "workspace-test-artifact",
        path,
        files,
        tuple(reversed(directories)),
        latest_mtime=latest_mtime,
    )


def _select_rotated_batches(batches, now, deep, keep_latest, old_days, latest_days):
    batches.sort(key=lambda batch: (batch.latest, batch.path.name), reverse=True)
    for index, batch in enumerate(batches):
        if deep:
            age = DAY
        else:
            age = latest_days * DAY if index < keep_latest else old_days * DAY
        if now - batch.latest >= age:
            yield batch


def workspace_test_artifact_batches(root, now, deep, skip):
    base = root / WORKSPACE_TEST_ARTIFACTS
    if not os.path.lexists(base):
        return
    try:
        if not stat.S_ISDIR(checked_stat(root, base).st_mode):
            skip(base, "Expected a workspace test artifacts directory")
            return
        protected = protected_workspace_artifacts(root)
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        skip(base, f"Cannot verify protected active release artifacts: {exc}")
        return

    for rel_parent, keep_latest, old_days, latest_days in WORKSPACE_ARTIFACT_GROUPS:
        parent = root / rel_parent
        if not os.path.lexists(parent):
            continue
        try:
            if not stat.S_ISDIR(checked_stat(root, parent).st_mode):
                continue
        except (OSError, ValueError) as exc:
            skip(parent, str(exc))
            continue
        group_batches = []
        for entry in sorted(parent.iterdir()):
            try:
                batch = collect_artifact_batch(root, entry, protected)
                if batch is not None:
                    group_batches.append(batch)
            except (OSError, ValueError) as exc:
                skip(entry, str(exc))
        yield from _select_rotated_batches(group_batches, now, deep, keep_latest, old_days, latest_days)

    source_packs = root / SOURCE_PACKS_DIR
    if os.path.lexists(source_packs):
        try:
            if stat.S_ISDIR(checked_stat(root, source_packs).st_mode):
                raw_batches, other_batches = [], []
                for entry in sorted(source_packs.iterdir()):
                    try:
                        batch = collect_artifact_batch(root, entry, protected)
                        if batch is None:
                            continue
                        if entry.name.endswith(".raw"):
                            raw_batches.append(batch)
                        else:
                            other_batches.append(batch)
                    except (OSError, ValueError) as exc:
                        skip(entry, str(exc))
                yield from _select_rotated_batches(raw_batches, now, deep, 1, 1, 7)
                yield from _select_rotated_batches(other_batches, now, deep, 1, 2, 7)
        except (OSError, ValueError) as exc:
            skip(source_packs, str(exc))

    ipc_batches = []
    for entry in sorted(base.iterdir()):
        if not DESKTOP_IPC_SNAPSHOT.fullmatch(entry.name):
            continue
        try:
            batch = collect_artifact_batch(root, entry, protected)
            if batch is not None:
                ipc_batches.append(batch)
        except (OSError, ValueError) as exc:
            skip(entry, str(exc))
    yield from _select_rotated_batches(ipc_batches, now, deep, 1, 2, 14)


def in_use(root, batch, processes):
    relative = batch.path.relative_to(root)
    rust_test = batch.kind == "rust-test"
    rust_incremental = batch.kind == "rust-incremental"
    workspace_artifact = batch.kind == "workspace-test-artifact"
    chrome_cache = relative.is_relative_to(CHROME_PROFILE)
    if rust_test:
        names = tuple(path.name.casefold() for path in batch.files)
    elif rust_incremental:
        names = (
            relative.as_posix().casefold(),
            relative.parent.as_posix().casefold(),
            RUST_INCREMENTAL.as_posix().casefold(),
        )
    elif workspace_artifact:
        if relative.parent == WORKSPACE_TEST_ARTIFACTS:
            names = (
                relative.as_posix().casefold(),
                batch.path.name.casefold(),
                WORKSPACE_TEST_ARTIFACTS.as_posix().casefold(),
            )
        else:
            names = (
                relative.as_posix().casefold(),
                f"{relative.parent.name}/{relative.name}".casefold(),
                WORKSPACE_TEST_ARTIFACTS.as_posix().casefold(),
            )
    elif chrome_cache:
        names = (CHROME_PROFILE.as_posix(),)
    else:
        names = (relative.as_posix().casefold(), batch.path.name.casefold())
    return any(
        ((rust_test or rust_incremental) and name in COMPILERS)
        or (rust_test and name in names)
        or (not rust_test and not rust_incremental and name == "node.exe" and VITE_TEST.search(text))
        or (workspace_artifact and name in {"node.exe", "python.exe", "python3.exe"} and WORKSPACE_ARTIFACT_RUNNER.search(text))
        or (relative == Path("target/metro-cache") and name == "node.exe" and re.search(r"[/ ]metro[/ .]", text))
        or any(token in text for token in names)
        for name, text in processes
    )


def clean_workspace(root, *, now=None, deep=False, apply=False, processes=None):
    root = Path(os.path.abspath(root))
    verify_workspace(root)
    now = time.time() if now is None else now
    free_before = shutil.disk_usage(root).free
    planned, skipped, errors = [], [], []
    removed = {"files": 0, "bytes": 0, "directories": 0}

    def skip(path, reason):
        skipped.append({"path": path.relative_to(root).as_posix(), "reason": reason})

    candidates = list(rust_test_batches(root, now, deep))
    candidates.extend(rust_incremental_batches(root, now, deep, skip))
    candidates.extend(workspace_test_artifact_batches(root, now, deep, skip))
    cache_paths = list(CACHE_DIRS)
    vite_cache_parent = root / VITE_CACHE_PARENT
    if vite_cache_parent.exists():
        checked_stat(root, vite_cache_parent)
        cache_paths.extend(
            VITE_CACHE_PARENT / entry.name for entry in vite_cache_parent.iterdir()
            if LIUYAO_TEST_CACHE.fullmatch(entry.name)
        )
    for relative in cache_paths:
        path = root / relative
        if not os.path.lexists(path):
            continue
        try:
            batch = cache_batch(root, path, now - (DAY if deep else 7 * DAY))
            if batch is not None and batch.directories:
                candidates.append(batch)
        except (OSError, ValueError) as exc:
            skip(path, str(exc))

    ignored = ignored_paths(root, (
        path for batch in candidates for path in (*batch.directories, *batch.files)
    ))
    running = [process_record(proc) for proc in (windows_processes() if processes is None else processes)]
    for batch in sorted(candidates, key=lambda item: item.path):
        members = (*batch.directories, *batch.files)
        if any(path.relative_to(root).as_posix() not in ignored for path in members):
            skip(batch.path, "Git tracks the batch or a member is not ignored")
            continue
        if any(info.st_nlink != 1 for info in batch.files.values()):
            skip(batch.path, "Hard-linked output")
            continue
        if in_use(root, batch, running):
            skip(batch.path, "A related process is running")
            continue
        planned.append(batch.describe(root))
        if not apply:
            continue
        try:
            if not all(
                same_file(checked_stat(root, path), original) and file_accepts_exclusive_read(path)
                for path, original in batch.files.items()
            ):
                skip(batch.path, "A file changed or could not be opened exclusively")
                continue
            for path, info in batch.files.items():
                if not same_file(checked_stat(root, path), info):
                    raise ValueError(f"File changed before removal: {path}")
                path.unlink()
                removed["files"] += 1
                removed["bytes"] += info.st_size
            for directory in batch.directories:
                checked_stat(root, directory)
                directory.rmdir()
                removed["directories"] += 1
        except (FileNotFoundError, PermissionError, ValueError) as exc:
            skip(batch.path, str(exc))
        except OSError as exc:
            errors.append({"path": batch.path.relative_to(root).as_posix(), "error": str(exc)})
    return {
        "mode": "deep" if deep else "routine", "apply": apply, "planned": planned,
        "removed": removed, "skipped": skipped, "errors": errors,
        "freeBefore": free_before, "freeAfter": shutil.disk_usage(root).free,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--deep", action="store_true", help="also consider isolated caches and test outputs older than one day")
    parser.add_argument("--apply", action="store_true", help="delete eligible files (default: preview)")
    parser.add_argument("--json", action="store_true", help="show paths and counts as JSON")
    args = parser.parse_args()
    try:
        result = clean_workspace(Path(__file__).absolute().parents[1], apply=args.apply, deep=args.deep)
    except (OSError, RuntimeError, ValueError, subprocess.SubprocessError) as exc:
        print(f"Cleanup could not run: {exc}", file=sys.stderr)
        return 1
    if args.json:
        print(json.dumps(result, indent=2))
    else:
        verb = "Removed" if args.apply else "Eligible"
        count = result["removed"]["files"] if args.apply else sum(job["files"] for job in result["planned"])
        size = result["removed"]["bytes"] if args.apply else sum(job["bytes"] for job in result["planned"])
        print(f"{verb}: {count} files ({size / (1024 ** 3):.2f} GiB).")
        print(f"Skipped batches: {len(result['skipped'])}. Errors: {len(result['errors'])}.")
        print(f"Free space: {result['freeAfter'] / (1024 ** 3):.2f} GiB.")
    return int(bool(result["errors"]))


if __name__ == "__main__":
    sys.exit(main())

"""Reclaim regenerable development output in this Windows checkout."""

import argparse
import ctypes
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


DAY = 24 * 60 * 60
RUST_DEPS = Path("target/debug/deps")
FINGERPRINTS = Path("target/debug/.fingerprint")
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
RUST_HASH = re.compile(r"-([0-9a-f]{16})$")
TEST_BINARY = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_-]*-([0-9a-f]{16})\.exe")
VITE_TEST = re.compile(
    r"vitest(?:\.[cm]?js|[\\/])|playwright[\\/](?:cli|lib)[\\/.]", re.IGNORECASE
)
COMPILERS = {"cargo.exe", "rustc.exe", "rustdoc.exe"}


@dataclass(frozen=True)
class Batch:
    kind: str
    path: Path
    files: dict[Path, os.stat_result]
    directories: tuple[Path, ...] = ()

    @property
    def latest(self):
        return max(info.st_mtime for info in self.files.values())

    def describe(self, root):
        return {
            "kind": self.kind,
            "path": self.path.relative_to(root).as_posix(),
            "files": len(self.files),
            "bytes": sum(info.st_size for info in self.files.values()),
        }


def git(root, *args, input_data=None, allowed=(0,)):
    result = subprocess.run(
        ["git", *args], cwd=root, input=input_data, capture_output=True,
        env={**os.environ, "GIT_OPTIONAL_LOCKS": "0"}, timeout=30,
    )
    if result.returncode not in allowed:
        raise RuntimeError(f"Git {args[0]} failed: {os.fsdecode(result.stderr).strip()}")
    return result.stdout


def is_link(info):
    return stat.S_ISLNK(info.st_mode) or bool(
        getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
    )


def verify_workspace(root):
    for directory in (*reversed(root.parents), root):
        info = directory.lstat()
        if is_link(info) or not stat.S_ISDIR(info.st_mode):
            raise ValueError(f"Workspace has a linked or non-directory ancestor: {directory}")
    git_root = Path(os.fsdecode(git(root, "rev-parse", "--show-toplevel")).strip())
    if git_root != root:
        raise ValueError("The cleanup root must be the Git checkout containing this script.")


def checked_stat(root, path):
    relative = path.relative_to(root)
    if not relative.parts or ".." in relative.parts:
        raise ValueError("Artifact is outside the cleanup scope")
    current = root
    for part in relative.parts:
        current /= part
        info = current.lstat()
        if is_link(info):
            raise ValueError(f"Linked path: {current}")
        if stat.S_ISDIR(info.st_mode) and os.path.lexists(current / ".git"):
            raise ValueError(f"Nested checkout: {current}")
    return info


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


def ignored_paths(root, batches):
    paths = {
        path.relative_to(root).as_posix()
        for batch in batches for path in (*batch.directories, *batch.files)
    }
    if not paths:
        return set()
    payload = b"".join(os.fsencode(path) + b"\0" for path in sorted(paths))
    output = git(root, "check-ignore", "-z", "--stdin", input_data=payload, allowed=(0, 1))
    # check-ignore intentionally excludes tracked members, including force-added files.
    return {os.fsdecode(path) for path in output.split(b"\0") if path}


def windows_processes():
    if os.name != "nt":
        raise ValueError("This cleanup command uses Windows process and file-sharing checks.")
    powershell = Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"
    command = (
        "$ErrorActionPreference = 'Stop'; "
        "[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false); "
        "ConvertTo-Json -Compress -InputObject @(Get-CimInstance Win32_Process | "
        "Select-Object Name,ExecutablePath,CommandLine)"
    )
    result = subprocess.run(
        [str(powershell), "-NoProfile", "-NonInteractive", "-Command", command],
        capture_output=True, timeout=20, encoding="utf-8",
        creationflags=subprocess.CREATE_NO_WINDOW,
    )
    if result.returncode:
        raise RuntimeError("Cannot verify running Windows processes.")
    processes = json.loads(result.stdout)
    if not isinstance(processes, list) or not processes:
        raise RuntimeError("Windows process inventory is empty or incomplete.")
    return processes


def process_record(process):
    name = (process.get("Name") or "").casefold()
    text = " ".join(process.get(key) or "" for key in ("ExecutablePath", "CommandLine"))
    return name, text.replace("\\", "/").casefold()


def in_use(root, batch, processes):
    relative = batch.path.relative_to(root)
    rust_test = batch.kind == "rust-test"
    chrome_cache = relative.is_relative_to(CHROME_PROFILE)
    if rust_test:
        names = tuple(path.name.casefold() for path in batch.files)
    elif chrome_cache:
        names = (CHROME_PROFILE.as_posix(),)
    else:
        names = (relative.as_posix().casefold(), batch.path.name.casefold())
    return any(
        (rust_test and name in COMPILERS)
        or (rust_test and name in names)
        or (not rust_test and name == "node.exe" and VITE_TEST.search(text))
        or (relative == Path("target/metro-cache") and name == "node.exe" and re.search(r"[/ ]metro[/ .]", text))
        or any(token in text for token in names)
        for name, text in processes
    )


def file_accepts_exclusive_read(path):
    if os.name != "nt":
        return True
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    create_file = kernel.CreateFileW
    create_file.argtypes = (
        ctypes.c_wchar_p, ctypes.c_ulong, ctypes.c_ulong, ctypes.c_void_p,
        ctypes.c_ulong, ctypes.c_ulong, ctypes.c_void_p,
    )
    create_file.restype = ctypes.c_void_p
    kernel.CloseHandle.argtypes = (ctypes.c_void_p,)
    # GENERIC_READ, no sharing, OPEN_EXISTING, FILE_FLAG_OPEN_REPARSE_POINT.
    handle = create_file(str(path), 0x80000000, 0, None, 3, 0x00200000, None)
    if handle == ctypes.c_void_p(-1).value:
        return False
    return bool(kernel.CloseHandle(handle))


def same_file(current, original):
    return (
        stat.S_ISREG(current.st_mode)
        and current.st_nlink == 1
        and current.st_mtime_ns == original.st_mtime_ns
        and current.st_size == original.st_size
        and current.st_ino == original.st_ino
        and current.st_dev == original.st_dev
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

    ignored = ignored_paths(root, candidates)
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

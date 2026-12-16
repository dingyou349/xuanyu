"""Reclaim verified Cargo debug output from inactive linked Windows worktrees."""

import argparse
import json
import math
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import time

if __name__ == "__main__":
    sys.dont_write_bytecode = True

from dev_artifact_safety import (
    COMPILERS, checked_stat, file_accepts_exclusive_read, git, ignored_paths,
    process_record, same_file, verify_unlinked_directory, verify_workspace,
    windows_processes,
)


DEBUG = Path("target/debug")
HOUR = 60 * 60
DEFAULT_HOURS = 24
CARGO_STEM = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_-]*-[0-9a-f]{16}")
RUSTC_CRATE = re.compile(r"[A-Za-z0-9_]+-[a-z0-9]{13}")
RUSTC_SESSION = re.compile(r"(s-[a-z0-9]+-[a-z0-9]+)-[a-z0-9]{25}")
RUSTC_OBJECT = re.compile(r"[a-z0-9]{25}\.(?:o|obj|bc)")
RUSTC_INDEX = {"dep-graph.bin", "query-cache.bin", "work-products.bin"}
SCAN_ERRORS = (OSError, RuntimeError, subprocess.SubprocessError)


def worktree_records(root):
    # -z preserves paths with spaces and non-ASCII characters without Git quoting.
    for record in git(root, "worktree", "list", "--porcelain", "-z").split(b"\0\0"):
        if record:
            fields = {}
            for field in record.split(b"\0"):
                key, _, value = os.fsdecode(field).partition(" ")
                fields[key] = value
            yield fields


def check_time(info, path, cutoff):
    if info.st_mtime > cutoff:
        raise ValueError(f"Recent checkout or build activity: {path}")


def check_checkout(root, common, cutoff):
    verify_workspace(root)
    marker = root / ".git"
    if not stat.S_ISREG(checked_stat(root, marker).st_mode):
        raise ValueError("Git worktree marker is not a regular file")
    git_dir, common_dir = map(Path, os.fsdecode(git(
        root, "rev-parse", "--path-format=absolute", "--git-dir", "--git-common-dir"
    )).splitlines())
    if common_dir != common or git_dir.parent != common / "worktrees":
        raise ValueError("Git worktree metadata is outside this repository")
    verify_unlinked_directory(git_dir)
    if any(os.path.lexists(git_dir / name) for name in ("locked", "index.lock")):
        raise ValueError("Git worktree or index is locked")
    check_time(root.lstat(), root, cutoff)
    check_time(checked_stat(root, marker), marker, cutoff)
    for path in (git_dir / "HEAD", git_dir / "index", git_dir / "logs/HEAD"):
        if os.path.lexists(path):
            check_time(checked_stat(git_dir, path), path, cutoff)
    for entry in git(root, "ls-files", "-z", "--modified", "--others", "--exclude-standard").split(b"\0"):
        if entry:
            path = root / os.fsdecode(entry)
            if os.path.lexists(path):
                check_time(checked_stat(root, path), path, cutoff)


def old_entries(root, directory, cutoff):
    info = checked_stat(root, directory)
    if not stat.S_ISDIR(info.st_mode):
        raise ValueError(f"Expected an output directory: {directory}")
    check_time(info, directory, cutoff)
    for path in sorted(directory.iterdir()):
        # Inspect direct members for activity without following unrecognized directories.
        check_time(path.lstat(), path, cutoff)
        yield path


def dep_info_outputs(root, entries):
    for path in entries:
        if path.suffix != ".d" or not CARGO_STEM.fullmatch(path.stem):
            continue
        info = checked_stat(root, path)
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
            continue
        # Rustc declares exact output paths in its Makefile-compatible dep-info.
        declared = {
            os.path.normcase(line.partition(": ")[0].replace("\\ ", " ").replace("\\#", "#"))
            for line in path.read_text(encoding="utf-8").splitlines()
            if ": " in line
        }
        names = (
            f"{path.stem}.exe", f"{path.stem}.dll", f"lib{path.stem}.rlib",
            f"lib{path.stem}.rmeta",
        )
        for name in names:
            output = path.with_name(name)
            if os.path.normcase(str(output)) not in declared:
                continue
            yield output
            if output.suffix in {".exe", ".dll"}:
                yield output.with_suffix(".pdb")
            if output.suffix == ".dll":
                yield output.with_suffix(".dll.lib")
                yield output.with_suffix(".dll.exp")


def incremental_batches(root, crates, cutoff):
    for crate in crates:
        if not RUSTC_CRATE.fullmatch(crate.name):
            continue
        for session in old_entries(root, crate, cutoff):
            match = RUSTC_SESSION.fullmatch(session.name)
            if not match:
                continue
            lock = crate / (match[1] + ".lock")
            if not os.path.lexists(lock) or not stat.S_ISREG(checked_stat(root, lock).st_mode):
                continue
            paths = list(old_entries(root, session, cutoff))
            # Skip a whole session if any member is unfamiliar. The lock is left in place.
            if paths and all(path.name in RUSTC_INDEX or RUSTC_OBJECT.fullmatch(path.name) for path in paths):
                yield session, paths


def build_batches(root, cutoff, skipped):
    debug = root / DEBUG
    entries = set(old_entries(root, debug, cutoff))
    outputs = set()
    for folder in ("deps", "examples", "build"):
        directory = debug / folder
        if directory not in entries:
            continue
        members = old_entries(root, directory, cutoff)
        if folder == "build":
            for build in members:
                if CARGO_STEM.fullmatch(build.name):
                    digest = build.name.rsplit("-", 1)[1]
                    outputs.update(dep_info_outputs(root, (
                        path for path in old_entries(root, build, cutoff)
                        if path.name.startswith("build_script_") and path.name.endswith(f"-{digest}.d")
                    )))
        else:
            outputs.update(dep_info_outputs(root, members))

    candidates = [(path, [path]) for path in sorted(outputs) if os.path.lexists(path)]
    if debug / "incremental" in entries:
        candidates.extend(incremental_batches(root, old_entries(root, debug / "incremental", cutoff), cutoff))

    batches = []
    for path, members in candidates:
        files = {member: checked_stat(root, member) for member in members}
        for member, info in files.items():
            check_time(info, member, cutoff)
        if not all(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 for info in files.values()):
            skipped.append({"path": str(path), "reason": "Non-regular or hard-linked output"})
        else:
            batches.append((path, files))
    return batches


def process_in_worktree(root, processes):
    prefix = os.path.normcase(str(root)).replace("\\", "/").casefold()
    path_pattern = re.compile(re.escape(prefix) + r"""(?=$|[/\s"'])""")
    for process in processes:
        name, command = process_record(process)
        if name in COMPILERS or path_pattern.search(command):
            return name or "unnamed process"
    return None


def ignored_batches(root, batches, skipped):
    # Reuse the single-checkout cleanup's index-aware Git ignore check.
    ignored = ignored_paths(root, (member for _, files in batches for member in files))
    for path, files in batches:
        if all(member.relative_to(root).as_posix() in ignored for member in files):
            yield path, files
        else:
            skipped.append({"path": str(path), "reason": "Git tracks an output or it is not ignored"})


def recheck_build_directories(root, batches, cutoff):
    debug = root / DEBUG
    directories = {
        parent
        for _, files in batches
        for member in files
        for parent in member.parents
        if parent.is_relative_to(debug)
    }
    for directory in sorted(directories):
        check_time(checked_stat(root, directory), directory, cutoff)


def remove_batch(root, path, files, result):
    def unchanged(member, original):
        return same_file(checked_stat(root, member), original)

    try:
        if not all(unchanged(member, info) and file_accepts_exclusive_read(member)
                   for member, info in files.items()):
            raise ValueError("An output changed or could not be opened exclusively")
    except (FileNotFoundError, ValueError) as exc:
        result["skipped"].append({"path": str(path), "reason": str(exc)})
        return
    except OSError as exc:
        result["errors"].append({"path": str(path), "error": str(exc)})
        return

    # Invalidate an incremental session before deleting the objects it references.
    for member in sorted(files, key=lambda member: (member.name != "dep-graph.bin", member)):
        try:
            if not unchanged(member, files[member]):
                raise ValueError("Output changed before removal")
            member.unlink()
        except (FileNotFoundError, ValueError) as exc:
            result["skipped"].append({"path": str(member), "reason": str(exc)})
            return
        except OSError as exc:
            result["errors"].append({"path": str(member), "error": str(exc)})
            return
        result["removed"]["paths"].append(str(member))
        result["removed"]["files"] += 1
        result["removed"]["bytes"] += files[member].st_size


def clean_worktrees(root, *, apply=False, older_than_hours=DEFAULT_HOURS, now=None):
    if not math.isfinite(older_than_hours) or older_than_hours < 0:
        raise ValueError("--older-than-hours must be a finite non-negative number")
    root = Path(os.path.abspath(root))
    if os.name == "nt" and root.drive.casefold() != "c:":
        raise ValueError("Run this command from the project's C: drive main checkout")
    if any(key in os.environ for key in (
        "GIT_DIR", "GIT_COMMON_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE",
        "GIT_IMPLICIT_WORK_TREE", "GIT_CONFIG_PARAMETERS", "GIT_CONFIG_COUNT",
    )):
        raise ValueError("Run without Git repository, index or command-line configuration overrides")
    verify_workspace(root)
    records = iter(worktree_records(root))
    main = next(records, {})
    if Path(main.get("worktree", "")) != root or "bare" in main:
        raise ValueError("Run this command from the repository's main checkout")
    common = root / ".git"
    verify_unlinked_directory(common)

    cutoff = (time.time() if now is None else now) - older_than_hours * HOUR
    result = {
        "apply": apply, "olderThanHours": older_than_hours,
        "planned": [], "removed": {"files": 0, "bytes": 0, "paths": []},
        "skipped": [{"path": str(root), "reason": "Main worktree"}], "errors": [],
        "freeBefore": shutil.disk_usage(root).free,
    }
    processes = None
    for record in records:
        worktree = Path(record.get("worktree", ""))
        try:
            if (not worktree.is_absolute() or worktree.drive != root.drive
                    or worktree.is_relative_to(root) or root.is_relative_to(worktree)):
                raise ValueError("Worktree is outside the cleanup scope")
            if "locked" in record or "prunable" in record:
                raise ValueError("Git worktree is locked or prunable")
            if not os.path.lexists(worktree / DEBUG):
                raise ValueError("No target/debug directory")
            verify_unlinked_directory(worktree)
            checked_stat(worktree, worktree / DEBUG)
            check_checkout(worktree, common, cutoff)
            if processes is None:
                processes = windows_processes()
            if (active := process_in_worktree(worktree, processes)):
                raise ValueError(f"A related process is running: {active}")

            batches = list(ignored_batches(
                worktree, build_batches(worktree, cutoff, result["skipped"]), result["skipped"]
            ))
            if not batches:
                raise ValueError("No eligible Cargo debug output")
            result["planned"].extend({
                "worktree": str(worktree), "path": str(path), "files": len(files),
                "bytes": sum(info.st_size for info in files.values()),
            } for path, files in batches)
            if apply:
                check_checkout(worktree, common, cutoff)
                if (active := process_in_worktree(worktree, windows_processes())):
                    raise ValueError(f"A related process started before removal: {active}")
                recheck_build_directories(worktree, batches, cutoff)
                for path, files in ignored_batches(worktree, batches, result["skipped"]):
                    remove_batch(worktree, path, files, result)
        except ValueError as exc:
            result["skipped"].append({"path": str(worktree), "reason": str(exc)})
        except SCAN_ERRORS as exc:
            result["errors"].append({"path": str(worktree), "error": str(exc)})
    result["freeAfter"] = shutil.disk_usage(root).free
    return result


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="delete eligible files (default: preview)")
    parser.add_argument("--json", action="store_true", help="report paths, counts and reasons as JSON")
    parser.add_argument("--older-than-hours", type=float, default=DEFAULT_HOURS,
                        help="minimum age of checkout activity and build output (default: 24)")
    args = parser.parse_args(argv)
    root = Path(__file__).absolute().parents[1]
    try:
        result = clean_worktrees(root, apply=args.apply, older_than_hours=args.older_than_hours)
    except (*SCAN_ERRORS, ValueError) as exc:
        result = {"errors": [{"path": str(root), "error": str(exc)}]}
    if args.json:
        print(json.dumps(result, indent=2))
    else:
        for item in result.get("planned", []):
            print(f"Eligible: {item['path']} ({item['files']} files, {item['bytes']} bytes)")
        if removed := result.get("removed"):
            print(f"Removed: {removed['files']} files ({removed['bytes']} bytes)")
            for path in removed["paths"]:
                print(f"  {path}")
        for item in result.get("skipped", []):
            print(f"Skipped: {item['path']} ({item['reason']})")
        for item in result["errors"]:
            print(f"Error: {item['path']} ({item['error']})", file=sys.stderr)
    return int(bool(result["errors"]))


if __name__ == "__main__":
    sys.exit(main())

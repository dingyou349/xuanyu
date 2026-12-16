"""Compare installed reference Python sources, data and bytecode with a Git revision."""

import argparse
import hashlib
import importlib.util
import io
import json
import marshal
from pathlib import Path
import stat
import subprocess
import sys
from types import CodeType


TREES = ("astropy", "flatlib-ctrad2", "vendor")
TEXT_SUFFIXES = {".csv", ".json", ".md", ".py", ".toml", ".txt", ".xml", ".yaml", ".yml"}


def sha256(contents):
    return hashlib.sha256(contents).hexdigest()


def tracked_blobs(source, revision):
    def git(*args):
        return subprocess.check_output(["git", "--no-replace-objects", "-C", str(source), *args], timeout=30)

    commit = git("rev-parse", "--verify", "--end-of-options", revision + "^{commit}").decode().strip()
    prefix = git("rev-parse", "--show-prefix").decode("utf8").rstrip("\r\n")
    algorithm = git("rev-parse", "--show-object-format").decode().strip()
    listing = git("ls-tree", "-r", "-z", "--full-tree", commit, "--", *(prefix + tree for tree in TREES))
    files = {}
    for entry in listing.split(b"\0"):
        if not entry:
            continue
        attributes, name = entry.split(b"\t", 1)
        mode, kind, blob = attributes.decode().split()
        name = name.decode("utf8").removeprefix(prefix)
        if kind != "blob" or mode not in ("100644", "100755"):
            raise ValueError(f"Non-regular path in the reference release: {name}")
        files[name] = blob
    if any(not any(file.startswith(tree + "/") for file in files) for tree in TREES):
        raise ValueError("Use the source directory that contains the three reference Python trees")
    return commit, algorithm, files


def package_files(project, issues):
    def walk(path):
        relative = path.relative_to(project).as_posix()
        try:
            info = path.lstat()
        except FileNotFoundError:
            return
        linked = getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
        if linked or stat.S_ISLNK(info.st_mode):
            issues.append({"path": relative, "reason": "linked"})
        elif stat.S_ISDIR(info.st_mode):
            for entry in sorted(path.iterdir()):
                yield from walk(entry)
        elif stat.S_ISREG(info.st_mode):
            yield relative, path
        else:
            issues.append({"path": relative, "reason": "not a regular file"})

    for tree in TREES:
        yield from walk(project / tree)


def comparable_code(code):
    # CPython rewrites the build-time filename when using a source cache.
    constants = tuple(comparable_code(value) if isinstance(value, CodeType) else value
                      for value in code.co_consts)
    return code.replace(co_filename="<source>", co_consts=constants)


def cache_issue(contents, cache, project, matched_source):
    try:
        source = Path(importlib.util.source_from_cache(str(cache)))
        if source.relative_to(project).as_posix() not in matched_source:
            return "bytecode has no matching tracked source"
        tag = cache.name.split(".")[-2]
        opt = tag.removeprefix("opt-") if tag.startswith("opt-") else ""
        if opt not in ("", "1", "2") or Path(importlib.util.cache_from_source(
                str(source), optimization=opt)) != cache:
            return "unrecognised bytecode cache path"
        flags = int.from_bytes(contents[4:8], "little")
        if len(contents) < 16 or contents[:4] != importlib.util.MAGIC_NUMBER or flags not in (0, 1, 3):
            return "unrecognised bytecode header for this interpreter"
        stream = io.BytesIO(contents[16:])
        compiled = marshal.load(stream)
        if not isinstance(compiled, CodeType) or stream.read(1):
            return "invalid bytecode payload"
        source_bytes = source.read_bytes()
        if sha256(source_bytes) != matched_source[source.relative_to(project).as_posix()]:
            return "source changed during the audit"
        expected = compile(source_bytes, str(source), "exec", dont_inherit=True, optimize=int(opt or 0))
        if comparable_code(compiled) != comparable_code(expected):
            return "bytecode differs from source"
    except (EOFError, OSError, SyntaxError, TypeError, ValueError):
        return "unreadable source or bytecode cache"
    return None


def audit_package(source, revision, project):
    project = project.resolve(strict=True)
    commit, algorithm, pinned = tracked_blobs(source, revision)
    issues = []
    installed = dict(package_files(project, issues))
    exact, bytecode, metadata = 0, 0, 0
    line_endings, digests, matched_source = [], {}, {}

    def git_blob(contents):
        digest = hashlib.new(algorithm, f"blob {len(contents)}\0".encode())
        digest.update(contents)
        return digest.hexdigest()

    for name, expected in sorted(pinned.items()):
        if name not in installed:
            issues.append({"path": name, "reason": "missing"})
            continue
        path = installed[name]
        raw = path.read_bytes()
        digests[name] = sha256(raw)
        observed = git_blob(raw)
        if observed == expected:
            exact += 1
        elif path.suffix.lower() in TEXT_SUFFIXES and b"\r\n" in raw and git_blob(
                raw.replace(b"\r\n", b"\n")) == expected:
            line_endings.append({"path": name, "gitBlob": expected, "packageBlob": observed})
        else:
            issues.append({"path": name, "reason": "changed"})
            continue
        matched_source[name] = digests[name]

    for name in sorted(installed.keys() - pinned.keys()):
        path = installed[name]
        if path.suffix == ".pyc":
            raw = path.read_bytes()
            digests[name] = sha256(raw)
            issue = cache_issue(raw, path, project, matched_source)
            if issue:
                issues.append({"path": name, "reason": issue})
            else:
                bytecode += 1
        elif path.name == ".gitignore":
            digests[name] = sha256(path.read_bytes())
            metadata += 1
        else:
            issues.append({"path": name, "reason": "unexpected"})

    executable = Path(sys.executable).resolve(strict=True)
    return {
        "schemaVersion": 1, "revision": commit, "project": str(project),
        "trees": list(TREES), "matching": not issues,
        "files": {"exact": exact, "lineEndingOnly": len(line_endings)},
        "lineEndings": line_endings, "bytecode": bytecode, "gitIgnoreFiles": metadata,
        "packageSha256": sha256(json.dumps(digests, sort_keys=True, separators=(",", ":")).encode()),
        "python": {"executable": str(executable), "sha256": sha256(executable.read_bytes()),
                   "version": ".".join(map(str, sys.version_info[:3]))},
        "issues": issues,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference-root", type=Path, required=True)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--runtime-project", type=Path, required=True)
    args = parser.parse_args()
    report = audit_package(args.reference_root, args.revision, args.runtime_project)
    print(json.dumps(report, indent=2))
    return int(not report["matching"])


if __name__ == "__main__":
    sys.exit(main())

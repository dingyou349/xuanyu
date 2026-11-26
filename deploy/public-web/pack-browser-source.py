"""Package the Git revision used for the public website and browser build.

The WASM dep-info supplies bundled tables that are compiled from outside src/.
Read Git blobs so a release cannot pick up editor changes or local user data.
"""

import argparse
from contextlib import nullcontext
import gzip
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import subprocess
import tarfile


ROOT = Path(__file__).resolve().parents[2]
ROOT_FILES = {
    ".cargo/config.toml", ".gitattributes", ".nvmrc", "Cargo.lock", "Cargo.toml", "LICENSE",
    "OPEN_SOURCE_NOTICES.md", "README.md", "package.json", "pnpm-lock.yaml",
    "pnpm-workspace.yaml", "site/index.html", "site/package.json", "site/tsconfig.json",
    "site/vite.config.ts", "scripts/audit/gen-tokens.mjs", "backend/cloud-node/package.json",
    "backend/gateway/gateway.mjs", "backend/skill-bridge/client-pin.json",
}
SITE_SOURCE_TYPES = {
    "src": {".ts", ".tsx", ".css", ".json", ".svg"},
    "scripts": {".mjs"},
    "public": {".js", ".png", ".jpg", ".jpeg", ".webp", ".avif", ".svg", ".woff", ".woff2"},
}
REQUIRED_BUILD_FILES = {
    "LICENSE", "OPEN_SOURCE_NOTICES.md", "Cargo.lock", "Cargo.toml", "pnpm-lock.yaml",
    "pnpm-workspace.yaml", "rust/horosa-core-abi/Cargo.toml", "rust/horosa-core-abi/src/browser.rs",
    "rust/horosa-service/data/modules.json", "scripts/abi/build-wasm.mjs", "scripts/audit/gen-tokens.mjs",
    "shared/design/tokens.ts", "site/index.html", "site/package.json", "site/vite.config.ts",
    "site/scripts/prerender.mjs", "site/src/routes.ts", "site/public/theme-init.js",
    "web/.env.production", "web/index.html", "web/vite.config.ts", "web/public/astrodata/index.html",
}
REPLAY_INPUTS = {
    "rust/horosa-service/data/modules.json",
    "rust/horosa-contract/test-data/technique-http-python-scans-final.json.gz",
    "rust/horosa-contract/test-data/technique-http-python-scans-historical-types.json.gz",
}
WASM_DEP_INFO = ROOT / "target/wasm32-unknown-unknown/abi/libhorosa_core_abi.d"


def git(*args: str) -> bytes:
    return subprocess.check_output(["git", *args], cwd=ROOT)


def dep_info_inputs(first_line: str, root: Path) -> set[str]:
    local_dependencies = set()
    for item in re.split(r"(?<!\\)\s+", first_line.partition(": ")[2].strip()):
        dependency = Path(os.path.abspath(root / item.replace(r"\ ", " ").replace(r"\#", "#")))
        if dependency.is_relative_to(root):
            path = dependency.relative_to(root).as_posix()
            if path.startswith(("rust/", "shared/", "web/src-tauri/", "pc-contract/")):
                local_dependencies.add(path)
    return local_dependencies


def bundled_rust_inputs() -> set[str]:
    if not WASM_DEP_INFO.is_file():
        raise SystemExit("Build the current browser WASM before packaging its source.")
    with WASM_DEP_INFO.open(encoding="utf-8") as dep_info:
        local_dependencies = dep_info_inputs(dep_info.readline(), ROOT)
    if "rust/horosa-core-abi/src/browser.rs" not in local_dependencies:
        raise SystemExit("Build the current browser WASM before packaging its source.")
    return local_dependencies


def release_file(name: str, rust_inputs: set[str], ephemeris: set[str]) -> bool:
    if name in ROOT_FILES or name in REPLAY_INPUTS or name in rust_inputs or name in ephemeris:
        return True
    if name.startswith(("deploy/public-web/", "docs/legal/", "patches/", "pc-contract/", "shared/", "scripts/abi/")):
        return True
    parts = name.split("/")
    if parts[0] == "site" and len(parts) > 2:
        return (not any(part.startswith(".") for part in parts[2:])
                and PurePosixPath(name).suffix in SITE_SOURCE_TYPES.get(parts[1], ()))
    if name.startswith("rust/") and len(parts) > 2:
        return parts[2] in ("Cargo.toml", "build.rs", "src", "native", "vendor")
    if name.startswith("web/src-tauri/"):
        return name in {"web/src-tauri/Cargo.toml", "web/src-tauri/build.rs", "web/src-tauri/src/lib.rs"}
    if name.startswith("web/public/"):
        return not PurePosixPath(name).name.startswith("astrodata-aa.sqlite")
    return name.startswith(("web/src/", "web/scripts/")) or (
        len(parts) == 2 and parts[0] == "web" and (
            parts[1] in ("index.html", "package.json", "vite.config.ts", ".env.production")
            or parts[1].startswith(("tsconfig", "vitest."))
        )
    )


def release_blobs(entries: list[bytes], rust_inputs: set[str], ephemeris: set[str]) -> list[tuple[bytes, bytes, str]]:
    selected = []
    for entry in filter(None, entries):
        metadata, name_bytes = entry.split(b"\t", 1)
        mode, kind, blob = metadata.split()
        name = name_bytes.decode("utf-8")
        if kind != b"blob" or not release_file(name, rust_inputs, ephemeris):
            continue
        if mode not in (b"100644", b"100755"):
            raise RuntimeError(f"Unexpected file mode for {name}")
        selected.append((mode, blob, name))
    names = {name for _, _, name in selected}
    # Cargo also lists directories watched by build scripts. A directory is
    # provided by the tracked files contained in the corresponding source.
    directories = {parent.as_posix() for name in names for parent in PurePosixPath(name).parents}
    missing = ((REQUIRED_BUILD_FILES | ephemeris) - names) | (rust_inputs - names - directories)
    if missing:
        raise RuntimeError("Source archive is missing committed build inputs: " + ", ".join(sorted(missing)))
    return selected


def select_source_blobs(revision: str, *, compiled: bool = True) -> list[tuple[bytes, bytes, str]]:
    rust_inputs = bundled_rust_inputs() if compiled else set()
    manifest = subprocess.check_output([
        "node", "--input-type=module", "-e",
        "import {EPHEMERIS_FILES, extendedEphemerisNames} from './scripts/abi/ephemeris-files.mjs'; "
        "console.log(JSON.stringify([...EPHEMERIS_FILES, ...extendedEphemerisNames({env: {}})]));",
    ], cwd=ROOT)
    ephemeris = {f"web/src-tauri/resources/ephe/{name}" for name in json.loads(manifest)}
    entries = git("ls-tree", "-r", "-z", revision).split(b"\0")
    return release_blobs(entries, rust_inputs, ephemeris)


def open_git_blobs():
    return subprocess.Popen(["git", "cat-file", "--batch"], cwd=ROOT, stdin=subprocess.PIPE, stdout=subprocess.PIPE)


def read_git_blob(blobs, blob: bytes, name: str) -> bytes:
    blobs.stdin.write(blob + b"\n")
    blobs.stdin.flush()
    fields = blobs.stdout.readline().split()
    if len(fields) != 3 or fields[:2] != [blob, b"blob"]:
        raise RuntimeError(f"Unexpected Git blob for {name}")
    length = int(fields[2])
    content = blobs.stdout.read(length)
    if len(content) != length or blobs.stdout.read(1) != b"\n":
        raise RuntimeError(f"Incomplete Git blob for {name}")
    return content


def verify_archive(
    source,
    size: int,
    sha256: str,
    selected: list[tuple[bytes, bytes, str]] | None = None,
) -> int:
    digest = hashlib.sha256()
    length = 0
    for chunk in iter(lambda: source.read(256 * 1024), b""):
        length += len(chunk)
        if length > size:
            raise ValueError("对应源码包文件长度超过清单")
        digest.update(chunk)
    if length != size or digest.hexdigest() != sha256:
        raise ValueError("对应源码包文件与清单不一致")

    source.seek(0)
    names = set()
    expected = None if selected is None else {name: (mode, blob) for mode, blob, name in selected}
    git_blobs = nullcontext() if expected is None else open_git_blobs()
    try:
        with gzip.GzipFile(fileobj=source) as contents, git_blobs as blobs:
            with tarfile.open(fileobj=contents, mode="r:") as archive:
                for member in archive:
                    name = member.name
                    if (not member.isfile() or name in names or ":" in name or "\\" in name
                            or any(part in ("", ".", "..") for part in name.split("/"))
                            or any(ord(character) < 32 or ord(character) == 127 for character in name)):
                        raise ValueError("对应源码包文件路径、类型或数量无效")
                    names.add(name)
                    if expected is not None:
                        if name not in expected:
                            raise ValueError("对应源码包包含发布提交未选入的文件 " + name)
                        mode, blob = expected[name]
                        git_content = read_git_blob(blobs, blob, name)
                        with archive.extractfile(member) as member_file:
                            if (member.mode != int(mode[-3:], 8) or member.size != len(git_content)
                                    or member_file.read() != git_content):
                                raise ValueError("对应源码包文件与发布提交不一致 " + name)
            # The tar reader consumed its first zero header. Only padding may follow.
            tail = 0
            for block in iter(lambda: contents.read(256 * 1024), b""):
                tail += len(block)
                if block.strip(b"\0"):
                    raise ValueError("对应源码包归档结束后含有额外内容")
            if tail < tarfile.BLOCKSIZE or tail % tarfile.BLOCKSIZE:
                raise ValueError("对应源码包归档结束不完整")
        if blobs is not None and blobs.returncode:
            raise RuntimeError("Git did not finish verifying the release source")
    except (OSError, EOFError, tarfile.TarError, UnicodeError):
        raise ValueError("对应源码包结构无效，需要完整的 gzip tar 归档") from None
    missing = (REQUIRED_BUILD_FILES if expected is None else expected.keys()) - names
    if missing:
        raise ValueError("对应源码包缺少构建文件 " + ", ".join(sorted(missing)))
    return len(names)


def verify_worktree(selected: list[tuple[bytes, bytes, str]], root: Path = ROOT) -> int:
    with open_git_blobs() as blobs:
        for _, blob, name in selected:
            expected = read_git_blob(blobs, blob, name)
            path = root / PurePosixPath(name)
            if path.resolve() != path or not path.is_file() or path.read_bytes() != expected:
                raise ValueError("工作区文件与发布提交不一致 " + name)
    if blobs.returncode:
        raise RuntimeError("Git did not finish verifying the worktree")
    return len(selected)


def archive_source(revision: str, output: Path, stage: Path | None) -> tuple[int, int]:
    selected = select_source_blobs(revision)
    size = 0
    output.parent.mkdir(parents=True, exist_ok=True)
    if stage is not None:
        stage.mkdir(parents=True, exist_ok=False)
    with open_git_blobs() as blobs, \
            gzip.GzipFile(filename=output, mode="wb", compresslevel=4, mtime=0) as compressed, \
            tarfile.open(fileobj=compressed, mode="w|") as archive:
        for mode, blob, name in selected:
            content = read_git_blob(blobs, blob, name)
            length = len(content)
            info = tarfile.TarInfo(name)
            info.mode = int(mode[-3:], 8)
            info.size = length
            archive.addfile(info, io.BytesIO(content))
            if stage is not None:
                path = stage.joinpath(*PurePosixPath(name).parts)
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(content)
            size += length
        blobs.stdin.close()
        if blobs.wait() != 0:
            raise RuntimeError("Git did not finish reading the release source")
    return len(selected), size


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("revision", nargs="?", help="Git commit or tree used for the public build")
    parser.add_argument("output", nargs="?", type=Path)
    parser.add_argument("--stage", type=Path, help="New directory for reproducing the release from the packaged source")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check-inputs", action="store_true", help="Check the Git source selection without writing an archive")
    mode.add_argument("--verify-worktree", action="store_true", help="Compare selected worktree bytes to Git blobs")
    mode.add_argument("--verify-archive", type=Path, help="Verify a completed archive against its size and SHA-256")
    parser.add_argument("--before-wasm", action="store_true", help="Check committed inputs without inspecting WASM dep-info")
    parser.add_argument("--sha256")
    parser.add_argument("--size", type=int)
    parser.add_argument("--git-revision", help="Compare every verified archive member to the selected Git blob")
    options = parser.parse_args()
    if options.before_wasm and not options.verify_worktree:
        parser.error("--before-wasm requires --verify-worktree")
    try:
        if options.verify_archive:
            if (options.revision or options.output or options.stage or not options.size or options.size < 1
                    or not re.fullmatch(r"[a-f0-9]{64}", options.sha256 or "")
                    or (options.git_revision is not None and not re.fullmatch(r"[a-f0-9]{40}", options.git_revision))):
                parser.error("--verify-archive requires --sha256 and --size, without packing arguments")
            expected = select_source_blobs(options.git_revision) if options.git_revision else None
            with options.verify_archive.open("rb") as source:
                count = verify_archive(source, options.size, options.sha256, expected)
            print(json.dumps({"files": count}))
        elif options.check_inputs:
            if not options.revision or options.output or options.stage or options.sha256 or options.size is not None or options.git_revision:
                parser.error("--check-inputs requires only the Git revision")
            print(json.dumps({"revision": options.revision, "files": len(select_source_blobs(options.revision))}))
        elif options.verify_worktree:
            if not options.revision or options.output or options.stage or options.sha256 or options.size is not None or options.git_revision:
                parser.error("--verify-worktree requires only the Git revision")
            selected = select_source_blobs(options.revision, compiled=not options.before_wasm)
            print(json.dumps({"revision": options.revision, "files": verify_worktree(selected)}))
        else:
            if not options.revision or options.output is None or options.sha256 or options.size is not None or options.git_revision:
                parser.error("packing requires a Git revision and output path")
            count, size = archive_source(options.revision, options.output, options.stage)
            print(f"Packaged {count} source files ({size:,} bytes) from {options.revision}")
    except (OSError, RuntimeError, ValueError) as error:
        raise SystemExit(str(error)) from None

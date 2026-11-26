"""Build the small Linux deployment artifact from the already-built workspace.

Only the Node runtime, production dependencies and required contracts are
included. Windows pnpm symlinks are normalized and checked before archiving.
"""
from __future__ import annotations

import hashlib
import json
import os
import posixpath
import re
import sys
import tarfile
from collections.abc import Iterator
from pathlib import Path, PurePosixPath
from typing import BinaryIO

ROOT = Path(__file__).resolve().parents[2]
NODE_MODULES = ROOT / ".runtime" / "horosa-cloud-delivery" / "node_modules"
OUTPUT = ROOT / ".runtime" / "horosa-cloud-release.tar"
CLOUD_PATH = "repo/backend/cloud-node"
MIGRATION_FILES = (
    "1700000000000_baseline.sql",
    "1700000000010_ai_jobs.sql",
    "console/001_console.sql",
    "quality/001_quality.sql",
    "quality/002_commands.sql",
    "ai/202611100001_chat_quota.sql",
    "ai/202611100002_auth_throttle.sql",
    "ai/202611110001_trial.sql",
    "console/002_product_version.sql",
    "console/003_model_policy.sql",
    "console/004_ai_providers.sql",
    "console/005_ai_commerce.sql",
    "console/006_ai_gateway.sql",
    "console/007_ai_requests.sql",
    "console/008_ai_capability_authority.sql",
    "console/009_console_email_mfa.sql",
    "console/010_console_password_recovery.sql",
    "archives/001_cloud_archives.sql",
    "auth/001_oauth.sql",
    "auth/002_email_verification.sql",
    "auth/003_google_oauth.sql",
    "auth/004_account_avatars.sql",
    "auth/005_discord_oauth.sql",
    "auth/006_qq_oauth.sql",
    "auth/007_linuxdo_oauth.sql",
    "auth/008_account_merge.sql",
)


RUNTIME_FILES = (
    ("backend/cloud-node/package.json", CLOUD_PATH + "/package.json"),
    ("deploy/cloud-account/node-entry.mjs", CLOUD_PATH + "/node-entry.mjs"),
    ("deploy/cloud-account/console-entry.mjs", CLOUD_PATH + "/console-entry.mjs"),
    ("deploy/cloud-account/secret-files.mjs", CLOUD_PATH + "/secret-files.mjs"),
    *(("deploy/cloud-account/" + name, "repo/deploy/cloud-account/" + name) for name in (
        "compose.yaml", "compose.admin.yaml", "compose.admin-email-resend.yaml", "compose.oauth.yaml", "compose.oauth-google.yaml",
        "compose.oauth-discord.yaml", "compose.oauth-qq.yaml", "compose.oauth-linuxdo.yaml",
        "enter-github-oauth.py", "compose.email.yaml", "compose.email-resend.yaml", "enter-email-sending.py",
        "compose.trial.yaml", "enter-trial-secret.py", "check-trial-secret.mjs", "TRIAL-OPERATIONS.md",
        "enter-axonhub-key.py", "enter-cloudflare-token.py",
        "public-gateway.conf", "gateway-health.py", "internal-nginx.conf",
        "backup.py", "BACKUP.md", "horosa-cloud-backup.service", "horosa-cloud-backup.timer",
    )),
    ("pnpm-workspace.yaml", "repo/pnpm-workspace.yaml"),
    ("shared/api/cloud-archive.mjs", "repo/shared/api/cloud-archive.mjs"),
    ("shared/api/public-cloud-v2.mjs", "repo/shared/api/public-cloud-v2.mjs"),
    ("docs/contract/openapi.v1.json", "repo/docs/contract/openapi.v1.json"),
    ("pc-contract/operations.v1.json", "repo/pc-contract/operations.v1.json"),
    ("scripts/initialize-ai-postgres.sql", "repo/scripts/initialize-ai-postgres.sql"),
    *((f"backend/cloud-node/migrations/{name}", f"{CLOUD_PATH}/migrations/{name}") for name in MIGRATION_FILES),
)
ReleaseEntry = tuple[tarfile.TarInfo, Path | None]


def file_entry(source: Path, target: str) -> ReleaseEntry:
    if not source.is_file() or source.is_symlink():
        raise RuntimeError(f"Not a regular release file: {source}")
    info = tarfile.TarInfo(target)
    info.mode = 0o644
    info.size = source.stat().st_size
    return info, source


def directory_entry(target: str) -> ReleaseEntry:
    info = tarfile.TarInfo(target)
    info.type = tarfile.DIRTYPE
    info.mode = 0o755
    return info, None


def tree_entries(source: Path, target: str, allow_links: bool) -> Iterator[ReleaseEntry]:
    if not source.is_dir() or source.is_symlink():
        raise RuntimeError(f"Unexpected release directory: {source}")
    yield directory_entry(target)
    for item in sorted(source.iterdir(), key=lambda value: value.name):
        if item.name == ".bin":
            continue
        dest = f"{target}/{item.name}"
        if item.is_symlink():
            if not allow_links:
                raise RuntimeError(f"Unexpected release symlink: {item}")
            # pnpm creates a workspace self-link outside the deployment.
            if dest.endswith("/node_modules/.pnpm/node_modules/@horosa/cloud-node"):
                continue
            link = os.readlink(item).replace("\\", "/")
            resolved = item.resolve(strict=True)
            if not resolved.is_relative_to(NODE_MODULES.resolve()):
                raise RuntimeError(f"Dependency symlink escapes release: {item}")
            normalized = posixpath.normpath(posixpath.join(posixpath.dirname(dest), link))
            if not normalized.startswith(CLOUD_PATH + "/node_modules/"):
                raise RuntimeError(f"Unsafe archive symlink: {dest}")
            link_info = tarfile.TarInfo(dest)
            link_info.type = tarfile.SYMTYPE
            link_info.linkname = link
            link_info.mode = 0o777
            yield link_info, None
        elif item.is_dir():
            yield from tree_entries(item, dest, allow_links)
        elif item.is_file():
            yield file_entry(item, dest)
        else:
            raise RuntimeError(f"Unsupported release entry: {item}")


def validate_release_inputs() -> None:
    cloud = ROOT / "backend/cloud-node"
    migrations = cloud / "migrations"
    present = {file.relative_to(migrations).as_posix() for file in migrations.rglob("*.sql")}
    difference = present ^ set(MIGRATION_FILES)
    if difference or len(MIGRATION_FILES) != len(set(MIGRATION_FILES)):
        raise RuntimeError("Release migration inventory differs: " + ", ".join(sorted(difference)))
    manifest = json.loads((cloud / "package.json").read_text(encoding="utf-8"))
    dependencies = manifest.get("dependencies")
    if not isinstance(dependencies, dict) or not dependencies:
        raise RuntimeError("Cloud package must declare its production dependencies")
    dependency_root = NODE_MODULES.resolve()
    for name in dependencies:
        if not re.fullmatch(r"(?:@[a-z0-9_-]+/)?[a-z0-9][a-z0-9_.-]*", name):
            raise RuntimeError("Invalid cloud production dependency name")
        path = (dependency_root / name / "package.json").resolve()
        if not path.is_relative_to(dependency_root) or not path.is_file():
            raise RuntimeError(f"Missing cloud production dependency: {name}")
        if json.loads(path.read_text(encoding="utf-8")).get("name") != name:
            raise RuntimeError(f"Incorrect cloud production dependency: {name}")


def release_entries(dist: Path | None) -> dict[str, ReleaseEntry]:
    validate_release_inputs()
    if dist is None:
        dist = ROOT / "backend/cloud-node/dist"
    for entry in ("main.js", "console/cli.js"):
        if not (dist / entry).is_file():
            raise RuntimeError("Missing cloud runtime entry: " + entry)

    # Explicit directory permissions keep the package traversable after extraction
    # even when the operator has a restrictive umask.
    parents = {str(parent) for _, target in RUNTIME_FILES for parent in PurePosixPath(target).parents if parent.parts}
    entries = {parent: directory_entry(parent) for parent in sorted(parents)}
    for tree in (
        tree_entries(dist, CLOUD_PATH + "/dist", False),
        tree_entries(NODE_MODULES, CLOUD_PATH + "/node_modules", True),
    ):
        for info, source in tree:
            entries[info.name] = (info, source)
    for source, target in RUNTIME_FILES:
        entries[target] = file_entry(ROOT / source, target)
    return entries


def sha256(content: BinaryIO) -> str:
    digest = hashlib.sha256()
    for block in iter(lambda: content.read(1024 * 1024), b""):
        digest.update(block)
    return digest.hexdigest()


def verify_release(package: Path, *, dist: Path | None = None) -> tuple[int, str]:
    expected = release_entries(dist)
    count = len(expected)
    with package.open("rb") as packaged:
        with tarfile.open(fileobj=packaged, mode="r:") as archive:
            for member in archive:
                entry = expected.pop(member.name, None)
                if entry is None:
                    raise RuntimeError(f"Unexpected or duplicate release entry: {member.name}")
                info, source = entry
                if (
                    member.type, member.mode, member.uid, member.gid, member.uname, member.gname, member.size, member.linkname
                ) != (
                    info.type, info.mode, info.uid, info.gid, info.uname, info.gname, info.size, info.linkname
                ):
                    raise RuntimeError(f"Release metadata does not match: {member.name}")
                if source is not None:
                    with archive.extractfile(member) as stored, source.open("rb") as current:
                        if sha256(stored) != sha256(current):
                            raise RuntimeError(f"Release content does not match: {member.name}")
        if expected:
            raise RuntimeError("Missing release entries: " + ", ".join(expected))
        packaged.seek(0)
        return count, sha256(packaged)


def main(*, dist: Path | None = None) -> None:
    if OUTPUT.exists():
        raise RuntimeError(f"Release already exists: {OUTPUT}; inspect it before replacement")
    partial = OUTPUT.with_suffix(".tar.partial")
    if partial.exists():
        raise RuntimeError(f"Partial release already exists: {partial}")

    entries = release_entries(dist)
    staged = partial.open("xb")
    try:
        with staged, tarfile.open(fileobj=staged, mode="w") as archive:
            for info, source in entries.values():
                if source is None:
                    archive.addfile(info)
                else:
                    with source.open("rb") as content:
                        archive.addfile(info, content)
        count, digest = verify_release(partial, dist=dist)
        os.link(partial, OUTPUT)
    finally:
        partial.unlink()
    print(f"{OUTPUT}\nentries={count}\nsize={OUTPUT.stat().st_size}\nsha256={digest}")


def cli() -> None:
    if len(sys.argv) == 1:
        main()
    elif len(sys.argv) == 3 and sys.argv[1] == "--verify":
        count, digest = verify_release(Path(sys.argv[2]))
        print(f"entries={count}\nsha256={digest}")
    else:
        raise SystemExit("Usage: python package_release.py [--verify release.tar]")


if __name__ == "__main__":
    try:
        cli()
    except (OSError, RuntimeError, tarfile.TarError, ValueError) as error:
        raise SystemExit(f"Cloud release verification failed: {error}") from None

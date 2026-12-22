#!/usr/bin/env python3
"""Prepare signed, incremental OSS release feeds for Windows (NSIS) and Android (APK).

Uses Minisign (via Tauri signer) + SHA-256 as the open-source root of trust and
Zstandard (`zstd --patch-from`) for binary differential patches with automatic
full-package fallback.
"""

from __future__ import annotations

import argparse
import base64
import gzip
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TAURI_CLI = ROOT / "web/node_modules/@tauri-apps/cli/tauri.js"
MAX_ARTIFACT_BYTES = 1536 * 1024 * 1024
MAX_FEED_BYTES = 128 * 1024

PLATFORM_CONFIG = {
    "windows": {
        "target": "windows-x86_64-nsis",
        "feed_filename": "windows-x64-latest.json",
        "full_ext": ".exe.gz",
        "compress_full": True,
        "installer_ext": ".exe",
    },
    "android": {
        "target": "android-universal-apk",
        "feed_filename": "android-latest.json",
        "full_ext": ".apk",
        "compress_full": False,
        "installer_ext": ".apk",
    },
}


def release_environment(environment: dict[str, str]) -> dict[str, str]:
    return {
        name: value
        for name, value in environment.items()
        if not name.upper().startswith(("TAURI_SIGNING_", "XUANYU_WINDOWS_UPDATE_", "XUANYU_ANDROID_UPDATE_"))
        and name.upper() != "TAURI_CONFIG"
    }


def stable_version(value: str) -> tuple[int, int, int]:
    if not re.fullmatch(r"(0|[1-9][0-9]{0,4})(\.(0|[1-9][0-9]{0,4})){2}", value):
        raise ValueError(f"expected semantic version MAJOR.MINOR.PATCH, got {value}")
    parts = tuple(int(p) for p in value.split("."))
    if any(p > 65535 for p in parts):
        raise ValueError("version components must be <= 65535")
    return parts


def fingerprint(path: Path) -> dict[str, object]:
    size = path.stat().st_size
    if not 0 < size <= MAX_ARTIFACT_BYTES:
        raise ValueError(f"unsupported artifact size for {path.name}: {size}")
    with path.open("rb") as fh:
        sha256 = hashlib.file_digest(fh, "sha256").hexdigest()
    return {"size": size, "sha256": sha256}


def find_zstd() -> str:
    found = shutil.which("zstd.exe") or shutil.which("zstd")
    if not found:
        raise FileNotFoundError("zstd executable is required to create differential patches")
    return found


def prepare_full_payload(platform: str, installer: Path, output_dir: Path) -> dict[str, object]:
    cfg = PLATFORM_CONFIG[platform]
    if cfg["compress_full"]:
        temp = output_dir / "full.tmp"
        with temp.open("wb") as dst:
            with gzip.GzipFile(filename="", fileobj=dst, mode="wb", mtime=0) as gz:
                with installer.open("rb") as src:
                    shutil.copyfileobj(src, gz, 1024 * 1024)
        info = fingerprint(temp)
        name = f'{info["sha256"]}{cfg["full_ext"]}'
        target_path = output_dir / name
        if target_path.exists():
            temp.unlink()
        else:
            temp.rename(target_path)
        return {"file": name, **info}

    info = fingerprint(installer)
    name = f'{info["sha256"]}{cfg["full_ext"]}'
    target_path = output_dir / name
    if not target_path.exists():
        shutil.copy2(installer, target_path)
    return {"file": name, **info}


def create_delta_patch(
    previous: Path,
    installer: Path,
    output_dir: Path,
    full_size: int,
    max_ratio: float = 0.80,
) -> dict[str, object] | None:
    zstd_bin = find_zstd()
    base = fingerprint(previous)
    target_fp = fingerprint(installer)
    with tempfile.TemporaryDirectory(dir=output_dir) as tmp:
        tmp_dir = Path(tmp)
        patch = tmp_dir / "patch.tmp"
        restored = tmp_dir / "restored.bin"
        prefix = f"--patch-from={previous}"
        env = release_environment(dict(os.environ))
        subprocess.run(
            [zstd_bin, "-q", "-3", prefix, str(installer), "-o", str(patch)],
            env=env,
            check=True,
        )
        patch_size = patch.stat().st_size
        if patch_size >= int(full_size * max_ratio):
            return None
        subprocess.run(
            [zstd_bin, "-q", "-d", prefix, str(patch), "-o", str(restored)],
            env=env,
            check=True,
        )
        if fingerprint(restored) != target_fp:
            raise ValueError("reconstructed artifact from delta patch does not match target SHA-256")
        info = fingerprint(patch)
        name = f'{info["sha256"]}.delta'
        final_patch = output_dir / name
        if not final_patch.exists():
            patch.rename(final_patch)
        return {"base": base, "payload": {"file": name, **info}, "size": info["size"]}


def read_public_key_base64(path: Path) -> str:
    raw = path.read_text(encoding="ascii").strip()
    if raw.startswith("untrusted comment:"):
        raw = base64.b64encode((raw + "\n").encode("ascii")).decode("ascii")
    decoded = base64.b64decode(raw, validate=True).decode("utf-8")
    lines = [line.strip() for line in decoded.splitlines() if line.strip()]
    if len(lines) < 2:
        raise ValueError("invalid Minisign public key file")
    pub_raw = base64.b64decode(lines[1], validate=True)
    if len(pub_raw) != 42 or pub_raw[:2] != b"Ed":
        raise ValueError("invalid Minisign public key file")
    return raw


def verify_minisign_key_match(signature_b64: str, public_key_b64: str) -> None:
    pub_text = base64.b64decode(public_key_b64, validate=True).decode("utf-8")
    sig_text = base64.b64decode(signature_b64, validate=True).decode("utf-8")
    pub_lines = [line.strip() for line in pub_text.splitlines() if line.strip()]
    sig_lines = [line.strip() for line in sig_text.splitlines() if line.strip()]
    if len(pub_lines) < 2 or len(sig_lines) < 2:
        raise ValueError("malformed Minisign public key or signature")
    pub_raw = base64.b64decode(pub_lines[1], validate=True)
    sig_raw = base64.b64decode(sig_lines[1], validate=True)
    if len(pub_raw) != 42 or pub_raw[:2] != b"Ed":
        raise ValueError("invalid Minisign public key bytes")
    if len(sig_raw) != 74 or sig_raw[:2] not in (b"ED", b"Ed"):
        raise ValueError("invalid Minisign signature bytes")
    if pub_raw[2:10] != sig_raw[2:10]:
        raise ValueError("Minisign signature key ID does not match public key")


def sign_document(document: bytes, work_dir: Path, private_key_file: Path, public_key_b64: str | None) -> str:
    source = work_dir / "manifest.json"
    source.write_bytes(document)
    env = release_environment(dict(os.environ))
    if "TAURI_SIGNING_PRIVATE_KEY_PASSWORD" in os.environ:
        env["TAURI_SIGNING_PRIVATE_KEY_PASSWORD"] = os.environ["TAURI_SIGNING_PRIVATE_KEY_PASSWORD"]
    result = subprocess.run(
        ["node", str(TAURI_CLI), "signer", "sign", "--private-key-path", str(private_key_file), str(source)],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        env=env,
        check=False,
    )
    if result.returncode != 0:
        raise ValueError(f"Tauri signer failed: {result.stderr.decode('utf-8', errors='replace').strip()}")
    sig_file = source.with_suffix(".json.sig")
    encoded_sig = sig_file.read_text(encoding="ascii").strip()

    if public_key_b64 is not None:
        verify_minisign_key_match(encoded_sig, public_key_b64)
        minisign_bin = shutil.which("minisign.exe") or shutil.which("minisign")
        if minisign_bin:
            key_file = work_dir / "manifest.pub"
            key_file.write_bytes(base64.b64decode(public_key_b64, validate=True))
            sig_file.write_bytes(base64.b64decode(encoded_sig, validate=True))
            verify = subprocess.run(
                [minisign_bin, "-V", "-H", "-q", "-m", str(source), "-p", str(key_file), "-x", str(sig_file)],
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                env=release_environment(dict(os.environ)),
                check=False,
            )
            key_file.unlink(missing_ok=True)
            if verify.returncode != 0:
                raise ValueError("Minisign CLI rejected signature against public key")

    source.unlink(missing_ok=True)
    sig_file.unlink(missing_ok=True)
    return encoded_sig


def build_signed_release(
    *,
    platform: str,
    version: str,
    installer: Path,
    output_dir: Path,
    private_key_file: Path,
    public_key_b64: str | None,
    previous_items: list[tuple[str, Path]],
    app_id: str = "app.xuanyu.client",
    release_notes: str = "",
    published_at: str | None = None,
) -> dict[str, object]:
    if platform not in PLATFORM_CONFIG:
        raise ValueError(f"unsupported platform: {platform}")
    target_version = stable_version(version)
    if not installer.is_file():
        raise FileNotFoundError(f"installer not found: {installer}")
    output_dir.mkdir(parents=True, exist_ok=True)

    cfg = PLATFORM_CONFIG[platform]
    installer_fp = fingerprint(installer)
    full_asset = prepare_full_payload(platform, installer, output_dir)

    deltas: list[dict[str, object]] = []
    seen_versions: set[str] = set()
    for prev_version, prev_path in previous_items:
        prev_tuple = stable_version(prev_version)
        if prev_tuple >= target_version:
            raise ValueError(f"previous version {prev_version} must be older than {version}")
        if prev_version in seen_versions:
            continue
        seen_versions.add(prev_version)
        if not prev_path.is_file():
            raise FileNotFoundError(f"previous installer not found: {prev_path}")
        patch = create_delta_patch(prev_path, installer, output_dir, int(full_asset["size"]))
        if patch is not None:
            deltas.append(
                {
                    "fromVersion": prev_version,
                    "base": patch["base"],
                    "payload": patch["payload"],
                }
            )

    manifest = {
        "schemaVersion": 1,
        "appId": app_id,
        "target": cfg["target"],
        "version": version,
        "publishedAt": published_at or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "releaseNotes": release_notes.strip(),
        "installer": installer_fp,
        "full": full_asset,
        "deltas": deltas,
    }
    document = json.dumps(manifest, ensure_ascii=True, separators=(",", ":")).encode("utf-8")
    with tempfile.TemporaryDirectory(dir=output_dir) as sign_tmp:
        signature = sign_document(document, Path(sign_tmp), private_key_file, public_key_b64)

    envelope = {
        "manifest": base64.b64encode(document).decode("ascii"),
        "signature": signature,
    }
    feed_bytes = json.dumps(envelope, ensure_ascii=True, separators=(",", ":")).encode("utf-8")
    if len(feed_bytes) > MAX_FEED_BYTES:
        raise ValueError(f"signed feed exceeds limit ({len(feed_bytes)} > {MAX_FEED_BYTES})")

    feed_path = output_dir / str(cfg["feed_filename"])
    feed_path.write_bytes(feed_bytes)

    return {
        "platform": platform,
        "version": version,
        "feed": str(feed_path),
        "full": full_asset,
        "deltas": deltas,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Prepare signed OSS incremental update assets for Windows or Android.")
    parser.add_argument("--platform", required=True, choices=["windows", "android"])
    parser.add_argument("--version", required=True, help="Release version (MAJOR.MINOR.PATCH)")
    parser.add_argument("--installer", required=True, type=Path, help="Path to new NSIS .exe or Android .apk")
    parser.add_argument("--output", required=True, type=Path, help="Directory to write signed feed and payloads")
    parser.add_argument("--private-key-file", required=True, type=Path, help="Minisign/Tauri private key file")
    parser.add_argument("--public-key-file", type=Path, default=None, help="Minisign/Tauri public key file")
    parser.add_argument("--app-id", default="app.xuanyu.client")
    parser.add_argument("--notes-file", type=Path, default=None, help="Optional UTF-8 release notes file")
    parser.add_argument("--notes", default="", help="Optional inline release notes")
    parser.add_argument(
        "--previous",
        nargs=2,
        action="append",
        metavar=("VERSION", "PATH"),
        default=[],
        help="Previous release version and installer path for differential patch generation (repeatable)",
    )
    args = parser.parse_args(argv)

    notes = args.notes
    if args.notes_file:
        notes = args.notes_file.read_text(encoding="utf-8")
    pub_b64 = read_public_key_base64(args.public_key_file) if args.public_key_file else None
    previous_items = [(ver, Path(p)) for ver, p in args.previous]

    summary = build_signed_release(
        platform=args.platform,
        version=args.version,
        installer=args.installer,
        output_dir=args.output,
        private_key_file=args.private_key_file,
        public_key_b64=pub_b64,
        previous_items=previous_items,
        app_id=args.app_id,
        release_notes=notes,
    )
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())

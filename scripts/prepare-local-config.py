"""Derive private local configuration without printing credentials."""

import argparse
import json
import secrets
import zipfile
from pathlib import Path


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--workspace", type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    workspace = args.workspace.resolve()
    active = json.loads((workspace / ".runtime/active-core.json").read_text(encoding="utf-8"))
    fingerprint = active["fingerprint"]
    if len(fingerprint) != 64 or any(character not in "0123456789abcdef" for character in fingerprint):
        parser.error("invalid active fingerprint")
    snapshot = workspace / ".runtime/core" / fingerprint
    with zipfile.ZipFile(snapshot / "java/horosa-core.jar") as archive:
        old_config = json.loads(archive.read("data/rsakey.json"))
    legacy = old_config["app"]["horosa"]
    if legacy.get("reqencrypt") or legacy.get("rspencrypt"):
        parser.error("imported core requires an unsupported encrypted horosa transport")
    data = workspace / ".data"
    data.mkdir(exist_ok=True)
    core_settings = {"fingerprint": fingerprint, "signatureKey": legacy["sigkey"]}
    (data / "core-private.json").write_text(json.dumps(core_settings, indent=2) + "\n", encoding="utf-8")
    admin_path = data / "admin-access.json"
    if not admin_path.exists():
        admin_path.write_text(json.dumps({"email": "admin@horosa.local", "password": secrets.token_urlsafe(24)}, indent=2) + "\n", encoding="utf-8")
    print("Private core settings and local admin credentials prepared in .data/")


if __name__ == "__main__":
    main()

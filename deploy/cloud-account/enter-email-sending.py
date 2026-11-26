"""Save email delivery credentials from an interactive server terminal."""

import argparse
import getpass
import os
import re
import secrets
import stat
import sys
import tempfile
import warnings
from pathlib import Path


DIRECTORY = Path("/opt/horosa/secrets")
ACCOUNT_ID = re.compile(r"[a-fA-F0-9]{32}")
BEARER_TOKEN = re.compile(r"[A-Za-z0-9._~+/-]{1,2048}={0,2}")
RESEND_TOKEN = re.compile(r"re_[A-Za-z0-9_-]{1,2045}")


def write_secret(path: Path, value: str, *, create_only: bool = False) -> None:
    descriptor, temporary = tempfile.mkstemp(prefix=".email-sending-", dir=path.parent)
    try:
        with os.fdopen(descriptor, "w", encoding="ascii") as file:
            os.fchown(file.fileno(), 1000, 1000)
            os.fchmod(file.fileno(), 0o400)
            file.write(value)
            file.flush()
            os.fsync(file.fileno())
        if create_only:
            try:
                os.link(temporary, path)
            except FileExistsError:
                pass  # Another invocation already installed the HMAC key.
        else:
            os.replace(temporary, path)
    finally:
        Path(temporary).unlink(missing_ok=True)


def key_permissions_safe(info: os.stat_result) -> bool:
    return stat.S_IMODE(info.st_mode) == 0o400 and info.st_uid == 1000 and info.st_gid == 1000


def ensure_hmac_key(directory: Path) -> None:
    key = directory / "email-otp-hmac"
    if not key.exists():
        write_secret(key, secrets.token_hex(32), create_only=True)
    info = key.lstat()
    if (not stat.S_ISREG(info.st_mode) or not key_permissions_safe(info) or
            info.st_size not in (64, 65, 66) or not re.fullmatch(rb"[0-9a-f]{64}(?:\r?\n)?", key.read_bytes())):
        raise SystemExit("Existing email verification key is invalid or has unsafe permissions.")


def save_secrets(directory: Path, account_id: str, token: str) -> None:
    if not ACCOUNT_ID.fullmatch(account_id):
        raise SystemExit("Invalid Cloudflare account ID.")
    if not BEARER_TOKEN.fullmatch(token):
        raise SystemExit("Invalid Cloudflare Email Sending token.")
    ensure_hmac_key(directory)
    write_secret(directory / "cloudflare-email-account", account_id)
    write_secret(directory / "cloudflare-email-token", token)


def save_resend_secret(directory: Path, token: str) -> None:
    if not RESEND_TOKEN.fullmatch(token):
        raise SystemExit("Invalid Resend API key.")
    ensure_hmac_key(directory)
    write_secret(directory / "email-resend-token", token)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("account_id", nargs="?", help="Cloudflare account ID")
    parser.add_argument("--resend", action="store_true", help="Configure Resend")
    args, unexpected = parser.parse_known_args()
    if unexpected or (args.resend and args.account_id is not None):
        parser.exit(2, "Pass a Cloudflare account ID or --resend. Enter the API key at the hidden prompt.\n")
    account_id = args.account_id
    if not args.resend and (account_id is None or not ACCOUNT_ID.fullmatch(account_id)):
        raise SystemExit("Invalid Cloudflare account ID.")
    directory = DIRECTORY.lstat()
    if os.geteuid() != 0 or not stat.S_ISDIR(directory.st_mode) or directory.st_uid != 0 or directory.st_mode & 0o077:
        raise SystemExit("Run as root with a root-only /opt/horosa/secrets directory.")
    if not sys.stdin.isatty():
        raise SystemExit("An interactive terminal is required for hidden input.")
    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        provider = "Resend" if args.resend else "Cloudflare Email Sending"
        token = getpass.getpass(f"{provider} API key (input is hidden): ")
    if args.resend:
        save_resend_secret(DIRECTORY, token)
    else:
        save_secrets(DIRECTORY, account_id, token)
    print(f"{provider} credentials saved.")


if __name__ == "__main__":
    main()

"""Save the selected OAuth provider credentials from an interactive server terminal."""
import argparse
import getpass
import os
import re
import stat
import sys
import tempfile
import warnings
from pathlib import Path


DIRECTORY = Path("/opt/horosa/secrets")


def save_file(destination: Path, value: str) -> None:
    descriptor, temporary = tempfile.mkstemp(prefix=".oauth-", dir=DIRECTORY)
    try:
        with os.fdopen(descriptor, "wb") as file:
            os.fchown(file.fileno(), 1000, 1000)
            os.fchmod(file.fileno(), 0o400)
            file.write(value.encode("ascii"))
            file.flush()
            os.fsync(file.fileno())
        os.replace(temporary, destination)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("client_id", nargs="?")
    parser.add_argument("--provider", choices=("github", "google", "discord", "qq", "linuxdo"), default="github")
    args = parser.parse_args()
    provider_name = {"github": "GitHub", "google": "Google", "discord": "Discord", "qq": "QQ", "linuxdo": "LINUX DO"}[args.provider]
    client_id_pattern = {
        "github": r"[A-Za-z0-9_-]{1,128}",
        "google": r"[A-Za-z0-9_-]{1,128}\.apps\.googleusercontent\.com",
        "discord": r"[1-9][0-9]{0,19}",
        "qq": r"[1-9][0-9]{0,19}",
        "linuxdo": r"[A-Za-z0-9_-]{1,128}",
    }[args.provider]
    directory = DIRECTORY.lstat()
    if os.geteuid() != 0 or not stat.S_ISDIR(directory.st_mode) or directory.st_uid != 0 or directory.st_mode & 0o077:
        raise SystemExit("Run as root with a root-only /opt/horosa/secrets directory.")
    if not sys.stdin.isatty():
        raise SystemExit("An interactive terminal is required for hidden input.")

    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        client_id = args.client_id or getpass.getpass(f"{provider_name} OAuth Client ID (input is hidden): ").strip()
        if not re.fullmatch(client_id_pattern, client_id) or (args.provider == "discord" and int(client_id) >= 2**64):
            raise SystemExit(f"Invalid {provider_name} OAuth Client ID.")
        id_path = DIRECTORY / f"{args.provider}-client-id"
        if id_path.is_symlink() or (id_path.exists() and id_path.read_text("ascii").strip() != client_id):
            raise SystemExit("A different OAuth client is already configured. Preserve its account bindings.")
        secret = getpass.getpass(f"{provider_name} OAuth Client Secret (input is hidden): ").strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]{24,256}", secret):
        raise SystemExit("Invalid Client Secret. Paste the value from this OAuth App.")
    save_file(id_path, client_id)
    save_file(DIRECTORY / f"{args.provider}-client-secret", secret)
    print(f"{provider_name} OAuth credentials saved.")


if __name__ == "__main__":
    main()

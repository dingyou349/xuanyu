"""Save the rotated Turnstile secret without echoing it.

The quota HMAC key is generated once and retained across secret rotations;
replacing it would make existing device/network counters unrecognizable.
"""
import getpass
import os
import re
import secrets
import stat
import tempfile


def quota_key_permissions_safe(info):
    return os.name != "posix" or (stat.S_IMODE(info.st_mode) == 0o400 and info.st_uid == 1000 and info.st_gid == 1000)


def save_secrets(directory, turnstile):
    if not turnstile or len(turnstile) > 2048 or any(c.isspace() or ord(c) < 32 or ord(c) == 127 for c in turnstile):
        raise SystemExit("Invalid input: paste only the secret, without spaces or other text.")
    # Exclusive creation means rerunning this helper never resets trial counters.
    hmac_path = os.path.join(directory, "trial-hmac")
    try:
        flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0)
        fd = os.open(hmac_path, flags, 0o400)
    except FileExistsError:
        try:
            existing = os.open(hmac_path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0))
            try:
                info = os.fstat(existing)
                data = os.read(existing, 129)
            finally:
                os.close(existing)
        except OSError:
            raise SystemExit("Existing quota key cannot be read safely; no changes made.")
        if (not stat.S_ISREG(info.st_mode) or not re.fullmatch(rb"[0-9a-f]{64}", data) or
                not quota_key_permissions_safe(info)):
            raise SystemExit("Existing quota key is invalid or has unsafe permissions; no changes made.")
    else:
        try:
            os.fchmod(fd, 0o400)
            os.fchown(fd, 1000, 1000)
            with os.fdopen(fd, "w", encoding="ascii") as file:
                file.write(secrets.token_hex(32))
                file.flush()
                os.fsync(file.fileno())
        except BaseException:
            # Preserve any partially created key for inspection; do not silently rotate it.
            raise
    fd, temporary = tempfile.mkstemp(prefix=".turnstile-", dir=directory)
    try:
        os.fchmod(fd, 0o400)
        os.fchown(fd, 1000, 1000)
        with os.fdopen(fd, "w", encoding="utf8") as file:
            file.write(turnstile)
            file.flush()
            os.fsync(file.fileno())
        os.replace(temporary, os.path.join(directory, "turnstile"))
    except BaseException:
        if os.path.exists(temporary):
            os.unlink(temporary)
        raise


def main():
    turnstile = getpass.getpass("Paste the new Turnstile secret (input is hidden): ")
    save_secrets("/opt/horosa/secrets", turnstile)
    print("Trial verification secret saved. Do not send it in chat.")


if __name__ == "__main__":
    main()

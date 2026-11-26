"""Interactively replace the service credential without echoing it."""
import getpass
import os
import tempfile

directory = "/opt/horosa/secrets"
key = getpass.getpass("Paste only the AxonHub API key (input is hidden): ")
if not key or any(char.isspace() or ord(char) < 32 or ord(char) == 127 for char in key):
    raise SystemExit("Invalid input: paste only the key, without spaces or other text.")
fd, temporary = tempfile.mkstemp(prefix=".axonhub-key-", dir=directory)
try:
    os.fchmod(fd, 0o400)
    os.fchown(fd, 1000, 1000)
    with os.fdopen(fd, "wb") as file:
        file.write(key.encode("utf8"))
        file.flush()
        os.fsync(file.fileno())
    os.replace(temporary, os.path.join(directory, "axonhub.key"))
    print("Key saved securely. Tell the assistant it is saved; do not send the key.")
except BaseException:
    if os.path.exists(temporary):
        os.unlink(temporary)
    raise

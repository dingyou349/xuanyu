"""Store a remotely managed Cloudflare Tunnel token without echoing it."""
import getpass
import os
import shlex

value = getpass.getpass("Paste the tunnel token or Cloudflare Docker command (input is hidden): ").strip()
if value.startswith("eyJ") and not any(char.isspace() for char in value):
    token = value
else:
    try:
        words = shlex.split(value)
        matches = [words[index + 1] for index, word in enumerate(words[:-1]) if word == "--token"]
        matches += [word.split("=", 1)[1] for word in words if word.startswith("--token=")]
        token = matches[0] if len(matches) == 1 else ""
    except ValueError:
        token = ""
if not token.startswith("eyJ") or len(token) < 32 or any(char.isspace() for char in token):
    raise SystemExit("Could not find a valid tunnel token. Nothing was saved.")
fd = os.open("/opt/horosa/secrets/cloudflare-tunnel", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o400)
with os.fdopen(fd, "wb") as file:
    os.fchown(file.fileno(), 1000, 1000)
    file.write(token.encode("utf8"))
    file.flush()
    os.fsync(file.fileno())
print("Tunnel token saved securely. Tell the assistant it is saved; do not send the token.")

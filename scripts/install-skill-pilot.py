"""Install the pinned pilot dependencies; never downloads a Horosa runtime.

The skill checkout supplies algorithms. Only its ignored Node dependencies are
installed there; the Python environment is reused in backend/skill-bridge/.venv.
"""
import argparse
import json
from pathlib import Path
import shutil
import subprocess
import sys


ROOT = Path(__file__).resolve().parents[1]
DIRECTORY = ROOT / "backend/skill-bridge"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--skill-root", required=True, type=Path)
    parser.add_argument("--python", default="3.12", help="Python >=3.12 executable or uv interpreter selector")
    args = parser.parse_args()
    sys.path.insert(0, str(DIRECTORY))
    from bridge import verify_source
    lock = json.loads((DIRECTORY / "upstream-lock.json").read_text(encoding="utf-8"))
    source = args.skill_root.resolve()
    # A fresh source checkout has no node_modules yet. Verify its tracked
    # source before installation, then verify the full dependency pin below.
    source_only = {**lock, "nodeDependencies": {}, "files": {
        path: digest for path, digest in lock["files"].items() if "/node_modules/" not in path}}
    verify_source(source, source_only)
    uv = shutil.which("uv")
    node = shutil.which("node")
    npm_cli = Path(node).parent / "node_modules/npm/bin/npm-cli.js" if node else None
    if not uv or not node or not npm_cli.is_file():
        raise SystemExit("Install uv and Node/npm before preparing the Skill pilot.")
    python = DIRECTORY / ".venv" / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")
    if not python.is_file():
        subprocess.run([uv, "venv", str(DIRECTORY / ".venv"), "--python", args.python], check=True)
    subprocess.run([uv, "pip", "install", "--system-certs", "--python", str(python), "--require-hashes",
                    "-r", str(DIRECTORY / "requirements.lock.txt")], check=True)
    subprocess.run([node, str(npm_cli), "install", "--prefix", str(source / "horosa-skill/horosa-core-js"),
                    "--no-save", "--ignore-scripts", "--package-lock=false", "--omit=dev", "--no-audit", "--no-fund",
                    *[f"{name}@{version}" for name, version in lock["nodeDependencies"].items()]], check=True)
    subprocess.run([str(python), str(ROOT / "scripts/skill-pilot-lock.py"), "--skill-root", str(source)], check=True)
    print("Pilot dependencies prepared. Start the configured Java/Python runtime, then start-skill-pilot.ps1.")


if __name__ == "__main__":
    main()

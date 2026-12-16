"""Inspect or update the skill source pin after reviewing an upstream change.

This never installs, runs, or modifies the upstream repository. --write updates
only this project's explicit pin; run the pilot acceptance suite before use.
"""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess


ROOT = Path(__file__).resolve().parents[1]
LOCK = ROOT / "backend/skill-bridge/upstream-lock.json"
CLIENT_PIN = ROOT / "backend/skill-bridge/client-pin.json"
PATTERNS = ["horosa-skill/src/horosa_skill/**/*.py", "horosa-skill/src/horosa_skill/data/**/*",
            "horosa-skill/contracts/*.json", "horosa-skill/horosa-core-js/src/**/*",
            "horosa-skill/horosa-core-js/bin/*.mjs", "horosa-skill/pyproject.toml",
            "horosa-skill/uv.lock", "horosa-skill/horosa-core-js/package.json"]
for _dependency in ("astronomy-engine", "lunar-javascript", "moment", "tz-lookup"):
    for _suffix in ("**/*.js", "**/*.json"):
        PATTERNS.append(f"horosa-skill/horosa-core-js/node_modules/{_dependency}/{_suffix}")


def inventory(root):
    files = {}
    for pattern in PATTERNS:
        for path in root.glob(pattern):
            if path.is_file() and "__pycache__" not in path.parts:
                files[path.relative_to(root).as_posix()] = hashlib.sha256(path.read_bytes()).hexdigest()
    files = dict(sorted(files.items()))
    provenance = json.loads((root / "horosa-skill/contracts/upstream_provenance.json").read_text(encoding="utf-8"))
    import tomllib
    project = tomllib.loads((root / "horosa-skill/pyproject.toml").read_text(encoding="utf-8"))["project"]
    node = {}
    for name in ("astronomy-engine", "lunar-javascript", "moment", "tz-lookup"):
        path = root / "horosa-skill/horosa-core-js/node_modules" / name / "package.json"
        if not path.is_file():
            raise ValueError(f"Install the upstream Node dependencies before pinning: {name}")
        node[name] = json.loads(path.read_text(encoding="utf-8"))["version"]
    return {"packageVersion": project["version"],
            "repositoryCommit": subprocess.check_output(["git", "-C", str(root), "rev-parse", "HEAD"], text=True).strip(),
            "upstreamCommit": provenance["upstream_git_sha"],
            "sourceHash": hashlib.sha256(json.dumps(files, sort_keys=True, separators=(",", ":")).encode()).hexdigest(),
            "nodeDependencies": node, "files": files}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--skill-root", type=Path, required=True)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    value = inventory(args.skill_root.resolve())
    pin = {"adapterVersion": json.loads((ROOT / "shared/techniques/pilot.v1.json").read_bytes())["adapterVersion"],
           **{key: value[key] for key in ("packageVersion", "upstreamCommit", "sourceHash")}}
    if args.write:
        LOCK.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        CLIENT_PIN.write_text(json.dumps(pin, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"Wrote {len(value['files'])} file hashes; verify the pilot before adopting this pin.")
    else:
        existing = json.loads(LOCK.read_text(encoding="utf-8"))
        client = json.loads(CLIENT_PIN.read_text(encoding="utf-8"))
        if value != existing or client != pin:
            raise SystemExit("Skill pin differs: inspect the upstream diff and rerun pilot acceptance.")
        print(f"Skill source pin matches ({len(value['files'])} files).")


if __name__ == "__main__":
    main()

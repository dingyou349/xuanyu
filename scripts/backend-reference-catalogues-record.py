"""Copy byte-exact Java and Kinwangji source resources for catalogue routes.

This script never uses the recorded endpoint responses as production data.
Existing, different destination files are preserved and treated as an error.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
DEFAULT_REFERENCE = ROOT.parent / "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c"
DESTINATION = ROOT / "rust/horosa-contract/src/data/reference-catalogues"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--reference-root", type=Path, default=DEFAULT_REFERENCE)
    args = parser.parse_args()
    files = [
        ("astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/bazipithy.json", "bazipithy.json"),
        *[(f"astrostudysrv/astrostudycn/src/main/resources/gua/{n:06b}.json", f"gua/{n:06b}.json") for n in range(64)],
        *[(f"vendor/kinwangji/kinwangji/data/classics/{key}.md", f"wangji/{key}.md")
          for key in ("huangji_jingshi_shu", "xinyi_fawei", "guanwu_yanyi")],
        ("vendor/kinwangji/LICENSE", "wangji/LICENSE"),
    ]
    manifest = []
    for source_name, target_name in files:
        raw = (args.reference_root / source_name).read_bytes()
        target = DESTINATION / target_name
        if target.exists() and target.read_bytes() != raw:
            raise RuntimeError(f"Refusing to overwrite a differing resource: {target}")
        manifest.append({"source": source_name, "destination": target_name, "sha256": hashlib.sha256(raw).hexdigest()})
    manifest_path = DESTINATION / "source-manifest.json"
    encoded = (json.dumps({"reference": args.reference_root.name, "files": manifest}, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    if manifest_path.exists() and manifest_path.read_bytes() != encoded:
        raise RuntimeError(f"Refusing to overwrite differing manifest: {manifest_path}")
    # Verify all targets and the manifest before writing any files.
    for item in manifest:
        target = DESTINATION / item["destination"]
        target.parent.mkdir(parents=True, exist_ok=True)
        if not target.exists():
            target.write_bytes((args.reference_root / item["source"]).read_bytes())
    if not manifest_path.exists():
        manifest_path.write_bytes(encoded)
    print(f"Verified {len(files)} byte-exact source resources in {DESTINATION}")


if __name__ == "__main__":
    main()

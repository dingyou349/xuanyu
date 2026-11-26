"""Import the pinned Swiss native sources and independently packaged data."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import shutil
import urllib.request

COMMIT = "175e1fcb3108bcd5c0d146c803f51dcf23508012"
FILES = ["sweph.c", "swephlib.c", "swedate.c", "swehouse.c", "swecl.c",
         "swejpl.c", "swemmoon.c", "swemplan.c", "swehel.c", "sweph.h",
         "swephlib.h", "swedate.h", "swehouse.h", "swejpl.h", "swemptab.h",
         "swenut2000a.h", "sweodef.h", "swephexp.h", "swedll.h",
         "LICENSE", "LICENSE.TXT", "agpl-3.0.txt"]


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-source", type=Path, required=True)
    args = parser.parse_args()
    repo = Path(__file__).resolve().parents[1]
    native = repo / "web/src-tauri"
    vendor = repo / "rust/horosa-ephe/vendor/swisseph"
    data_target = native / "resources/ephe"
    vendor.mkdir(parents=True, exist_ok=True)
    data_target.mkdir(parents=True, exist_ok=True)

    def fetch(name):
        url = f"https://raw.githubusercontent.com/aloistr/swisseph/{COMMIT}/{name}"
        request = urllib.request.Request(url, headers={"User-Agent": "Horosa-parity-import"})
        with urllib.request.urlopen(request, timeout=60) as response:
            content = response.read()
        (vendor / name).write_bytes(content)
        return {"file": name, "sha256": sha256(content), "bytes": len(content)}

    with ThreadPoolExecutor(max_workers=6) as pool:
        sources = list(pool.map(fetch, FILES))
    (vendor / "provenance.json").write_text(json.dumps({
        "upstream": "https://github.com/aloistr/swisseph", "tag": "v2.10.03",
        "commit": COMMIT, "licenseChoice": "AGPL-3.0", "files": sources
    }, indent=2) + "\n", encoding="utf-8")
    entries = []
    for source in sorted(args.data_source.resolve().iterdir()):
        if not source.is_file():
            raise SystemExit(f"Unexpected data subdirectory: {source.name}")
        destination = data_target / source.name
        shutil.copyfile(source, destination)
        expected = sha256(source.read_bytes())
        actual = sha256(destination.read_bytes())
        if expected != actual:
            raise SystemExit(f"Data hash mismatch: {source.name}")
        entries.append({"file": source.name, "sha256": actual, "bytes": source.stat().st_size})
    (native / "resources/ephemeris-provenance.json").write_text(json.dumps({
        "source": "Independent core snapshot 90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/project/flatlib-ctrad2/flatlib/resources/swefiles",
        "swissephVersion": "2.10.03", "files": entries
    }, indent=2) + "\n", encoding="utf-8")
    print(f"Imported {len(sources)} pinned source files and {len(entries)} data files; all copied hashes match")


if __name__ == "__main__":
    main()

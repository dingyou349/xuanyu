"""Reproduce the reviewed classical-source migration from the pinned reference Git tree.

Default mode checks bytes without writing. --write updates declared modules,
the ACG coordinate helper and shared storage adapter; numerical cases stay frozen.
"""

import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess


ROOT = Path(__file__).resolve().parents[2]
ORACLE = ROOT / "web/tests/fixtures/astro-classical-original-source-oracle.json"
MANIFEST = ROOT / "web/tests/fixtures/astro-classical-v314-source.json"
DESTINATION = ROOT / "web/src/renderers/astroClassical"
REVISION = "b22bf2d0"
MARK = "// ── vendored-body-begin ──\r\n"
NAMES = (
    "classicalParamSpec.js", "chartFacts.js", "safeStorage.js",
    "storageKeyRegistry.js", "wholeSignRulers.js", "astroConst.js",
    "astroClassicalDerived.js",
)
ADDITIONS = {
    "schemeIdentity.js": "divination/zeri/schemeIdentity.js",
    "geomancyHistory.js": "components/geomancy/geomancyHistory.js",
}


def sha256(value):
    return hashlib.sha256(value).hexdigest()


def git(directory, *args):
    return subprocess.check_output(["git", "-C", str(directory), *args])


def lf(value):
    return value.replace("\r\n", "\n")


def normalize(body, operations, name):
    for operation in operations:
        needle = operation["from"] if operation["op"] == "sub" else operation["anchor"]
        replacement = operation["to"] if operation["op"] == "sub" else operation["text"] + needle
        count = body.count(needle)
        if count != operation["count"]:
            raise ValueError(f"{name}: expected {operation['count']} occurrences, found {count}: {needle!r}")
        body = body.replace(needle, replacement)
    return body


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reference-source", type=Path, help="Reference astrostudyui/src directory")
    parser.add_argument("--write", action="store_true", help="Write the reviewed migration instead of checking it")
    args = parser.parse_args()
    historical = json.loads(ORACLE.read_text(encoding="utf-8"))["meta"]
    reference = args.reference_source or ROOT.parent / historical["originalRoot"]
    prefix = git(reference, "rev-parse", "--show-prefix").decode().strip()
    commit = git(reference, "rev-parse", f"{REVISION}^{{commit}}").decode().strip()
    files = {}
    acg_files = {}
    outputs = {}
    sources = {name: historical["files"][name]["source"] for name in NAMES} | ADDITIONS
    sources["acg/zoomDomain.js"] = "utils/zoomDomain.js"
    for name, source in sources.items():
        acg = name.startswith("acg/")
        object_name = f"{commit}:{prefix}{source}"
        original = git(reference, "show", object_name)
        original_text = original.decode("utf-8")
        if "\r" in original_text:
            raise ValueError(f"{source}: pinned Git source is expected to use LF")
        old = historical["files"].get(name)
        operations = [
            {key: lf(value) if isinstance(value, str) else value for key, value in operation.items()}
            for operation in (old or {}).get("normalizations", [])
        ]
        if name == "astroClassicalDerived.js":
            # The reviewed Middle Pontus correction is already present upstream.
            operations = [operation for operation in operations if not operation.get("from", "").startswith("cityEn:")]
        if name == "storageKeyRegistry.js":
            # Carry only the extra mobile settings registrations. Upstream entries,
            # including restore/retention/quota policies, retain their current form.
            registered = set(re.findall(r"\bkey: '([^']+)'", original_text))
            local_rows = []
            for operation in operations:
                for row in operation.get("text", "").splitlines(keepends=True):
                    key = re.search(r"\bkey: '([^']+)'", row)
                    if key and key[1] not in registered:
                        registered.add(key[1])
                        local_rows.append(row)
            gua_key = "horosa-gua-sym-v1"
            if gua_key not in registered:
                local_rows.append("\t{ key: 'horosa-gua-sym-v1', kind: 'settings', backup: true, format: 'json', label: '卦象辅助盘选择(上卦 / 下卦 / 卦变)' },\n")
            # Project-owned layer controls use a separate settings key from the upstream sky view.
            layer_key = "horosa.planetarium.seven-layers.v1"
            if layer_key not in registered:
                local_rows.append("\t{ key: 'horosa.planetarium.seven-layers.v1', kind: 'settings', backup: true, format: 'json', label: '天文馆七图层显示偏好' },\n")
            varga_key = "horosa.india.varga-set.v1"
            if varga_key not in registered:
                local_rows.append("\t{ key: 'horosa.india.varga-set.v1', kind: 'settings', backup: true, format: 'json', label: '印占并列分盘选择' },\n")
            operations = [
                {"op": "sub", "from": "'../divination/zeri/schemeIdentity'", "to": "'./schemeIdentity'", "count": 1},
                {"op": "sub", "from": "'../components/geomancy/geomancyHistory'", "to": "'./geomancyHistory'", "count": 1},
                {
                    "op": "sub", "from": "export const STORAGE_KEY_REGISTRY = [\n",
                    "to": "export const STORAGE_KEY_REGISTRY = [\n\t// [mobile] Additional settings used by this application.\n" + "".join(local_rows),
                    "count": 1,
                },
            ]
        body = normalize(original_text, operations, name)
        # Preserve the existing vendored files' Windows line endings, while
        # keeping the exact LF Git bytes independently recoverable.
        line_endings = {"op": "sub", "from": "\n", "to": "\r\n", "count": body.count("\n")}
        body = normalize(body, [line_endings], name)
        operations.append(line_endings)
        original_hash = sha256(original)
        header = (
            f"/* [{'vendored-acg' if acg else 'vendored-astro-classical'}] 星阙 v3.14 参考源码移植\n"
            f" * 原版路径: {source}\n"
            f" * 原版提交: {commit}\n"
            f" * 原版 sha256: {original_hash}\n"
            " * 仅声明的移动端适配；逐条逆向还原后校验原版 Git 字节。\n"
            " * 适配记录: web/tests/fixtures/astro-classical-v314-source.json\n"
            " */\n" + MARK
        )
        vendored = (lf(header).replace("\n", "\r\n") + body).encode("utf-8")
        entries = acg_files if acg else files
        filename = Path(name).name
        entries[filename] = {
            "source": source,
            "sourceGitPath": prefix + source,
            "sourceGitBlob": git(reference, "rev-parse", object_name).decode().strip(),
            "originalSha256": original_hash,
            "originalBytes": len(original),
            "vendoredSha256": sha256(vendored),
            "kind": "js",
            "bodyMark": MARK,
            "normalizations": operations,
        }
        if old:
            entries[filename]["supersedesOriginalSha256"] = old["originalSha256"]
        destination = ROOT / "web/src/platform" / name if acg else DESTINATION / name
        outputs[destination] = vendored
    acg_adapter = (
        "// 移动端 shim：地图与古典入口共用同一存储模块及损坏原串保护状态。\n"
        'export * from "../../renderers/astroClassical/safeStorage.js";\n'
    ).encode("utf-8")
    outputs[ROOT / "web/src/platform/acg/safeStorage.js"] = acg_adapter
    manifest = {
        "referenceCommit": commit,
        "basis": "Pinned v3.14 Git blobs, not the moving reference working tree; historical numerical cases are unchanged.",
        "generatedBy": "python scripts/audit/sync-classical-v314.py --write",
        "files": files,
        "acgFiles": acg_files,
        "acgStorageShim": {
            "kind": "mobile-shim", "source": None, "sha256": sha256(acg_adapter),
            "delegate": "web/src/renderers/astroClassical/safeStorage.js",
            "referenceCommit": commit,
        },
    }
    outputs[MANIFEST] = (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    different = []
    for path, value in outputs.items():
        if path.exists() and path.read_bytes() == value:
            continue
        different.append(path.relative_to(ROOT).as_posix())
        if args.write:
            path.write_bytes(value)
    print(json.dumps({"referenceCommit": commit, "files": len(files) + len(acg_files), "written" if args.write else "different": different}, ensure_ascii=True))
    return 0 if args.write or not different else 1


if __name__ == "__main__":
    raise SystemExit(main())

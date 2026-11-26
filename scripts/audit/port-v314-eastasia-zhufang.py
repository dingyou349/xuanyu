"""Port pure v3.14 modules and record every source adaptation reversibly."""
from pathlib import Path
import hashlib
import base64
import difflib
import json
import sys

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(sys.argv[1]) / "astrostudyui/src"
META = ROOT / "web/tests/fixtures/eastasia-zhufang-v314-source.json"
sha = lambda value: hashlib.sha256(value).hexdigest()
metadata = {"schema": 1, "files": {}, "bazi": {}}
existing = json.loads(META.read_text(encoding="utf-8")) if META.exists() else {}


def port(original, target, substitutions):
    raw = (SRC / original).read_bytes()
    text = raw.decode("utf-8")
    operations = []
    for before, after in substitutions:
        count = text.count(before)
        if count != 1:
            raise ValueError(f"{original}: expected one {before[:80]!r}, found {count}")
        text = text.replace(before, after)
        operations.append({"from": before, "to": after})
    header = f"// v3.14 source: {original}; SHA-256: {sha(raw)}\n// Declared reversible adaptations: tests/fixtures/eastasia-zhufang-v314-source.json\n// v314-body-begin\n"
    output = (header + text).encode("utf-8")
    file = ROOT / target
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_bytes(output)
    metadata["files"][target] = {"source": original, "originalSha256": sha(raw), "portedSha256": sha(output), "operations": operations}


port("utils/eastAsiaArts.js", "web/src/platform/eastasia/eastAsiaArts.js", [
    ("'./baziFenYe'", "'../zeri/baziFenYe.js'"),
    ("'./baziLunarLocal'", "'../zeri/baziLunarLocal.js'"),
    ("'../components/fengshui/liqiCore'", "'../fengshui/liqiCore.js'"),
    ("'../components/fengshui/zibai'", "'../fengshui/zibai.js'"),
    ("'../components/fengshui/fengshuiData'", "'../fengshui/fengshuiData.js'"),
    ("'../components/gua/GuaConst'", "'../liuyao/GuaConst.js'"),
])
snapshot = (SRC / "utils/eastAsiaSnapshot.js").read_bytes().decode("utf-8")
start = snapshot.index("// 左栏选地点")
end = snapshot.index("// label 是")
eol = "\r\n" if "\r\n" in snapshot else "\n"
port("utils/eastAsiaSnapshot.js", "web/src/platform/eastasia/eastAsiaSnapshot.js", [
    ("'./eastAsiaArts'", "'./eastAsiaArts.js'"),
    ("'./baziLunarLocal'", "'../zeri/baziLunarLocal.js'"),
    ("'./beijingTimeShift'", "'../zeri/beijingTimeShift.js'"),
    ("'./pageSettingsStore'", "'../acg/pageSettingsStore.js'"),
    ("import { normBinaryGender } from './kinAstroFieldsSync';" + eol, "// Field adapters belong to the application; pure model follows." + eol),
    ("import { resolveGeoZone } from './timezone';" + eol, "// Geo controls reuse the application's canonical parameters." + eol),
    ("import { geoNameFieldPatch } from './geoName';" + eol, "// The shared form owns geographic labels." + eol),
    ("import { convertLatToStr, convertLonToStr } from '../components/astro/AstroHelper';" + eol, "// Numeric coordinates retain their original precision." + eol),
    (snapshot[start:end], "// Browser field conversion is intentionally excluded from this pure module." + eol),
])
zf = (SRC / "utils/zhufangArts.js").read_bytes().decode("utf-8")
eol = "\r\n" if "\r\n" in zf else "\n"
start = zf.index("export function zhufangParamsFromFields")
end = zf.index("export function localZhufangModel")
port("utils/zhufangArts.js", "web/src/platform/zhufang/zhufangArts.js", [
    ("'./pageSettingsStore'", "'../acg/pageSettingsStore.js'"),
    ("import { normBinaryGender } from './kinAstroFieldsSync';" + eol, "// The application owns field and gender normalization." + eol),
    (zf[start:end], "// Pure model accepts canonical parameters from the shared adapter." + eol),
])

# Add only the reference facts and pair-rule exports. Keep all historical Bazi
# bytes intact and register this layer separately from the 3.13 reversible layer.
bazi = ROOT / "web/src/platform/zeri/baziLunarLocal.js"
before = bazi.read_bytes()
source = (SRC / "utils/baziLunarLocal.js").read_bytes().decode("utf-8")
if b"export function eastAsiaPillarFacts" in before:
    metadata["bazi"] = json.loads(META.read_text(encoding="utf-8"))["bazi"]
    if sha(before) != metadata["bazi"]["updatedSha256"]:
        raise ValueError("Bazi facts have changed since port; refusing to overwrite")
else:
    a = source.index("function pairRuleHits(")
    b = source.index("export function pairStemRelations(")
    c = source.index("export function pairBranchRelations(")
    d = source.index("// 两组地支合起来", c)
    facts_start = source.index("// 东亚诸术(算命学")
    facts_end = source.index("export function buildLocalBaziResult", facts_start)
    block = source[a:b] + source[c:d] + source[facts_start:facts_end]
    # All newly inserted bytes match the reference. Normalize only its line ends
    # to the existing vendored file's CRLF convention.
    block = block.replace("\r\n", "\n").replace("\n", "\r\n").encode("utf-8")
    anchor = b"export function buildLocalBaziResult(params){"
    if before.count(anchor) != 1:
        raise ValueError("Bazi insertion anchor changed")
    after = before.replace(anchor, block + anchor)
    bazi.write_bytes(after)
    metadata["bazi"] = {"beforeSha256": sha(before), "updatedSha256": sha(after), "referenceSha256": sha(source.encode("utf-8")), "inserted": block.decode("utf-8")}
current = bazi.read_bytes()
if b"export function parseGeoDegrees(" not in current:
    old = b"function parseGeoDegrees("
    new = b"export function parseGeoDegrees("
    if current.count(old) != 1:
        raise ValueError("Coordinate fact export anchor changed")
    current = current.replace(old, new)
    bazi.write_bytes(current)
    metadata["bazi"]["substitutions"] = [{"from": old.decode(), "to": new.decode()}]
    metadata["bazi"]["updatedSha256"] = sha(current)

fengshui = ROOT / "web/src/platform/fengshui/zibai.js"
old = fengshui.read_bytes()
updated = (SRC / "components/fengshui/zibai.js").read_bytes()
if "fengshui" in existing:
    metadata["fengshui"] = existing["fengshui"]
    if sha(old) != metadata["fengshui"]["updatedSha256"]:
        raise ValueError("Shared purple-white engine changed since port")
else:
    changes = []
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, old, updated, autojunk=False).get_opcodes():
        if tag == "equal":
            continue
        changes.append({"start": j1, "end": j2, "before": base64.b64encode(old[i1:i2]).decode(), "after": base64.b64encode(updated[j1:j2]).decode()})
    metadata["fengshui"] = {"beforeSha256": sha(old), "updatedSha256": sha(updated), "source": "components/fengshui/zibai.js", "changes": changes}
    fengshui.write_bytes(updated)
META.write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8")
print("Ported three pure modules; added two Bazi facts exports with reversible provenance.")

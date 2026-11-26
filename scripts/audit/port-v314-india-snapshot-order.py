"""Port the reference's two early sign-format declarations without replacing the builder."""
from pathlib import Path
import hashlib
import json
import sys

root = Path(__file__).resolve().parents[2]
source_path = 'astrostudyui/src/components/astro/IndiaChart.js'
reference = (Path(sys.argv[1]) / source_path).read_bytes()
source = reference.decode('utf-8').replace('\r\n', '\n')
target_path = 'web/src/ai/original/eastern/indiaSnapshot.ts'
target = root / target_path
before = target.read_bytes().decode('utf-8')
newline = '\r\n' if '\r\n' in before else '\n'
start = source.index('\tconst SIGN_CN_S = ', source.index('export function buildJyotishSnapshotLines'))
end = source.index('\n', source.index('\tconst scS = ', start)) + 1
declarations = source[start:end].replace('\n', newline)
early_anchor = '\tconst out = {};' + newline
late_anchor = '\tconst arg = j.arudha && j.arudha.argala;' + newline
function_start = before.index('export function buildJyotishSnapshotLines')
if before.index(declarations, function_start) < before.index(early_anchor, function_start):
    before = before.replace(declarations, '', 1).replace(late_anchor, declarations + late_anchor, 1)
assert before.count(declarations) == 1
after = before.replace(declarations, '', 1)
index = after.index(early_anchor, function_start)
after = after[:index] + declarations + after[index:]
if target.read_bytes() != after.encode('utf-8'):
    # OPEN_EXISTING avoids replacing a tracked source or its Windows ACL.
    with target.open('r+b') as output:
        output.write(after.encode('utf-8'))
        output.truncate()
sha = lambda value: hashlib.sha256(value).hexdigest()
metadata = dict(sourcePath=source_path, sourceSha256=sha(reference), targetPath=target_path,
                declarations=declarations, earlyAnchor=early_anchor, lateAnchor=late_anchor,
                beforeSha256=sha(before.encode()), afterSha256=sha(after.encode()))
(root / 'web/tests/fixtures/india-snapshot-order-v314-source.json').write_text(
    json.dumps(metadata, ensure_ascii=False, indent=2), encoding='utf-8')
print('Moved the two exact reference declarations before their first use.')

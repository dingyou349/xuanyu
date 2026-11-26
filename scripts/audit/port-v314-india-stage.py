"""Keep source SBC/Tripataki geometry; adapt controls, sizing and accessibility."""
from pathlib import Path
import hashlib
import json
import sys

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(sys.argv[1]) / 'astrostudyui/src/components/astro'
meta = {'schema': 1, 'files': {}}
for name in ['IndiaSbcChart', 'IndiaTripatakiChart']:
    raw = (SRC / (name + '.js')).read_bytes()
    text = raw.decode('utf-8')
    operations = []
    eol = '\r\n' if '\r\n' in text else '\n'

    def sub(before, after):
        global text
        count = text.count(before)
        if count < 1:
            raise ValueError(f'{name}: missing adaptation {before}')
        text = text.replace(before, after)
        operations.append({'from': before, 'to': after, 'count': count})

    sub("import { indiaChartShouldUpdate } from './IndiaSouthChart';", "import { Button as ShadcnButton } from '../../components/ui/button';")
    sub(f"import './{name}.less';", "import './india-stage.css';")
    scu = 'INDIA_SBC_SCU_KEYS' if name == 'IndiaSbcChart' else 'INDIA_TRIPATAKI_SCU_KEYS'
    sub(f'\tshouldComponentUpdate(nextProps){{{eol}\t\treturn indiaChartShouldUpdate(this, nextProps, {scu});{eol}\t}}', '\tconstructor(props){ super(props); }')
    if name == 'IndiaSbcChart':
        sub('style={{ width: size, height: size }}', 'role="group" aria-label="全吉盘 SBC" style={{ width: "100%", maxWidth: size, aspectRatio: "1", height: "auto" }}')
        sub('key={x.ringIndex}\r\n', 'key={x.ringIndex} tabIndex={0}\r\n')
        sub("'(牛宿 Abhijit)' : ''}`}", "'(牛宿 Abhijit)' : ''} · ${(transitByNak[x.nak28] || []).join('/')}`}")
        sub("className={MALEFIC[pid] ? 'is-mal' : 'is-ben'}", "className={MALEFIC[pid] ? 'is-mal' : 'is-ben'} title={MALEFIC[pid] ? '凶曜' : '吉曜'}")
    else:
        sub('data-clip-strict-text=""', 'data-clip-strict-text="" role="group" aria-label="三旗盘 Tri-patākī"')
        sub('<button', '<ShadcnButton unstyled')
        sub('</button>', '</ShadcnButton>')
        sub('key={o.v} type="button"', 'key={o.v} type="button" aria-pressed={(this.props.center || "moon") === o.v}')
        sub('key={m.month}', 'key={m.month} aria-pressed={i === mi} aria-label={`第${m.month}月，净分 ${net}`}')
        sub("title={`${r.planetLabel || r.planet} 第${r.house}宫", "tabIndex={0} title={`${r.planetLabel || r.planet} 第${r.house}宫 · ${r.blocked ? '遮' : r.effective ? '有效吉' : r.good === false ? '凶' : '中'}")
        sub('<span className="horosa-india-tripataki-house">{r.house}</span>', '<span className="horosa-india-tripataki-house">{r.house}</span><small>{r.blocked ? "遮" : r.effective ? "吉" : r.good === false ? "凶" : "中"}</small>')
    target = f'web/src/renderers/vedic/{name}.jsx'
    result = ('// v314-india-stage-body-begin\n' + text).encode('utf-8')
    (ROOT / target).write_bytes(result)
    meta['files'][target] = {'source': f'components/astro/{name}.js', 'originalSha256': hashlib.sha256(raw).hexdigest(), 'portedSha256': hashlib.sha256(result).hexdigest(), 'operations': operations}
(ROOT / 'web/tests/fixtures/india-stage-v314-source.json').write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding='utf-8')
print('Ported SBC and Tripataki source geometry with reversible adaptations.')

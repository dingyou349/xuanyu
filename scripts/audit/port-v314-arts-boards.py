"""Keep the reference diagram geometry; adapt theme, props and accessibility."""
from pathlib import Path
import hashlib
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(sys.argv[1]) / "astrostudyui/src"
meta = {"schema": 1, "files": {}}
for folder, component, utility in [("eastasia", "EastAsiaBoard", "eastAsiaArts"), ("zhufang", "ZhufangBoard", "zhufangArts")]:
    original = f"components/{'dongya' if folder == 'eastasia' else folder}/{component}.js"
    raw = (SRC / original).read_bytes()
    source = raw.decode("utf-8")
    text = source
    operations = []

    def sub(before, after):
        global text
        count = text.count(before)
        if count < 1:
            raise ValueError(f"{component}: absent adaptation {before[:80]}")
        text = text.replace(before, after)
        operations.append({"from": before, "to": after, "count": count})

    eol = "\r\n" if "\r\n" in text else "\n"
    sub("import { watchChartAppearance } from '../../utils/chartDrawGuard';" + eol, "// CSS theme variables update without redrawing the geometry." + eol)
    sub("import * as AstroConst from '../../constants/AstroConst';" + eol, "// Use the application's semantic chart colors." + eol)
    sub(f"'../../utils/{utility}'", f"'../../platform/{folder}/{utility}.js'")
    sub("var(--horosa-accent)", "var(--xy-accent)")
    palette = re.search(r"function palette\(\)\{[\s\S]*?\r?\n\}", text).group()
    sub(palette, "function palette(){ return {stroke:'var(--xy-border-strong)',ink:'var(--xy-text)'}; }")
    sub("\tcomponentDidMount(){ this._detachAppearance = watchChartAppearance(()=>this.forceUpdate()); }" + eol, "\t// Theme colors follow CSS rather than a reference appearance subscription." + eol)
    sub("\tcomponentWillUnmount(){ if(this._detachAppearance){ this._detachAppearance(); this._detachAppearance = null; } }" + eol, "\t// No external appearance listener is retained." + eol)
    sub(f"export default class {component} extends React.Component {{", f"export default class {component} extends React.Component {{\n\tconstructor(props){{ super(props); }}")
    sub('className="horosa-plain-text-board"', 'className="arts-diagram" role="img" aria-label={label || tab}')
    for fill in ["var(--horosa-surface-solid, #14161b)", "var(--horosa-surface-solid, #fdfbf6)"]:
        if fill in text:
            sub(fill, "var(--xy-surface)")
    if folder == "eastasia":
        sub("const { model, tab, emptyReason } = this.props;", "const { model, tab, emptyReason, label } = this.props;")
        colors = {"#f4f1e8": "white", "#2a2a2a": "black", "#3b6db3": "blue", "#3e8f5a": "green", "#d6b13c": "yellow", "#c2402f": "red", "#2f8f8a": "cyan", "#7a4fa8": "purple"}
        for color, name in colors.items():
            sub(color, f"var(--xy-mewa-{name})")
        sub('<g key={pk.key}>', '<g key={pk.key} role="img" tabIndex={0} aria-label={`${pk.gua}，${pk.dir}，${pk.element}${hot ? "，流年八卦" : ""}${day ? "，出生日八卦" : ""}`}><title>{`${pk.gua} ${pk.dir} ${pk.element}${hot ? " · 流年" : ""}${day ? " · 出生日" : ""}`}</title>')
        sub('<g key={`${r}-${c}`}>', '<g key={`${r}-${c}`} role="img" tabIndex={0} aria-label={`${v}${color}${hot ? "，标记" : ""}`}><title>{`${v}${color}${hot ? " · 标记" : ""}`}</title>')
    else:
        sub("const { tab, local, remote } = this.props;", "const { tab, local, remote, label } = this.props;")
        sub("const DESIGN = '#c2402f';", "const DESIGN = 'var(--xy-seal)';")
        sub("pGates.has(g) && dGates.has(g) ? ACCENT", "pGates.has(g) && dGates.has(g) ? 'var(--xy-gold)'")
        sub('<g key={key}>', '<g key={key} role="img" tabIndex={0} aria-label={`${HD_CENTER_CN[key]}，${defined ? "有定义" : "无定义"}`}><title>{`${HD_CENTER_CN[key]} · ${defined ? "有定义" : "无定义"}`}</title>')
    # Values remain readable ink; chart marks continue to carry semantic color.
    before_text = re.findall(r'<text[^>]*fill=\{ACCENT\}[^>]*>', text)
    for tag in set(before_text):
        sub(tag, tag.replace("fill={ACCENT}", "fill={pal.ink}"))
    target = f"web/src/renderers/{folder}/{component}.jsx"
    header = f"// v3.14 diagram: {original}; SHA-256: {hashlib.sha256(raw).hexdigest()}\n// Theme and accessibility changes are reversible in arts-boards-v314-source.json.\n// v314-board-body-begin\n"
    result = (header + text).encode("utf-8")
    file = ROOT / target
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_bytes(result)
    meta["files"][target] = {"source": original, "originalSha256": hashlib.sha256(raw).hexdigest(), "portedSha256": hashlib.sha256(result).hexdigest(), "operations": operations}
(ROOT / "web/tests/fixtures/arts-boards-v314-source.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
print("Ported ten diagrams with source geometry, semantic themes, and readable labels.")

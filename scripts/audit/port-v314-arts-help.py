"""Port all twelve reference chapters and record every application adaptation."""
from pathlib import Path
import hashlib
import json
import sys

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(sys.argv[1]) / "astrostudyui/src"
meta = {"schema": 1, "files": {}}
for component, module in [("DongyaHelpDoc", "eastasia"), ("ZhufangHelpDoc", "zhufang")]:
    source = f"components/help/{component}.js"
    raw = (SRC / source).read_bytes()
    text = raw.decode("utf-8")
    ops = []

    def sub(before, after, optional=False):
        global text
        count = text.count(before)
        if not count:
            if optional:
                return
            raise ValueError(f"{component}: adaptation missing: {before}")
        text = text.replace(before, after)
        ops.append({"from": before, "to": after, "count": count})

    sub("from './helpDocStyle'", "from './helpBookParts'")
    sub(f"export function {'dongya' if module == 'eastasia' else module}CurrentTab(ctx)", f"export function {'dongya' if module == 'eastasia' else module}CurrentTab(ctx:any)")
    sub(".map((t)=>t.key)", ".map((t:any)=>t.key)")
    sub("resolveActive: (ctx)=>", "resolveActive: (ctx:any)=>")
    sub("extends Component{", "extends Component<{ctx?:any;compact?:boolean}>{")
    if module == "eastasia":
        sub("import { EAST_ASIA_TABS, EAST_ASIA_PAGE_SETTINGS } from '../../utils/eastAsiaSnapshot';", "import { EAST_ASIA_TABS } from '../../platform/eastasia/model';\nimport { eastAsiaSettingsStore as EAST_ASIA_PAGE_SETTINGS } from '../../platform/eastasia/settings';")
        sub("EAST_ASIA_PAGE_SETTINGS.load()", "EAST_ASIA_PAGE_SETTINGS.read()")
        sub("全部按出生资料在本机算出,不需要联网。", "按出生资料在本机计算。易卦星盘读取同一出生资料的真实本命星位,需要本机排盘服务。")
        sub("本命盘还没算出时,该页提示先在「占星」页排出本命盘(同一份出生资料)。", "本命盘还没算出时会显示计算状态;失败后可点「重试本命」,其余五门仍可读取。")
        sub("流年按今年取。", "流年按当前案例的临时选择取,未指定时按今年取。")
        sub("挂载时流年按今年取。", "挂载时沿用当前案例临时流年,未指定时按今年取。", optional=True)
    else:
        sub("import { ZHUFANG_TABS, ZHUFANG_PAGE_SETTINGS } from '../../utils/zhufangArts';", "import { ZHUFANG_TABS } from '../../platform/zhufang/model';\nimport { zhufangSettingsStore as ZHUFANG_PAGE_SETTINGS } from '../../platform/eastasia/settings';")
        sub("ZHUFANG_PAGE_SETTINGS.load()", "ZHUFANG_PAGE_SETTINGS.read()")
        sub("约 8 秒后自动重试", "可点「重算诸方」手动重试")
    sub("改了即写回当前命盘并全页重算", "修改后点「确定」写回当前命盘并全页重算")
    sub("都提示先在「占星」页排出本命盘", "显示本命未算出的状态,可点「重试本命」", optional=True)
    sub("可单独改档,缺省跟本页左栏", "与本页左栏共用口径设置", optional=True)
    sub("挂载齿轮", "挂载设置")
    sub("缺省就是本页左栏记下的值", "与本页左栏共用保存的值")
    sub("本页左栏记下的值", "本页左栏保存的值", optional=True)
    sub("两项;", "两项及临时流年;", optional=True)
    sub("不跨会话记住", "仅当前会话与案例使用", optional=True)
    sub("「选项」(可折叠)", "设置区", optional=True)
    sub("(不可折叠)", "(修改后点确定)", optional=True)
    sub("金色", "强调色", optional=True)
    sub("描金", "强调描边", optional=True)
    sub("金底", "强调底色", optional=True)
    sub("金圈", "强调圆环", optional=True)
    sub("红色", "朱色", optional=True)
    sub("挂载时流年按今年取", "挂载沿用当前案例临时流年,未指定时按今年取", optional=True)
    target = f"web/src/renderers/help/{component}.tsx"
    header = f"// Full v3.14 help: {source}\n// Reversible application adaptations: arts-help-v314-source.json\n// v314-help-body-begin\n"
    encoded = (header + text).encode("utf-8")
    (ROOT / target).write_bytes(encoded)
    meta["files"][target] = {"source": source, "originalSha256": hashlib.sha256(raw).hexdigest(), "portedSha256": hashlib.sha256(encoded).hexdigest(), "operations": ops}
(ROOT / "web/tests/fixtures/arts-help-v314-source.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
print("Ported all 7 East Asian and 5 miscellaneous arts chapters with reversible adaptations.")

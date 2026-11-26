"""Apply declared local-control corrections after porting v3.14 help books.

Each replacement is reversible and tied to an actual component. This does not
record new reference expectations from the implementation under test.
"""
import hashlib
import html
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
HELP = ROOT / 'web/src/renderers/help'
changes = {}
metadata_path = ROOT / 'web/tests/fixtures/help-local-adaptations-v314.json'
previous = json.loads(metadata_path.read_text(encoding='utf8'))['files'] if metadata_path.exists() else {}

def correction(doc, source, before, after):
    changes.setdefault(doc, []).append({'from': before, 'to': after, 'evidence': source})

g = 'GuazhanHelpDoc'
source = 'web/src/renderers/liuyao/LiuYaoNativeBoard.tsx'
correction(g, source,
    '本页布局：<b>左栏</b>填起卦时间地点、选起卦方式、并设断卦口径；<b>中栏</b>为六爻盘',
    '桌面以参数、盘面、结果三栏呈现；手机先显示盘面，通过「参数」和「结果」打开对应面板。参数区填起卦时间地点、选起卦方式并设断卦口径；盘面为六爻盘')
correction(g, source,
    '起卦方式主面板有<b>时间起卦、整卦随机、蓍草起卦、逐爻随机、自定义起卦、直接选 64 卦</b>六类；「摇卦录入与更多起卦」面板另有<b>数字起卦、逐掷录入摇钱、米卦、掷骰、逐爻四态、测字笔画、声音外应、方位外应</b>八类，合计十四种入口。任选其一即生成本卦与动爻，成卦之后的装卦流程完全相同。',
    '「起卦方式」可选<b>时间卦、摇卦（三钱）、蓍草、数字卦、自定义经卦、直接输入六爻</b>。同区另有逐掷录入摇钱、整卦或逐爻随机，以及「更多起卦方式」中的米卦、掷骰、逐爻四态、测字笔画、声音外应、方位外应。输入须完整有效才生成本卦与动爻，成卦之后的装卦流程相同。当前没有按卦名搜索的 64 卦直选下拉，可用自定义经卦或直接输入六爻指定卦象。')
correction(g, source, '摇卦录入与更多起卦', '更多起卦方式')
correction(g, source, '断卦设置（流派）', '流派与设置')
correction(g, source, '仅装变爻', '仅显变爻')
correction(g, source, '起卦时刻、地点（经纬度/时区）、求测人性别', '起卦时刻、地点（经纬度/时区）')
correction(g, source, "{kv('卦象与动爻', '64 卦下拉直选 + 「初爻动 … 上爻动」六个勾选')}",
    "{kv('直接输入六爻', '初爻至上爻的 1/0 爻值与动爻序号，或用自定义经卦选择上下卦与动爻')}")
correction(g, source,
    '本页的时间、地点、性别与主命盘共用，改这里会同时改主命盘。',
    '本页从当前命盘或案例读取时地；在工作台修改后按当前工作台来源计算，保存时记录本次参数。')
correction(g, source,
    '<b>求测人性别</b>（未知 / 女 / 男）：仅作随盘记录，<b>不参与本页取用神</b>——占婚的男女之别由「占测事项」里的<b>婚姻(男测)／婚姻(女测)</b>两档决定（男以妻财为用、女以官鬼为用）。此处所选随快照带入 AI 分析、并随案例存档。默认显示主命盘的性别（新盘为男）；载入案例时按案例所记还原。',
    '本页没有独立求测人性别选择器；<b>占婚的男女之别</b>由「占测事项」里的<b>婚姻(男测)／婚姻(女测)</b>两档决定（男以妻财为用、女以官鬼为用），不把当前命主性别冒充求测对象。')
correction(g, source, '。底部快捷条的「再摇一卦」是同一动作', '；请在参数区操作')
correction(g, source, '直接选 64 卦 + 勾动爻', '直接输入六爻 + 动爻序号')
correction(g, source, '在「卦象与动爻」下拉里按卦名/宫/五行搜索直接选定本卦', '在「直接输入六爻」填写初爻至上爻六个 1/0 值；1 为阳，0 为阴')
correction(g, source,
    '经文由内置卦辞库提供；取过一次即本地留存，离线或取数失败时仍可看到上次内容',
    '经文取自随包卦库；资源尚未载入或取数失败时明确显示「经文未取数」，不会把上一卦的经文当成本卦')
correction(g, source,
    '底部快捷功能条八个按钮：<b>时间卦 / 再摇一卦 / 数字卦 / 自定义 / 蓍草起卦 / 保存 / 载入 / AI助手</b>（速查类信息一律常驻右栏标签，快捷条只放动作）。「载入」打开事盘列表，可把存过的卦连同设置调回。「再摇一卦」与左栏「整卦随机」是同一动作：点一下开始翻动，按钮变成「停止随机」；再点一下（或点左栏「停止随机」）才定卦。',
    '起卦操作集中在参数区。顶栏「保存」把当前卦保存为案例，顶栏 AI 入口前往分析页；载入已有案例使用档案列表。手机的参数、结果面板保留同一套内容。整卦随机点一下开始翻动，再点「停止随机」才定卦。')
correction(g, source,
    '直选 64 卦而本次未取过干支时会自动按左栏时刻补取一次；仅在取历法失败（如离线）时：直选卦干支为空；其余起卦法卦照样落定，日辰月建沿用上一次的（会弹提示「这一时刻的农历没能算出来,日辰月建沿用上一次的」）；时间卦不更新。旺衰、旬空、日月引动、六神、神煞随之是旧时刻或空白，恢复联网后改一次时间或点「时间起卦」即重取',
    '按当前时地计算历法与干支；输入无效或未取得历法时显示原因，不以另一时刻的日辰月建补成当前结果。请修正输入后重新计算')
correction(g, source, '离线或取数失败时读本地留存的上次卦辞；仍无则该页留空，重试即恢复', '随包卦库取数失败时显示「经文未取数」与失败原因，保留实际卦象，不生成替代经文')
correction(g, 'web/src/shell/TopBarActions.tsx; web/src/App.tsx', '左栏底部「保存」按钮，或底部快捷条的「保存」', '顶栏「保存」；保存为案例时使用当前已完成的卦象与流派与设置')
correction(g, 'web/src/shell/TopBarActions.tsx', '底部快捷条「AI助手」一键跳转；跳转后本页盘已在可挂载之列', '顶栏 AI 入口前往分析页；选择当前案例与六爻技法后，核对实际挂载正文再发送')
correction(g, source, '按「卦名-所属宫-宫五行」整串匹配，故可输卦名、也可输宫名或五行筛选', '当前没有按卦名搜索入口；可用自定义经卦按上下卦指定')
correction(g, source, '下方「初爻动 … 上爻动」六个勾选框手动指定动爻，可多选', '在「动爻」输入框填写 1 至 6 的爻序，可用逗号分隔多个动爻')
correction(g, source, '直选卦时动爻先清空（需自行勾选）；已有干支时不重算干支（沿用当前时刻），本次进入还没取过干支则自动按左栏时刻补取一次，六神、旬空、旺衰、神煞照常出', '六爻值与动爻序号须有效；历法和旺衰始终按当前时地计算，旧案例中已保存的卦象保持不变')
correction(g, source, '下拉右侧清除即清盘：卦象、动爻、上下卦、报数、干支与卦辞一并清空', '清空或填错六爻输入时显示输入错误，不把不完整卦象送入分析')
correction(g, source, '六爻须已齐备才可勾动爻；卦被清空时勾选无效；随机翻动中动爻勾选置灰', '六爻须已齐备；逐爻四态与随机起卦在六爻完整落定后才提交结果')

t = 'TaiyiHelpDoc'
source = 'web/src/renderers/taiyi/TaiYiNativeBoard.tsx'
correction(t, source, '任一格改毕即按新时刻重排，无须再确认', '编辑时地后按「确定」应用；草稿未确认时保留当前盘')
correction(t, source, '按一下 − 或 ＋ 即按所选步长挪动并即刻重排；「此刻」取当下时刻；「确定」按当前时刻强制重排', '按 − 或 ＋ 调整所选步长，「此刻」填入当前时刻；按「确定」应用当前时地并重排')
correction(t, source, '男 / 女 / 未知（仅非命法盘有「未知」一档）', '男 / 女')
correction(t, source, '选「未知」时命式一路按「男」处理；此项同时写入本人性别字段，供跨技法调用', '性别随当前太乙参数保存，命法按明确的男或女取顺逆')
correction(t, source, '更改任一设置即触发<b>整盘重算</b>，盘面、右栏与交给 AI 的内容同步刷新。', '计算设置变更会更新盘面与结果；盘面标注只改变显示。时间地点草稿需按「确定」应用。六条流派轴控制计神方向、文昌重留、客算间辰、三基起宫、游神方向、始击坐标。')
correction(t, source, '右栏「太乙信息」分页签陈列结果，部分页签按盘式与输出动态出现。', '右栏以概览、十六宫、神煞、八门、断法、数理与命法等分区陈列结果，部分页签按盘式与输出动态出现。「数理 / 格局 / 纳音」及「太乙核源码对验」提供细项核对。底部快捷栏可起盘、以此刻起局、保存、载入和打开 AI 助手。')

for before, after in [('选项·宫制','宫制'),('奇门流派·盘类','奇门盘类'),('奇门流派·相关人员','相关人员生年干'),('选项·贵人体系','六壬贵人法'),('太乙流派·时间基准','太乙时间基准')]:
    correction('SanshiHelpDoc', 'web/src/renderers/sanshi/SanShiOptions.tsx', before, after)
correction('AuxchartHelpDoc','web/src/renderers/auxiliary/transform/TransformChartPanel.tsx','右栏「变换设置」','参数区「变换」')
correction('AuxchartHelpDoc','web/src/shell/TopBarActions.tsx',
    '底部<b>「快捷功能」</b>条只放一个按钮 <b>「AI助手」</b>(跳转 AI 分析);',
    '桌面点击顶栏<b>「问 AI」</b>进入分析，手机端从顶栏「页面操作」进入。')
correction('AuxchartHelpDoc','web/src/shell/TopBarActions.tsx',
    '点「AI助手」解读或导出时,取的就是',
    '使用「问 AI」或「AI 导出」时，取的就是')
correction('LiurengHelpDoc','web/src/renderers/liureng/LiuRenWorkbench.tsx','性别右侧的「方盘 / 圆盘」下拉','性别右侧的「盘式」下拉，选方盘或圆盘')
correction('ZeriHelpDoc','web/src/renderers/zeri/ConditionBuilder.tsx','添加到列表','+ 添加条件')
correction('ZeriHelpDoc','web/src/renderers/zeri/QimenZeriPanel.tsx','编辑参数 ▼','编辑参数')
correction('ZeriHelpDoc','web/src/renderers/zeri/ZeriScanWorkbench.tsx','「开始搜索」','「找局」')
for before,after in [('三式设置','选项'),('奇门流派 · 盘式','奇门盘式'),('太乙流派 · 盘式','太乙计类'),('太乙流派 · 古法公式','太乙积年法')]:
    correction('SanshiHelpDoc','web/src/renderers/sanshi/SanShiOptions.tsx',before,after)
correction('SanshiHelpDoc','web/src/renderers/sanshi/SanShiUnitedPanel.tsx','事由预填「三式合一占断 + 占时」','保存名称与备注以当前保存表单为准')
correction('IndiaHelpDoc','web/src/renderers/vedic/VedicSettingsSidebar.tsx','流派与算法','星盘与算法')
correction('IndiaHelpDoc','web/src/renderers/vedic/vedicConstants.ts','座运中运分割','Chara 座运中运期长分割')
correction('IndiaHelpDoc','web/src/shell/TopBarActions.tsx',
    "{kv('底部快捷功能', '「AI助手」打开本页解读；「快捷功能」提供当前工作台的操作说明。保存、帮助和正文导出位于顶栏。')}",
    "{kv('AI 解读', '桌面点击顶栏「问 AI」打开本页解读，手机端从顶栏「页面操作」进入。保存、帮助和正文导出也位于顶栏。')}")
correction('IndiaHelpDoc','web/src/renderers/vedic/VedicUnifiedPrashnaPanel.tsx',
    '起卦是一次<b>显式动作</b>：点「起卦（此刻）」才把当下时刻冻结为问时；未起卦时下面的裁决卡一律不出现。',
    '问事是一次<b>显式计算</b>：在「冻结问事时刻」填写问时，选择流派与问数，再点「计算统一 Prashna」。未计算时不出现结果；改动输入即清除旧结果，须重新计算。')
correction('IndiaHelpDoc','web/src/renderers/vedic/VedicUnifiedPrashnaPanel.tsx',
    "{kv('起卦（此刻）', '把当下时刻一次性冻结成问时;已起卦后按钮变「重新起卦（此刻）」')}",
    "{kv('计算统一 Prashna', '按已填写的冻结问事时刻和所选流派计算，不自动把出生时刻改成当前时刻')}")
correction('IndiaHelpDoc','web/src/renderers/vedic/VedicUnifiedPrashnaPanel.tsx',
    "{kv('清除', '清掉已起的卦,回到未起卦态')}",
    "{kv('清除旧结果', '修改问时、问数、主题、宫始、主判宫或流派时自动清除旧结果，等待重新计算')}")
correction('IndiaHelpDoc','web/src/renderers/vedic/VedicUnifiedPrashnaPanel.tsx',
    '问时与问数=问事行为本身,冻结不可改;事项 / 宫始定法 / 主判宫头 / 流派 属占者的事后归类,已起卦时改它们会原地重判（保留原问时与原问数）',
    '所有输入均可修改；任何修改会使旧结果失效。核对冻结问时与各项参数后，再点「计算统一 Prashna」重新计算')
correction('IndiaHelpDoc','web/src/renderers/vedic/VedicUnifiedPrashnaPanel.tsx',
    '卡内一行注明所冻结的问时与问数,并标「时刻与问数已冻结」',
    '结果按本次已提交的问时与问数生成，输入更改后不会继续展示这份旧结果')
correction('IndiaHelpDoc','web/src/renderers/vedic/VedicUnifiedPrashnaPanel.tsx','问数（1–249）', 'KP 问数（1–249）')
correction('IndiaHelpDoc','web/src/renderers/vedic/VedicUnifiedPrashnaPanel.tsx','对应 KP 249 段之一 → 定问时上升。冻结后不可改','对应 KP 249 段之一 → 定问时上升；修改后须重算')
correction('IndiaHelpDoc','web/src/renderers/vedic/VedicUnifiedPrashnaPanel.tsx','可多选,至少留一个（全取消会自动回落 KP）','可多选,至少留一个；没有选中流派时不能计算')
for doc in ['DirectionHelpDoc','direction/chaptersDirectional','direction/chaptersTimelord']:
    if any(value in (HELP/f'{doc}.tsx').read_text(encoding='utf8') for value in ['星体宫位注记','星曜附带后天宫信息']):
        correction(doc,'web/src/renderers/astroSettings/ChartDisplayOptions.tsx','星体宫位注记','星曜附带后天宫信息')
correction('BaziHelpDoc','web/tests/helpers/helpControlParity.ts existing corrected-control contract',
    '藏干版本 = 分野加权','藏干版本选「分野加权」')
correction('BaziHelpDoc','web/tests/helpers/helpControlParity.ts existing corrected-control contract',
    '断命流派 · 主用流派','断命流派中的「主用流派」')
for doc, before, after in [
    ('AstrodataHelpDoc','导入为命盘','加入命盘'),
    ('AstrodataHelpDoc','跳至 __ / n','跳至'),
    ('DirectionHelpDoc','自定（每年度数）','自定义（每年度数）'),
    ('direction/chaptersDirectional','自定（每年度数）','自定义（每年度数）'),
]:
    if any(value in (HELP/f'{doc}.tsx').read_text(encoding='utf8') for value in [before,after]):
        correction(doc,'web/tests/helpers/helpControlParity.ts existing corrected-control contract',before,after)

# The local settings sidebar groups these controls under 起盘 / 口径 / 显示.
# Keep the reference prose independent and declare only the reviewed 5dd89095 edits.
bazi='BaziHelpDoc'; bazi_controls='web/src/renderers/BaZiSettingsSidebar.tsx; web/src/renderers/baziSettings/baziCalculationInput.ts'
correction(bazi,bazi_controls,
    '会触发<b>重新排盘</b>的只有五项：命宫起法 / 月律分野 / 南半球月令 / 藏干版本 / 起运精度；其余设置（含断命流派与全部显示开关）只重绘，不重算四柱。',
    '更改已应用的时间、地点，或调整性别、时间算法、晚子时，会重新排盘。')
correction(bazi,bazi_controls,
    '改动时间、地点、性别、时间算法、长生、神煞查法、晚子时任一项，同样重新取数排盘。',
    '「口径」里的起盘口径、长生、神煞查法和天医口径也会重新取数。主用流派切换主标注与专属判读。')
correction(bazi,bazi_controls,'左栏四个分区','八字参数分类')
correction(bazi,bazi_controls,
    "{kv('时间与地点', '出生时刻与出生地（常展开，不可折叠）')}",
    "{kv('起盘', '时间与地点、性别、时间算法、晚子时')}")
correction(bazi,bazi_controls,
    "{kv('起盘选项', '性别、时间算法、长生、神煞查法、天医口径、晚子时、命宫起法、月律分野、南半球月令、起运精度、藏干版本、生肖归属（十二项）')}",
    "{kv('口径', '命宫起法、月律分野、南半球月令、起运精度、藏干版本、生肖归属，以及主用流派、长生、神煞查法、天医口径')}")
correction(bazi,bazi_controls,
    "\t\t\t\t\t\t\t\t{kv('断命流派', '主用流派（只切主标注与该派专属块，不改四柱干支）')}\n",'')
correction(bazi,bazi_controls,
    '左栏「时间与地点」与「起盘选项」逐项：取值 / 默认 / 区别。',
    '「起盘」与「口径」各项的取值、默认值和区别。')
correction(bazi,bazi_controls,
    '右栏「五行力量」「格局·用神」综合呈现旺衰、格局与多派喜忌；其取用受左栏「断命流派中的「主用流派」」与部分起盘口径影响。',
    '右栏「五行力量」「格局·用神」综合呈现旺衰、格局与多派喜忌，取用受「口径」里的主用流派和部分起盘口径影响。')
correction(bazi,bazi_controls,
    '<div style={h}>断命流派中的「主用流派」</div>',
    '<div style={h}>主用流派</div>')
correction(bazi,bazi_controls,
    '左栏「断命流派」下拉，决定右栏以哪一派为主用并高亮；其余各派仍并列对照。',
    '「口径」里的「主用流派」决定右栏以哪一派为主用并高亮，其余各派仍并列对照。')
correction(bazi,bazi_controls,'起盘选项 · 神煞查法','口径 · 神煞查法')

def local_paragraph(doc, marker, after, evidence):
    old=[op['from'] for op in previous.get(doc,{}).get('operations',[]) if marker in op['from']]
    if len(old)==1:
        correction(doc,evidence,old[0],after)
        return
    text=(HELP/f'{doc}.tsx').read_text(encoding='utf8')
    match=[value for value in re.findall(r'<li style=\{li\}>(.*?)</li>', text) if marker in value]
    if len(match)!=1: raise ValueError(f'Ambiguous paragraph {doc}/{marker}')
    correction(doc,evidence,match[0],after)

local_paragraph('AstroHelpDoc','<b>回收站</b>',
    '<b>回收站</b>：本地档案删除后移入回收站，可恢复或彻底删除；清空回收站需再次确认。恢复时遇到同编号活动档案会保留为独立副本。云端档案删除不可恢复。删除前可下载 JSON 备份；当前档案列表没有删除日志找回入口。',
    'web/src/archive/ArchivePanel.tsx')
local_paragraph('AstroHelpDoc','<b>命主实况</b>',
    '<b>命主实况</b>：在 AI 分析页的本人或对方实况区填写当前命主的真实情况，是否注入本轮由对应开关决定；发送前预览可查看实际内容与字数。关闭注入后不发送。请按界面提供的备份范围保存，当前 AI 导出内容设置没有独立的「附命主实况」开关。',
    'web/src/AIPanel.tsx; web/src/shell/TopBarActions.tsx')
local_paragraph('AstroHelpDoc','本地存储空间不足：刚删除的几条',
    '<b>本地档案写入失败</b>：保留界面错误，先下载 JSON 备份并核对；当前没有「导出这些记录」的删除补救按钮。不要在尚未确认备份内容时继续清理。',
    'web/src/archive/ArchivePanel.tsx')
local_paragraph('AstroHelpDoc','本机存储像是被清空过',
    '<b>浏览器档案与本机数据库</b>：界面提示存在待处理浏览器修改时，先导出并核对，再使用「已保存备份，切换本机数据库」。浏览器原档案仍保留；当前没有「从最近的自动备份恢复」按钮。',
    'web/src/archive/ArchivePanel.tsx')
local_paragraph('AstroHelpDoc','<b>事盘补充</b>',
    '<b>事盘补充</b>：备注用于复盘与应期回填；性别与问测对象取各技法实际保存字段，本地档案列表没有统一的求测人性别控件。各技法的保存、载入或顶栏保存入口以当前页面为准。',
    'web/src/archive/ArchivePanel.tsx; web/src/shell/TopBarActions.tsx')
correction('GuazhanHelpDoc','web/src/renderers/liuyao/LiuYaoNativeBoard.tsx','经纬度与地点名、求测人性别、本卦','经纬度与地点名、本卦')

q='GuoLaoHelpDoc';e='web/src/renderers/qizheng/QiZhengStudio.tsx'
correction(q,'web/src/shell/TopBarActions.tsx',
    '底部快捷功能只有<b>「AI助手」</b>一键(跳 AI 分析);命例保存、AI 导出、帮助在页头。',
    '桌面点击顶栏<b>「问 AI」</b>打开当前盘的解读，手机端从顶栏「页面操作」进入。命例保存、AI 导出和帮助也位于页头。')
correction(q,e,
    '仅 Moira圆盘、天星择日 两式。相位多选·星曜筛选·庙旺标注·神煞筛选·格局档位·资料速查',
    '相位、星曜、庙旺和神煞设置随盘式提供。参数栏可打开「格局档位」和「资料速查」。')
correction(q,e,
    '弹窗内一条<b>「最低—最高」滑杆</b>:调的是<b>显示门槛</b>(要显示到多低层级的格局),不改判定规则、也不涉相位口径。滑杆下方实时写明「当前 N 档,显示格局档位 ≥ M」以及显示 / 命中的格局条数。',
    '弹窗中的<b>「最低—最高」滑杆</b>调整格局显示门槛。界面显示当前档位、筛选后的条数及总命中条数。')
correction(q,e,
    '下方分<b>政余喜格 / 政余忌格</b>两组标签列出命中格局(悬浮看说明),另有「察看项」收其余层级。',
    '每条格局标注吉、忌或平，并列出该盘的命中说明。')
correction(q,e,
    '此档位只作用于本弹窗的清单;右栏「格局」页恒列全部命中格局,不受滑杆影响。左栏「格局档位」按钮与盘面格局徽标是同一个弹窗的两个入口。',
    '从参数区的「格局档位」或判读区「速查研学」里的「格局」打开。档位滑杆只筛弹窗里的清单，判读区的「格局」页列出完整命中。')
correction(q,e,
    "{kv('与左栏「格局档位」', '此页恒列全部命中格局;档位滑杆只筛弹窗里的清单')}",
    "{kv('显示范围', '此页列出全部命中格局。档位滑杆只筛弹窗里的清单。')}")
correction(q,e,
    "{kv('本机记住', '命度、罗计、报时星、罗计取法、月孛取法、身宫法(自定身宫除外)、恒星岁差、推变法、古宿岁差、回归锚点:在七政页亲手改过的值本机记住,新命盘按它起')}",
    "{kv('随盘设置', '命度、罗计、报时星、身宫及宿度相关选项用于当前盘。使用赤道回归宿度制时可选择回归锚点。')}")
correction('AstroHelpDoc','web/src/shell/TopBarActions.tsx',
    '配置 AI 导出的段落与格式;「附命主实况」缺省关,打开后当前载入的已存命盘在本命 / 推运 / 命理类导出末尾附你为这张盘填写的命主实况(卜卦、择日、占卜术数等导出不附)',
    '配置当前技法 AI 导出的段落；与 AI 挂载共用内容选择。命主实况在 AI 分析页另行选择并预览，当前没有独立的实况导出开关')

xuanshi = 'XuanshiHelpDoc'
persons_panel = 'web/src/xuanshi/XuanShiPersons.tsx'
persons_graph = 'web/src/xuanshi/XuanShiPersonsGraph.tsx'
correction(xuanshi, persons_panel,
    '人物列传、玄学地图、故事专题', '人物列传、玄学地图、人物关系已应用的参数、故事专题')
correction(xuanshi, persons_panel, '人物关系的两个参数、', '')
correction(xuanshi, persons_panel,
    '点图上任一节点,即跳到本页并以该姓名检索', '在图谱或人物索引中选中人物，再点「查看列传」打开本页的人物详情。')
correction(xuanshi, persons_graph,
    '始终显示;缩小视野时字号自动补偿,保持可读', '总览优先显示高共现人物的姓名。放大图谱或选中人物可看到更多姓名，密集时自动避让。')
correction(xuanshi, persons_panel,
    "{kv('人物数', '取多少位高频人物,可填 20–200,默认 100;调大会纳入出现较少的人物,图更密、受力排布要多等片刻')}",
    "{kv('人物上限', '填写 20–200，默认 100。人数上限提高后，图谱可以纳入更多人物。')}")
correction(xuanshi, persons_graph,
    '滚轮缩放、拖空白处平移;初次出图自动缩放到整图落进视野',
    '桌面支持滚轮缩放和拖动空白处平移。手机默认允许页面滚动，点「拖动」后可平移和双指缩放，点「锁定」恢复页面滚动。图谱上方可放大、缩小和适应视图。')
correction(xuanshi, persons_panel,
    '跳到人物列传并以该姓名检索', '选中人物并高亮相邻节点，详情中可查看同案人物和各自的共现次数。')
correction(xuanshi, persons_panel,
    '点节点跳到人物列传,读他的相关玄学事件,确认这些同案是什么关系。',
    '点节点或在人物索引中按姓名查找。手机可从筛选栏的「找人物」进入索引。查看共现详情后，可点「查看列传」阅读相关史料。')
correction(xuanshi, persons_panel,
    '两个参数每次进页都回默认值(不记忆);取节点上限后,指向被裁掉人物的边会一并去掉,故边数会随人物数变化。',
    '应用成功的参数保存在本机。图谱只展示所选范围内两端都有节点的连线，连线数随筛选变化。')

def prose(value):
    # Literal JSX wrappers only; expressions are recorded separately in source operations.
    return html.unescape(re.sub(r'<[^>]*>', '', value))

def operation_prose(value):
    if not value:
        return ''
    if '{kv(' in value:
        match = re.fullmatch(r"\{kv\('([^']*)', '([^']*)'\)\}", value.strip())
        if not match:
            raise ValueError(f'Invalid kv adaptation: {value[:60]}')
        return ''.join(match.groups())
    return prose(value)

files = {name: value for name,value in previous.items() if name not in changes}
for doc, operations in changes.items():
    path = HELP / f'{doc}.tsx'
    text = path.read_text(encoding='utf8').replace('\r\n', '\n')
    old_operations={op['from']:op for op in previous.get(doc,{}).get('operations',[])}
    for op in operations:
        old=old_operations.get(op['from'])
        if old:
            if old['to']!=op['to']:
                if not old['to'] and op['from'] in text:
                    if text.count(op['from']) != old['count']:
                        raise ValueError(f'Adaptation count drift {doc}: {op["from"][:60]}')
                    text=text.replace(op['from'],op['to'])
                elif old['to'] and old['to'] in text: text=text.replace(old['to'],op['to'])
                elif op['to'] not in text: raise ValueError(f'Previous adaptation drift {doc}: {old["to"][:60]}')
            elif op['from'] in text and (not op['to'] or op['to'] not in text):
                count = text.count(op['from'])
                if count != old['count']:
                    raise ValueError(f'Adaptation count drift {doc}: {op["from"][:60]}')
                text = text.replace(op['from'],op['to'])
            op['count']=old['count']
            op['proseFrom'],op['proseTo']=operation_prose(op['from']),operation_prose(op['to'])
            continue
        count = text.count(op['from'])
        if not count and not op['to']:
            raise ValueError(f'Cannot infer count of removed adaptation {doc}: {op["from"][:60]}')
        if not count and op['to'] not in text:
            raise ValueError(f'Missing adaptation {doc}: {op["from"][:60]}')
        op['count'] = count or text.count(op['to'])
        if count: text = text.replace(op['from'], op['to'])
        op['proseFrom'],op['proseTo']=operation_prose(op['from']),operation_prose(op['to'])
    path.write_text(text, encoding='utf8', newline='\n')
    files[doc] = {'operations': operations, 'portedSha256': hashlib.sha256(text.encode()).hexdigest()}
metadata_path.write_text(json.dumps({'schema': 1, 'files': files}, ensure_ascii=False, indent=2)+'\n', encoding='utf8', newline='\n')
print('Applied reviewed help corrections:', ', '.join(files))

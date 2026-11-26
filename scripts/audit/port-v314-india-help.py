"""Port the complete reference India book and record explicit local UI adaptations."""
from pathlib import Path
import hashlib
import json
import sys

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(sys.argv[1]) / 'astrostudyui/src'
meta = {'schema': 1, 'files': {}}
for original, target in [('constants/indiaCalibreText.js', 'web/src/platform/india/indiaCalibreText.ts'), ('components/help/IndiaHelpDoc.js', 'web/src/renderers/help/IndiaHelpDoc.tsx')]:
    raw = (SRC / original).read_bytes()
    text = raw.decode('utf-8')
    operations = []

    def sub(before, after):
        global text
        count = text.count(before)
        if count < 1:
            raise ValueError(f'{original}: absent adaptation {before[:90]}')
        text = text.replace(before, after)
        operations.append({'from': before, 'to': after, 'count': count})

    if original.endswith('indiaCalibreText.js'):
        sub('export const INDIA_SHADBALA_APPROX = {', 'export const INDIA_SHADBALA_APPROX:Record<string,string> = {')
    if original.endswith('IndiaHelpDoc.js'):
        sub("import { MUTED, h, p, ul, li, card, ct, body, title, kv } from './helpDocStyle';", "import { MUTED, h, p, ul, li, card, ct, title } from './helpDocStyle';\nimport {kv} from './helpBookParts';\nconst body = {fontSize:13};")
        sub("'../../constants/indiaCalibreText'", "'../../platform/india/indiaCalibreText'")
        sub('class IndiaHelpDoc extends Component{', 'class IndiaHelpDoc extends Component<{ctx?:any;compact?:boolean}>{')
        sub('出生的当地钟面时间(年 / 月 / 日 / 时 / 分 / 秒 六格 + 纪元)。六格逐格输入时只更新显示,点「确定」才重算一次——避免一次输入连算六遍', '填写出生的当地日期与时间；点「确定」或离开输入框后重算。加减按钮按所选步长调整，公元前使用带负号的年份。')
        sub('搜索或选定地名后自动带出经纬度;时区随经纬度与日期自动校正,只改时区标签、不移动已填的钟面时刻', '在「地点」编辑城市名、经纬度并保存；出生时区由命盘资料提供，回显于时间标签。')






        sub('选 4 张时同屏 4 盘;各盘都由本命黄经直接细分得出,不逐张重排', '最多四张真实分盘，复用同源计算结果；更改岁差、宫制或交点时重新计算。每格可单独重试，隐藏页面停止未使用的请求。')
        sub('底部「快捷功能」栏只有「AI助手」一个按钮(跳 AI 分析);其他功能在页面上都有入口', '「AI助手」打开本页解读；「快捷功能」提供当前工作台的操作说明。保存、帮助和正文导出位于顶栏。')
        sub('重新计算时,中栏右上角只出现「更新中…」小标,旧盘留在原处(不清空、不弹满屏遮罩);只有首次起盘显示「计算中」占位', '重取期间保留上次实际盘面，并显示正在计算的说明；新结果到达前，旧盘不会写成新来源的 AI 快照。')
        sub('按当前所选的星、事件和范围写进印占快照,最多 200 条。本次开过印占页时,AI 挂载用页面那份快照:点过「行运」页签就带上这张表,没点过就不带;从没开过印占页时,挂载在后台现算一份(七星、入星座、90 天,自过运日期起)。', '按当前所选的星、事件和范围写进印占快照，最多 200 条并注明截断。AI 挂载与行运页共用保存的选择；未算出时在挂载中补算，已算出的同源结果直接复用。顶栏内容设置可勾选 Yoga 判定表、印占补充表与穿界时刻。失败后在行运页点「重试穿界」，不会自动循环重试。')
        sub('1 张=单列全宽,2 张及以上=两列网格(行数按张数自动)', '桌面 1 张为单列全宽，2—4 张为两列网格；手机改为纵向排列，保留全部盘面。')
        sub('按钮在「单盘」与「并列 2×2」两态间切换;下面的「盘式」等项随「中栏盘面」是否为本命盘显示(SBC / 三旗盘时收起),与单盘 / 并列无关——并列 2×2 时同样显示并作用于网格四格', '在「分盘框」切换单盘与并列(2x2)；关闭后恢复之前的单盘。南/北/东盘式、宫位参照、显示与相映选项作用于全部网格。')
        sub('选「本命盘」以外的盘面时,「盘式」与「显示方向」两项自动隐藏(它们只对本命盘有意义)', '盘式与显示方向用于本命盘及并列分盘；全吉盘与三旗盘保留各自布局。')
    result = ('// v314-india-help-body-begin\n' + text).encode('utf-8')
    (ROOT / target).write_bytes(result)
    meta['files'][target] = {'source': original, 'originalSha256': hashlib.sha256(raw).hexdigest(), 'portedSha256': hashlib.sha256(result).hexdigest(), 'operations': operations}
(ROOT / 'web/tests/fixtures/india-help-v314-source.json').write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding='utf-8')
print('Ported all India reference help chapters and shared calibre descriptions.')

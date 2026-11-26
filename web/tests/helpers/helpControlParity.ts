import * as fs from "node:fs";
import * as path from "node:path";

/**
 * 帮助文档 ↔ 真实控件一致性登记表（E10 / task-83）。
 *
 * 口径：从 web/src/renderers/help/*.tsx 机械抽取「点「X」」「「X」按钮/页签/下拉…」「顶栏「X」」三类
 * 控件指称 → 与本仓 UI 字面量语料（web/src 全部源码，排除 renderers/help，加 web/public 的 html/js）比对。
 * 凡在语料中找不到的 token，必须在本表登记且给出判定与证据，否则 help-controls-consistency.test.ts 立即失败。
 * 判定：concept=文档自身标题/组合式措辞；absent=本仓确实没有该控件；drift=功能在但标签是另一套写法（未修，见报告）；
 * renamed=本轮已把文档改成真实标签（token 必须已从文档消失，realLabel 必须存在于语料）。
 */

export type ControlVerdict = "concept" | "absent" | "drift" | "renamed";

export interface ControlParityEntry {
  token: string;
  verdict: ControlVerdict;
  note: string;
  realLabel?: string;
}

export const CONTROL_PARITY: readonly ControlParityEntry[] = [
  { token: "概览／化解", verdict: "concept", note: "并列引用两个结果页签；QiMenLensSidebar.tsx 分别提供概览与化解，不是名为概览／化解的单个控件" },
  { token: "七政+相位", verdict: "concept", note: "七政盘面加相位线的说明性名称；实际通过 QiZhengSettingsSidebar.tsx 的显示相位开关切换" },
  { token: "严格因子集 / 东点 / 宿命点", verdict: "concept", note: "并列引用三个独立开关；UranianDialPanel.tsx 的显示与读数区分别提供严格因子集、东点和宿命点" },
  { token: "中点列表 / 行星图解算 / 映点", verdict: "concept", note: "并列引用三个独立开关；UranianDialPanel.tsx 的 switchItem 分别控制中点列表、行星图解算与映点" },
  { token: "随机 N 爻", verdict: "concept", note: "N 是初至上的爻序占位；LiuYaoRandomCastPad.tsx 按六爻名称生成随机初爻等六个按钮" },
  { token: "断诀与应期", verdict: "concept", note: "GuazhanHelpDoc.tsx 同一本手册的章节名称，详解行引用该章节，不是盘面结果页签" },
  { token: "占类与古籍", verdict: "concept", note: "GuazhanHelpDoc.tsx 同一本手册的章节名称，详解行引用该章节，不是盘面结果页签" },
  { token: "信息·行年", verdict: "concept", note: "组合指称六壬信息页签中的行年内容；LiuRenRightDeck.tsx 的信息结果含本命及行年" },
  { token: "遁甲·用神 / 化解", verdict: "concept", note: "组合引用三式遁甲分论中的用神与化解内容；SanShiUnitedPanel.tsx 按分论名称生成结果小节" },
  { token: "{run}", verdict: "concept", note: "ZeriHelpDoc.tsx 的 FindSteps 参数占位；调用处分别传入具体找局按钮名，渲染时不会显示花括号" },
  { token: "生效范围", verdict: "concept", note: "帮助文档源码里的实现注释（AstroHelpDoc.tsx:10 的 // 「生效范围」列表…），不是界面控件" },
  { token: "接口与模型", verdict: "concept", note: "帮助文档自身分区/页签标题，此处为文档内交叉引用，不是可点控件" },
  { token: "技法挂载设置", verdict: "concept", note: "帮助文档自身分区/页签标题，此处为文档内交叉引用，不是可点控件" },
  { token: "古典深度", verdict: "concept", note: "帮助文档自身分区/页签标题，此处为文档内交叉引用，不是可点控件" },
  { token: "行星 · 角点", verdict: "concept", note: "AcgHelpV314.tsx 用此格式说明每条行星线的组成。实际打开 AcgPanel.tsx 的行星线选择，再分别勾选各星体的四个角点。" },
  { token: "资料范围", verdict: "concept", note: "帮助文档自身分区/页签标题，此处为文档内交叉引用，不是可点控件" },
  { token: "语言 · 快捷键 · 配色", verdict: "concept", note: "帮助文档自身分区/页签标题，此处为文档内交叉引用，不是可点控件" },
  { token: "右栏标签", verdict: "concept", note: "帮助文档自身分区/页签标题，此处为文档内交叉引用，不是可点控件" },
  { token: "纳迪·特殊盘", verdict: "concept", note: "帮助文档自身分区/页签标题，此处为文档内交叉引用，不是可点控件" },
  { token: "择时·流年", verdict: "concept", note: "帮助文档自身分区/页签标题，此处为文档内交叉引用，不是可点控件" },
  { token: "数据与口径", verdict: "concept", note: "帮助文档自身分区/页签标题，此处为文档内交叉引用，不是可点控件" },
  { token: "盘面读法", verdict: "concept", note: "帮助文档自身分区/页签标题，此处为文档内交叉引用，不是可点控件" },
  { token: "流派·传本设置", verdict: "concept", note: "帮助文档自身分区/页签标题，此处为文档内交叉引用，不是可点控件" },
  { token: "四化与运限", verdict: "concept", note: "帮助文档自身分区/页签标题，此处为文档内交叉引用，不是可点控件" },
  { token: "断法与类占 · 类占门类", verdict: "concept", note: "文档行文中的组合式指称（多控件连写 / 含 HTML 片段），非单一控件名" },
  { token: "时间与地点 / 卜卦人出生时间 / 选项", verdict: "concept", note: "文档行文中的组合式指称（多控件连写 / 含 HTML 片段），非单一控件名" },
  // 太乙页左栏两块的真实栏目标题（TaiYiNativeBoard 的「起盘时空」「起盘设置」），
  // 文档在「总览 → 页面布局与入口」里以「/」连写引用，属组合式指称。
  { token: "本命/流年<b>星点动态</b>", verdict: "concept", note: "文档行文中的组合式指称（多控件连写 / 含 HTML 片段），非单一控件名" },
  // 「流派叠层·显示」已补齐：ZiWeiSettingsSidebar.tsx 的「流派叠层（显示）」小节，
  // 六个开关（童限/三限/气数位/借宫/活盘/太岁入卦）全部接通渲染。按本表契约
  // 「界面已补上该控件时应删表项」移除登记。
  // ── 本轮已改名（文档侧已换成真实标签；旧 token 必须不再出现在帮助文档里）──
  { token: "藏干版本 = 分野加权", verdict: "renamed", realLabel: "藏干版本", note: "拆成「藏干版本」与「分野加权」两个真实标签（BaZiSettingsSidebar.tsx:460/:465）" },
  { token: "断命流派 · 主用流派", verdict: "renamed", realLabel: "主用流派", note: "位于八字参数「口径」页的「判读规则」" },
  { token: "自定（每年度数）", verdict: "renamed", realLabel: "自定义（每年度数）", note: "真实选项值见 ai/original/astro/primaryDirectionSync.ts:131，界面 aria 见 AstroPrimaryDirectionTable.tsx:416" },
  { token: "导入为命盘", verdict: "renamed", realLabel: "加入命盘", note: "astrodata 应用的真实按钮文案（web/public/astrodata/index.html 内 imported:'已成功加入命盘' / 加入命盘）" },
  { token: "跳至 __ / n", verdict: "renamed", realLabel: "跳至", note: "真实为「跳至」输入框 + 「第 k / n 页」文案（web/public/astrodata/index.html）" },
];

export const HELP_DIR_PARTS = ["web", "src", "renderers", "help"] as const;

/** 仓库根：vitest 下 cwd 可能是 web/ 或仓库根，两处都试（E5 教训：import.meta.url 在 vitest 里不是 file://）。 */
export function repoRoot(): string {
  const cwd = process.cwd();
  const candidates = [cwd, path.resolve(cwd, "..")];
  for (const base of candidates) {
    if (fs.existsSync(path.join(base, "web", "package.json"))) return base;
    if (fs.existsSync(path.join(base, "package.json")) && fs.existsSync(path.join(base, "src", "renderers", "help"))) return base;
  }
  throw new Error("repoRoot: 找不到 web/package.json，cwd=" + cwd);
}

export function helpDir(): string {
  const root = repoRoot();
  const direct = path.join(root, ...HELP_DIR_PARTS);
  return fs.existsSync(direct) ? direct : path.join(root, "src", "renderers", "help");
}

export function helpFiles(): string[] {
  return walkFiles(helpDir(), /\.tsx$/).map(file=>path.relative(helpDir(),file)).sort();
}

const VERB_PATTERN = "点击|点按|点|按下|打开|展开|收起|切到|切换到|进入|选|选择|勾选|输入|填";
const NOUN_PATTERN = "按钮|页签|标签|下拉|菜单|开关|入口|弹窗|对话框|图标|面板|卡片|表格|列表|搜索框|输入框";

export const CONTROL_PATTERNS: readonly RegExp[] = [
  new RegExp(`(?:${VERB_PATTERN})[「『“\"]([^「」『』“”\"]{1,20})[」』”\"]`, "g"),
  new RegExp(`[「『“\"]([^「」『』“”\"]{1,20})[」』”\"](?:${NOUN_PATTERN})`, "g"),
  new RegExp(`(?:顶栏|底栏|侧栏|右栏|左栏|页头|页脚)[「『“\"]([^「」『』“”\"]{1,20})[」』”\"]`, "g"),
];

/** 已显式声明「没有」的行不再计入（文档在说明缺失，不是谎称存在）。 */
export const DECLARED_ABSENT_LINE = /未接入|未提供|没有|不存在|不提供|暂不支持|不支持/;

export function normalizeToken(value: string): string {
  return value.replace(/<[^>]*>/g, "").replace(/[\s·、／/\-—_:：（）()「」『』“”\"…→×+]/g, "");
}

function walkFiles(dir: string, pattern: RegExp, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, pattern, acc);
    else if (pattern.test(entry.name)) acc.push(full);
  }
  return acc;
}

let corpusCache: string | null = null;
let normalizedCorpusCache: string | null = null;

/** UI 字面量语料：web/src 全部源码（排除 renderers/help）+ web/public 的 html/js/mjs。 */
export function uiCorpus(): string {
  if (corpusCache !== null) return corpusCache;
  const root = repoRoot();
  const srcRoot = fs.existsSync(path.join(root, "web", "src")) ? path.join(root, "web", "src") : path.join(root, "src");
  const publicRoot = path.dirname(srcRoot);
  const files = walkFiles(srcRoot, /\.(ts|tsx|js|jsx|mjs|cjs)$/).filter(
    (file) => !file.split(path.sep).join("/").includes("/renderers/help/"),
  );
  const publicDir = path.join(publicRoot, "public");
  if (fs.existsSync(publicDir)) files.push(...walkFiles(publicDir, /\.(html|js|mjs)$/));
  corpusCache = files.map((file) => fs.readFileSync(file, "utf8")).join("\n");
  return corpusCache;
}

export function uiCorpusHas(token: string): boolean {
  const corpus = uiCorpus();
  if (corpus.includes(token.replace(/<[^>]*>/g, ""))) return true;
  if (normalizedCorpusCache === null) normalizedCorpusCache = normalizeToken(corpus);
  return normalizedCorpusCache.includes(normalizeToken(token));
}

export interface ControlMention {
  file: string;
  line: number;
  token: string;
  text: string;
}

/** 机械抽取帮助文档里的控件指称（含已解析与被登记两类）。 */
export function controlMentions(): ControlMention[] {
  const dir = helpDir();
  const mentions: ControlMention[] = [];
  for (const file of helpFiles()) {
    const lines = fs.readFileSync(path.join(dir, file), "utf8").split("\n");
    lines.forEach((text, index) => {
      if (DECLARED_ABSENT_LINE.test(text)) return;
      const tokens = new Set<string>();
      for (const pattern of CONTROL_PATTERNS) {
        pattern.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = pattern.exec(text)) !== null) {
          const token = (match[1] || "").trim();
          if (token) tokens.add(token);
        }
      }
      for (const token of tokens) mentions.push({ file, line: index + 1, token, text: text.trim() });
    });
  }
  return mentions;
}

/** 语料里查不到、且未在 CONTROL_PARITY 登记的指称（门禁的真正杀伤面）。 */
export function unregisteredMentions(): ControlMention[] {
  const registered = new Set(CONTROL_PARITY.map((entry) => normalizeToken(entry.token)));
  return controlMentions().filter(
    (mention) => !uiCorpusHas(mention.token) && !registered.has(normalizeToken(mention.token)),
  );
}

export function entriesWithVerdict(verdict: ControlVerdict): ControlParityEntry[] {
  return CONTROL_PARITY.filter((entry) => entry.verdict === verdict);
}

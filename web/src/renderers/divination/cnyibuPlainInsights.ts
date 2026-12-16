import type { StudioPlainHighlight, StudioPlainInsightModel } from "../../components/workbench/StudioPlainInsightDeck";
import { CNYIBU_META, type CnyibuKind } from "./cnyibuMeta";
import { asRecord, asRecordList } from "./divinationTypes";

export type { CnyibuKind } from "./cnyibuMeta";

function firstNonEmpty(...vals: unknown[]): string {
  for (const v of vals) {
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number" && Number.isFinite(v)) return String(v);
  }
  return "";
}

type MetricTone = "accent" | "auspicious" | "warn" | "shift" | "neutral" | "caution";

interface ExtractedFacts {
  ready: boolean;
  headline?: string;
  metrics: Array<{ label: string; value: string; tone?: MetricTone }>;
  highlights: StudioPlainHighlight[];
  summaryLines: string[];
}

function extractRealFacts(kind: CnyibuKind, result: unknown, chart: unknown): ExtractedFacts {
  const chartRec = asRecord(chart);
  const r = result && typeof result === "object" && !Array.isArray(result)
    ? asRecord(result)
    : asRecord(chartRec.result);
  const p = asRecord(chartRec.params);
  const meta = CNYIBU_META[kind];

  if (kind === "jinkou") {
    const rows = asRecordList(r.rows);
    const ready = rows.length > 0;
    const labels = rows.slice(0, 4).map((row) => `${String(row.label || row.role || "")}:${String(row.ganZhi || row.value || "")}`.replace(/^:/, ""));
    const wudong = firstNonEmpty(r.wudong, r.dong, asRecord(r.summary).wudong);
    return {
      ready,
      headline: ready ? `金口四位：${labels.join(" · ")}` : "等待金口诀起课",
      metrics: ready
        ? [
            { label: "四位组合", value: labels.slice(0, 4).join(" / "), tone: "accent" },
            { label: "地分 / 月将", value: `${firstNonEmpty(r.difen, p.difen, "暂无数据")} / ${firstNonEmpty(r.yuejiang, "暂无数据")}` },
            { label: "五动 / 动象", value: wudong || "见课内生克" },
            { label: "分论段数", value: `${Array.isArray(r.sections) ? r.sections.length : 0} 段` },
          ]
        : [{ label: "状态", value: "待起课", tone: "neutral" }],
      highlights: ready
        ? [
            {
              id: "jinkou-four",
              label: `四位排布：${labels.join(" · ")}`,
              badge: "干神将方",
              tone: "accent",
              detail: "从上到下依次对应人元（外来/求测）、贵神（贵忌神煞）、将神（事件本体）与地分（基础方位）。",
            },
            ...(wudong
              ? [{ id: "jinkou-dong", label: `课内动象：${wudong}`, badge: "五动三动", tone: "shift" as const, detail: "五动三动直指事件核心触发机制与来意，请结合专业研盘逐段断语细看。" }]
              : []),
          ]
        : [{ id: "jinkou-wait", label: "尚未起课", badge: "等待输入", tone: "neutral", detail: "请在左侧选择占时与地分后起课，系统按原版金口诀引擎实算四位与神将盘。" }],
      summaryLines: ready ? [`【大六壬金口诀】${labels.join(" · ")}`, wudong ? `动象：${wudong}` : ""].filter(Boolean) : [],
    };
  }

  if (kind === "geomancy") {
    const reading = asRecord(r.reading);
    const shield = asRecord(r.shield);
    const f16 = asRecordList(reading.figures16);
    const judge = firstNonEmpty(
      asRecord(r.judge).cn, asRecord(r.judge).name, asRecord(shield.judge).cn, asRecord(shield.judge).name,
      f16[14]?.nameZh, f16[14]?.nameEn,
    );
    const rw = firstNonEmpty(
      asRecord(r.rightWitness).cn, asRecord(r.rightWitness).name, asRecord(shield.rightWitness).cn,
      f16[12]?.nameZh, f16[12]?.nameEn,
    );
    const lw = firstNonEmpty(
      asRecord(r.leftWitness).cn, asRecord(r.leftWitness).name, asRecord(shield.leftWitness).cn,
      f16[13]?.nameZh, f16[13]?.nameEn,
    );
    const ready = Boolean(judge || rw || lw || f16.length > 0 || Array.isArray(r.mothers));
    return {
      ready,
      headline: judge ? `法官裁决：${judge}` : ready ? "地占盾盘与十二宫已生成" : "等待起占十六卦",
      metrics: ready
        ? [
            { label: "法官 (Judge)", value: judge || "见盾盘", tone: "accent" },
            { label: "右证人 (主方)", value: rw || "见盾盘" },
            { label: "左证人 (客/果)", value: lw || "见盾盘" },
            { label: "视图模式", value: "盾盘 / 十二宫" },
          ]
        : [{ label: "状态", value: "待起占", tone: "neutral" }],
      highlights: ready
        ? [
            {
              id: "geo-court",
              label: `法庭三核心：${rw || "右证"} + ${lw || "左证"} → ${judge || "法官"}`,
              badge: "裁决轴线",
              tone: "accent",
              detail: "右证人反映问卜者自身状态与起因，左证人反映外部形势与趋势，二者相合归于法官给出最终定性。",
            },
            {
              id: "geo-houses",
              label: "结合十二宫盘锁定具体人事领域",
              badge: "盾盘×宫盘",
              tone: "shift",
              detail: "问感情看 1/7 宫，问事业看 1/10 宫，问财务看 2/8 宫；切至专业研盘可切换盾盘、十二宫、行星轮与金字塔视图。",
            },
          ]
        : [{ id: "geo-wait", label: "请点击起占生成四母卦", badge: "等待起占", tone: "neutral", detail: "支持随机起占、手点十六行或指定四母卦，系统实时演算完整盾盘与十二宫。" }],
      summaryLines: ready ? [`【西方地占术】右证：${rw || "—"} · 左证：${lw || "—"} · 法官：${judge || "—"}`] : [],
    };
  }

  if (kind === "lingqijing") {
    const guaRec = asRecord(r.gua);
    const guaName = firstNonEmpty(r.guaName, r.name, guaRec.name, guaRec.title);
    const verdict = firstNonEmpty(r.verdict, r.jiXiong, guaRec.jiXiong, guaRec.level);
    const counts = r.counts ?? r.chess ?? guaRec.counts;
    const countText = Array.isArray(counts) && counts.length === 3 ? `上${counts[0]} · 中${counts[1]} · 下${counts[2]}` : "";
    const ready = Boolean(guaName || countText);
    return {
      ready,
      headline: guaName ? `得「${guaName}」${verdict ? `（${verdict}）` : ""}` : "等待掷十二枚灵棋",
      metrics: ready
        ? [
            { label: "命中卦名", value: guaName || "已成卦", tone: "accent" },
            { label: "吉凶定性", value: verdict || "见卦辞" },
            { label: "上/中/下棋", value: countText || "见盘面" },
          ]
        : [{ label: "卦系", value: "125 卦（5×5×5）", tone: "neutral" }],
      highlights: ready
        ? [
            {
              id: "lingqi-gua",
              label: `${guaName || "灵棋成卦"}${countText ? ` · ${countText}` : ""}`,
              badge: verdict || "已得卦",
              tone: verdict.includes("吉") || verdict.includes("上") ? "auspicious" : verdict.includes("凶") ? "warn" : "accent",
              detail: "上棋象天时与外部助力，中棋象自身执行与人事，下棋象根基与资源；对照盘面象曰与历代古注即可明辨进退。",
            },
          ]
        : [{ id: "lingqi-wait", label: "尚未掷棋", badge: "等待起卦", tone: "neutral", detail: "点击盘面掷棋或手动指定上/中/下棋数（0–4），即可定位 125 卦原文与晋唐古注。" }],
      summaryLines: ready ? [`【灵棋经】${guaName} ${countText} ${verdict}`.trim()] : [],
    };
  }

  if (kind === "wangji") {
    const raw = asRecord(r.raw);
    const zheng = firstNonEmpty(raw["正卦"]);
    const yun = firstNonEmpty(raw["運卦"], raw["运卦"]);
    const shi = firstNonEmpty(raw["世卦"]);
    const nian = firstNonEmpty(raw["年卦"]);
    const ready = Boolean(zheng || yun || shi || nian);
    return {
      ready,
      headline: ready ? `值年卦「${nian || zheng || "已排"}」 · 世卦「${shi || "—"}」` : "等待皇极经世起盘",
      metrics: ready
        ? [
            { label: "正卦 / 运卦", value: `${zheng || "—"} / ${yun || "—"}`, tone: "accent" },
            { label: "世卦 / 年卦", value: `${shi || "—"} / ${nian || "—"}` },
            ...(r.solarTerm ? [{ label: "节气", value: String(r.solarTerm) }] : []),
          ]
        : [{ label: "状态", value: "待起盘", tone: "neutral" }],
      highlights: ready
        ? [
            {
              id: "wangji-macro",
              label: `天道大周期：正卦 ${zheng || "—"} → 运卦 ${yun || "—"} → 世卦 ${shi || "—"}`,
              badge: "元会运世",
              tone: "accent",
              detail: "正卦与运卦定百年以上大时代基调，世卦定 30 年阶段格局，年卦主当年社会环境与流年节奏。",
            },
          ]
        : [{ id: "wangji-wait", label: "尚未生成皇极经世盘", badge: "等待起盘", tone: "neutral", detail: "请在左栏确认时间与历史年份后点击起盘。" }],
      summaryLines: ready ? [`【皇极经世】正卦 ${zheng} · 运卦 ${yun} · 世卦 ${shi} · 年卦 ${nian}`] : [],
    };
  }

  if (kind === "wuzhao") {
    const classic = asRecord(r.classic);
    const qi = asRecord(classic.qi);
    const positions = asRecordList(r.positions);
    const ready = positions.length > 0;
    const zhaoPair = ready ? `${firstNonEmpty(classic.zhaoElem, "—")}兆 ${firstNonEmpty(classic.zhiElem, "—")}支` : "";
    return {
      ready,
      headline: ready ? `五兆得「${zhaoPair}」${qi.zhaoWangshuai ? `（${String(qi.zhaoWangshuai)}）` : ""}` : "等待五兆起盘",
      metrics: ready
        ? [
            { label: "本兆·身支", value: zhaoPair, tone: "accent" },
            { label: "休王气势", value: firstNonEmpty(qi.zhaoWangshuai, "见判读") },
            { label: "起盘方式", value: firstNonEmpty(r.modeLabel, "实算") },
          ]
        : [{ label: "状态", value: "待起盘", tone: "neutral" }],
      highlights: ready
        ? [
            {
              id: "wuzhao-core",
              label: `${zhaoPair} · 旬首 ${firstNonEmpty(classic.xun, "—")}`,
              badge: firstNonEmpty(qi.zhaoWangshuai, "已成兆"),
              tone: "accent",
              detail: "以本兆五行与五乡（木火土金水乡）生克关系为主轴，再看孤虚关籥与类占条文直断具体事务。",
            },
          ]
        : [{ id: "wuzhao-wait", label: "尚未起五兆盘", badge: "等待起盘", tone: "neutral", detail: "选择干支、揲筮或以钱代筮后点击起盘，系统生成完整兆图与廿五式断辞。" }],
      summaryLines: ready ? [`【五兆占法】${zhaoPair} · ${firstNonEmpty(qi.zhaoWangshuai)} · ${firstNonEmpty(r.modeLabel)}`] : [],
    };
  }

  if (kind === "taixuan") {
    const tx = asRecord(r.taixuan);
    const gua = asRecord(tx.gua);
    const xh = asRecord(tx.xuanHead);
    const ready = Boolean(tx.gua || tx.zhou);
    const shouName = firstNonEmpty(gua.name, tx.zhou);
    return {
      ready,
      headline: ready ? `筮得「${shouName}」首${xh.judgment ? ` · ${String(xh.judgment)}` : ""}` : "等待太玄起筮",
      metrics: ready
        ? [
            { label: "当值玄首", value: shouName, tone: "accent" },
            { label: "休咎定性", value: firstNonEmpty(xh.judgment, "见赞辞") },
            { label: "起筮时段", value: firstNonEmpty(tx.period, "—") },
          ]
        : [{ label: "卦系", value: "81 首 · 729 赞", tone: "neutral" }],
      highlights: ready
        ? [
            {
              id: "taixuan-shou",
              label: `首辞：${firstNonEmpty(gua.text, shouName)}`,
              badge: firstNonEmpty(xh.judgment, "太玄首"),
              tone: "accent",
              detail: `方州部家：${firstNonEmpty(tx.head, "—")}；玄首关系：${firstNonEmpty(xh.relation, "—")}。单赞宜昼显、双赞宜夜藏。`,
            },
          ]
        : [{ id: "taixuan-wait", label: "尚未起太玄筮", badge: "等待起筮", tone: "neutral", detail: "确认时刻或起筮种子后点击起盘，系统按三进制揲筮生成四重玄首与命中赞辞。" }],
      summaryLines: ready ? [`【太玄数】${shouName}首 · ${firstNonEmpty(xh.judgment)} · ${firstNonEmpty(tx.head)}`] : [],
    };
  }

  if (kind === "jingjue") {
    const jj = asRecord(r.jingjue);
    const gua = asRecord(jj.gua);
    const ready = Boolean(jj.key && jj.gua);
    const verdict = firstNonEmpty(gua.verdict);
    return {
      ready,
      headline: ready ? `干卦「${firstNonEmpty(gua.name)}」${verdict ? ` · ${verdict}` : ""}` : "等待荆诀起课",
      metrics: ready
        ? [
            { label: "干卦", value: firstNonEmpty(gua.name, "—"), tone: "accent" },
            { label: "吉凶", value: verdict || "—", tone: verdict.includes("吉") ? "auspicious" : verdict.includes("凶") ? "warn" : "neutral" },
            { label: "卦键 / 关键词", value: `${firstNonEmpty(jj.key, "—")} · ${firstNonEmpty(gua.keyword, "—")}` },
          ]
        : [{ label: "状态", value: "待起课", tone: "neutral" }],
      highlights: ready
        ? [
            {
              id: "jingjue-gua",
              label: `${firstNonEmpty(gua.name)}（${firstNonEmpty(gua.keyword, verdict)}）`,
              badge: verdict || "十六卦",
              tone: verdict.includes("吉") ? "auspicious" : verdict.includes("凶") ? "warn" : "accent",
              detail: firstNonEmpty(gua.text, "切至专业研盘查看三十算三分余数与十六卦完整条文。"),
            },
          ]
        : [{ id: "jingjue-wait", label: "尚未起荆诀课", badge: "等待起课", tone: "neutral", detail: "点击起课或重起，以三十算三分定干卦与吉凶提示。" }],
      summaryLines: ready ? [`【荆诀】${firstNonEmpty(gua.name)} · ${verdict} · ${firstNonEmpty(gua.keyword)}`] : [],
    };
  }

  if (kind === "shenyishu") {
    const ss = asRecord(r.shenyishu);
    const jx = asRecord(ss.jixiong);
    const zk = asRecord(ss.zhuke);
    const ready = ss.total != null;
    const level = firstNonEmpty(jx.level);
    return {
      ready,
      headline: ready ? `总数 ${String(ss.total)} · ${level || "已成盘"}${ss.bagua ? `（${String(ss.bagua)}）` : ""}` : "等待神易数起盘",
      metrics: ready
        ? [
            { label: "总数", value: String(ss.total), tone: "accent" },
            { label: "吉凶等级", value: `${level || "—"}${jx.score != null ? ` (${String(jx.score)})` : ""}`, tone: level.endsWith("吉") ? "auspicious" : level.endsWith("凶") ? "warn" : "neutral" },
            { label: "连山 / 归藏 / 八卦", value: `${firstNonEmpty(ss.lianshan, "—")} / ${firstNonEmpty(ss.guicang, "—")} / ${firstNonEmpty(ss.bagua, "—")}` },
          ]
        : [{ label: "状态", value: "待起盘", tone: "neutral" }],
      highlights: ready
        ? [
            {
              id: "shenyishu-verdict",
              label: firstNonEmpty(jx.detail, level, "神易数成盘"),
              badge: level || "吉凶",
              tone: level.endsWith("吉") ? "auspicious" : level.endsWith("凶") ? "warn" : "accent",
              detail: firstNonEmpty(zk["結論"], "切至专业研盘可核对四柱数码、兵占三位、五行季令与神煞。"),
            },
          ]
        : [{ id: "shenyishu-wait", label: "尚未生成神易数盘", badge: "等待起盘", tone: "neutral", detail: "确认入式小时与五行季令后起盘，自动核算总数、主客与吉凶分论。" }],
      summaryLines: ready ? [`【神易数】总数 ${String(ss.total)} · ${level} · ${firstNonEmpty(jx.detail)}`] : [],
    };
  }

  const sections = asRecordList(r.sections);
  const mainTitle = firstNonEmpty(
    r.guaName,
    r.shouName,
    r.title,
    r.name,
    asRecord(r.zhiNianGua).name,
    asRecord(r.summary).title,
    sections[0]?.title,
  );
  const ready = Boolean(mainTitle || sections.length > 0 || Object.keys(r).length > 0);
  const timeStamp = firstNonEmpty(p.date && p.time ? `${String(p.date)} ${String(p.time)}` : p.date);
  const isManualOracle = kind === "xiaoliuren" || kind === "xiaochengtu";
  const waitTitle = kind === "xiaoliuren" ? "等待起课" : kind === "xiaochengtu" ? "等待起卦" : `${meta.title} · 待起盘`;
  const waitHint = kind === "xiaoliuren"
    ? "点击左侧盘面「立即起课」按当下占时起课，或展开顶栏「参数」录三数起课。"
    : kind === "xiaochengtu"
      ? "点击左侧盘面「立即起卦」即时成盘，或展开顶栏「参数」选择起卦法与用宫。"
      : "请在参数区确认占时或起卦条件后点击起盘。";

  return {
    ready,
    headline: mainTitle ? `${meta.title}：${mainTitle}` : waitTitle,
    metrics: [
      { label: "当前占法", value: meta.title, tone: "accent" },
      ...(timeStamp ? [{ label: "参考占时", value: timeStamp }] : []),
      ...(r.subBadge ? [{ label: "关键盘象", value: String(r.subBadge), tone: "auspicious" as const }] : []),
      ...(sections.length ? [{ label: "实算分论", value: `${sections.length} 段`, tone: "auspicious" as const }] : []),
      ...(!ready ? [{ label: "状态", value: isManualOracle ? (kind === "xiaoliuren" ? "待起课" : "待起卦") : "待起盘", tone: "neutral" as const }] : []),
    ],
    highlights: ready
      ? [
          {
            id: `${kind}-core`,
            label: mainTitle ? `本课主象：${mainTitle}` : `${meta.title}盘面已成`,
            badge: "已成盘",
            tone: "accent",
            detail: firstNonEmpty(r.detailNote, "请结合盘面格局与专业研盘分论核验细节。"),
          },
          ...(sections.slice(0, 2).map((sec, idx) => ({
            id: `${kind}-sec-${idx}`,
            label: firstNonEmpty(sec.title, `分论 ${idx + 1}`),
            badge: "分论",
            tone: "shift" as const,
            detail: firstNonEmpty(
              typeof sec.text === "string" ? sec.text.slice(0, 88) : "",
              typeof sec.content === "string" ? sec.content.slice(0, 88) : "",
              Array.isArray(sec.rows) && sec.rows.length
                ? asRecordList(sec.rows)
                    .slice(0, 3)
                    .map((row) => `${String(row.label ?? "")}${row.label ? "：" : ""}${String(row.value ?? "")}`)
                    .join("；")
                : "",
              "切至专业研盘可展开本段完整数据与原文。",
            ),
          }))),
        ]
      : [
          {
            id: `${kind}-wait`,
            label: kind === "xiaoliuren" ? "尚未起课" : kind === "xiaochengtu" ? "尚未起卦" : "尚未成盘",
            badge: "待起盘",
            tone: "neutral",
            detail: waitHint,
          },
        ],
    summaryLines: ready
      ? [
          `【${meta.title}】${mainTitle || (timeStamp ? `时刻 ${timeStamp}` : "当前盘面")}`,
          ...sections.slice(0, 4).map((sec) => `  · ${firstNonEmpty(sec.title, "分论")}`),
        ]
      : [],
  };
}

const MANUAL_CAST_KINDS = new Set<CnyibuKind>(["xiaoliuren", "xiaochengtu", "lingqijing"]);

export function buildCnyibuPlainModel(input: {
  kind: CnyibuKind;
  chart?: unknown;
  result?: unknown;
  extraTitle?: string;
}): { model: StudioPlainInsightModel; summaryText: string } {
  const meta = CNYIBU_META[input.kind];
  const facts = extractRealFacts(input.kind, input.result, input.chart);
  const title = input.extraTitle || meta.title;
  const hideAiBeforeCast = MANUAL_CAST_KINDS.has(input.kind) && !facts.ready;
  const askLabel = input.kind === "geomancy"
    ? "解析当前地占盾盘与裁决"
    : `直断本局${meta.title.replace(/（.*）/, "")}要义`;

  return {
    model: {
      eyebrow: `${title} · 简明解读`,
      headline: facts.headline || `${title} · 待起盘`,
      lead: meta.tagline,
      guideLine: meta.guideLine,
      metrics: facts.metrics,
      highlights: facts.highlights,
      primerTitle: meta.primerTitle,
      primerPoints: meta.primerPoints,
      aiPrompts: hideAiBeforeCast
        ? []
        : [
            {
              label: askLabel,
              prompt: meta.defaultPrompt,
            },
          ],
      proSwitchText: meta.proSwitchText,
    },
    summaryText: facts.summaryLines.join("\n"),
  };
}

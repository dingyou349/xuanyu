import { SMALL_DIVINATION_KEYS, smallDivinationCaseKey, buildSavedSmallDivinationContext } from './smallDivinationCase';
import { isOwnHuangjiCase, buildSavedHuangjiContext } from './huangjiCase';
import { isOwnSanshiCase, buildSavedSanshiContext, sanshiCaseForArchive } from './sanshiCase';
import { buildSavedTaiyiContext } from '../ai/savedTaiyiContext';
/**
 * AI 导出（顶栏「AI 导出」动作的唯一实现）。
 *
 * 数据来源只有一处：本仓 AI 快照仓库 `ai/techniqueSnapshots.ts` 里该技法的最后一次
 * 真实计算结果文本（原版同语义：只保存真实结果，空内容不覆盖）。没有快照时如实写出
 * 「暂无判读文本」，只用本次命盘参数组稿，**绝不编造判读内容**。
 *
 * 四个出口与顶栏菜单一一对应：复制 / TXT / Word / PDF：
 * - TXT：text/plain Blob 下载；
 * - Word：真实 docx，保留文档结构；
 * - PDF：生成可选择文字的 PDF，字体或生成失败时回退到打印视图。
 */
import { resolveTechniqueSnapshot, resolveTechniqueSnapshotForChart } from "../ai/techniqueSnapshots";
import { buildSavedNativeManticContext, savedNativeManticCaseKey } from '../ai/savedManticCaseContext';
import { sourceSignature } from "../ai/sourceIdentity";
import { collectMountedAiSnapshots } from "../ai/snapshotRegistry";
import { filterTechniqueContent } from "../ai/techniqueContentSettings";
import { kindLabelForKind } from "../renderers/result-shell/menuMeta";
import type { Chart } from "../types";
import { skillTextFromChart } from '../techniques/chartAdapter';
import { ASTRO_FERTILITY_READING_NOTE } from '../renderers/deck/astroChartDetailSettings';

export type AiExportFormat = "txt" | "word" | "pdf";
export type AiExportDelivery = "download" | "print" | false;

export interface AiExportDocument {
  /** 不含扩展名，已去掉文件系统非法字符。 */
  fileName: string;
  title: string;
  text: string;
  /** 是否取到了真实判读文本快照（false 时正文只含命盘参数）。 */
  hasSnapshot: boolean;
}

/** Auxiliary pages have a different identity from their shared quantitative host. */
export function buildAuxiliaryExportDocument(input:{subtab?:{id:string;label:string}|null;chart?:Chart|null;profileName?:string;now?:Date}):AiExportDocument|null{
  const subtab=input.subtab;
  if(!subtab||!['acg','locastro','mundane','babylon','transformchart','zodiacsystems','hellenastro','dwadasamsa','harmonic','draconic','relocation'].includes(subtab.id))return null;
  let chart=input.chart;
  if(subtab.id==='acg'||subtab.id==='locastro'){
    const map=chart?collectMountedAiSnapshots(sourceSignature(chart)).find(snapshot=>snapshot.id==='acg.map'):null;
    return assembleAiExportDocument({kind:'acg',label:subtab.label,chart,profileName:input.profileName,now:input.now},map?.text?.trim()||'');
  }
  if(subtab.id==='mundane'){
    const snapshot=resolveTechniqueSnapshot('mundane'),source=snapshot?.meta?.mundaneSource as Chart|undefined;
    chart=source&&snapshot?.meta?.sourceSignature===sourceSignature(source)?source:null;
  }
  return buildAiExportDocument({kind:subtab.id,label:subtab.label,chart,profileName:input.profileName,now:input.now,requireMatchingChart:true});
}

export const AI_EXPORT_MISSING_SNAPSHOT_TEXT =
  "（本技法暂无已保存的判读文本快照：以下仅列本次命盘参数，未生成任何判读内容。）";

/**
 * 技法中文名：唯一实现是 renderers/result-shell/menuMeta.kindLabelForKind
 * （菜单名 → domainRegistry 中文名 → kind）。这里只转出同一个函数引用，
 * 禁止在本文件另写一份映射（E13 门禁 result-shell-standards 会断言 === 同函数）。
 */
export const aiExportKindLabel = kindLabelForKind;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "horosa-ai-export";
}

function stamp(now: Date): string {
  return `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-${pad2(now.getHours())}${pad2(now.getMinutes())}`;
}

/** 命盘参数行：只写 chart.params 里真实存在的字段，不补默认值。 */
function chartParamLines(chart: Chart | null | undefined): string[] {
  if (!chart) return [];
  const params = (chart.params ?? {}) as unknown as Record<string, unknown>;
  const pick = (key: string): string =>
    params[key] === undefined || params[key] === null ? "" : String(params[key]);
  const lines: string[] = [];
  const birth = [pick("date"), pick("time"), pick("zone")].filter(Boolean).join(" ");
  if (birth) lines.push(`出生：${birth}`);
  const place = pick("cityName") || pick("place");
  if (place) lines.push(`地点：${place}`);
  const coords = [pick("latitude")||pick("lat"), pick("longitude")||pick("lon")].filter(Boolean);
  if (coords.length === 2) lines.push(`经纬：${coords[0]} / ${coords[1]}`);
  const gender = pick("gender");
  if (gender) lines.push(`性别：${gender}`);
  const hsys = pick("hsys");
  const zodiacal = pick("zodiacal");
  if (hsys || zodiacal) lines.push(`口径：宫制 ${hsys || "1"} · 黄道 ${zodiacal || "0"}`);
  if (chart.coreVersion) lines.push(`引擎：${chart.coreVersion}`);
  if (chart.calculatedAt) lines.push(`计算时间：${chart.calculatedAt}`);
  return lines;
}

export function aiExportFileName(
  kind: string,
  format: AiExportFormat,
  now: Date = new Date(),
): string {
  const extension = format === "word" ? "docx" : format;
  return `${sanitizeFileName(`玄语-${aiExportKindLabel(kind)}-${stamp(now)}`)}.${extension}`;
}

/**
 * 组稿：标题 + 档案/参数 + 判读正文（来自真实快照）。
 * 快照缺失时返回 hasSnapshot:false，正文用 AI_EXPORT_MISSING_SNAPSHOT_TEXT 明说。
 */
export function buildAiExportDocument(input: {
  kind: string;
  chart?: Chart | null;
  profileName?: string;
  now?: Date;
  /** A direction result must belong to the chart actually on screen. */
  requireMatchingChart?: boolean;
  label?: string;
}): AiExportDocument {
  const kind = input.kind || "astrology";
  const fromSkill = skillTextFromChart(input.chart);
  const skillTechnique = input.chart?.techniqueResult?.technique;
  if (fromSkill !== null && ((skillTechnique === 'astrochart' && ['astrology', 'natal', 'astrochart', 'astro'].includes(kind)) || skillTechnique === kind)) {
    const body = skillTechnique === 'bazi' ? filterTechniqueContent(kind, fromSkill) : fromSkill;
    return assembleAiExportDocument(input, body);
  }
  const snapshotKind=kind==='india'?'indiachart':kind==='wangji'?'huangji':kind==='sanshi'?'sanshiunited':kind;
  const smallKey = smallDivinationCaseKey(input.chart);
  if (input.chart?.recordType === 'case' && input.chart.kind === 'taiyi' && snapshotKind === 'taiyi') {
    const frozen = buildSavedTaiyiContext(input.chart);
    return assembleAiExportDocument(input, frozen.status === 'ready' ? frozen.content : '');
  }
  if (isOwnSanshiCase(input.chart) && snapshotKind === 'sanshiunited') {
    let frozen = buildSavedSanshiContext(input.chart);
    if (frozen.status !== 'ready' && !(input.chart?.result as any)?.schema) {
      try { frozen = buildSavedSanshiContext(sanshiCaseForArchive(input.chart as Chart, resolveTechniqueSnapshotForChart(snapshotKind, input.chart))); }
      catch { /* A missing or partial live result cannot stand in for a saved three-board case. */ }
    }
    return assembleAiExportDocument(input, frozen.status === 'ready' ? frozen.content : '');
  }
  if (isOwnHuangjiCase(input.chart) && ['wangji', 'huangji'].includes(snapshotKind)) {
    const frozen = buildSavedHuangjiContext(input.chart);
    return assembleAiExportDocument(input, frozen.status === 'ready' ? frozen.content : '');
  }
  if (smallKey && smallKey === snapshotKind) {
    const frozen = buildSavedSmallDivinationContext(input.chart, smallKey);
    return assembleAiExportDocument(input, frozen.status === 'ready' ? frozen.content : '');
  }
  const frozenKey = savedNativeManticCaseKey(input.chart);
  if (frozenKey && frozenKey === snapshotKind) {
    const frozen = buildSavedNativeManticContext(input.chart,frozenKey);
    return assembleAiExportDocument(input,frozen.status === 'ready' ? frozen.content : '');
  }
  const requireMatching=input.requireMatchingChart||['indiachart','heluo','guice','canping','wangji','huangji','sanshiunited'].includes(snapshotKind)||SMALL_DIVINATION_KEYS.includes(snapshotKind as typeof SMALL_DIVINATION_KEYS[number]);
  const candidate = requireMatching
    ? (input.chart ? resolveTechniqueSnapshotForChart(snapshotKind, input.chart) : null)
    : resolveTechniqueSnapshot(snapshotKind);
  // Require an explicit signature even for direction tabs not in the legacy
  // source-scoped registry, so an unscoped historic record cannot leak in.
  const snapshot = requireMatching && candidate?.meta?.sourceSignature !== sourceSignature(input.chart)
    ? null : candidate;
  const body = snapshot?.content?.trim() ?? "";
  return assembleAiExportDocument(input,body);
}

/** Shared document framing; explicit bodies never replace or mutate another technique's saved text. */
function assembleAiExportDocument(input: Parameters<typeof buildAiExportDocument>[0], body: string): AiExportDocument {
  const now = input.now ?? new Date();
  const kind = input.kind || "astrology";
  const label = input.label || aiExportKindLabel(kind);
  const lines: string[] = [
    `玄语 · AI 导出 —— ${label}`,
    `技法：${label}（${kind}）`,
  ];
  if (input.profileName) lines.push(`档案：${input.profileName}`);
  if (input.chart?.name && input.chart.name !== label) lines.push(`命盘：${input.chart.name}`);
  lines.push(...chartParamLines(input.chart));
  lines.push(`导出时间：${now.toISOString()}`);
  if (/^受孕期\(日月角距 /m.test(body)) lines.push(ASTRO_FERTILITY_READING_NOTE);
  lines.push("", "──────── 判读文本 ────────", "");
  lines.push(body || AI_EXPORT_MISSING_SNAPSHOT_TEXT);
  return {
    fileName: input.label ? `${sanitizeFileName(`玄语-${label}-${stamp(now)}`)}.txt` : aiExportFileName(kind, "txt", now),
    title: `玄语 · ${label}`,
    text: lines.join("\n"),
    hasSnapshot: Boolean(body),
  };
}

/** 复制：优先异步剪贴板，失败退化为 textarea + execCommand（旧桌面壳 / 无权限环境）。 */
export async function copyAiExportText(text: string): Promise<boolean> {
  if (!text) return false;
  const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
  if (clipboard?.writeText) {
    try {
      await clipboard.writeText(text);
      return true;
    } catch {
      /* 继续走兜底 */
    }
  }
  if (typeof document === "undefined") return false;
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "true");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = typeof document.execCommand === "function" ? document.execCommand("copy") : false;
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function triggerDownload(blob: Blob, fileName: string): boolean {
  if (typeof document === "undefined" || typeof URL === "undefined" || !URL.createObjectURL) {
    return false;
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  // 立刻 revoke 会让部分 WebView 拿不到内容，延后释放。
  setTimeout(() => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      /* ignore */
    }
  }, 0);
  return true;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** TXT：纯文本下载。 */
export function downloadAiExportText(doc: AiExportDocument): boolean {
  return triggerDownload(
    new Blob([doc.text], { type: "text/plain;charset=utf-8" }),
    aiExportFileNameFor(doc, "txt"),
  );
}

/** Word：与参考端使用相同的结构化文档渲染器，按需加载以免影响首屏。 */
export async function downloadAiExportWord(doc: AiExportDocument): Promise<boolean> {
  const { buildExportDocxBlob } = await import("./aiExportReference/aiExportDocRender.js");
  const output = await buildExportDocxBlob({ tech: doc.title, text: doc.text });
  const blob = new Blob([output], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  return triggerDownload(blob, aiExportFileNameFor(doc, "word"));
}

/** PDF：本地嵌入字体生成可搜索文本，不上传判读资料。 */
export async function downloadAiExportPdf(doc: AiExportDocument): Promise<boolean> {
  const { buildExportPdfVectorBlob } = await import("./aiExportReference/aiExportPdfVector.js");
  const blob = await buildExportPdfVectorBlob({ tech: doc.title, text: doc.text });
  return triggerDownload(blob, aiExportFileNameFor(doc, "pdf"));
}

/** PDF：打开打印视图并唤起系统打印对话框（选「另存为 PDF」）；弹窗被拦返回 false。 */
export function openAiExportPdf(doc: AiExportDocument): boolean {
  if (typeof window === "undefined") return false;
  const view = window.open("", "_blank", "width=880,height=1024");
  if (!view) return false;
  const html = [
    '<!DOCTYPE html><html><head><meta charset="utf-8" />',
    `<title>${escapeHtml(doc.title)}</title>`,
    "<style>@page{margin:18mm}body{font-family:Georgia,'Songti SC',serif;line-height:1.7;color:var(--xy-text)}",
    "h1{font-size:1.4em;border-bottom:1px solid #DDD2B9;padding-bottom:.4em}",
    "pre{white-space:pre-wrap;word-break:break-word;font-family:inherit}</style></head><body>",
    `<h1>${escapeHtml(doc.title)}</h1><pre>${escapeHtml(doc.text)}</pre>`,
    "<script>window.onload=function(){window.focus();window.print();}</script>",
    "</body></html>",
  ].join("");
  view.document.open();
  view.document.write(html);
  view.document.close();
  return true;
}

function aiExportFileNameFor(doc: AiExportDocument, format: AiExportFormat): string {
  const extension = format === "word" ? "docx" : format;
  const base = doc.fileName.replace(/\.(txt|docx?|pdf)$/i, "");
  return `${base}.${extension}`;
}

/** 区分下载与打印回退，让页面如实提示交付方式。 */
export async function exportAiDocument(
  doc: AiExportDocument,
  format: AiExportFormat,
): Promise<AiExportDelivery> {
  try {
    if (format === "txt") return downloadAiExportText(doc) ? "download" : false;
    if (format === "word") return await downloadAiExportWord(doc) ? "download" : false;
    if (await downloadAiExportPdf(doc)) return "download";
  } catch {
    if (format !== "pdf") return false;
  }
  return openAiExportPdf(doc) ? "print" : false;
}

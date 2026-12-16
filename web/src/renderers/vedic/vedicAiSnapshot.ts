/**
 * 印占本命盘的 AI 快照构造器（对齐星阙原版 IndiaChartMain 的 build*SnapshotText）。
 *
 * 契约（严禁造假）：文本只能来自 Rust JyotishEngine 的原生结果字段；
 * 任何原生缺块一律标注「未取数」，不得以本地估算或示例值补齐。
 */
import type { AiSnapshot } from "../../ai/snapshotRegistry";
import {
  asChartObject,
  asRecord,
  asRecordArray,
  extractVedicChartHouses,
  isVedicRecord,
  type VedicChartPoint,
  type VedicRecord,
} from "./vedicTypes";

const MISSING = "暂无数据";

const has = (value: unknown): boolean => value !== undefined && value !== null && value !== "";

const txt = (value: unknown): string => (has(value) ? String(value) : MISSING);

export function buildIndiaSnapshot(chartObj: unknown): AiSnapshot | null {
  if (!isVedicRecord(chartObj)) return null;
  const root = asChartObject(chartObj);
  const chart = root.chart ?? {};
  const jyotish = asRecord(root.jyotish) ?? {};
  const params = root.params ?? {};

  const objects: VedicChartPoint[] = Array.isArray(chart.objects)
    ? chart.objects.filter(
        (o): o is VedicChartPoint =>
          isVedicRecord(o) && typeof o.lon === "number" && Number.isFinite(o.lon),
      )
    : [];
  const houses: VedicChartPoint[] = extractVedicChartHouses(root);
  const hasJyotish = Object.keys(jyotish).length > 0;
  if (objects.length === 0 && !hasJyotish) return null;

  const lines: string[] = [];

  // 出生信息与盘制
  const birth = has(params.birth) ? String(params.birth) : MISSING;
  const zone = has(params.zone) ? `（时区 ${params.zone}）` : "";
  lines.push(`· 出生时刻：${birth}${zone}`);
  const vargaLabel = params.varga?.label || params.varga?.name;
  lines.push(
    `· 分盘/宫制/岁差：${txt(vargaLabel)} · ${txt(params.hsysLabel)} · ${txt(params.ayanamsaLabel)}`,
  );

  // 上升（仅认原生对象或 1 宫）
  const asc =
    objects.find((o) => o.id === "Asc" || o.id === "Ascendant") ||
    houses.find((h) => h && h.id === "House1");
  lines.push(
    asc
      ? `· 上升：${txt(asc.sign)}${typeof asc.signlon === "number" ? ` ${asc.signlon.toFixed(2)}°` : ""}`
      : `· 上升：${MISSING}`,
  );

  // 星曜位置与月宿位
  const nakshatras = asRecord(jyotish.nakshatras);
  if (objects.length) {
    const rows = objects.slice(0, 14).map((o) => {
      const nak = o.id ? asRecord(nakshatras?.[o.id]) : null;
      const nakText = nak && has(nak.name)
        ? `（宿 ${nak.name}${has(nak.label) ? `·${nak.label}` : ""} · pada ${txt(nak.pada)}）`
        : "";
      const signLongitude = typeof o.signlon === "number" && Number.isFinite(o.signlon)
        ? `${o.signlon.toFixed(2)}°` : MISSING;
      return `${txt(o.id)} ${txt(o.sign)} ${signLongitude}${nakText}`;
    });
    lines.push(`· 星曜位置：${rows.join("；")}`);
  } else {
    lines.push(`· 星曜位置：${MISSING}`);
  }

  // 五支（panchanga）
  const p = asRecord(jyotish.panchanga);
  if (p) {
    const vara = asRecord(p.vara);
    const tithi = asRecord(p.tithi);
    const nakshatra = asRecord(p.nakshatra);
    const yoga = asRecord(p.yoga);
    const karana = asRecord(p.karana);
    const parts = [
      has(vara?.label) ? `曜日 ${vara?.label}` : null,
      has(tithi?.name) ? `月相 ${tithi?.name}${has(tithi?.paksha) ? `（${tithi?.paksha}）` : ""}` : null,
      has(nakshatra?.name) ? `月宿 ${nakshatra?.name}${has(nakshatra?.pada) ? ` pada ${nakshatra?.pada}` : ""}` : null,
      has(yoga?.name) ? `瑜伽 ${yoga?.name}` : null,
      has(karana?.name) ? `半月日 ${karana?.name}` : null,
      has(p.sunrise) ? `日出 ${p.sunrise}` : null,
    ].filter(Boolean);
    lines.push(parts.length ? `· 五支：${parts.join(" / ")}` : `· 五支：${MISSING}`);
  } else {
    lines.push(`· 五支：${MISSING}`);
  }

  // 当前大运（Vimshottari）
  const dasha = asRecord(jyotish.dasha);
  const vimshottari = asRecord(dasha?.vimshottari);
  const current = asRecord(vimshottari?.current);
  if (current) {
    const lord = asRecord(current.lord);
    const range = has(current.start) || has(current.end) ? `（${txt(current.start)} → ${txt(current.end)}）` : "";
    lines.push(`· 当前大运：${txt(lord?.label || lord?.key)}${range}`);
  } else {
    lines.push(`· 当前大运：${MISSING}`);
  }

  // 八分（SAV）
  const ashtakavarga = asRecord(jyotish.ashtakavarga);
  const savRows = asRecordArray(ashtakavarga?.sarvaBySign).filter(
    (row): row is VedicRecord & { bindu: number } =>
      typeof row.bindu === "number" && Number.isFinite(row.bindu),
  );
  if (savRows.length) {
    const max = savRows.reduce((a, b) => (b.bindu > a.bindu ? b : a));
    const min = savRows.reduce((a, b) => (b.bindu < a.bindu ? b : a));
    const ninth = savRows[8];
    lines.push(
      `· 八分（SAV）：最高 ${txt(max.sign)} ${max.bindu} / 最低 ${txt(min.sign)} ${min.bindu}` +
        (ninth ? `；第 9 宫 ${ninth.bindu}` : ""),
    );
  } else {
    lines.push(`· 八分（SAV）：${MISSING}`);
  }

  // 六力（Shadbala Bphs）
  const shadbala = asRecord(jyotish.shadbalaBphs);
  if (shadbala) {
    const entries = Object.entries(shadbala).filter((entry): entry is [string, VedicRecord] =>
      isVedicRecord(entry[1]),
    );
    const weak = entries.filter(([, v]) => v.sufficient === false).map(([k]) => k);
    const pending = entries.filter(([, v]) => v.pending === true).map(([k]) => k);
    lines.push(
      `· 六力：${entries.map(([k, v]) => `${k} ${has(v.rupas) ? `${v.rupas} rupa` : ""}${v.sufficient === false ? "（不足）" : ""}`.trim()).join("；") || MISSING}`,
    );
    if (weak.length) lines.push(`· 六力不足：${weak.join("、")}`);
    if (pending.length) lines.push(`· 六力待补充项：${pending.join("、")}`);
  } else {
    lines.push(`· 六力：${MISSING}`);
  }

  // 原生缺失块（Rust partialErrors）
  const partialErrors = Array.isArray(jyotish.partialErrors) ? jyotish.partialErrors : [];
  if (partialErrors.length) {
    lines.push(`· 暂缺模块：${partialErrors.map(String).join("、")}`);
  }

  return {
    id: "india.chart",
    title: `印占本命盘${has(vargaLabel) ? `（${vargaLabel}）` : ""}`,
    text: lines.join(String.fromCharCode(10)),
  };
}

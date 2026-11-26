/**
 * 印占本命盘的 AI 快照构造器（对齐星阙原版 IndiaChartMain 的 build*SnapshotText）。
 *
 * 契约（严禁造假）：文本只能来自 Rust JyotishEngine 的原生结果字段；
 * 任何原生缺块一律标注「未取数」，不得以本地估算或示例值补齐。
 */
import type { AiSnapshot } from "../../ai/snapshotRegistry";

const MISSING = "未取数";

const has = (value: any): boolean => value !== undefined && value !== null && value !== "";

const txt = (value: any): string => (has(value) ? String(value) : MISSING);

export function buildIndiaSnapshot(chartObj: any): AiSnapshot | null {
  if (!chartObj || typeof chartObj !== "object") return null;
  const chart = chartObj.chart || {};
  const jyotish = chartObj.jyotish || {};
  const params = chartObj.params || {};

  const objects: any[] = Array.isArray(chart.objects)
    ? chart.objects.filter((o: any) => o && typeof o.lon === "number" && Number.isFinite(o.lon))
    : [];
  const houses: any[] = Array.isArray(chart.houses) ? chart.houses : [];
  const hasJyotish = jyotish && typeof jyotish === "object" && Object.keys(jyotish).length > 0;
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
    objects.find((o: any) => o.id === "Asc" || o.id === "Ascendant") ||
    houses.find((h: any) => h && h.id === "House1");
  lines.push(
    asc
      ? `· 上升：${txt(asc.sign)}${typeof asc.signlon === "number" ? ` ${asc.signlon.toFixed(2)}°` : ""}`
      : `· 上升：${MISSING}（原生结果未含 Asc/1 宫）`,
  );

  // 星曜位置与月宿位
  const nakshatras = jyotish.nakshatras && typeof jyotish.nakshatras === "object" ? jyotish.nakshatras : null;
  if (objects.length) {
    const rows = objects.slice(0, 14).map((o: any) => {
      const nak = nakshatras?.[o.id];
      const nakText = nak && has(nak.name)
        ? `（宿 ${nak.name}${has(nak.label) ? `·${nak.label}` : ""} · pada ${txt(nak.pada)}）`
        : "";
      const signLongitude = typeof o.signlon === "number" && Number.isFinite(o.signlon)
        ? `${o.signlon.toFixed(2)}°` : MISSING;
      return `${txt(o.id)} ${txt(o.sign)} ${signLongitude}${nakText}`;
    });
    lines.push(`· 星曜位置：${rows.join("；")}`);
  } else {
    lines.push(`· 星曜位置：${MISSING}（原生 chart.objects 为空）`);
  }

  // 五支（panchanga）
  const p = jyotish.panchanga;
  if (p && typeof p === "object") {
    const parts = [
      has(p.vara?.label) ? `曜日 ${p.vara.label}` : null,
      has(p.tithi?.name) ? `月相 ${p.tithi.name}${has(p.tithi.paksha) ? `（${p.tithi.paksha}）` : ""}` : null,
      has(p.nakshatra?.name) ? `月宿 ${p.nakshatra.name}${has(p.nakshatra.pada) ? ` pada ${p.nakshatra.pada}` : ""}` : null,
      has(p.yoga?.name) ? `瑜伽 ${p.yoga.name}` : null,
      has(p.karana?.name) ? `半月日 ${p.karana.name}` : null,
      has(p.sunrise) ? `日出 ${p.sunrise}` : null,
    ].filter(Boolean);
    lines.push(parts.length ? `· 五支：${parts.join(" / ")}` : `· 五支：${MISSING}`);
  } else {
    lines.push(`· 五支：${MISSING}`);
  }

  // 当前大运（Vimshottari）
  const current = jyotish.dasha?.vimshottari?.current;
  if (current && typeof current === "object") {
    const range = has(current.start) || has(current.end) ? `（${txt(current.start)} → ${txt(current.end)}）` : "";
    lines.push(`· 当前大运：${txt(current.lord?.label || current.lord?.key)}${range}`);
  } else {
    lines.push(`· 当前大运：${MISSING}`);
  }

  // 八分（SAV）
  const sav: any[] = Array.isArray(jyotish.ashtakavarga?.sarvaBySign) ? jyotish.ashtakavarga.sarvaBySign : [];
  const savRows = sav.filter((row: any) => row && typeof row.bindu === "number" && Number.isFinite(row.bindu));
  if (savRows.length) {
    const max = savRows.reduce((a: any, b: any) => (b.bindu > a.bindu ? b : a));
    const min = savRows.reduce((a: any, b: any) => (b.bindu < a.bindu ? b : a));
    const ninth = savRows[8];
    lines.push(
      `· 八分（SAV）：最高 ${txt(max.sign)} ${max.bindu} / 最低 ${txt(min.sign)} ${min.bindu}` +
        (ninth ? `；第 9 宫 ${ninth.bindu}` : ""),
    );
  } else {
    lines.push(`· 八分（SAV）：${MISSING}`);
  }

  // 六力（Shadbala Bphs）
  const shadbala = jyotish.shadbalaBphs && typeof jyotish.shadbalaBphs === "object" ? jyotish.shadbalaBphs : null;
  if (shadbala) {
    const entries = Object.entries(shadbala).filter(([, v]: [string, any]) => v && typeof v === "object");
    const weak = entries.filter(([, v]: [string, any]) => v.sufficient === false).map(([k]) => k);
    const pending = entries.filter(([, v]: [string, any]) => v.pending === true).map(([k]) => k);
    lines.push(
      `· 六力：${entries.map(([k, v]: [string, any]) => `${k} ${has(v.rupas) ? `${v.rupas} rupa` : ""}${v.sufficient === false ? "（不足）" : ""}`.trim()).join("；") || MISSING}`,
    );
    if (weak.length) lines.push(`· 六力不足：${weak.join("、")}`);
    if (pending.length) lines.push(`· 六力原生待完成项：${pending.join("、")}`);
  } else {
    lines.push(`· 六力：${MISSING}`);
  }

  // 原生缺失块（Rust partialErrors）
  const partialErrors: any[] = Array.isArray(jyotish.partialErrors) ? jyotish.partialErrors : [];
  if (partialErrors.length) {
    lines.push(`· 未取数模块：${partialErrors.map(String).join("、")}`);
  }

  return {
    id: "india.chart",
    title: `印占本命盘（Rust JyotishEngine 原生实算${has(vargaLabel) ? ` · ${vargaLabel}` : ""}）`,
    text: lines.join(String.fromCharCode(10)),
  };
}

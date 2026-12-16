import {filterTechniqueContent} from './techniqueContentSettings';
import { extractChartTechniqueContext, SUPPORTED_TECHNIQUES } from "../aiTechniqueContext";
import { listTechniqueSnapshots, resolveTechniqueSnapshotForChart } from "./techniqueSnapshots";
import type { Chart } from "../types";
import { validatePcChart } from "../pc/contract";
import { canonicalSourceValue, sourceSignature } from "./sourceIdentity";
import {directedFigureSettingsFingerprint} from '../direction/directedFigureSettings';
import { natalTimingSettingsFingerprint } from './natalTimingSettings';
import { progressionDateFingerprint } from './progressionSettings';
import { kinastroSettingsFingerprint } from './kinastroComputation';
import { xianqinSettingsFingerprint } from './xianqinMountSnapshot';
import { suzhanMountSettingsFingerprint } from './suzhanMountSettings';
import { cetianSettingsFingerprint } from './cetianMountSnapshot';
import { qizhengkinSettingsFingerprint } from './qizhengkinMountSnapshot';
import { babylonSettingsFingerprint } from '../platform/babylon/mountSnapshot';
import {mundaneSettingsFingerprint} from './mundaneMountComputation';
import { germanySettingsFingerprint, germanyUsesExternalPartner } from './germanyMountComputation';
import { archiveRevision } from '../archive/archiveRevision';
import { baziMountDayBoundaryFingerprint } from './baziMountSettings';
import { primaryMountSettingsFingerprint } from './primaryMountComputation';
import { divisionalSettingsFingerprint } from './divisionalMountComputation';
import { relocationMountSettingsFingerprint } from './relocationMountComputation';
import { transformedMountSettingsFingerprint } from './transformedMountComputation';
import { guolaoMountClockFingerprint } from './guolaoMountClock';
import { astroMountSettingsFingerprint } from './astroMountSettings';
import { predictiveMountClockFingerprint } from './predictiveMountClock';
import { indiaMountClockFingerprint } from './indiaMountSettings';
import { ziweiCustomSettingsFingerprint } from '../platform/zeri/ziweiCustomSettings';
import { huangjiSettingsFingerprint } from './huangjiMountSnapshot';
import { purePredictiveSettingsFingerprint } from './purePredictiveMountSettings';
import { buildDerivedMountAggregate, DERIVED_MOUNT_PARTS, withDerivedMountDependencies, type DerivedMountPart } from './derivedMountKeys';
import { techniqueProviderFingerprint } from '../techniques/settings';
import { auxiliaryLabMountFingerprint, projectAuxiliaryLabMountText } from './auxiliaryLabMountComputation';
import {artsSettingsFingerprint} from '../renderers/arts/artsFingerprint';
import {indiaTableCalculationFingerprint} from './indiaTablesMount';
import { ashtakootaPreferenceForSources } from '../platform/relative/ashtakoota';
import { pairSourceChart } from "./pairSourceChart";
export { pairSourceChart };
export { sourceSignature } from "./sourceIdentity";

export interface PairContextLayer {
  key: string;
  title: string;
  content: string;
  status: "ready" | "missing";
  /** Some real results are available even though this layer is incomplete. */
  partial?: boolean;
  detail?: string;
  sourceNote?: string;
  clipped?: boolean;
}

function layersWithAvailability(layers: PairContextLayer[]): PairContextLayer[] {
  return layers.flatMap(layer => {
    const notes: PairContextLayer[] = [];
    if (layer.detail) notes.push({
      key: `availability:${layer.key}`, title: `挂载状态 · ${layer.title}`, status: 'ready',
      content: `${layer.detail}\n请勿推测缺失的排盘结果。`,
    });
    if (layer.sourceNote) notes.push({
      key: `source:${layer.key}`, title: `来源说明 · ${layer.title}`, status: 'ready', content: layer.sourceNote,
    });
    if (layer.content) notes.push(layer);
    return notes;
  });
}

type ComputedTechnique = {
  content: string;
  status: "ready" | "missing";
  reason?: "unsupported";
  partial?: boolean;
  detail?: string;
  sourceNote?: string;
  /** Individual results used by the derived-chart aggregate. */
  parts?: Record<string, DerivedMountPart>;
};
export interface PairComputedResults {
  signature: string;
  self: Record<string, ComputedTechnique>;
  partner: Record<string, ComputedTechnique>;
  relationships: PairContextLayer[];
}

type PairDataRecord = Record<string, unknown>;
type PairSourceInput = object | null | undefined;

function asRec(value: unknown): PairDataRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as PairDataRecord) : {};
}

function asAshtakootaSource(rec: PairDataRecord) {
  const result = rec.result && typeof rec.result === "object" ? asRec(rec.result) : undefined;
  return {
    params: rec.params && typeof rec.params === "object" ? asRec(rec.params) : undefined,
    settings: rec.settings && typeof rec.settings === "object" ? asRec(rec.settings) : undefined,
    result: result && result.params && typeof result.params === "object" ? { params: asRec(result.params) } : undefined,
  };
}

export function pairComputationSignature(self: PairSourceInput, partner: PairSourceInput, keys: string[]): string {
  const selfRec = asRec(self);
  const partnerRec = asRec(partner);
  const derivedKeys = withDerivedMountDependencies(keys);
  // A saved case is reconstructed from its immutable result as well as its
  // inputs. Refreshing that result must invalidate the old reconstruction.
  return canonicalSourceValue([techniqueProviderFingerprint(), sourceSignature(self), selfRec.name, selfRec.recordType === 'case'
    ? { result: selfRec.result, namespace: asRec(selfRec.aiSource).namespace } : null,
    sourceSignature(partner), partnerRec.name, [...new Set(keys)].sort(), directedFigureSettingsFingerprint(keys), natalTimingSettingsFingerprint(keys),
    progressionDateFingerprint(selfRec, keys), progressionDateFingerprint(partnerRec, keys), baziMountDayBoundaryFingerprint(keys), kinastroSettingsFingerprint(keys), xianqinSettingsFingerprint(keys), cetianSettingsFingerprint(keys),
    qizhengkinSettingsFingerprint(selfRec, keys), qizhengkinSettingsFingerprint(partnerRec, keys),
    suzhanMountSettingsFingerprint(selfRec, keys), suzhanMountSettingsFingerprint(partnerRec, keys),
    babylonSettingsFingerprint(selfRec, keys), babylonSettingsFingerprint(partnerRec, keys),
    mundaneSettingsFingerprint(selfRec, keys),
    germanySettingsFingerprint(selfRec, keys), germanySettingsFingerprint(partnerRec, keys),
    primaryMountSettingsFingerprint(selfRec, keys), primaryMountSettingsFingerprint(partnerRec, keys),
    divisionalSettingsFingerprint(derivedKeys),
    relocationMountSettingsFingerprint(selfRec, derivedKeys), relocationMountSettingsFingerprint(partnerRec, derivedKeys),
    transformedMountSettingsFingerprint(derivedKeys), guolaoMountClockFingerprint(keys), astroMountSettingsFingerprint(keys),
    auxiliaryLabMountFingerprint(derivedKeys),
    artsSettingsFingerprint(selfRec, keys), artsSettingsFingerprint(partnerRec, keys),
    indiaTableCalculationFingerprint(keys),
    keys.includes('relative') && self && partner ? ashtakootaPreferenceForSources(asAshtakootaSource(selfRec), asAshtakootaSource(partnerRec)) : null,
    predictiveMountClockFingerprint(keys), indiaMountClockFingerprint(keys), ziweiCustomSettingsFingerprint(keys),
    huangjiSettingsFingerprint(keys, selfRec), huangjiSettingsFingerprint(keys, partnerRec), purePredictiveSettingsFingerprint(keys),
    keys.includes('germany') && [selfRec, partnerRec].some(germanyUsesExternalPartner) ? archiveRevision() : null]);
}

function normalizeChart(chart: PairSourceInput): PairDataRecord {
  const chartRec = asRec(chart);
  const raw = asRec(chartRec.result);
  const result = asRec(raw.chart || raw.bazi || raw.ziwei || raw);
  const bodies = result.objects || result.planets;
  const objects = Array.isArray(bodies)
    ? Object.fromEntries(
        bodies
          .filter((body): body is PairDataRecord => Boolean(body && typeof body === "object" && (asRec(body).id || asRec(body).name)))
          .map((body) => [String(body.id || body.name), body]),
      )
    : bodies;
  return { ...chartRec, result: { ...result, ...(objects ? { objects } : {}) } };
}

function hasDirectResult(chart: PairDataRecord, key: string): boolean {
  const result = asRec(chart.result);
  const objs = asRec(result.objects);
  if (["natal", "astrochart", "astro"].includes(key)) return chart.kind === "astrology" && Boolean(result.objects && Object.keys(objs).length);
  if (key === "hellenastro") return chart.kind === "hellenastro" && Boolean(result.objects && Object.keys(objs).length);
  if (key === "aspects") return chart.kind === "astrology" && Array.isArray(result.aspects) && result.aspects.length > 0;
  if (key === "bazi") return chart.kind === "bazi" && Boolean(result.fourColumns || result.fourPillars || result.pillars || result.ganzhi);
  if (["ziwei", "sihua"].includes(key)) return chart.kind === "ziwei" && Array.isArray(result.houses) && result.houses.length === 12;
  const dayunArr = result.dayun || result.direction;
  if (key === "dayun") return chart.kind === "bazi" && Array.isArray(dayunArr) && dayunArr.length > 0;
  if (["liuyao", "sixyao"].includes(key)) return ["liuyao", "sixyao", "guazhan"].includes(String(chart.kind || "")) && Array.isArray(result.yaos) && result.yaos.length > 0;
  return false;
}

const CLIPPED = "\n（本层已按双盘共享预算截断）";
function clip(text: string, size: number): string {
  if (text.length <= size) return text;
  let count = Math.max(0, size - CLIPPED.length);
  if (count && /[\uD800-\uDBFF]/.test(text[count - 1]!)) count--;
  return size < CLIPPED.length ? text.slice(0, size) : text.slice(0, count) + CLIPPED;
}

/** Prefer each same-source page result, but fill its absent siblings from this calculation. */
function mergeDerivedAggregate(
  chart: unknown,
  snapshots: import('./techniqueSnapshots').TechniqueSnapshotRecord[] | undefined,
  rebuilt: ComputedTechnique | undefined,
): ComputedTechnique | null {
  // Older opaque results do not expose individual parts; preserve their
  // existing fallback behavior instead of trying to parse formatted text.
  if (rebuilt && !rebuilt.parts) return null;
  const parts: Record<string, DerivedMountPart | undefined> = {};
  for (const [key] of DERIVED_MOUNT_PARTS) {
    const snapshot = resolveTechniqueSnapshotForChart(key, chart, snapshots);
    parts[key] = snapshot ? { status: 'ready', content: projectAuxiliaryLabMountText(key, snapshot.content),
      ...(snapshot.meta?.partial ? { partial: true } : {}) } : rebuilt?.parts?.[key];
  }
  return Object.values(parts).some(Boolean) ? buildDerivedMountAggregate(parts) : null;
}

/** Single-chart calculations stay local to the selected source; old global snapshots never substitute for them. */
export function buildSingleTechniqueContext(self: PairSourceInput, selectedKeys: string[], options: {
  computed?: PairComputedResults | null;
  snapshots?: import('./techniqueSnapshots').TechniqueSnapshotRecord[];
  requiredSourceSignature?: string;
  includeMountedSnapshots?: boolean;
  fallbackToSavedResult?: boolean;
} = {}) {
  if (!self) return { ...extractChartTechniqueContext(null, selectedKeys), layers: [] as PairContextLayer[], budgetSource: undefined };
  const selfRec = asRec(self);
  const signature = sourceSignature(self);
  const required = options.requiredSourceSignature ?? signature;
  const sourceMatches = required === signature;
  const snapshots = sourceMatches ? (options.snapshots ?? listTechniqueSnapshots())
    .filter(record => record.meta?.sourceSignature === required) : [];
  const directOptions = { snapshots, requiredSourceSignature: required, includeMountedSnapshots: options.includeMountedSnapshots };
  const base = extractChartTechniqueContext(self, [], { snapshots: [], requiredSourceSignature: required,
    includeMountedSnapshots: options.includeMountedSnapshots });
  const computed = sourceMatches && options.computed?.signature === pairComputationSignature(self, null, selectedKeys) ? options.computed : null;
  const layers: PairContextLayer[] = [];
  const techniquesUsed: string[] = [];
  const missingTechniques: string[] = [];
  const extractDirect = (key: string, label: string) => {
    const direct = extractChartTechniqueContext(self, [key], directOptions);
    if (!direct.techniquesUsed.length) return false;
    const content = direct.fullText.startsWith(base.fullText) ? direct.fullText.slice(base.fullText.length).trim() : direct.fullText;
    layers.push({ key, title: label, content, status: 'ready' });
    techniquesUsed.push(label);
    return true;
  };
  for (const key of [...new Set(selectedKeys)]) {
    const definition = SUPPORTED_TECHNIQUES.find(item => item.key === key);
    const label = definition?.name || key;
    const rebuilt = computed?.self[key];
    if (key === 'astrochart_like') {
      const merged = sourceMatches ? mergeDerivedAggregate(self, snapshots, rebuilt) : null;
      if (merged) {
        if (merged.status === 'ready' || merged.partial) techniquesUsed.push(label);
        if (merged.status !== 'ready') missingTechniques.push(label);
        layers.push({ key, title: label, ...merged });
        continue;
      }
      // The reference aggregate reads explicitly generated, source-matched
      // page snapshots first; automatic calculations are a fallback.
      if (extractDirect(key, label)) continue;
    }
    if (rebuilt?.status === 'ready') {
      layers.push({ key, title: label, content: filterTechniqueContent(key, rebuilt.content).trim(), status: 'ready',
        ...(rebuilt.partial ? { partial: true } : {}), ...(rebuilt.sourceNote ? { sourceNote: rebuilt.sourceNote } : {}) });
      techniquesUsed.push(label);
      if (rebuilt.partial) missingTechniques.push(label);
      continue;
    }
    // A failed rebuild normally owns the layer. Callers can explicitly allow
    // saved results, and unsupported techniques allow same-source snapshots.
    if (rebuilt && rebuilt.reason !== 'unsupported' && (rebuilt.partial || !options.fallbackToSavedResult)) {
      missingTechniques.push(label);
      if (rebuilt.partial) techniquesUsed.push(label);
      layers.push({ key, title: label, content: filterTechniqueContent(key,rebuilt.content), status: 'missing', ...(rebuilt.partial ? { partial: true } : {}) });
      continue;
    }
    const snapshot = sourceMatches ? resolveTechniqueSnapshotForChart(definition?.originalKey || key, self, snapshots) : null;
    if (snapshot) {
      const partial = Boolean(snapshot.meta?.partial);
      layers.push({ key, title: label, content: filterTechniqueContent(key, projectAuxiliaryLabMountText(key, snapshot.content.trim())).trim(),
        status: 'ready', ...(partial ? { partial: true } : {}) });
      techniquesUsed.push(label);
      if (partial) missingTechniques.push(label);
      continue;
    }
    if (!extractDirect(key, label)) {
      missingTechniques.push(label);
      layers.push({ key, title: label, content: rebuilt?.content || '未取得可确认属于此案例的计算结果，请勿推测。', status: 'missing' });
    }
  }
  const summary = `已载入【${String(selfRec.name || '未命名盘面')}】的 ${techniquesUsed.length} 项技法。${missingTechniques.length ? `${missingTechniques.length} 项有缺失，请勿推测缺失内容。` : ''}`;
  const requestLayers = layersWithAvailability(layers).map(({ key, title, content }) => ({ key, title, content }));
  return { title: base.title, summary, sourceText: base.fullText, fullText: [base.fullText, ...requestLayers.map(layer => `【${layer.title}】\n${layer.content}`)].join('\n\n'), techniquesUsed, missingTechniques, layers,
    budgetSource: { prefix: base.fullText, layers: requestLayers } };
}

/** v3.12: same technique next to its partner layer, explicit ownership and fair clipping. */
export function buildPairTechniqueContext(self: PairSourceInput, partner: PairSourceInput, selectedKeys: string[], options: { budgetChars?: number; computed?: PairComputedResults | null; requiredSourceSignature?: string; snapshots?:import('./techniqueSnapshots').TechniqueSnapshotRecord[] } = {}) {
  if (!partner || !self) return buildSingleTechniqueContext(self, selectedKeys, options);
  if (options.requiredSourceSignature !== undefined) {
    return { ...buildSingleTechniqueContext(self, selectedKeys, options), layers: [] as PairContextLayer[] };
  }
  const selfRec = asRec(self);
  const partnerRec = asRec(partner);
  if (selfRec.recordType === "case" || partnerRec.recordType === "case") throw new Error("双盘挂载仅支持两张命盘；事盘不能作为合盘对方");
  if (self === partner || (selfRec.id && selfRec.id === partnerRec.id)) throw new Error("本人和对方不能是同一张命盘");
  const selfName = String(selfRec.name || "本人").trim();
  const partnerName = String(partnerRec.name || "对方").trim();
  const computed = options.computed?.signature === pairComputationSignature(self, partner, selectedKeys) ? options.computed : null;
  const rule = `【双盘挂载】本人「${selfName}」与对方「${partnerName}」。每段只属于标注的命主，不得互换星位、四柱或推运结果。未提供的技法不得臆测。以下为各自真实结果${computed?.relationships.some((layer) => layer.status === "ready") ? "及标注的关系盘事实" : "；未附比较盘、组合盘或关系评分"}。`;
  const layers: PairContextLayer[] = [];
  const missingTechniques: string[] = [];
  const techniquesUsed: string[] = [];
  const records = options.snapshots ?? listTechniqueSnapshots();
  const sources = [self, partner].map(normalizeChart);
  sources.forEach((chart, index) => {
    const role = index ? "对方" : "本人";
    const settings = { ...asRec(asRec(chart.params).options), ...asRec(chart.settings) };
    const settingsText = Object.keys(settings).length ? `\n计算设置（本盘已存口径）：${JSON.stringify(settings)}` : "";
    layers.push({ key: index ? "partner-source" : "source", title: `案例前提（${role}）：${String(chart.name || role)}`, content: extractChartTechniqueContext(chart, [], { snapshots: [], includeMountedSnapshots: false }).fullText + settingsText, status: "ready" });
  });
  [...new Set(selectedKeys)].forEach((key) => {
    if (["relative", "synastry", "composite"].includes(key) && computed?.relationships.some((layer) => layer.key === `relationship:${key}`)) return;
    const definition = SUPPORTED_TECHNIQUES.find((item) => item.key === key);
    const label = definition?.name || key;
    sources.forEach((chart, index) => {
      const role = index ? "对方" : "本人";
      const title = `使用技法：${label}（${role}·${chart.name || role}）`;
      const rebuilt = (index ? computed?.partner : computed?.self)?.[key];
      const source = index ? partner : self;
      if (key === 'astrochart_like') {
        const merged = mergeDerivedAggregate(source, records, rebuilt);
        if (merged) {
          if (merged.status === 'ready' || merged.partial) techniquesUsed.push(`${label}（${role}）`);
          if (merged.status !== 'ready') missingTechniques.push(`${label}（${role}）`);
          layers.push({ key: `technique:${key}${index ? '@partner' : ''}`, title, ...merged });
          return;
        }
      }
      // Only lack of an implementation permits fallback; a failed real rebuild
      // must not be hidden by a potentially stale snapshot.
      const fallback = key === 'astrochart_like' || !rebuilt || rebuilt.reason === 'unsupported';
      const scoped = fallback ? resolveTechniqueSnapshotForChart(definition?.originalKey || key, source,
        records.filter(record => record.meta?.sourceSignature === sourceSignature(source))) : null;
      const direct = fallback && hasDirectResult(chart, key);
      const snapshotText = scoped ? projectAuxiliaryLabMountText(key, scoped.content.trim()) : "";
      let content = key === 'astrochart_like' && scoped ? snapshotText : rebuilt?.status === "ready" ? rebuilt.content : snapshotText;
      if (!content && direct) {
        const coreKey = ["astrochart", "astro", "hellenastro"].includes(key) ? "natal" : key === "sixyao" ? "liuyao" : key;
        content = extractChartTechniqueContext(chart, [coreKey], { snapshots: [], includeMountedSnapshots: false }).fullText;
      }
      const ready = key === 'astrochart_like' && scoped ? true : fallback && key !== 'astrochart_like'
        ? Boolean(scoped || direct) : rebuilt?.status === "ready";
      const partial = Boolean(rebuilt?.partial || scoped?.meta?.partial);
      if (ready || partial) techniquesUsed.push(`${label}（${role}）`);
      if (!ready) { missingTechniques.push(`${label}（${role}）`); content = "未提供可确认属于此盘的计算结果，请先在对应技法页完成排盘；不使用无归属的全局快照。"; }
      if (!ready && rebuilt?.content) content = rebuilt.content;
      if (ready && partial) missingTechniques.push(`${label}（${role}）`);
      layers.push({ key: `technique:${key}${index ? "@partner" : ""}`, title, content:filterTechniqueContent(key,content).trim(),
        status: ready ? "ready" : "missing", ...(partial ? { partial: true } : {}),
        ...(rebuilt?.status === 'ready' && rebuilt.sourceNote ? { sourceNote: rebuilt.sourceNote } : {}) });
    });
  });
  for (const layer of computed?.relationships || []) {
    layers.push({ ...layer });
    if (layer.status === "ready") techniquesUsed.push(layer.title.replace(/^使用技法：/, ""));
    else missingTechniques.push(layer.title.replace(/^使用技法：/, ""));
  }
  // Keep the original layers for model-aware sending; the interactive pair
  // preview below has its own smaller display budget.
  const textLayers = layersWithAvailability(layers);
  const budgetSource = { prefix: rule, layers: textLayers.map(({ key, title, content }) => ({ key, title, content })) };
  const budget = Math.max(512, Math.min(60000, Math.floor(options.budgetChars || 24000)));
  const overhead = rule.length + 2 + textLayers.reduce((sum, layer) => sum + layer.title.length + 3, 0);
  let remaining = Math.max(0, budget - overhead);
  const sizes = new Map<PairContextLayer, number>();
  let pending = [...textLayers];
  while (pending.length) {
    const quota = Math.floor(remaining / pending.length);
    const short = pending.filter((layer) => layer.content.length <= quota);
    if (!short.length) { pending.forEach((layer) => sizes.set(layer, quota)); break; }
    short.forEach((layer) => { sizes.set(layer, layer.content.length); remaining -= layer.content.length; });
    pending = pending.filter((layer) => !sizes.has(layer));
  }
  textLayers.forEach((layer) => {
    const size = sizes.get(layer) || 0;
    layer.clipped = layer.content.length > size;
    layer.content = clip(layer.content, size);
  });
  const fullText = [rule, ...textLayers.map((layer) => `${layer.title}\n${layer.content}`)].join("\n\n").slice(0, budget);
  return { title: `${selfName} × ${partnerName}`, summary: `已挂载双盘：本人 ${selfName} / 对方 ${partnerName}；${missingTechniques.length} 项有缺失。`, fullText, techniquesUsed, missingTechniques, layers, budgetSource };
}

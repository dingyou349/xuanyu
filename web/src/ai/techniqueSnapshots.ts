/**
 * 技法结果快照仓库（对齐星阙原版 utils/moduleAiSnapshot.js）。
 *
 * 原版语义（逐条对齐）：
 * - 以「技法模块名」为键保存最后一次真实计算结果文本（latest-wins）；
 * - 保存到内存 + localStorage（刷新/切换页面后仍可被 AI 分析挂载）；
 * - 空内容不覆盖旧快照；
 * - AI 挂载时按别名列表依次查找（`getTechniqueAliasList`，原版逐字移植）。
 *
 * 与 `snapshotRegistry` 的分工：
 * - 本文件负责**持久化**的模块快照（页面卸载后仍可用，AI 挂载的主路径）；
 * - `snapshotRegistry` 保留给仍以「组件挂载」方式提供快照的面板（旧路径，逐步迁移）。
 *
 * 严禁造假：只允许在取得真实计算结果后保存；文本只能来自真实结果字段。
 */
import {
  getTechniqueAliasList,
  originalTechniqueLabel,
} from "./originalTechniqueRegistry";
import {filterTechniqueContent} from './techniqueContentSettings';
import { sourceSignature } from "./sourceIdentity";
import { auxiliaryLabSettingsFingerprint } from "../renderers/auxiliary/labCalculationSettings";
import { artsFingerprintForParams } from "../platform/eastasia/artsFingerprint";
import {INDIA_SNAPSHOT_MODULES,indiaTablesFingerprint} from './indiaTablesMount';
import {mundaneCycleFingerprint,mundaneSettingsFingerprint} from './mundaneMountComputation';
import {babylonSettingsFingerprint} from '../platform/babylon/mountSnapshot';
import {relocationExtrasFingerprint} from './relocationSettings';
import { guiceWorkspaceSourceKey } from '../platform/guice/guiceCase';
import { SMALL_DIVINATION_KEYS, smallDivinationSourceKey } from '../platform/smallDivinationCase';
import { huangjiCaseSourceKey } from '../platform/huangjiCase';
import { sanshiCaseSourceKey } from '../platform/sanshiCase';
import { taiyiCaseSourceKey } from '../platform/taiyi/case';
import { readTechniqueProvider, techniqueProviderFingerprint } from '../techniques/settings';
import { buildDerivedMountAggregate, DERIVED_MOUNT_PARTS } from './derivedMountKeys';

export interface TechniqueSnapshotRecord {
  module: string;
  version: 1;
  content: string;
  createdAt: string;
  meta?: Record<string, unknown>;
  /** Preserved for history, but no longer usable for the current calculation. */
  invalidated?: boolean;
}

export const TECHNIQUE_SNAPSHOT_STORAGE_PREFIX = "horosa.ai.snapshot.module.v1.";
export const TECHNIQUE_SNAPSHOT_EVENT = "horosa:ai-technique-snapshot-changed";

const memory = new Map<string, TechniqueSnapshotRecord>();
// Null means ordinary application behavior. An active scope with a null
// signature is a direction calculation in progress, where no write is valid.
let directionScope: { signature: string | null } | null = null;

function storage(): Storage | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function notify(): void {
  try {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new Event(TECHNIQUE_SNAPSHOT_EVENT));
    // AI 面板/解读页签统一监听 AI_SNAPSHOT_EVENT；持久化快照也属于「可用快照变化」。
    window.dispatchEvent(new Event("horosa:ai-snapshot-changed"));
  } catch {
    /* 测试/SSR 环境忽略 */
  }
}

function keyOf(module: string): string {
  return `${TECHNIQUE_SNAPSHOT_STORAGE_PREFIX}${module}`;
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", event => {
    if (event.storageArea && event.storageArea !== storage()) return;
    if (event.key === null) memory.clear();
    else if (event.key.startsWith(TECHNIQUE_SNAPSHOT_STORAGE_PREFIX)) {
      memory.delete(event.key.slice(TECHNIQUE_SNAPSHOT_STORAGE_PREFIX.length));
    } else return;
    notify();
  });
}

function normalize(module: string): string {
  return `${module || ""}`.trim();
}

/**
 * 保存一次真实结果的快照文本。
 * 空内容返回 null 且**不覆盖**旧快照（原版同语义）；返回写入的记录。
 */
export function saveTechniqueSnapshot(
  module: string,
  content: string | null | undefined,
  meta?: Record<string, unknown>,
): TechniqueSnapshotRecord | null {
  const name = normalize(module);
  const text = `${content ?? ""}`.trim();
  if (!name || !text) return null;
  if (directionScope && sourceScopedModules.has(name) &&
      (!directionScope.signature || meta?.sourceSignature !== directionScope.signature)) return null;
  const record: TechniqueSnapshotRecord = {
    module: name,
    version: 1,
    content: text,
    createdAt: new Date().toISOString(),
    ...(meta && Object.keys(meta).length ? { meta } : {}),
  };
  memory.set(name, record);
  try {
    storage()?.setItem(keyOf(name), JSON.stringify(record));
  } catch {
    /* 配额/隐私模式：内存仍可用，不阻断计算 */
  }
  notify();
  return record;
}

/** 延迟构建版：原版 saveModuleAISnapshotLazy；构建失败只丢本次快照，保留旧值。 */
export function saveTechniqueSnapshotLazy(
  module: string,
  factory: () => string | null | undefined,
  meta?: Record<string, unknown>,
): TechniqueSnapshotRecord | null {
  try {
    return saveTechniqueSnapshot(module, factory(), meta);
  } catch {
    return null;
  }
}

/** 读取指定模块的最后一次快照（内存优先，其次 localStorage，命中后回热内存）。 */
export function loadTechniqueSnapshot(module: string): TechniqueSnapshotRecord | null {
  const name = normalize(module);
  if (!name) return null;
  const cached = memory.get(name);
  if (cached) return cached;
  try {
    const raw = storage()?.getItem(keyOf(name));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TechniqueSnapshotRecord;
    if (!parsed || typeof parsed.content !== "string" || !parsed.content.trim()) return null;
    const record: TechniqueSnapshotRecord = {
      module: name,
      version: 1,
      content: parsed.content,
      createdAt: `${parsed.createdAt || ""}`,
      ...(parsed.meta ? { meta: parsed.meta } : {}),
      ...(parsed.invalidated ? { invalidated: true } : {}),
    };
    memory.set(name, record);
    return record;
  } catch {
    return null;
  }
}

/** 列出可用的技法快照（按模块名排序；失效记录仍可通过 load 查看）。 */
export function listTechniqueSnapshots(): TechniqueSnapshotRecord[] {
  const out = new Map<string, TechniqueSnapshotRecord>();
  for (const [name, record] of memory) if (directionRecordAvailable(record)) out.set(name, record);
  const store = storage();
  if (store) {
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (!key || !key.startsWith(TECHNIQUE_SNAPSHOT_STORAGE_PREFIX)) continue;
      const module = key.slice(TECHNIQUE_SNAPSHOT_STORAGE_PREFIX.length);
      if (!module || out.has(module)) continue;
      const record = loadTechniqueSnapshot(module);
      if (record && directionRecordAvailable(record)) out.set(module, record);
    }
  }
  return [...out.values()].map(projectContent).sort((a, b) => a.module.localeCompare(b.module));
}

/**
 * 按原版别名顺序解析技法快照：
 * `guazhan`/`liuyao` → `sixyao`、`dunjia` → `qimen`、`germanytech` → `germany` 等。
 */
export function resolveTechniqueSnapshot(key: string): TechniqueSnapshotRecord | null {
  for (const alias of getTechniqueAliasList(key)) {
    const record = loadTechniqueSnapshot(alias);
    if (record && directionRecordAvailable(record)) return projectContent(record);
  }
  return null;
}

// Aliases are stored as separate slots. They must have the same source
// requirements as the canonical module or an old slot could bypass them.
const sourceScopedModules = new Set([
  "zodialrelease", "firdaria", "profection", "solararc", "solarreturn", "lunarreturn", "givenyear", "ephemeris", "yearsystem129", "balbillus", "triplicityrulers", "keypoints", "lunationphase", "persiandirected", "planetaryarc", "jaynesprog", "extrareturns", "neroman", "bezzafigure", "jayprofection", "michon", "timelords", "decennials", "returntimeline", "primarydirect", "primarydirchart", "planetaryages", "prenatalsyzygy", "agepoint", "distributions", "prog", "vedicprog", "hellenastro", "dwadasamsa", "harmonic", "draconic", "relocation",
].flatMap(getTechniqueAliasList));

// These modules require a source for reading, but are not direction results:
// directionScope must not block their writes or invalidate them on route changes.
const requiredSourceModules = new Set(["sixyao", "taiyi", "qizheng", "guolao", "qizhengkin", "transformchart", "zodiacsystems", "dongya", "zhufang","mundane","babylon","guice","huangji","sanshiunited","canping",...SMALL_DIVINATION_KEYS,...INDIA_SNAPSHOT_MODULES].flatMap(getTechniqueAliasList));

/** These results describe a specific chart, so an anonymous legacy snapshot cannot be assigned to one. */
export function techniqueSnapshotRequiresSource(module: string): boolean {
  return requiredSourceModules.has(normalize(module));
}

function projectContent(record:TechniqueSnapshotRecord):TechniqueSnapshotRecord {
  const content=filterTechniqueContent(record.module,record.content);
  return content===record.content?record:{...record,content};
}

function directionRecordAvailable(record: TechniqueSnapshotRecord): boolean {
  if (record.invalidated) return false;
  if (['astro', 'astrology', 'astrochart', 'bazi', 'solarreturn', 'rizi', 'calendar-rizi'].includes(record.module)) {
    const provider = readTechniqueProvider().provider;
    const recorded = record.meta?.executionProvider || 'native';
    if (recorded !== provider || (recorded === 'horosa-skill' && record.meta?.providerFingerprint !== techniqueProviderFingerprint())) return false;
  }
  if (record.module === 'guice' && (!record.meta?.sourceSignature || typeof record.meta.guiceSourceKey !== 'string')) return false;
  if (record.module === 'relocation') {
    if (!record.meta?.sourceSignature || !record.meta.relocationParams ||
      record.meta.relocationExtrasFingerprint !== relocationExtrasFingerprint(record.meta.relocationParams as Record<string, any>)) return false;
  }
  if(record.module==='mundane'){
    try{if(!record.meta?.sourceSignature||!record.meta.mundaneParams||record.meta.mundaneCycleFingerprint!==mundaneCycleFingerprint(record.meta.mundaneParams as Record<string,any>,record.meta.mundaneCycleSettings as any,record.meta.mundaneCycleYears as any))return false;}catch{return false;}
  }
  if(record.module==='babylon'){
    if(!record.meta?.sourceSignature||!record.meta.babylonParams||record.meta.babylonSettingsFingerprint!==babylonSettingsFingerprint(record.meta.babylonParams as Record<string,any>))return false;
  }
  if(INDIA_SNAPSHOT_MODULES.includes(record.module)){
    try{
      if(!record.meta?.sourceSignature||!record.meta.indiaParams||record.meta.indiaTablesFingerprint!==indiaTablesFingerprint(record.meta.indiaParams as Record<string,any>))return false;
    }catch{return false;}
  }
  if (record.module==="dongya"||record.module==="zhufang") {
    if(typeof record.meta?.sourceSignature!=="string"||!record.meta?.artsParams)return false;
    const fingerprint=artsFingerprintForParams(record.meta.artsParams as Record<string,any>,record.meta.sourceSignature,record.module);
    if(record.meta.artsSettingsFingerprint!==JSON.stringify(fingerprint))return false;
  }
  if (["transformchart","zodiacsystems"].includes(record.module) &&
    (!record.meta?.sourceSignature || record.meta.labSettingsFingerprint !== JSON.stringify(auxiliaryLabSettingsFingerprint([record.module])))) return false;
  if (!directionScope || !sourceScopedModules.has(record.module)) return true;
  return Boolean(directionScope.signature && record.meta?.sourceSignature === directionScope.signature);
}

/** Begin or publish a direction calculation. Null blocks all direction writes. */
export function setDirectionSnapshotSource(chart: unknown | null): void {
  const candidate = chart as { calculationId?: unknown } | null;
  const hasId = typeof candidate?.calculationId === "string" && candidate.calculationId.trim().length > 0;
  const signature = hasId ? sourceSignature(chart) : null;
  const previous = directionScope?.signature;
  directionScope = { signature };
  if (!signature || previous !== signature) {
    for (const module of sourceScopedModules) invalidateTechniqueSnapshot(module);
  }
}

/** Leave direction and restore the ordinary snapshot semantics for other routes. */
export function clearDirectionSnapshotSource(): void {
  directionScope = null;
}

/** A declared source always has to match; source-scoped modules also require one. */
export function techniqueSnapshotMatchesChart(record: TechniqueSnapshotRecord, chart: unknown): boolean {
  if (!directionRecordAvailable(record)) return false;
  if (record.module === 'guice' && (!chart || record.meta?.guiceSourceKey !== guiceWorkspaceSourceKey(chart as Parameters<typeof guiceWorkspaceSourceKey>[0]))) return false;
  if (SMALL_DIVINATION_KEYS.includes(record.module as typeof SMALL_DIVINATION_KEYS[number]) && (!chart || record.meta?.smallDivinationSourceKey !== smallDivinationSourceKey(chart))) return false;
  if (record.module === 'huangji' && (!chart || record.meta?.huangjiSourceKey !== huangjiCaseSourceKey(chart))) return false;
  if (record.module === 'sanshiunited' && (!chart || record.meta?.sanshiSourceKey !== sanshiCaseSourceKey(chart))) return false;
  if (record.module === 'taiyi' && record.meta?.taiyiSourceKey !== undefined &&
      (!chart || record.meta.taiyiSourceKey !== taiyiCaseSourceKey(chart))) return false;
  if(record.module==='mundane'&&record.meta?.mundaneCycleFingerprint!==mundaneSettingsFingerprint(chart as Record<string,any>,['mundane']))return false;
  // Older builds saved full Guolao panels in the Kinastro slot. Do not
  // reinterpret those existing records as the distinct Kinastro technique.
  if (record.module === 'qizhengkin' && record.meta?.tab === 'guolao-full') return false;
  const hasSource = Boolean(record.meta && Object.prototype.hasOwnProperty.call(record.meta, "sourceSignature"));
  if (hasSource || sourceScopedModules.has(record.module) || techniqueSnapshotRequiresSource(record.module)) {
    const signature = record.meta?.sourceSignature;
    return Boolean(chart && typeof signature === "string" && signature && signature === sourceSignature(chart));
  }
  return true; // Legacy modules without a source marker keep their existing behavior.
}

export function resolveTechniqueSnapshotForChart(
  key: string, chart: unknown, snapshots?: TechniqueSnapshotRecord[],
): TechniqueSnapshotRecord | null {
  // Collect the current source's derived-page snapshots in reference order.
  if (getTechniqueAliasList(key)[0] === 'astrochart_like') {
    const matched = DERIVED_MOUNT_PARTS.flatMap(([module]) => {
      const record = snapshots
        ? snapshots.find(item => item.module === module && techniqueSnapshotMatchesChart(item, chart))
        : loadTechniqueSnapshot(module);
      return record && techniqueSnapshotMatchesChart(record, chart) && record.content.trim()
        ? [{ module, record }] : [];
    });
    if (!matched.length) return null;
    return {
      module: 'astrochart_like', version: 1,
      content: buildDerivedMountAggregate(Object.fromEntries(matched.map(({ module, record }) =>
        [module, { status: 'ready', content: record.content }]))).content,
      createdAt: matched.map(({ record }) => record.createdAt).sort().at(-1) || '',
      meta: { sourceSignature: sourceSignature(chart), derivedCharts: matched.map(({ module }) => module) },
    };
  }
  for (const alias of getTechniqueAliasList(key)) {
    const record = snapshots
      ? snapshots.find(item => item.module === alias && techniqueSnapshotMatchesChart(item, chart))
      : loadTechniqueSnapshot(alias);
    if (record && techniqueSnapshotMatchesChart(record, chart)) return projectContent(record);
  }
  return null;
}

/** Retain the last real result but exclude it from AI until a fresh save succeeds. */
export function invalidateTechniqueSnapshot(module: string, expectedSourceSignature?: string): void {
  const name = normalize(module);
  const record = loadTechniqueSnapshot(name);
  if (!name || !record || record.invalidated) return;
  if (expectedSourceSignature !== undefined && directionScope && sourceScopedModules.has(name) &&
      (record.meta?.sourceSignature !== expectedSourceSignature || directionScope.signature !== expectedSourceSignature)) return;
  const invalidated = { ...record, invalidated: true };
  memory.set(name, invalidated);
  try {
    storage()?.setItem(keyOf(name), JSON.stringify(invalidated));
  } catch {
    /* Memory still blocks use for the current session. */
  }
  notify();
}

/** 该技法当前是否有可用快照（供 AI 面板显示「已就绪/未成盘」）。 */
export function techniqueSnapshotAvailability(key: string): "ready" | "missing" {
  return resolveTechniqueSnapshot(key) ? "ready" : "missing";
}

export function removeTechniqueSnapshot(module: string): void {
  const name = normalize(module);
  if (!name) return;
  memory.delete(name);
  try {
    storage()?.removeItem(keyOf(name));
  } catch {
    /* 忽略 */
  }
  notify();
}

/** 测试用：清空内存与 localStorage 中的技法快照。 */
export function __resetTechniqueSnapshots(): void {
  memory.clear();
  directionScope = null;
  const store = storage();
  if (!store) return;
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (key && key.startsWith(TECHNIQUE_SNAPSHOT_STORAGE_PREFIX)) keys.push(key);
  }
  for (const key of keys) store.removeItem(key);
}

/** 把模块快照渲染为 AI 上下文段落（标题用原版技法中文名）。 */
export function renderTechniqueSnapshotSection(records: TechniqueSnapshotRecord[]): string {
  if (records.length === 0) return "";
  const lines: string[] = [];
  for (const record of records) {
    lines.push(`◆ ${originalTechniqueLabel(record.module)}（模块快照 · ${record.module}）`);
    lines.push(record.content.trim());
    lines.push("");
  }
  return lines.join("\n");
}

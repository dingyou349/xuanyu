/**
 * 技法结果快照注册中心（对齐星阙原版每项技法的 `build*SnapshotText`）。
 *
 * 各技法面板在**已取得真实原生结果**时注册一个快照构造器；AI 面板在组装上下文时
 * 汇总这些快照，使解读基于用户实际算出的推运/行运结果。
 *
 * 两条来源（2026-10-18 起）：
 * 1) 本注册表：组件挂载期提供（旧面板，逐步迁移）；
 * 2) `techniqueSnapshots` 持久化模块快照：以原版技法键保存、原版中文名作标题，
 *    页面卸载/刷新后仍可被 AI 挂载（对齐原版 `moduleAiSnapshot` 语义）。
 * 合并时按 id 与正文去重，避免同一段内容挂载两次。
 *
 * 契约（严禁造假）：
 * - 只有拿到真实计算结果的组件才允许注册；没有结果时必须返回 null 或注销；
 * - 快照文本只能来自真实结果字段，不得填入示例值或固定文案。
 */
export interface AiSnapshot {
  id: string;
  title: string;
  text: string;
  sourceSignature?: string;
}

export type AiSnapshotBuilder = () => AiSnapshot | null;

import { listTechniqueSnapshots, techniqueSnapshotMatchesChart, techniqueSnapshotRequiresSource } from "./techniqueSnapshots";
import { originalTechniqueLabel } from "./originalTechniqueRegistry";
import { sourceSignature } from "./sourceIdentity";
import { filterTechniqueContent } from "./techniqueContentSettings";

const builders = new Map<string, AiSnapshotBuilder>();

export const AI_SNAPSHOT_EVENT = "xuanyu:ai-snapshot-changed";

function notify(): void {
  try {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(AI_SNAPSHOT_EVENT));
    }
  } catch {
    /* 非浏览器环境（测试/SSR）忽略 */
  }
}

/** 注册快照构造器；返回注销函数（组件卸载时必须调用）。 */
export function registerAiSnapshot(id: string, builder: AiSnapshotBuilder): () => void {
  builders.set(id, builder);
  notify();
  return () => {
    if (builders.get(id) === builder) {
      builders.delete(id);
      notify();
    }
  };
}

/** 汇总挂载中的构造器快照，应用与持久化结果相同的 AI 内容选择。 */
export function collectMountedAiSnapshots(requiredSourceSignature?: string): AiSnapshot[] {
  const out: AiSnapshot[] = [];
  for (const [id, build] of builders) {
    try {
      const snapshot = build();
      const text = snapshot?.text?.trim();
      if (snapshot && text && (requiredSourceSignature === undefined || snapshot.sourceSignature === requiredSourceSignature)) {
        const selectedText = filterTechniqueContent(id, text);
        out.push({ id, title: snapshot.title, text: selectedText, ...(snapshot.sourceSignature ? { sourceSignature: snapshot.sourceSignature } : {}) });
      }
    } catch {
      // 单个技法构造失败不得影响其他快照
    }
  }
  return out;
}

/** 汇总当前可用的快照：挂载中的构造器 + 持久化模块快照（按 id/正文去重）。 */
export function collectAiSnapshots(chart?: unknown): AiSnapshot[] {
  const out: AiSnapshot[] = [];
  const seenIds = new Set<string>();
  const seenText = new Set<string>();
  const filterByChart = arguments.length > 0;
  const targetSignature = filterByChart && chart ? sourceSignature(chart) : null;
  for (const snapshot of collectMountedAiSnapshots()) {
    const requiresSource = techniqueSnapshotRequiresSource(snapshot.id.split(".")[0]);
    if (filterByChart && (snapshot.sourceSignature || requiresSource) &&
        (!targetSignature || snapshot.sourceSignature !== targetSignature)) continue;
    out.push(snapshot);
    seenIds.add(snapshot.id);
    seenText.add(snapshot.text);
  }
  for (const record of listTechniqueSnapshots()) {
    if (filterByChart && !techniqueSnapshotMatchesChart(record, chart)) continue;
    const text = record.content.trim();
    // `guazhan-gt` 等结构化侧车的正文只是 `{"ok":1}` 哨兵，真值在 meta.structuredGT；
    // 它不是正文快照，不得作为 AI 上下文条目注入（原版同样在技法别名域外）。
    if (record.meta && (record.meta as Record<string, unknown>).structuredGT) continue;
    if (!text || seenIds.has(record.module) || seenText.has(text)) continue;
    out.push({
      id: record.module,
      title: originalTechniqueLabel(record.module),
      text,
      ...(typeof record.meta?.sourceSignature === "string" ? { sourceSignature: record.meta.sourceSignature } : {}),
    });
    seenIds.add(record.module);
    seenText.add(text);
  }
  return out;
}

/** 测试用：重置注册表。 */
export function __resetAiSnapshots(): void {
  builders.clear();
}

/** 把快照渲染为可注入 AI 上下文的段落。 */
export function renderAiSnapshots(snapshots: AiSnapshot[]): string {
  if (snapshots.length === 0) return "";
  const lines = ["【已计算的技法结果快照（原生实算，非估算）】"];
  for (const snapshot of snapshots) {
    lines.push(`◆ ${snapshot.title}`);
    lines.push(snapshot.text.trim());
    lines.push("");
  }
  return lines.join("\n");
}

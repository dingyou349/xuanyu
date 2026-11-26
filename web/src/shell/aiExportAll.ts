/**
 * "全部判读"出口：AI 导出菜单里的合并版（原版 aiExportMenu 的 all 键）。
 *
 * 数据来源与单技法导出完全一致——ai/techniqueSnapshots.ts 里真实保存的判读快照，按模块名
 * 排序合并；没有任何快照时如实返回空结果，由调用方提示"暂无"，绝不生成占位判读。
 */
import { copyAiExportText, downloadAiExportText } from "../platform/aiExport";
import type { AiExportDocument } from "../platform/aiExport";
import { listTechniqueSnapshots, renderTechniqueSnapshotSection } from "../ai/techniqueSnapshots";
import { sourceSignature } from "../ai/sourceIdentity";
import type { Chart } from "../types";

export type AiExportScope = { chart: Chart | null; requireMatchingChart: true };

export const AI_EXPORT_ALL_EMPTY_TEXT = "（本机尚未保存任何技法判读快照：先排一次盘，再导出全部。）";

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function stamp(now: Date): string {
  return (
    String(now.getFullYear()) +
    pad2(now.getMonth() + 1) +
    pad2(now.getDate()) +
    "-" +
    pad2(now.getHours()) +
    pad2(now.getMinutes())
  );
}

/** 合并全部技法快照成一份文档（count 为实际快照段数，0 表示没有可导出的判读）。 */
export function buildAllSnapshotsDocument(now: Date = new Date(), scope?: AiExportScope): {
  document: AiExportDocument;
  count: number;
} {
  const records = listTechniqueSnapshots().filter((record) => !scope?.requireMatchingChart ||
    Boolean(scope.chart && record.meta?.sourceSignature === sourceSignature(scope.chart)));
  const body = renderTechniqueSnapshotSection(records).trim();
  const lines = [
    "玄语 · 全部技法判读",
    "快照数量：" + records.length + " 段",
    "导出时间：" + now.toISOString(),
    "",
    "──────── 判读文本 ────────",
    "",
    body || AI_EXPORT_ALL_EMPTY_TEXT,
  ];
  return {
    document: {
      fileName: "玄语-全部判读-" + stamp(now) + ".txt",
      title: "玄语 · 全部技法判读",
      text: lines.join("\n"),
      hasSnapshot: Boolean(body),
    },
    count: records.length,
  };
}

/** 复制全部判读；没有快照时不写剪贴板，直接回 count:0 让界面提示。 */
export async function copyAllSnapshots(scope?: AiExportScope): Promise<{ ok: boolean; count: number }> {
  const built = buildAllSnapshotsDocument(new Date(), scope);
  if (built.count === 0) return { ok: false, count: 0 };
  const ok = await copyAiExportText(built.document.text);
  return { ok, count: built.count };
}

/** 导出全部判读为 TXT；没有快照时不触发下载，回 count:0。 */
export function downloadAllSnapshots(now: Date = new Date(), scope?: AiExportScope): { ok: boolean; count: number } {
  const built = buildAllSnapshotsDocument(now, scope);
  if (built.count === 0) return { ok: false, count: 0 };
  const ok = downloadAiExportText(built.document);
  return { ok, count: built.count };
}

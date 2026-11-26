import { useEffect, useRef } from "react";
import { buildManticPanelResultSnapshot, saveManticPanelResultSnapshot } from "../../ai/original/mantic/panelResultSnapshots";
import type { RecordData } from "../../utils/resultValue";

/**
 * 卜术族四家（五兆 / 太玄 / 荆诀 / 神易数）结果 → 原版 AI 快照落库（task-26）。
 *
 * 这四家在本仓没有独立面板：真实结果由固定核心后端（39 模块）产出，渲染点就是结果分发器中的
 * 通用字段块（`adapters[chart.kind]`）。此处「渲染什么就落什么」，
 * 用原版逐字 builder（`ai/original/mantic/<key>Snapshot.ts`）把**同一份 result** 排成快照写库。
 * 无真实结果不写（`hasRealManticPanelResult` 放行闸）；同文本不重复写（避免 result 引用抖动造成反复落库）。
 */
export function ManticResultSnapshotSink({ kind, result }: { kind: string; result: RecordData }) {
  const lastWritten = useRef<string>("");
  useEffect(() => {
    const text = buildManticPanelResultSnapshot(kind, result);
    if (!text || text === lastWritten.current) return;
    const record = saveManticPanelResultSnapshot(kind, result, {
      source: "ModuleResults",
      renderer: "fields",
    });
    if (record) lastWritten.current = text;
  }, [kind, result]);
  return null;
}

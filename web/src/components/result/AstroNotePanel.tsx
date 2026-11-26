import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import React, { useCallback, useEffect, useRef, useState } from "react";
import type { Chart } from "../../types";
import { archiveRepository, type ArchiveRepository } from "../../archive/repository";
import type { ArchiveRecord } from "../../archive/types";
import { archiveError } from "../../archive/SavePanel";

/**
 * 命盘「笔记」移动等价物。
 *
 * （components/astro/AstroChartMain.js）：
 *   · `TabPane tab="笔记" key="note"` → `<p>{memo || '暂无笔记'}</p>`；
 *   · 底部快捷坞「笔记」按钮 → openDrawer('memo')（原位记笔记，不跳页）。
 * 移动端此处即该原位笔记块：展示 + 就地编辑当前命盘的笔记。
 *
 * 存储口径：**沿用既有本地档案的 `notes` 字段与保存链路**
 *   （archiveRepository.getLocal / listLocal / saveLocal / updateLocal），
 * 不另造存储格式、不写 localStorage 私档。空态显式「暂无笔记」。
 *
 * 关联口径（三者皆取自既有实现，不新增存储）：
 *   ① 路由指针：App 打开本地档案时写入既有路由 `#chart/local/<recordId>`
 *      （src/routes/appRoute.ts），由此取得记录 id；
 *   ② 指针失配（当前盘与记录不是同一张）→ 视为未关联，绝不覆写别人的档案；
 *   ③ 无指针时按「技法 + 名称 + 排盘时刻」在既有档案中回找同一张盘，避免重复建档。
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 从既有路由 hash 取本地面盘记录 id（`#chart/local/<id>`）；其它路由一律 null。 */
export function localRecordIdFromHash(hash: string): string | null {
  const match = /(?:^|[#/])chart\/local\/([^/?#]+)/.exec(String(hash || ""));
  if (!match) return null;
  return UUID.test(match[1]) ? match[1] : null;
}

/** 记录与当前盘是否同一张（同技法 + 同排盘时刻；两处都取自存档既有字段）。 */
export function sameChartIdentity(record: ArchiveRecord, chart: Chart): boolean {
  const saved = record.chart;
  if (!saved) return false;
  return saved.kind === chart.kind && saved.calculatedAt === chart.calculatedAt;
}

export interface ResolveNoteRecordOptions {
  chart: Chart;
  repository: ArchiveRepository;
  hash: string;
  /** 无 hash 指针时的回找上限（按档案列表顺序，最新在前）。 */
  maxCandidates?: number;
}

/** 解析当前命盘对应的本地档案记录；找不到返回 undefined（未关联态）。 */
export async function resolveNoteRecord(
  { chart, repository, hash, maxCandidates = 10 }: ResolveNoteRecordOptions,
): Promise<ArchiveRecord | undefined> {
  const id = localRecordIdFromHash(hash);
  if (id) {
    const record = await repository.getLocal(id);
    if (record && sameChartIdentity(record, chart)) return record;
    if (record) return undefined; // 指针失配：宁可不关联，也不覆写别人的档案。
  }
  const summaries = await repository.listLocal({ kind: chart.kind as any, recordType: "chart" });
  const candidates = summaries.filter((row) => row.kind === chart.kind && row.name === chart.name)
    .slice(0, maxCandidates);
  for (const candidate of candidates) {
    const record = await repository.getLocal(candidate.id);
    if (record && sameChartIdentity(record, chart)) return record;
  }
  return undefined;
}

export interface AstroNotePanelProps {
  chart: Chart;
  /** 注入点：测试用假库；生产缺省即全局本地档案库。 */
  repository?: ArchiveRepository;
  /** 注入点：路由 hash；生产缺省读 window.location.hash。 */
  hash?: string;
  /**
   * 字段口径（两字段）：
   *  · `notes`（缺省）＝「笔记」→ 档案 `notes` 字段（既有行为，逐字不变）；
   *  · `memo`＝「批注」→ 档案 `memos[kind]` 字段（ChartMemo 八路技法备注 memoAstro 等）。
   * 两字段分开存储，互不覆写。
   */
  mode?: "notes" | "memo";
}

export function AstroNotePanel({ chart, repository, hash, mode = "notes" }: AstroNotePanelProps) {
  const repo = repository ?? archiveRepository;
  const routeHash = hash ?? (typeof window === "undefined" ? "" : window.location.hash);
  const isMemo = mode === "memo";
  const [record, setRecord] = useState<ArchiveRecord | null>(null);
  const [resolution, setResolution] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState("");
  const [lookupVersion, setLookupVersion] = useState(0);
  const contextVersion = useRef(0);
  const [draft, setDraft] = useState(chart.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [savedAt, setSavedAt] = useState("");
  const [error, setError] = useState("");

  /** 当前字段真值：笔记＝record.notes / chart.notes；批注＝record.memos[kind]。 */
  const storedValue = (target: ArchiveRecord | null): string =>
    isMemo
      ? ((target?.memos ?? {})[chart.kind] ?? "")
      : (target ? target.notes : chart.notes ?? "");

  useEffect(() => {
    const version = ++contextVersion.current;
    const current = () => contextVersion.current === version;
    setResolution("loading");
    setLoadError("");
    setRecord(null);
    setDraft(isMemo ? "" : chart.notes ?? "");
    setBusy(false);
    setSavedAt("");
    setError("");
    resolveNoteRecord({ chart, repository: repo, hash: routeHash })
      .then((found) => {
        if (!current()) return;
        setRecord(found ?? null);
        setDraft(storedValue(found ?? null));
        setResolution("ready");
      })
      .catch((failure) => {
        if (!current()) return;
        setLoadError(archiveError(failure));
        setResolution("error");
      });
    return () => { if (current()) contextVersion.current += 1; };
    // storedValue 由 mode/chart 决定，故依赖 mode/chart.kind 即可
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chart, repo, routeHash, mode, lookupVersion]);

  const note = storedValue(record);
  const dirty = draft !== note;
  const bound = !!record;

  const save = useCallback(async () => {
    if (resolution !== "ready" || busy) return;
    const version = contextVersion.current;
    const current = () => contextVersion.current === version;
    setBusy(true);
    setError("");
    try {
      if (record) {
        const next = isMemo
          ? await repo.updateLocal(record.id, { memos: { ...(record.memos ?? {}), [chart.kind]: draft } })
          : await repo.updateLocal(record.id, { notes: draft });
        if (current()) setRecord(next);
      } else {
        const created = await repo.saveLocal(chart as any, { name: chart.name, notes: isMemo ? "" : draft });
        // A partially completed memo save must retry against the new record.
        if (current()) setRecord(created);
        if (isMemo) {
          const withMemo = await repo.updateLocal(created.id, { memos: { ...(created.memos ?? {}), [chart.kind]: draft } });
          if (current()) setRecord(withMemo);
        }
      }
      if (current()) setSavedAt(new Date().toLocaleTimeString());
    } catch (failure) {
      if (current()) setError(archiveError(failure));
    } finally {
      if (current()) setBusy(false);
    }
  }, [repo, record, draft, chart, isMemo, resolution, busy]);

  const heading = isMemo ? "批注" : "笔记";

  return (
    <Card as="section" size="sm" variant="default" id={isMemo ? "astro-memo" : "astro-note"}
      aria-label={isMemo ? "命盘批注区块" : "命盘笔记区块"}
      className="astro-chart-note-card mt-3 min-w-0 gap-2.5 rounded-lg border-xy-border px-3">
      <h3 className="m-0 text-sm font-semibold text-xy-text">{heading}</h3>
      {isMemo ? (
        <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">
          批注与笔记分别保存，编辑其中一项不会修改另一项。
        </p>
      ) : null}
      {resolution === "error" ? <div>
        <p role="alert" className="mt-0 mb-2 text-xs leading-relaxed text-xy-danger">读取本地档案失败。{loadError}</p>
        <ShadcnButton size="sm" variant="outline" type="button" onClick={() => setLookupVersion((version) => version + 1)}>重试读取</ShadcnButton>
      </div> : <p className="m-0 text-xs leading-relaxed text-xy-text-secondary" role="status">
        {resolution === "loading" ? "正在查找本地档案…" : record
          ? `已关联本地档案「${record.name}」。保存后可在本地档案中查看。`
          : "当前命盘尚未与本地档案关联。保存时会新建一条本地档案。"}
      </p>}
      <p aria-label={isMemo ? "命盘批注内容" : "命盘笔记内容"}
        className="m-0 rounded-md bg-xy-surface-sunken/55 px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap text-xy-text [overflow-wrap:anywhere]">
        {resolution === "ready" ? note || (isMemo ? "暂无批注" : "暂无笔记") : "内容暂不可用"}
      </p>
      <label className="grid min-w-0 gap-1.5 text-xs font-medium text-xy-text-secondary">
        <span>{isMemo ? "编辑批注" : "编辑笔记"}</span>
        <ShadcnTextarea aria-label={isMemo ? "命盘批注" : "命盘笔记"} value={draft} rows={4}
          className="max-h-60 [field-sizing:fixed]" disabled={resolution !== "ready"}
          placeholder={isMemo ? "暂无批注" : "暂无笔记"}
          onChange={(event) => { setDraft(event.target.value); setSavedAt(""); }} />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <ShadcnButton type="button" size="sm" variant="outline" aria-busy={busy || undefined} disabled={resolution !== "ready" || busy || (bound && !dirty)} onClick={() => { void save(); }}>
          {resolution === "loading" ? "正在查找…" : resolution === "error" ? "暂不可保存" : busy ? "保存中…" : bound ? (isMemo ? "保存批注" : "保存笔记") : (isMemo ? "存入本地档案并记批注" : "存入本地档案并记笔记")}
        </ShadcnButton>
        {savedAt && !dirty ? <span role="status" title={`已保存（${savedAt}）`} className="text-xs text-xy-success">已保存</span> : null}
      </div>
      {error ? <p role="alert" className="m-0 text-xs text-xy-danger">{error}</p> : null}
    </Card>
  );
}

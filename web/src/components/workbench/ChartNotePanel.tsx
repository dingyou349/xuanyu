import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/design/cn";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Chart } from "../../types";
import { archiveRepository, type ArchiveRepository } from "../../archive/repository";
import type { ArchiveRecord } from "../../archive/types";
import { archiveError } from "../../archive/SavePanel";

/**
 * 跨技法命盘笔记与技法批注共享编辑面板。
 *
 * 存储沿用既有本地档案的 `notes` 与 `memos[kind]`，互不覆写；
 * 支持防抖自动保存、⌘S / Ctrl+S 快捷键保存与未保存状态提示，并可嵌入工作台检查器。
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_AUTOSAVE_DELAY_MS = 1200;

/** 从既有路由 hash 取本地面盘记录 id（`#chart/local/<id>`）；其它路由一律 null。 */
export function localRecordIdFromHash(hash: string): string | null {
  const match = /(?:^|[#/])chart\/local\/([^/?#]+)/.exec(String(hash || ""));
  if (!match) return null;
  return UUID.test(match[1]) ? match[1] : null;
}

/** 记录与当前盘是否同一张（同技法 + 同排盘时刻）。 */
function sameChartIdentity(record: ArchiveRecord, chart: Chart): boolean {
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
async function resolveNoteRecord(
  { chart, repository, hash, maxCandidates = 10 }: ResolveNoteRecordOptions,
): Promise<ArchiveRecord | undefined> {
  const id = localRecordIdFromHash(hash);
  if (id) {
    const record = await repository.getLocal(id);
    if (record && sameChartIdentity(record, chart)) return record;
    if (record) return undefined;
  }
  const summaries = await repository.listLocal({ kind: chart.kind, recordType: "chart" });
  const candidates = summaries
    .filter((row) => row.kind === chart.kind && row.name === chart.name)
    .slice(0, maxCandidates);
  for (const candidate of candidates) {
    const record = await repository.getLocal(candidate.id);
    if (record && sameChartIdentity(record, chart)) return record;
  }
  return undefined;
}

export interface ChartNotePanelProps {
  chart: Chart;
  /** 注入点：测试用假库；生产缺省即全局本地档案库。 */
  repository?: ArchiveRepository;
  /** 注入点：路由路径；生产缺省读 window.location.pathname。 */
  hash?: string;
  /**
   * 存储口径：
   *  · `notes`（缺省）→ 档案 `notes`；
   *  · `memo` → 档案 `memos[kind]`（独立于通用笔记）。
   */
  mode?: "notes" | "memo";
  /** 自动保存防抖时长（毫秒），传 0 关闭自动保存。 */
  autoSaveDelayMs?: number;
  /** 紧凑模式，便于直接嵌入共享侧边检查器。 */
  compact?: boolean;
  className?: string;
}

export function ChartNotePanel({
  chart,
  repository,
  hash,
  mode = "notes",
  autoSaveDelayMs = DEFAULT_AUTOSAVE_DELAY_MS,
  compact = false,
  className,
}: ChartNotePanelProps) {
  const repo = repository ?? archiveRepository;
  const routeHash = hash ?? (typeof window === "undefined" ? "" : window.location.pathname);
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
  const userEditedRef = useRef(false);

  const storedValue = (target: ArchiveRecord | null): string =>
    isMemo
      ? ((target?.memos ?? {})[chart.kind] ?? "")
      : (target ? target.notes : chart.notes ?? "");

  useEffect(() => {
    const version = ++contextVersion.current;
    const current = () => contextVersion.current === version;
    userEditedRef.current = false;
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
    return () => {
      if (current()) contextVersion.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chart, repo, routeHash, mode, lookupVersion]);

  const note = storedValue(record);
  const dirty = draft !== note;
  const bound = !!record;

  const save = useCallback(async () => {
    if (resolution !== "ready" || busy) return;
    const version = contextVersion.current;
    const current = () => contextVersion.current === version;
    const valueToSave = draft;
    setBusy(true);
    setError("");
    try {
      if (record) {
        const next = isMemo
          ? await repo.updateLocal(record.id, { memos: { ...(record.memos ?? {}), [chart.kind]: valueToSave } })
          : await repo.updateLocal(record.id, { notes: valueToSave });
        if (current()) setRecord(next);
      } else {
        const created = await repo.saveLocal(chart, { name: chart.name, notes: isMemo ? "" : valueToSave });
        if (current()) setRecord(created);
        if (isMemo) {
          const withMemo = await repo.updateLocal(created.id, { memos: { ...(created.memos ?? {}), [chart.kind]: valueToSave } });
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

  // Debounced autosave once the user edits an already-resolved note/memo.
  useEffect(() => {
    if (autoSaveDelayMs <= 0 || resolution !== "ready" || busy || !dirty || !userEditedRef.current) return;
    const timer = window.setTimeout(() => {
      void save();
    }, autoSaveDelayMs);
    return () => window.clearTimeout(timer);
  }, [autoSaveDelayMs, resolution, busy, dirty, draft, save]);

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      if (resolution === "ready" && !busy && (!bound || dirty)) {
        void save();
      }
    }
  };

  const heading = isMemo ? "技法批注" : "命盘笔记";
  const isApple = typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
  const shortcutLabel = isApple ? "⌘S" : "Ctrl+S";

  return (
    <Card
      as="section"
      size="sm"
      variant="default"
      id={isMemo ? "chart-memo" : "chart-note"}
      aria-label={isMemo ? "命盘批注区块" : "命盘笔记区块"}
      onKeyDown={handleKeyDown}
      className={cn(
        "xy-chart-note-card min-w-0 gap-2.5 rounded-lg border-xy-border px-3",
        compact ? "mt-0 border-0 bg-transparent px-0 shadow-none" : "mt-3",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-sm font-semibold text-xy-text">{heading}</h3>
        <div className="flex items-center gap-2 text-xs">
          {busy ? (
            <span role="status" className="text-xy-text-muted">保存中…</span>
          ) : dirty ? (
            <span role="status" data-testid="chart-note-unsaved" className="font-medium text-xy-warning">未保存</span>
          ) : savedAt ? (
            <span role="status" title={`已保存（${savedAt}）`} className="text-xy-success">已保存</span>
          ) : null}
        </div>
      </div>

      {resolution === "error" ? (
        <div>
          <p role="alert" className="mt-0 mb-2 text-xs leading-relaxed text-xy-danger">
            读取本地档案失败。{loadError}
          </p>
          <ShadcnButton size="sm" variant="outline" type="button" onClick={() => setLookupVersion((version) => version + 1)}>
            重试读取
          </ShadcnButton>
        </div>
      ) : (
        <p className="m-0 text-xs leading-relaxed text-xy-text-secondary" role="status">
          {resolution === "loading"
            ? "正在查找本地档案…"
            : record
              ? `已关联本地档案「${record.name}」，编辑后自动保存。`
              : "保存时将自动存入本地档案。"}
        </p>
      )}

      <label className="grid min-w-0 gap-1.5 text-xs font-medium text-xy-text-secondary">
        <span className="sr-only">{isMemo ? "编辑批注" : "编辑笔记"}</span>
        <ShadcnTextarea
          aria-label={isMemo ? "命盘批注" : "命盘笔记"}
          value={draft}
          rows={compact ? 5 : 4}
          className="max-h-64 text-base sm:text-sm [field-sizing:fixed]"
          disabled={resolution !== "ready"}
          placeholder={isMemo ? "记录本技法的推演要点与批注…" : "记录命盘要点、应期验证或复盘心得…"}
          onChange={(event) => {
            userEditedRef.current = true;
            setDraft(event.target.value);
            setSavedAt("");
          }}
        />
      </label>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <ShadcnButton
          type="button"
          size="sm"
          variant="outline"
          aria-busy={busy || undefined}
          disabled={resolution !== "ready" || busy || (bound && !dirty)}
          onClick={() => { void save(); }}
        >
          {resolution === "loading"
            ? "正在查找…"
            : resolution === "error"
              ? "暂不可保存"
              : busy
                ? "保存中…"
                : bound
                  ? (isMemo ? "保存批注" : "保存笔记")
                  : (isMemo ? "存入本地档案并记批注" : "存入本地档案并记笔记")}
        </ShadcnButton>
        <span className="text-[11px] text-xy-text-muted">支持自动保存 · {shortcutLabel}</span>
      </div>

      {error ? <p role="alert" className="m-0 text-xs text-xy-danger">{error}</p> : null}
    </Card>
  );
}

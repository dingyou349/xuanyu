import React, { useEffect, useMemo, useRef, useState } from "react";
import { PanelLeftClose, PanelLeftOpen, Plus, RotateCcw, Search } from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger } from "../components/ui/select";
import { matchesUserQuery } from "../locale/scriptMode";
import {
  VERDICT_TONE,
  claimFilterKey,
  claimVerdict,
  claimVerdictText,
  rateNeedsReview,
  type ClaimFilterKey,
} from "./claimDraft";
import type { VerifyClaimEntry } from "./verifyStore";
import styles from "./verify-proof-desk.module.css";

export type ClaimSortMode = "created" | "run" | "title";
export type ClaimGroupKey = "holds" | "unrefuted" | "fail" | "open";

export interface ClaimGroupDef {
  readonly key: ClaimGroupKey;
  readonly label: string;
  readonly mark: string;
  readonly tone: "ok" | "muted";
  readonly has: readonly ClaimFilterKey[];
}

/** 4 verdict groups keeping「显著支持」and「未见反例」deliberately distinct. */
export const CLAIM_GROUPS: readonly ClaimGroupDef[] = Object.freeze([
  { key: "holds", label: "显著支持", mark: "✓", tone: "ok", has: ["holds"] },
  { key: "unrefuted", label: "未见反例", mark: "✓", tone: "muted", has: ["unrefuted"] },
  { key: "fail", label: "未支持", mark: "–", tone: "muted", has: ["refuted", "not_supported"] },
  { key: "open", label: "未判", mark: "○", tone: "muted", has: ["insufficient", "partial", "none"] },
]);

const SORT_OPTIONS: ReadonlyArray<{ value: ClaimSortMode; label: string }> = [
  { value: "created", label: "新建的在前" },
  { value: "run", label: "最近运行的在前" },
  { value: "title", label: "按名称" },
];

const VERDICT_MARK: Record<ClaimFilterKey, string> = {
  holds: "✓",
  unrefuted: "✓",
  refuted: "✗",
  not_supported: "–",
  insufficient: "?",
  partial: "…",
  none: "○",
};

export function claimGroup(entry: Pick<VerifyClaimEntry, "lastRun"> | null | undefined): ClaimGroupKey {
  const fk = claimFilterKey(entry);
  return (CLAIM_GROUPS.find((g) => g.has.includes(fk)) || CLAIM_GROUPS[CLAIM_GROUPS.length - 1]).key;
}

/** Stable ordering (default by `createdAt` desc so editing/running never jumps the active item). */
export function sortClaims(list: readonly VerifyClaimEntry[], mode: ClaimSortMode): VerifyClaimEntry[] {
  const out = list.slice();
  if (mode === "run") {
    return out.sort(
      (a, b) => ((b.lastRun?.at || 0) - (a.lastRun?.at || 0)) || ((b.createdAt || 0) - (a.createdAt || 0)),
    );
  }
  if (mode === "title") {
    return out.sort(
      (a, b) =>
        `${a.title}`.localeCompare(`${b.title}`, "zh-Hans-CN") || ((b.createdAt || 0) - (a.createdAt || 0)),
    );
  }
  return out.sort((a, b) => ((b.createdAt || 0) - (a.createdAt || 0)) || (a.id < b.id ? 1 : -1));
}

export function matchClaim(entry: VerifyClaimEntry, query: string): boolean {
  const trimmed = `${query || ""}`.trim();
  if (!trimmed) return true;
  const fields = [
    entry.title,
    entry.quote,
    entry.source?.sourceQuote,
    entry.source?.sourceBookTitle,
    entry.source?.sourceChapterTitle,
  ];
  return fields.some((val) => val && matchesUserQuery(`${val}`, trimmed, { anyScript: true }));
}

export interface VerifyClaimListProps {
  claims: readonly VerifyClaimEntry[];
  selectedId: string;
  onSelect: (id: string) => void;
  onCreate: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  runningId?: string;
  draftIds?: ReadonlySet<string>;
  clearToken?: number;
  trashCount?: number;
  onOpenTrash?: () => void;
  presetsSection?: React.ReactNode;
}

export function VerifyClaimList({
  claims,
  selectedId,
  onSelect,
  onCreate,
  collapsed,
  onToggleCollapse,
  runningId = "",
  draftIds,
  clearToken = 0,
  trashCount = 0,
  onOpenTrash,
  presetsSection,
}: VerifyClaimListProps) {
  const [query, setQuery] = useState("");
  const [sortMode, setSortMode] = useState<ClaimSortMode>("created");
  const [filterGroup, setFilterGroup] = useState<"" | ClaimGroupKey>("");
  const listRef = useRef<HTMLUListElement | null>(null);

  useEffect(() => {
    if (clearToken) {
      setQuery("");
      setFilterGroup("");
    }
  }, [clearToken]);

  const sorted = useMemo(() => sortClaims(claims, sortMode), [claims, sortMode]);
  const counts = useMemo(() => {
    const map: Record<ClaimGroupKey, number> = { holds: 0, unrefuted: 0, fail: 0, open: 0 };
    for (const c of claims) map[claimGroup(c)] += 1;
    return map;
  }, [claims]);

  const shown = useMemo(
    () =>
      CLAIM_GROUPS.reduce<VerifyClaimEntry[]>(
        (acc, g) =>
          acc.concat(
            sorted.filter(
              (c) => claimGroup(c) === g.key && (!filterGroup || filterGroup === g.key) && matchClaim(c, query),
            ),
          ),
        [],
      ),
    [sorted, filterGroup, query],
  );

  const shownCounts = useMemo(() => {
    const map: Record<ClaimGroupKey, number> = { holds: 0, unrefuted: 0, fail: 0, open: 0 };
    for (const c of shown) map[claimGroup(c)] += 1;
    return map;
  }, [shown]);

  const tabId = shown.some((c) => c.id === selectedId) ? selectedId : shown[0]?.id;
  const sortLabel = SORT_OPTIONS.find((opt) => opt.value === sortMode)?.label || "新建的在前";

  const handleListKeyDown = (e: React.KeyboardEvent<HTMLUListElement>) => {
    if (!shown.length || e.metaKey || e.ctrlKey || e.altKey) return;
    const curIdx = Math.max(
      0,
      shown.findIndex((c) => c.id === selectedId),
    );
    let nextIdx = -1;
    if (e.key === "ArrowDown") nextIdx = Math.min(shown.length - 1, curIdx + 1);
    else if (e.key === "ArrowUp") nextIdx = Math.max(0, curIdx - 1);
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = shown.length - 1;
    if (nextIdx < 0) return;
    e.preventDefault();
    const targetId = shown[nextIdx].id;
    onSelect(targetId);
    setTimeout(() => {
      const btn = listRef.current?.querySelector<HTMLButtonElement>(`[data-claim-id="${targetId}"]`);
      btn?.focus();
    }, 0);
  };

  if (collapsed) {
    return (
      <aside className={`${styles.rail} ${styles.railCollapsed}`} aria-label="断语库（已收起）">
        <Button
          size="xs"
          variant="ghost"
          onClick={onToggleCollapse}
          aria-expanded={false}
          aria-label={`展开断语库（${claims.length} 条）`}
          title="展开断语库"
        >
          <PanelLeftOpen className="size-4" />
        </Button>
        <Button size="xs" variant="ghost" onClick={onCreate} aria-label="新建断语" title="新建断语">
          <Plus className="size-4" />
        </Button>
      </aside>
    );
  }

  return (
    <aside className={styles.rail} aria-label="断语库" data-testid="verify-claim-list">
      <div className={styles.railHead}>
        <h2 className={styles.railTitle}>断语库</h2>
        <span className={styles.railCount}>{claims.length}</span>
        <Button size="xs" variant="outline" onClick={onCreate} aria-label="新建命题">
          <Plus className="size-3.5" /> 新建
        </Button>
        <Button
          size="xs"
          variant="ghost"
          onClick={onToggleCollapse}
          aria-expanded={true}
          aria-label="收起断语库"
          title="收起断语库"
        >
          <PanelLeftClose className="size-3.5" />
        </Button>
      </div>

      <div className={styles.railTools}>
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2.5 size-3.5 text-xy-text-muted" aria-hidden="true" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜名称、原句、书名"
            aria-label="搜断语（名称、原句、书名）"
            className="h-8 pl-8 text-xs"
          />
        </div>

        <div className={styles.filterChips} role="group" aria-label="按结论筛选">
          <button
            type="button"
            className={styles.filterChip}
            aria-pressed={!filterGroup}
            onClick={() => setFilterGroup("")}
          >
            全部 {claims.length}
          </button>
          {CLAIM_GROUPS.map((g) => (
            <button
              key={g.key}
              type="button"
              className={styles.filterChip}
              aria-pressed={filterGroup === g.key}
              onClick={() => setFilterGroup(filterGroup === g.key ? "" : g.key)}
            >
              {g.label} {counts[g.key]}
            </button>
          ))}
        </div>

        <Select value={sortMode} onValueChange={(v) => { if (v) setSortMode(v as ClaimSortMode); }}>
          <SelectTrigger aria-label="组内排序" className="h-7 text-xs">
            <span>{sortLabel}</span>
          </SelectTrigger>
          <SelectContent>
            {SORT_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ul ref={listRef} className={styles.claimUl} onKeyDown={handleListKeyDown}>
        {shown.map((entry, idx) => {
          const v = claimVerdict(entry);
          const gKey = claimGroup(entry);
          const head = idx === 0 || claimGroup(shown[idx - 1]) !== gKey
            ? CLAIM_GROUPS.find((g) => g.key === gKey) || null
            : null;
          const fk = claimFilterKey(entry);
          const st0 = entry.claim?.statements?.[0];
          const flags = [
            draftIds?.has(entry.id) ? "有改动未存" : "",
            rateNeedsReview(st0) ? "问法待复核" : "",
          ].filter(Boolean);
          const vt = entry.id === runningId ? "正在运行…" : claimVerdictText(entry);
          const tone = fk === "unrefuted" ? "muted" : VERDICT_TONE[v as keyof typeof VERDICT_TONE] || "muted";
          const markClass =
            tone === "ok" ? styles.markOk : tone === "bad" ? styles.markBad : tone === "warn" ? styles.markWarn : "";

          return (
            <React.Fragment key={entry.id}>
              {head && (
                <li className={styles.groupHead} aria-hidden="true">
                  <i className={`${styles.verdictMark} ${head.tone === "ok" ? styles.markOk : ""}`}>{head.mark}</i>
                  {head.label} · {shownCounts[head.key]}
                </li>
              )}
              <li>
                <button
                  type="button"
                  data-claim-id={entry.id}
                  tabIndex={entry.id === tabId ? 0 : -1}
                  className={`${styles.claimItem}${entry.id === selectedId ? ` ${styles.claimItemActive}` : ""}`}
                  aria-current={entry.id === selectedId ? "true" : undefined}
                  onClick={() => onSelect(entry.id)}
                >
                  {head && (
                    <span className={styles.srOnly}>
                      {head.label}组，{shownCounts[head.key]} 条：
                    </span>
                  )}
                  <span className={styles.claimTitle}>
                    <i className={`${styles.verdictMark} ${markClass}`} aria-hidden="true">
                      {entry.id === runningId ? "⟳" : VERDICT_MARK[fk] || "○"}
                    </i>
                    {entry.title}
                  </span>
                  <span className={styles.claimMeta}>
                    {vt}
                    {entry.source?.sourceBookTitle ? ` · 《${entry.source.sourceBookTitle}》` : ""}
                    {entry.versions.length > 0 ? ` · 留档 ${entry.versions.length} 版` : ""}
                  </span>
                  {flags.length > 0 && <span className={styles.claimFlags}>{flags.join(" · ")}</span>}
                </button>
              </li>
            </React.Fragment>
          );
        })}
      </ul>

      {claims.length > 0 && shown.length === 0 && (
        <p className="m-0 py-3 text-center text-xs text-xy-text-muted">
          没有符合条件的断语。{query ? "换个词搜索" : ""}{query && filterGroup ? "，或" : ""}{filterGroup ? "点「全部」查看所有断语" : ""}。
        </p>
      )}
      {claims.length === 0 && <p className="m-0 py-3 text-center text-xs text-xy-text-muted">还没有断语</p>}

      {presetsSection}

      {onOpenTrash && (
        <div className={styles.railFoot}>
          <Button size="xs" variant="ghost" onClick={onOpenTrash}>
            <RotateCcw className="size-3.5" /> 回收站{trashCount > 0 ? ` (${trashCount})` : ""}
          </Button>
        </div>
      )}
    </aside>
  );
}

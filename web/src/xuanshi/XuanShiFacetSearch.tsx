import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MotionCollapse, MotionSharedPill } from "@/components/motion/MotionPrimitives";
import { ChevronDown, Search, X } from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { fetchFacets, formatCount, getFacetsData, type FacetOptionItem } from "./dataService";

const TRAD_ZHENGSHI = "正史";
const TRAD_YEZAI = "野载";
const CHIP_PREVIEW_LIMIT = 16;

export type FacetDimension = "dynasty" | "technique" | "history" | "evidence";

export interface FacetSelection {
  tradition: string;
  q: string;
  dynasty: string[];
  technique: string[];
  history: string[];
  evidence: string;
}

const EMPTY_SEL = (): { dynasty: string[]; technique: string[]; history: string[]; evidence: string } => ({
  dynasty: [],
  technique: [],
  history: [],
  evidence: "",
});

export const FACET_PRESET_EXAMPLES: { label: string; cfg: Partial<FacetSelection> }[] = [
  { label: "袁天纲", cfg: { q: "袁天纲" } },
  { label: "扶乩", cfg: { q: "扶乩" } },
  { label: "彗孛", cfg: { q: "彗孛" } },
  { label: "唐 × 星占", cfg: { dynasty: ["唐"], technique: ["星占"] } },
  { label: "宋 × 太一", cfg: { dynasty: ["宋"], technique: ["太一"] } },
  { label: "高证据条目", cfg: { evidence: "高" } },
  { label: "野载 · 志怪", cfg: { tradition: TRAD_YEZAI, dynasty: ["志怪笔记"] } },
  { label: "野载 × 冥报", cfg: { tradition: TRAD_YEZAI, technique: ["冥报"] } },
];

export interface XuanShiFacetSearchProps {
  tradition?: string;
  q?: string;
  sel?: Partial<FacetSelection>;
  compactHeader?: boolean;
  hideTraditionToggle?: boolean;
  defaultOpenGroups?: FacetDimension[];
  onSearch?: (sel: FacetSelection) => void;
}

const XuanShiFacetSearch: React.FC<XuanShiFacetSearchProps> = ({
  tradition: initialTradition = TRAD_ZHENGSHI,
  q: initialQ = "",
  sel: initialSel,
  compactHeader = false,
  hideTraditionToggle = false,
  defaultOpenGroups = ["dynasty", "history"],
  onSearch,
}) => {
  const [tradition, setTraditionState] = useState<string>(initialTradition);
  const [q, setQState] = useState<string>(initialQ);
  const [sel, setSel] = useState({ ...EMPTY_SEL(), ...(initialSel || {}) });
  const [openGroups, setOpenGroups] = useState<Record<FacetDimension, boolean>>(() => ({
    dynasty: defaultOpenGroups.includes("dynasty"),
    technique: defaultOpenGroups.includes("technique"),
    history: defaultOpenGroups.includes("history"),
    evidence: defaultOpenGroups.includes("evidence"),
  }));
  const [expandedLists, setExpandedLists] = useState<Record<string, boolean>>({});
  const [bookFilter, setBookFilter] = useState("");
  const [traditions, setTraditions] = useState<{ key: string; label: string; count?: number }[]>([
    { key: TRAD_ZHENGSHI, label: "正史玄学" },
    { key: TRAD_YEZAI, label: "野载玄学" },
  ]);
  const [options, setOptions] = useState<Record<FacetDimension, { name: string; count: number }[]>>({
    dynasty: [],
    technique: [],
    history: [],
    evidence: [],
  });
  const [totals, setTotals] = useState<{ xuanxue_events?: number; corpus_paragraphs?: number }>({});
  const [loading, setLoading] = useState<boolean>(true);
  const reqSeq = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isYezai = tradition === TRAD_YEZAI;
  const groupLabel = isYezai ? "语料" : "朝代";
  const bookLabel = isYezai ? "典籍" : "史书";

  const reload = async (curTradition = tradition, curQ = q, curSel = sel) => {
    const seq = ++reqSeq.current;
    setLoading(true);
    try {
      let r = await fetchFacets({
        tradition: curTradition,
        q: curQ && curQ.trim() ? curQ.trim() : undefined,
        dynasty: curSel.dynasty,
        technique: curSel.technique,
        history: curSel.history,
        evidence: curSel.evidence || undefined,
      });
      if (!r || !r.options) r = await getFacetsData();
      if (seq !== reqSeq.current) return;
      if (r) {
        if (r.traditions) setTraditions(r.traditions);
        if (r.options) {
          const norm = (arr?: FacetOptionItem[]) =>
            (arr || []).map((item) => ({
              name: item.name || item.value || "",
              count: typeof item.count === "number" ? item.count : 0,
            }));
          setOptions({
            dynasty: norm(r.options.dynasty),
            technique: norm(r.options.technique),
            history: norm(r.options.history),
            evidence: norm(r.options.evidence),
          });
        }
        if (r.totals) setTotals(r.totals);
      }
      setLoading(false);
    } catch {
      if (seq === reqSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    void reload();
    return () => {
      reqSeq.current += 1;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (initialTradition && initialTradition !== tradition) {
      setTraditionState(initialTradition);
      void reload(initialTradition, q, sel);
    }
  }, [initialTradition]);

  const scheduleReload = (nextTrad = tradition, nextQ = q, nextSel = sel) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => void reload(nextTrad, nextQ, nextSel), 160);
  };

  const handleSetTradition = (key: string) => {
    if (key === tradition) return;
    const nextSel = EMPTY_SEL();
    setTraditionState(key);
    setSel(nextSel);
    setQState("");
    setBookFilter("");
    void reload(key, "", nextSel);
  };

  const toggleFacet = (dim: "dynasty" | "technique" | "history", val: string) => {
    const arr = [...sel[dim]];
    const idx = arr.indexOf(val);
    if (idx >= 0) arr.splice(idx, 1);
    else arr.push(val);
    const nextSel = { ...sel, [dim]: arr };
    setSel(nextSel);
    scheduleReload(tradition, q, nextSel);
  };

  const handleSetEvidence = (val: string) => {
    const next = sel.evidence === val ? "" : val;
    const nextSel = { ...sel, evidence: next };
    setSel(nextSel);
    scheduleReload(tradition, q, nextSel);
  };

  const handleSetQ = (val: string) => {
    setQState(val);
    scheduleReload(tradition, val, sel);
  };

  const activeTags: Array<{ key: string; label: string; onRemove: () => void }> = [
    ...sel.dynasty.map((v) => ({ key: `d-${v}`, label: `${groupLabel} · ${v}`, onRemove: () => toggleFacet("dynasty", v) })),
    ...sel.technique.map((v) => ({ key: `t-${v}`, label: `术数 · ${v}`, onRemove: () => toggleFacet("technique", v) })),
    ...sel.history.map((v) => ({ key: `h-${v}`, label: `${bookLabel} · 《${v}》`, onRemove: () => toggleFacet("history", v) })),
    ...(sel.evidence ? [{ key: `e-${sel.evidence}`, label: `证据 · ${sel.evidence}`, onRemove: () => handleSetEvidence(sel.evidence) }] : []),
  ];

  const hasAnyFilter = Boolean(q.trim() || activeTags.length);

  const clearAll = () => {
    const nextSel = EMPTY_SEL();
    setQState("");
    setSel(nextSel);
    setBookFilter("");
    void reload(tradition, "", nextSel);
  };

  const submitSearch = (e?: React.FormEvent) => {
    if (e?.preventDefault) e.preventDefault();
    onSearch?.({
      tradition,
      q: q.trim(),
      dynasty: [...sel.dynasty],
      technique: [...sel.technique],
      history: [...sel.history],
      evidence: sel.evidence,
    });
  };

  const applyPreset = (cfg: Partial<FacetSelection>) => {
    const nextTrad = cfg.tradition || TRAD_ZHENGSHI;
    const nextSel = {
      ...EMPTY_SEL(),
      dynasty: cfg.dynasty ? [...cfg.dynasty] : [],
      technique: cfg.technique ? [...cfg.technique] : [],
      history: cfg.history ? [...cfg.history] : [],
      evidence: cfg.evidence || "",
    };
    const nextQ = cfg.q || "";
    setTraditionState(nextTrad);
    setQState(nextQ);
    setSel(nextSel);
    void reload(nextTrad, nextQ, nextSel);
    onSearch?.({ tradition: nextTrad, q: nextQ.trim(), ...nextSel });
  };

  const renderGroup = (label: string, dim: FacetDimension, isEvidence = false) => {
    const allOpts = options[dim] || [];
    const filteredOpts =
      dim === "history" && bookFilter.trim()
        ? allOpts.filter((o) => o.name.toLowerCase().includes(bookFilter.trim().toLowerCase()))
        : allOpts;
    const isExpanded = Boolean(openGroups[dim]);
    const showAll = Boolean(expandedLists[dim]) || Boolean(dim === "history" && bookFilter.trim());
    const visibleOpts =
      dim === "history" && !showAll && filteredOpts.length > CHIP_PREVIEW_LIMIT
        ? filteredOpts.slice(0, CHIP_PREVIEW_LIMIT)
        : filteredOpts;
    const hiddenCount = Math.max(0, filteredOpts.length - visibleOpts.length);
    const selectedCount = dim === "evidence" ? (sel.evidence ? 1 : 0) : sel[dim].length;

    return (
      <div className="xuanshi-facet-group" key={dim} data-open={isExpanded ? "true" : "false"}>
        <Button
          variant="ghost"
          type="button"
          className="xuanshi-facet-group-trigger h-auto w-full justify-between rounded-none font-semibold"
          aria-expanded={isExpanded}
          onClick={() => setOpenGroups((prev) => ({ ...prev, [dim]: !prev[dim] }))}
        >
          <span className="xuanshi-facet-group-name">{label}</span>
          <span className="xuanshi-facet-group-meta">
            {selectedCount > 0 ? <span className="xuanshi-facet-selected-badge">已选 {selectedCount}</span> : null}
            <span className="xuanshi-facet-group-total">{allOpts.length} 项</span>
            <ChevronDown className="xuanshi-facet-group-chev" aria-hidden="true" />
          </span>
        </Button>

        <MotionCollapse open={isExpanded}>
          <div className="xuanshi-facet-group-body">
            {dim === "history" && allOpts.length > 16 ? (
              <div className="xuanshi-facet-subfilter">
                <Search className="size-3.5 text-xy-text-muted" aria-hidden="true" />
                <Input
                  type="text"
                  className="xuanshi-facet-subfilter-input h-7 flex-1 border-0 bg-transparent px-0 text-xs shadow-none focus-visible:ring-0"
                  placeholder={`快滤${bookLabel}名…`}
                  aria-label={`快滤${bookLabel}`}
                  value={bookFilter}
                  onChange={(e) => setBookFilter(e.target.value)}
                />
                {bookFilter ? (
                  <Button variant="ghost" size="icon-xs" type="button" className="xuanshi-facet-subfilter-clear size-5" aria-label="清除快滤" onClick={() => setBookFilter("")}>
                    <X className="size-3" />
                  </Button>
                ) : null}
              </div>
            ) : null}
            <div className="xuanshi-facet-chips">
              {visibleOpts.map((o) => {
                const active = dim === "evidence" ? sel.evidence === o.name : sel[dim].includes(o.name);
                const zero = o.count === 0 && !active;
                const lbl = dim === "history" ? `《${o.name}》` : isEvidence ? `${o.name}证据` : o.name;
                return (
                  <Button
                    variant="pill"
                    size="xs"
                    motionPreset="press"
                    type="button"
                    key={`${dim}-${o.name}`}
                    className={`xuanshi-fchip xuanshi-ios-chip h-auto rounded-full${active ? " is-active is-picked border-transparent bg-transparent text-xy-accent-contrast shadow-none aria-pressed:border-transparent aria-pressed:bg-transparent aria-pressed:font-medium aria-pressed:text-xy-accent-contrast hover:border-transparent hover:bg-transparent hover:text-xy-accent-contrast" : ""}${zero ? " is-zero" : ""}`}
                    aria-pressed={active}
                    onClick={() => (dim === "evidence" ? handleSetEvidence(o.name) : toggleFacet(dim, o.name))}
                  >
                    <span className="xuanshi-fchip-label">{lbl}</span>
                    <span className="xuanshi-fchip-n">{o.count}</span>
                  </Button>
                );
              })}
              {hiddenCount > 0 ? (
                <Button
                  variant="ghost"
                  size="xs"
                  type="button"
                  className="xuanshi-fchip is-more h-auto rounded-full"
                  onClick={() => setExpandedLists((prev) => ({ ...prev, [dim]: true }))}
                >
                  展开其余 {hiddenCount} 部
                </Button>
              ) : dim === "history" && showAll && !bookFilter && filteredOpts.length > CHIP_PREVIEW_LIMIT ? (
                <Button
                  variant="ghost"
                  size="xs"
                  type="button"
                  className="xuanshi-fchip is-more h-auto rounded-full"
                  onClick={() => setExpandedLists((prev) => ({ ...prev, [dim]: false }))}
                >
                  收起部分{bookLabel}
                </Button>
              ) : null}
            </div>
          </div>
        </MotionCollapse>
      </div>
    );
  };

  const zs: { count?: number } = traditions.find((t) => t.key === TRAD_ZHENGSHI) || {};
  const ye: { count?: number } = traditions.find((t) => t.key === TRAD_YEZAI) || {};

  return (
    <div className={`xuanshi-facet-search${compactHeader ? " is-compact" : ""}`}>
      {!compactHeader && (
        <div className="xuanshi-facet-head">
          <h2 className="xuanshi-display is-h2">检索</h2>
          <div className="xuanshi-stat-sub xuanshi-facet-sub">
            正史玄学 <b>{formatCount(zs.count)}</b> 条 · 野载玄学 <b>{formatCount(ye.count)}</b> 条 · 分组筛选 · 典籍原文直达
          </div>
        </div>
      )}

      {(!hideTraditionToggle || !compactHeader) && (
        <div className="xuanshi-facet-top-bar">
          {!hideTraditionToggle && (
            <div className="xuanshi-ov-trad-seg" role="group" aria-label="选择传统">
              {traditions.map((t) => (
                <Button variant="ghost" size="xs" motionPreset="none" type="button" key={`trad-${t.key}`}
                  className={`xuanshi-ov-trad-btn xuanshi-ios-seg-btn relative isolate h-auto rounded-full border-0 bg-transparent shadow-none aria-pressed:bg-transparent aria-pressed:shadow-none hover:border-transparent ${tradition === t.key ? "is-active font-semibold text-xy-accent hover:bg-transparent hover:text-xy-accent" : "text-xy-text-secondary hover:bg-xy-text/[0.045] hover:text-xy-text"}`}
                  aria-pressed={tradition === t.key} onClick={() => handleSetTradition(t.key)}>
                  {tradition === t.key && <MotionSharedPill layoutId="xuanshi-facet-trad-pill" className="xuanshi-ios-seg-thumb" />}
                  <span>{t.label}</span>
                  <span className="xuanshi-ov-trad-num">{formatCount(t.count)}</span>
                </Button>
              ))}
            </div>
          )}

          {!compactHeader && (
            <form className="xuanshi-facet-search-bar" onSubmit={submitSearch}>
              <Search className="xuanshi-ov-search-ico" aria-hidden="true" />
              <Input
                type="text"
                className="xuanshi-ov-search-input h-8 flex-1 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
                placeholder="人物 · 术数 · 原文 · 朝代…"
                aria-label="玄学史多维检索关键词"
                value={q}
                autoComplete="off"
                onChange={(e) => handleSetQ(e.target.value)}
              />
            </form>
          )}
        </div>
      )}

      {activeTags.length > 0 && (
        <div className="xuanshi-facet-active-strip" aria-label="已选筛选条件">
          <span className="xuanshi-facet-active-label">已选</span>
          {activeTags.map((tag) => (
            <Button
              variant="ghost"
              size="xs"
              type="button"
              key={tag.key}
              className="xuanshi-facet-active-pill h-auto rounded-full"
              onClick={tag.onRemove}
              aria-label={`移除 ${tag.label}`}
            >
              <span>{tag.label}</span>
              <X className="size-3" aria-hidden="true" />
            </Button>
          ))}
          <Button variant="ghost" size="xs" type="button" className="xuanshi-clear-btn h-auto" onClick={clearAll}>
            清空
          </Button>
        </div>
      )}

      <div className="xuanshi-facet-groups">
        {renderGroup(groupLabel, "dynasty", false)}
        {renderGroup("术数", "technique", false)}
        {renderGroup(bookLabel, "history", false)}
        {renderGroup("证据", "evidence", true)}
      </div>

      <div className="xuanshi-search-summary">
        <div className="xuanshi-summary-left">
          {loading ? (
            <span className="xuanshi-summary-loading">检索中…</span>
          ) : (
            <span className="xuanshi-summary-counts">
              匹配 <b>{formatCount(totals.xuanxue_events)}</b> 条玄学事件
            </span>
          )}
          {hasAnyFilter && activeTags.length === 0 ? (
            <Button variant="ghost" size="xs" type="button" className="xuanshi-clear-btn h-auto" onClick={clearAll}>
              清空
            </Button>
          ) : null}
        </div>
        <Button variant="default" size="sm" type="button" className="xuanshi-btn-ink xy-solid-primary" onClick={() => submitSearch()}>
          去检索 →
        </Button>
      </div>

      {!compactHeader && (
        <div className="xuanshi-examples">
          <span className="xuanshi-examples-label">示例</span>
          {FACET_PRESET_EXAMPLES.map((ex) => (
            <Button
              variant="ghost"
              size="xs"
              type="button"
              key={ex.label}
              className="xuanshi-example h-auto rounded-full font-normal"
              onClick={() => applyPreset(ex.cfg)}
            >
              {ex.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
};

export default XuanShiFacetSearch;

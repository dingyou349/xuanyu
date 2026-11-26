import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useState, useEffect, useCallback, useRef } from "react";
import { celestialDateWithCalendar } from "./xuanshiDate";
import { matchesUserQuery } from "../locale/scriptMode";
import {
  fetchEvents,
  fetchCelestial,
  fetchFigures,
  fetchStories,
  fetchTechniques,
  fetchDynasties,
  fetchCelestialTerms,
} from "./dataService";

const arr = (r: any) => (Array.isArray(r) ? r : (r && r.items) || []);
const EMPTY_SEL = () => ({ dynasty: [], technique: [], history: [], evidence: "" });
const GROUP_SHOW_MAX = (key: string) => (key === "events" ? 24 : 12);
const groupHit = (g: any) =>
  Number.isFinite(Number(g && g.total)) ? Number(g.total) : ((g && g.items) || []).length;
const groupShown = (g: any) =>
  Math.min(((g && g.items) || []).length, GROUP_SHOW_MAX(g && g.key));

export interface SearchSelection {
  dynasty: string[];
  technique: string[];
  history: string[];
  evidence: string;
}

export interface XuanShiSearchProps {
  ui?: {
    search?: {
      q?: string;
      tradition?: string;
      dynasty?: string[];
      technique?: string[];
      history?: string[];
      evidence?: string;
    };
  };
  onHome?: () => void;
  onOpenEvent?: (id: string) => void;
  onOpenFigure?: (slug: string) => void;
  /** 故事/术数/朝代/天象词条/天象的统一深链（本地 refs 均带 slug/event_id）。 */
  onOpenRef?: (kind: "story" | "technique" | "dynasty" | "celestial_term" | "celestial", ref: string) => void;
  onPersist?: (key: string, state: any) => void;
}

export const XuanShiSearch: React.FC<XuanShiSearchProps> = ({
  ui,
  onHome,
  onOpenEvent,
  onOpenFigure,
  onOpenRef,
  onPersist,
}) => {
  const f = ui?.search || {};
  const [q, setQ] = useState<string>(f.q || "");
  const [keywordInput, setKeywordInput] = useState<string>(f.q || "");
  const [tradition, setTradition] = useState<string>(f.tradition || "");
  const [sel, setSel] = useState<SearchSelection>({
    dynasty: Array.isArray(f.dynasty) ? f.dynasty.slice() : [],
    technique: Array.isArray(f.technique) ? f.technique.slice() : [],
    history: Array.isArray(f.history) ? f.history.slice() : [],
    evidence: f.evidence || "",
  });

  const [groups, setGroups] = useState<any[] | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [err, setErr] = useState<string>("");
  const [searchErrors, setSearchErrors] = useState<string[]>([]);
  const [refErrors, setRefErrors] = useState<string[]>([]);
  const [retryVersion, setRetryVersion] = useState(0);
  const requestSeq = useRef(0);
  const persistRef = useRef(onPersist);
  persistRef.current = onPersist;
  const [refs, setRefs] = useState<any>({
    techniques: [],
    dynasties: [],
    terms: [],
    stories: [],
  });

  const isActive = useCallback(() => {
    return !!(
      (q && q.trim()) ||
      tradition ||
      sel.dynasty.length ||
      sel.technique.length ||
      sel.history.length ||
      sel.evidence
    );
  }, [q, tradition, sel]);

  useEffect(() => {
    let cancelled = false;
    void Promise.allSettled([
      fetchTechniques(), fetchDynasties(), fetchCelestialTerms(), fetchStories({}),
    ]).then((results) => {
      if (cancelled) return;
      const names = ["术数词条", "朝代词条", "天象词条", "故事专题"];
      setRefErrors(results.flatMap((result, i) => result.status === "rejected" ? [names[i]] : []));
      const value = (index: number) => results[index].status === "fulfilled"
        ? arr((results[index] as PromiseFulfilledResult<any>).value) : [];
      setRefs({ techniques: value(0), dynasties: value(1), terms: value(2), stories: value(3) });
    });
    return () => { cancelled = true; };
  }, [retryVersion]);

  const run = useCallback(async () => {
    const requestId = ++requestSeq.current;
    if (!isActive()) {
      setGroups(null);
      setLoading(false);
      setErr("");
      setSearchErrors([]);
      persistRef.current?.("search", { q, tradition, ...sel });
      return;
    }
    setLoading(true);
    setErr("");
    setSearchErrors([]);
    const ql = (q || "").trim();
    try {
      const results = await Promise.allSettled([
        fetchEvents({
          tradition: tradition || undefined,
          dynasties: sel.dynasty.length ? sel.dynasty : undefined,
          techniques: sel.technique.length ? sel.technique : undefined,
          histories: sel.history.length ? sel.history : undefined,
          evidence: sel.evidence || undefined,
          q: ql || undefined,
          page: 1,
          page_size: 40,
        }),
        ql ? fetchCelestial({ q: ql, page_size: 20 }) : Promise.resolve({}),
        ql ? fetchFigures({ status: "all", q: ql, limit: 24 }) : Promise.resolve({}),
      ]);
      if (requestId !== requestSeq.current) return;
      const sourceNames = ["玄学事件", "天象", "人物列传"];
      const failures = results.flatMap((result, i) => result.status === "rejected" ? [sourceNames[i]] : []);
      const value = (index: number) => results[index].status === "fulfilled"
        ? (results[index] as PromiseFulfilledResult<any>).value : {};
      const [evRes, cel, fig] = [value(0), value(1), value(2)];

      const filt = (a: any[]) =>
        !ql ? [] : (a || []).filter((x) => matchesUserQuery(
          `${x.name || ""}${x.one_liner || ""}${x.alt_names || ""}${x.title || ""}`,
          ql, { anyScript: true }
        ));

      const evItems = arr(evRes);
      const builtGroups = [
        {
          key: "events",
          label: "玄学事件",
          total: (evRes && evRes.total) || evItems.length,
          items: evItems.map((x: any) => ({
            id: x.event_id,
            title: x.title,
            sub: `${x.tradition || ""}${x.dynasty ? " · " + x.dynasty : ""}${
              x.history ? " · 《" + x.history + "》" : ""
            }`,
            snip: x.modern_text || x.original_text,
            snipClassic: !x.modern_text && !!x.original_text,
            chips: [
              x.techniques ? `${x.techniques}`.split(/[;,、，]/)[0] : "",
              x.evidence === "高" ? "高证据" : "",
            ].filter(Boolean),
          })),
        },
        {
          key: "celestial",
          label: "天象",
          total:
            cel && Number.isFinite(Number(cel.total))
              ? Number(cel.total)
              : undefined,
          items: ((cel && cel.events) || (cel && cel.items) || []).map((x: any) => ({
            refKind: "celestial",
            ref: x.event_id,
            title: `${x.omen || "天象"} · ${x.dynasty || ""}`,
            sub: celestialDateWithCalendar(x) || "",
            snip: x.original,
            snipClassic: !!x.original,
          })),
        },
        {
          key: "figures",
          label: "人物列传",
          total:
            fig && Number.isFinite(Number(fig.total))
              ? Number(fig.total)
              : undefined,
          items: ((fig && fig.items) || []).map((x: any) => ({
            slug: x.slug,
            refKind: "figure",
            ref: x.slug,
            title: x.name,
            sub: x.dynasty || "",
            snip: x.one_liner,
          })),
        },
        {
          key: "stories",
          label: "故事专题",
          items: filt(refs.stories).map((x: any) => ({
            refKind: "story",
            ref: x.slug,
            title: x.title || x.name,
            sub: "",
            snip: x.one_liner || x.summary,
          })),
        },
        {
          key: "tech",
          label: "术数词条",
          items: filt(refs.techniques).map((x: any) => ({
            refKind: "technique",
            ref: x.slug,
            title: x.name,
            sub: x.category || "",
            snip: x.one_liner,
          })),
        },
        {
          key: "dyn",
          label: "朝代词条",
          items: filt(refs.dynasties).map((x: any) => ({
            refKind: "dynasty",
            ref: x.slug,
            title: x.name,
            sub: "",
            snip: x.one_liner,
          })),
        },
        {
          key: "terms",
          label: "天象词条",
          items: filt(refs.terms).map((x: any) => ({
            refKind: "celestial_term",
            ref: x.slug,
            title: x.name,
            sub: x.alt_names && x.alt_names !== "None" ? x.alt_names : "",
            snip: x.one_liner,
          })),
        },
      ].filter((g) => g.items.length);

      setGroups(builtGroups);
      setSearchErrors(failures);
      setLoading(false);
      persistRef.current?.("search", {
        q,
        tradition,
        dynasty: sel.dynasty,
        technique: sel.technique,
        history: sel.history,
        evidence: sel.evidence,
      });
    } catch (e: any) {
      if (requestId !== requestSeq.current) return;
      setLoading(false);
      setErr(e?.message || String(e));
    }
  }, [isActive, q, tradition, sel, refs, retryVersion]);

  useEffect(() => {
    void run();
    return () => { requestSeq.current += 1; };
  }, [run]);

  // Invalidate immediately on user action, before React schedules the next effect.
  const invalidateSearch = () => { requestSeq.current += 1; setLoading(false); };
  const submitSearch = () => {
    invalidateSearch();
    if (q === keywordInput) setRetryVersion((v) => v + 1);
    else setQ(keywordInput);
  };

  const removeFacet = (dim: string, val: string) => {
    invalidateSearch();
    if (dim === "tradition") {
      setTradition("");
      return;
    }
    if (dim === "evidence") {
      setSel((prev) => ({ ...prev, evidence: "" }));
      return;
    }
    setSel((prev) => ({
      ...prev,
      [dim]: (prev as any)[dim].filter((x: string) => x !== val),
    }));
  };

  const clearAll = () => {
    invalidateSearch();
    setQ("");
    setKeywordInput("");
    setTradition("");
    setSel(EMPTY_SEL());
    setGroups(null);
    setSearchErrors([]);
    setErr("");
    persistRef.current?.("search", {
      q: "",
      tradition: "",
      dynasty: [],
      technique: [],
      history: [],
      evidence: "",
    });
  };

  const renderPills = () => {
    const pills: Array<{ dim: string; val: string; label: string }> = [];
    if (tradition) {
      pills.push({ dim: "tradition", val: tradition, label: `传统 · ${tradition}` });
    }
    sel.dynasty.forEach((v) =>
      pills.push({ dim: "dynasty", val: v, label: `朝代 · ${v}` })
    );
    sel.technique.forEach((v) =>
      pills.push({ dim: "technique", val: v, label: `术数 · ${v}` })
    );
    sel.history.forEach((v) =>
      pills.push({ dim: "history", val: v, label: `典籍 · 《${v}》` })
    );
    if (sel.evidence) {
      pills.push({ dim: "evidence", val: sel.evidence, label: `证据 · ${sel.evidence}` });
    }
    if (!pills.length) return null;
    return (
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 7,
          alignItems: "center",
          margin: "10px 0 4px",
        }}
      >
        <span className="xuanshi-stat-sub" style={{ marginRight: 2 }}>
          已选
        </span>
        {pills.map((p) => (
          <ShadcnButton unstyled type="button" data-xuanshi-action
            key={p.dim + p.val}
            className="xuanshi-chip is-vermilion"
            style={{ cursor: "pointer" }}
            onClick={() => removeFacet(p.dim, p.val)}
            title="移除"
            aria-label={`移除 ${p.label}`}
          >
            {p.label} <span style={{ opacity: 0.7, marginLeft: 2 }}>×</span>
          </ShadcnButton>
        ))}
        <ShadcnButton unstyled type="button" data-xuanshi-action
          className="xuanshi-link"
          style={{ fontSize: 12, cursor: "pointer" }}
          onClick={clearAll}
        >
          清空所有
        </ShadcnButton>
      </div>
    );
  };

  const evGroup = groups && groups.find((g) => g.key === "events");
  const totalItems = groups
    ? groups.reduce((n, g) => n + g.items.length, 0)
    : 0;

  return (
    <div>
      <div className="xuanshi-crumbs">
        <ShadcnButton unstyled type="button" data-xuanshi-action
          className="xuanshi-crumb"
          onClick={() => onHome?.()}
          style={{ cursor: "pointer" }}
        >
          首页
        </ShadcnButton>
        <span className="xuanshi-crumb-sep">/</span>
        <span>检索结果</span>
      </div>
      <div className="xuanshi-eyebrow">统一检索</div>
      <h2 className="xuanshi-display is-h2" style={{ marginTop: 6 }}>
        事件 / 天象 / 人物 / 词条 全库检索
      </h2>
      <div style={{ margin: "14px 0", display: "flex", gap: 8, maxWidth: 560 }}>
        <ShadcnInput unstyled
          type="text"
          className="input"
          style={{ flex: 1 }}
          placeholder="再叠加关键词:人名 / 朝代 / 术法 / 天象 / 原文" aria-label="检索结果关键词"
          value={keywordInput}
          onChange={(e) => setKeywordInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") submitSearch();
          }}
        />
        <ShadcnButton unstyled
          type="button"
          className="xuanshi-btn is-primary"
          onClick={submitSearch}
        >
          搜索
        </ShadcnButton>
      </div>

      {renderPills()}

      {!loading && isActive() && (searchErrors.length > 0 || (q.trim() && refErrors.length > 0)) && (
        <div role="status" className="xuanshi-hint" style={{ marginTop: 12 }}>
          {[...searchErrors, ...(q.trim() ? refErrors : [])].join("、")}加载失败，以下仅显示已加载来源。
          <ShadcnButton unstyled type="button" className="xuanshi-btn" onClick={() => {
            invalidateSearch();
            setRetryVersion((v) => v + 1);
          }}>重试</ShadcnButton>
        </div>
      )}

      {loading ? (
        <div className="xuanshi-center" style={{ padding: "48px 0" }}>
          <span style={{ color: "var(--ink-muted)", fontSize: 14 }}>检索中…</span>
        </div>
      ) : err ? (
        <div className="xuanshi-center" style={{ padding: "48px 0" }}>
          <span style={{ color: "var(--vermilion)", fontSize: 14 }}>检索失败: {err}</span>
        </div>
      ) : !groups ? (
        <div className="xuanshi-hint" style={{ marginTop: 20 }}>
          从首页「检索」勾选 传统 / 朝代 / 术数 / 史书 / 证据，或在此输入关键词 —— 跨「玄学事件 / 天象 / 人物列传 / 故事 / 词条」全库检索。
        </div>
      ) : !totalItems ? (
        <div className="xuanshi-center" style={{ padding: "48px 0" }}>
          <span style={{ color: "var(--ink-muted)", fontSize: 14 }}>
            {searchErrors.length || (q.trim() && refErrors.length)
              ? "已加载的来源暂无匹配；请重试失败的来源。"
              : "无匹配，试试放宽条件或换关键词"}
          </span>
        </div>
      ) : (
        <div style={{ marginTop: 14 }}>
          <div className="xuanshi-section-sub" style={{ marginTop: 6, marginBottom: 18 }}>
            {searchErrors.includes("玄学事件")
              ? "玄学事件未加载"
              : `共 ${evGroup ? (evGroup.total || evGroup.items.length).toLocaleString() : 0} 条玄学事件`}
            {groups
              .filter((g) => g.key !== "events")
              .map((g) => ` · ${groupHit(g).toLocaleString()} ${g.label}`)
              .join("")}
          </div>
          {groups.map((g) => (
            <div key={g.key} style={{ marginBottom: 28 }}>
              <div
                className="xuanshi-stat-label"
                style={{ textAlign: "left", marginBottom: 10, fontSize: 13, fontWeight: 600 }}
              >
                {g.label}（{groupHit(g).toLocaleString()}
                {groupHit(g) > groupShown(g) ? `,列前 ${groupShown(g)}` : ""}）
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                  gap: 12,
                }}
              >
                {g.items.slice(0, GROUP_SHOW_MAX(g.key)).map((it: any, i: number) => {
                  const linkable = !!(it.id || it.slug || (it.refKind && it.ref));
                  const open = () => {
                    if (it.refKind === "event" && it.ref && onOpenEvent) {
                      onOpenEvent(it.ref);
                    } else if (it.refKind === "figure" && it.ref && onOpenFigure) {
                      onOpenFigure(it.ref);
                    } else if (it.refKind && it.ref && onOpenRef) {
                      onOpenRef(it.refKind, it.ref);
                    } else if (it.id && onOpenEvent) {
                      onOpenEvent(it.id);
                    } else if (it.slug && onOpenFigure) {
                      onOpenFigure(it.slug);
                    }
                  };
                  return (
                  <div
                    className={`xuanshi-card${linkable ? " is-link" : ""}`}
                    key={it.id || it.slug || it.ref || i}
                    onClick={open}
                    style={{ cursor: linkable ? "pointer" : "default" }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 7,
                        marginBottom: 5,
                        flexWrap: "wrap",
                      }}
                    >
                      {linkable ? (
                        <ShadcnButton unstyled type="button" data-xuanshi-action
                          className="xuanshi-display is-h2 xuanshi-event-title-action" style={{ fontSize: 15 }}
                          onClick={(event) => { event.stopPropagation(); open(); }}>
                          {it.title}
                        </ShadcnButton>
                      ) : <span className="xuanshi-display is-h2" style={{ fontSize: 15 }}>{it.title}</span>}
                      {it.sub && <span className="xuanshi-chip is-ink">{it.sub}</span>}
                      {(it.chips || []).map((c: string) => (
                        <span key={c} className="xuanshi-chip is-jade">
                          {c}
                        </span>
                      ))}
                    </div>
                    {it.snip && (
                      <div
                        className={`xuanshi-stat-sub${it.snipClassic ? ' horosa-script-classic' : ''}`}
                        style={{
                          fontSize: 12,
                          lineHeight: 1.6,
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                        }}
                      >
                        {it.snip}
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
              {g.key === "events" && (g.total || 0) > 24 && (
                <div className="xuanshi-stat-sub" style={{ marginTop: 8 }}>
                  …共 {g.total.toLocaleString()} 条，显示前 24
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default XuanShiSearch;

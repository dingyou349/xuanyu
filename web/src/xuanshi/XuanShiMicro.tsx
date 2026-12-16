import { useBoundedFloating } from "@/components/shared/floatingPosition";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useCallback, useState, useEffect, useRef } from "react";
import { useDismissOnOutsidePointer } from "@/hooks/useDismissOnOutsidePointer";
import {
  fetchMicrochronology,
  type MicrochronologyEventItem,
  type MicrochronologySummary,
} from "./dataService";
import type { UserProfile } from "../profile/profileManager";
import { FieldSelect } from "../components/shared/FieldSelect";
import { XuanShiMicroEventRow, XuanShiMicroHoverCard } from "./XuanShiMicroHoverCard";

// 本页渲染上限（与星阙端后端 celestial.MICRO_LIST_LIMIT 同值 300）
const MICRO_RENDER_LIMIT = 300;

export interface XuanShiMicroPersistState {
  history: string;
  omen: string;
  decade: number | null;
}

export interface XuanShiMicroProps {
  onHome?: () => void;
  onImportProfile?: (profile: UserProfile, title?: string) => void;
  /** 打开该天象在「星象大典」的详情（本地条目带 event_id）。 */
  onOpenCelestial?: (eventId: string) => void;
  onPersist?: (channel: string, state: XuanShiMicroPersistState) => void;
  ui?: {
    micro?: {
      history?: string;
      omen?: string;
      decade?: number | null;
    };
  };
}

export const XuanShiMicro: React.FC<XuanShiMicroProps> = ({
  onHome,
  onImportProfile,
  onOpenCelestial,
  onPersist,
  ui,
}) => {
  const initialMicro = ui?.micro || {};
  const [history, setHistory] = useState<string>(initialMicro.history || "");
  const [omen, setOmen] = useState<string>(initialMicro.omen || "");
  const [omenInput, setOmenInput] = useState<string>(initialMicro.omen || "");
  const [decade, setDecade] = useState<number | null>(
    initialMicro.decade != null ? initialMicro.decade : null,
  );

  const [events, setEvents] = useState<MicrochronologyEventItem[]>([]);
  const [summary, setSummary] = useState<MicrochronologySummary | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [err, setErr] = useState<string>("");

  const [hover, setHover] = useState<MicrochronologyEventItem | null>(null);
  const [hoverAnchor, setHoverAnchor] = useState<Element | null>(null);
  const hoverRef = useRef<HTMLDivElement>(null);
  const hoverPos = useBoundedFloating(hoverRef, hoverAnchor, { side: "right", margin: 12, gapX: 12, flipX: true }, hover);

  const loadSeqRef = useRef<number>(0);

  const showHover = (e: React.MouseEvent | React.FocusEvent, ev: MicrochronologyEventItem) => {
    setHover(ev);
    setHoverAnchor(e.currentTarget);
  };

  const hideHover = useCallback(() => {
    setHover(null);
    setHoverAnchor(null);
  }, []);

  const toggleHover = (e: React.MouseEvent, ev: MicrochronologyEventItem) => {
    if (hoverAnchor === e.currentTarget && hover?.event_id === ev.event_id) {
      hideHover();
      return;
    }
    showHover(e, ev);
  };

  useDismissOnOutsidePointer(Boolean(hover), hideHover, [
    ".xuanshi-micro-hover",
    "[data-touch-tooltip-trigger]",
  ]);

  const load = async (curHistory = history, curOmen = omen, curDecade = decade) => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setErr("");
    try {
      const r = await fetchMicrochronology({
        history: curHistory || undefined,
        omen_type: curOmen || undefined,
        decade: curDecade != null ? curDecade : undefined,
        limit: MICRO_RENDER_LIMIT,
      });
      if (seq !== loadSeqRef.current) return;
      setEvents(r.events || []);
      setSummary(r.summary || null);
      setLoading(false);
    } catch (e: unknown) {
      if (seq !== loadSeqRef.current) return;
      setLoading(false);
      setErr(e instanceof Error ? e.message : String(e));
    }
    if (onPersist) {
      onPersist("micro", { history: curHistory, omen: curOmen, decade: curDecade });
    }
  };

  useEffect(() => {
    void load(history, omen, decade);
  }, []);

  const setFilter = (patch: { history?: string; omen?: string; decade?: number | null }) => {
    const newHist = patch.history !== undefined ? patch.history : history;
    const newOmen = patch.omen !== undefined ? patch.omen : omen;
    const newDec = patch.decade !== undefined ? patch.decade : decade;
    setHistory(newHist);
    setOmen(newOmen);
    if (patch.omen !== undefined) setOmenInput(newOmen);
    setDecade(newDec);
    void load(newHist, newOmen, newDec);
  };

  const clearAllFilters = () => {
    setHistory("");
    setOmen("");
    setOmenInput("");
    setDecade(null);
    void load("", "", null);
  };

  const byDecade: Array<[number, number]> = (summary?.by_decade || []).map((row) => [
    Number(row[0]) || 0,
    Number(row[1]) || 0,
  ]);
  const byHistory: Array<[string, number]> = (summary?.by_history || []).map((row) => [
    String(row[0] ?? ""),
    Number(row[1]) || 0,
  ]);
  const byOmen: Array<[string, number]> = (summary?.by_omen || []).map((row) => [
    String(row[0] ?? ""),
    Number(row[1]) || 0,
  ]);
  const maxDec = byDecade.reduce((m, d) => Math.max(m, d[1] || 0), 1);
  const isFiltered = !!(history || omen || decade != null);
  const totalCount = summary?.total || 0;
  const withYearCount = summary?.with_year || 0;

  return (
    <div>
      <div className="xuanshi-crumbs">
        <ShadcnButton unstyled type="button" data-xuanshi-action className="xuanshi-crumb" onClick={() => onHome && onHome()}>
          首页
        </ShadcnButton>
        <span className="xuanshi-crumb-sep">/</span>
        <span>图谱</span>
        <span className="xuanshi-crumb-sep">/</span>
        <span>天象微年表</span>
      </div>

      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 className="xuanshi-display is-hero" style={{ fontSize: "clamp(26px, 3.4vw, 38px)" }}>
            天象微年表
          </h1>
          <div className="xuanshi-section-sub" style={{ margin: "8px 0 0" }}>
            来自星象大典公开事件库；当前筛选{" "}
            <b style={{ color: "var(--ink)" }}>{totalCount.toLocaleString()}</b> 条事件，其中{" "}
            <b style={{ color: "var(--ink)" }}>{withYearCount.toLocaleString()}</b> 条已有公历年份。
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ width: 150, maxWidth: "100%" }}>
            <FieldSelect
              ariaLabel="微年表史书"
              selectClassName="h-8 py-1"
              value={history}
              onChange={(value) => setFilter({ history: value })}
              options={[
                { value: "", label: "全部史书" },
                ...byHistory.map(([hName, count]) => ({ value: hName, label: `《${hName}》（${count}）` })),
              ]}
            />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <ShadcnInput
              unstyled
              type="text"
              className="input"
              style={{ width: 200, height: 32, fontSize: 13 }}
              placeholder="征兆筛选(如:日食 / 彗 / 流星)"
              aria-label="征兆筛选"
              value={omenInput}
              onChange={(e) => setOmenInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (e.key === "Enter") setFilter({ omen: omenInput.trim() });
              }}
            />
            <ShadcnButton
              unstyled
              type="button"
              className="xuanshi-btn is-primary"
              style={{ height: 32, padding: "0 10px", fontSize: 12 }}
              onClick={() => setFilter({ omen: omenInput.trim() })}
            >
              筛选
            </ShadcnButton>
          </div>

          {isFiltered && (
            <ShadcnButton
              unstyled
              type="button"
              data-xuanshi-action
              className="xuanshi-link"
              style={{ fontSize: 12, cursor: "pointer", marginLeft: 4 }}
              onClick={clearAllFilters}
            >
              清空
            </ShadcnButton>
          )}
        </div>
      </div>

      <div className="xuanshi-card" style={{ margin: "18px 0", padding: "16px 18px" }}>
        <div className="xuanshi-stat-label" style={{ textAlign: "left", marginBottom: 12 }}>
          十年期事件密度{decade != null ? `(选中 ${decade}s)` : ""}
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 1, height: 180, overflowX: "auto", paddingBottom: 22 }}>
          {byDecade.map(([decVal, count]) => {
            const sel = decade === decVal;
            const barHeight = Math.max(4, Math.round((count / maxDec) * 150));
            return (
              <ShadcnButton
                unstyled
                type="button"
                data-xuanshi-action
                data-xuanshi-plain
                key={decVal}
                title={`${decVal}s · ${count} 条`}
                aria-label={`${decVal}s · ${count} 条`}
                aria-pressed={sel}
                onClick={() => setFilter({ decade: sel ? null : decVal })}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "flex-end",
                  flex: "0 0 22px",
                  cursor: "pointer",
                }}
              >
                <div className={`xuanshi-micro-bar${sel ? " is-selected" : ""}`} style={{ height: `${barHeight}px` }} />
                <div
                  style={{
                    fontSize: 9,
                    color: "var(--ink-muted)",
                    marginTop: 3,
                    transform: "rotate(45deg)",
                    transformOrigin: "left",
                    whiteSpace: "nowrap",
                  }}
                >
                  {decVal}
                </div>
              </ShadcnButton>
            );
          })}
        </div>
      </div>

      <div className="xuanshi-micro-grid">
        <aside style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="xuanshi-card">
            <div className="xuanshi-stat-label" style={{ textAlign: "left", marginBottom: 8 }}>
              按史书
            </div>
            <div className="xuanshi-celcol-list" style={{ maxHeight: 260, overflowY: "auto" }}>
              {byHistory.map(([hName, n]) => (
                <ShadcnButton
                  unstyled
                  type="button"
                  data-xuanshi-action
                  key={hName}
                  className={`xuanshi-celcol-row${history === hName ? " is-active" : ""}`}
                  aria-pressed={history === hName}
                  style={{ cursor: "pointer" }}
                  onClick={() => setFilter({ history: history === hName ? "" : hName })}
                >
                  <span className="xuanshi-celcol-name">《{hName}》</span>
                  <span className="xuanshi-celcol-n">{(n || 0).toLocaleString()}</span>
                </ShadcnButton>
              ))}
            </div>
          </div>

          <div className="xuanshi-card">
            <div className="xuanshi-stat-label" style={{ textAlign: "left", marginBottom: 8 }}>
              按征兆类型
            </div>
            <div className="xuanshi-celcol-list" style={{ maxHeight: 260, overflowY: "auto" }}>
              {byOmen.map(([oName, n]) => (
                <ShadcnButton
                  unstyled
                  type="button"
                  data-xuanshi-action
                  key={oName}
                  className={`xuanshi-celcol-row${omen === oName ? " is-active" : ""}`}
                  aria-pressed={omen === oName}
                  style={{ cursor: "pointer" }}
                  onClick={() => setFilter({ omen: omen === oName ? "" : oName })}
                >
                  <span className="xuanshi-celcol-name">{oName}</span>
                  <span className="xuanshi-celcol-n">{(n || 0).toLocaleString()}</span>
                </ShadcnButton>
              ))}
            </div>
          </div>
        </aside>

        <div className="xuanshi-evlist is-spacious">
          {loading ? (
            <div className="xuanshi-center" style={{ minHeight: 240 }}>
              <div className="text-xy-text-muted" style={{ fontSize: 15 }}>载入微年表…</div>
            </div>
          ) : err ? (
            <div className="xuanshi-center" style={{ minHeight: 240 }}>
              <div style={{ color: "var(--vermilion)", marginBottom: 12 }}>微年表载入失败，请稍后重试</div>
              <ShadcnButton unstyled type="button" data-xuanshi-action className="xuanshi-link" onClick={() => void load()}>
                重试
              </ShadcnButton>
            </div>
          ) : !events.length ? (
            <div className="xuanshi-center" style={{ minHeight: 240 }}>
              <div className="xuanshi-stat-sub" style={{ fontSize: 15 }}>无匹配天象</div>
            </div>
          ) : (
            <>
              {events.slice(0, MICRO_RENDER_LIMIT).map((e, i) => (
                <XuanShiMicroEventRow
                  key={e.event_id || `mev-${i}`}
                  event={e}
                  onShowHover={showHover}
                  onToggleHover={toggleHover}
                  onHideHover={hideHover}
                  onOpenCelestial={onOpenCelestial}
                  onImportProfile={onImportProfile}
                />
              ))}

              {events.length >= MICRO_RENDER_LIMIT || totalCount > MICRO_RENDER_LIMIT ? (
                <div style={{ padding: "12px 18px", fontSize: 12, color: "var(--ink-muted)", textAlign: "center" }}>
                  仅显示前 300 条；如需更细可结合左侧筛选。
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      {hover && hoverPos ? <XuanShiMicroHoverCard hover={hover} hoverPos={hoverPos} hoverRef={hoverRef} /> : null}
    </div>
  );
};

import { useBoundedFloating } from "@/components/shared/floatingPosition";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useState, useEffect, useRef } from "react";
import { fetchMicrochronology, convertCelestialToProfile, type CelestialEventItem } from "./dataService";
import type { UserProfile } from "../profile/profileManager";
import { XQSelect } from "../components/xq-ui/XQSelect";
import {
  collapseSoftBreaks,
  celestialCalendarLabel,
  celestialDateWithCalendar,
  resolveChartDate,
} from "./xuanshiDate";

// 本页渲染上限（与星阙端后端 celestial.MICRO_LIST_LIMIT 同值 300）
const MICRO_RENDER_LIMIT = 300;

export interface XuanShiMicroProps {
  onHome?: () => void;
  onImportProfile?: (profile: UserProfile, title?: string) => void;
  /** 打开该天象在「星象大典」的详情（本地条目带 event_id）。 */
  onOpenCelestial?: (eventId: string) => void;
  onPersist?: (channel: string, state: any) => void;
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
    initialMicro.decade != null ? initialMicro.decade : null
  );

  const [events, setEvents] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [err, setErr] = useState<string>("");

  // 悬停卡片详情与固定视口位置
  const [hover, setHover] = useState<any | null>(null);
  const [hoverAnchor, setHoverAnchor] = useState<Element | null>(null);
  const hoverRef = useRef<HTMLDivElement>(null);
  const hoverPos = useBoundedFloating(hoverRef,hoverAnchor,{side:"right",margin:12,gapX:12,flipX:true},hover);

  const loadSeqRef = useRef<number>(0);

  const showHover = (e: React.MouseEvent | React.FocusEvent, ev: any) => {
    setHover(ev); setHoverAnchor(e.currentTarget);
  };

  const hideHover = () => {
    setHover(null);
    setHoverAnchor(null);
  };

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
    } catch (e: any) {
      if (seq !== loadSeqRef.current) return;
      setLoading(false);
      setErr(e?.message || String(e));
    }
    if (onPersist) {
      onPersist("micro", { history: curHistory, omen: curOmen, decade: curDecade });
    }
  };

  useEffect(() => {
    load(history, omen, decade);
  }, []);

  const setFilter = (patch: { history?: string; omen?: string; decade?: number | null }) => {
    const newHist = patch.history !== undefined ? patch.history : history;
    const newOmen = patch.omen !== undefined ? patch.omen : omen;
    const newDec = patch.decade !== undefined ? patch.decade : decade;
    setHistory(newHist);
    setOmen(newOmen);
    if (patch.omen !== undefined) setOmenInput(newOmen);
    setDecade(newDec);
    load(newHist, newOmen, newDec);
  };

  const clearAllFilters = () => {
    setHistory("");
    setOmen("");
    setOmenInput("");
    setDecade(null);
    load("", "", null);
  };

  const sm = summary || {};
  const byDecade: [number, number][] = sm.by_decade || [];
  const byHistory: [string, number][] = sm.by_history || [];
  const byOmen: [string, number][] = sm.by_omen || [];
  const maxDec = byDecade.reduce((m, d) => Math.max(m, d[1] || 0), 1);
  const isFiltered = !!(history || omen || decade != null);

  return (
    <div>
      {/* 面包屑导航 */}
      <div className="xuanshi-crumbs">
        <ShadcnButton unstyled type="button" data-xuanshi-action className="xuanshi-crumb" onClick={() => onHome && onHome()}>
          首页
        </ShadcnButton>
        <span className="xuanshi-crumb-sep">/</span>
        <span>图谱</span>
        <span className="xuanshi-crumb-sep">/</span>
        <span>天象微年表</span>
      </div>

      {/* 头部标题与筛选条 */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <h1
            className="xuanshi-display is-hero"
            style={{ fontSize: "clamp(26px, calc(3.4 * var(--horosa-lvw, 1vw)), 38px)" }}
          >
            天象微年表
          </h1>
          <div className="xuanshi-section-sub" style={{ margin: "8px 0 0" }}>
            来自星象大典公开事件库；当前筛选{" "}
            <b style={{ color: "var(--ink)" }}>{(sm.total || 0).toLocaleString()}</b> 条事件，其中{" "}
            <b style={{ color: "var(--ink)" }}>{(sm.with_year || 0).toLocaleString()}</b>{" "}
            条已有公历年份。
          </div>
        </div>

        {/* 顶部筛选控件组 */}
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {/* 史书快速下拉 */}
          <div style={{ width: 150, maxWidth: "100%" }}>
            <XQSelect ariaLabel="微年表史书" selectClassName="h-8 py-1" value={history}
              onChange={(value) => setFilter({ history: value })}
              options={[{ value: "", label: "全部史书" }, ...byHistory.map(([hName, count]) => ({ value: hName, label: `《${hName}》（${count}）` }))]} />
          </div>

          {/* 征兆输入框 */}
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <ShadcnInput unstyled
              type="text"
              className="input"
              style={{ width: 200, height: 32, fontSize: 13 }}
              placeholder="征兆筛选(如:日食 / 彗 / 流星)" aria-label="征兆筛选"
              value={omenInput}
              onChange={(e) => setOmenInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  setFilter({ omen: omenInput.trim() });
                }
              }}
            />
            <ShadcnButton unstyled
              type="button"
              className="xuanshi-btn is-primary"
              style={{ height: 32, padding: "0 10px", fontSize: 12 }}
              onClick={() => setFilter({ omen: omenInput.trim() })}
            >
              筛选
            </ShadcnButton>
          </div>

          {/* 清空快捷链接 */}
          {isFiltered && (
            <ShadcnButton unstyled type="button" data-xuanshi-action
              className="xuanshi-link"
              style={{ fontSize: 12, cursor: "pointer", marginLeft: 4 }}
              onClick={clearAllFilters}
            >
              清空
            </ShadcnButton>
          )}
        </div>
      </div>

      {/* 十年期事件密度柱状图 */}
      <div className="xuanshi-card" style={{ margin: "18px 0", padding: "16px 18px" }}>
        <div className="xuanshi-stat-label" style={{ textAlign: "left", marginBottom: 12 }}>
          十年期事件密度{decade != null ? `(选中 ${decade}s)` : ""}
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            gap: 1,
            height: 180,
            overflowX: "auto",
            paddingBottom: 22,
          }}
        >
          {byDecade.map(([decVal, count]) => {
            const sel = decade === decVal;
            const barHeight = Math.max(4, Math.round((count / maxDec) * 150));
            return (
              <ShadcnButton unstyled type="button" data-xuanshi-action data-xuanshi-plain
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
                <div
                  style={{
                    width: "100%",
                    height: `${barHeight}px`,
                    borderRadius: "2px 2px 0 0",
                    background: sel
                      ? "var(--vermilion)"
                      : "linear-gradient(180deg, var(--vermilion-soft), var(--vermilion))",
                    opacity: sel ? 1 : 0.85,
                    transition: "all 0.15s ease",
                  }}
                />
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

      {/* 主体分栏：左侧多维分面卡片 + 右侧微年表事件列表 */}
      <div className="xuanshi-micro-grid">
        {/* 左栏统计分面 */}
        <aside style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* 按史书 */}
          <div className="xuanshi-card">
            <div className="xuanshi-stat-label" style={{ textAlign: "left", marginBottom: 8 }}>
              按史书
            </div>
            <div className="xuanshi-celcol-list" style={{ maxHeight: 260, overflowY: "auto" }}>
              {byHistory.map(([hName, n]) => (
                <ShadcnButton unstyled type="button" data-xuanshi-action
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

          {/* 按征兆类型 */}
          <div className="xuanshi-card">
            <div className="xuanshi-stat-label" style={{ textAlign: "left", marginBottom: 8 }}>
              按征兆类型
            </div>
            <div className="xuanshi-celcol-list" style={{ maxHeight: 260, overflowY: "auto" }}>
              {byOmen.map(([oName, n]) => (
                <ShadcnButton unstyled type="button" data-xuanshi-action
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

        {/* 右栏事件列表 */}
        <div className="xuanshi-evlist is-spacious">
          {loading ? (
            <div className="xuanshi-center" style={{ minHeight: 240 }}>
              <div style={{ color: "var(--vermilion)", fontSize: 15 }}>载入微年表…</div>
            </div>
          ) : err ? (
            <div className="xuanshi-center" style={{ minHeight: 240 }}>
              <div style={{ color: "var(--vermilion)", marginBottom: 12 }}>载入失败：{err}</div>
              <ShadcnButton unstyled type="button" data-xuanshi-action className="xuanshi-link" onClick={() => load()}>
                重试
              </ShadcnButton>
            </div>
          ) : !events.length ? (
            <div className="xuanshi-center" style={{ minHeight: 240 }}>
              <div className="xuanshi-stat-sub" style={{ fontSize: 15 }}>
                无匹配天象
              </div>
            </div>
          ) : (
            <>
              {events.slice(0, MICRO_RENDER_LIMIT).map((e, i) => (
                <div
                  className="xuanshi-evrow"
                  key={e.event_id || `mev-${i}`}
                  style={{ cursor: "help" }}
                  onMouseEnter={(ev) => showHover(ev, e)}
                  tabIndex={0} onFocus={(ev) => showHover(ev,e)} onBlur={hideHover} onKeyDown={ev=>{if(ev.key==="Escape")hideHover();}}
                  onMouseLeave={hideHover}
                >
                  <div className="xuanshi-evrow-chips">
                    {e.year != null ? (
                      <span
                        className="xuanshi-chip is-vermilion"
                        style={{ fontVariantNumeric: "tabular-nums" }}
                      >
                        公元 {e.year}
                      </span>
                    ) : null}
                    {e.modern_date_disp ? (
                      <span
                        className="xuanshi-chip is-gold"
                        title={
                          celestialCalendarLabel(e) === "儒略历"
                            ? "史料所载儒略历日期(1582-10-15 改历之前);带儒略日的条目才是格里历"
                            : undefined
                        }
                      >
                        {celestialDateWithCalendar(e)}
                      </span>
                    ) : e.era ? (
                      <span className="xuanshi-chip is-gold">{e.era}</span>
                    ) : null}
                    {e.omen ? <span className="xuanshi-chip is-jade">{e.omen}</span> : null}
                    {e.history ? (
                      <span className="xuanshi-chip is-ink">
                        《{e.history}》{e.volume_no ? `卷${e.volume_no}` : ""}
                      </span>
                    ) : null}
                  </div>

                  <div className="xuanshi-evrow-title" style={{ whiteSpace: "normal" }}>
                    {e.date_phrase || e.title || "—"}
                  </div>

                  {e.original ? (
                    <p
                      className="xuanshi-evrow-sum horosa-script-classic"
                      style={{ fontFamily: "var(--xs-serif)", margin: "4px 0" }}
                    >
                      {collapseSoftBreaks(e.original)}
                    </p>
                  ) : null}

                  {e.interpretation ? (
                    <p style={{ margin: "4px 0 0", fontSize: "12.5px", color: "var(--jade)" }}>
                      → {e.interpretation}
                    </p>
                  ) : null}

                  {(e as any).event_id && onOpenCelestial ? (
                    <div style={{ marginTop: 4 }}>
                      <ShadcnButton unstyled type="button" data-xuanshi-action
                        className="xuanshi-link"
                        style={{ cursor: "pointer", fontSize: 11 }}
                        onClick={(evt) => {
                          evt.stopPropagation();
                          onOpenCelestial(String((e as any).event_id));
                        }}
                      >
                        查看天象详情 →
                      </ShadcnButton>
                    </div>
                  ) : null}

                  {/* 一键排盘按钮支持 */}
                  {onImportProfile && resolveChartDate(e) ? (
                    <div style={{ marginTop: 6, display: "flex", justifyContent: "flex-end" }}>
                      <ShadcnButton unstyled
                        type="button"
                        className="xuanshi-btn is-primary"
                        style={{ fontSize: 11, padding: "2px 8px" }}
                        onClick={(evt) => {
                          evt.stopPropagation();
                          const prof = convertCelestialToProfile(e as CelestialEventItem);
                          if (prof) onImportProfile(prof, `天象·${e.omen || e.title}`);
                        }}
                      >
                        以此天象排盘 ↗
                      </ShadcnButton>
                    </div>
                  ) : null}
                </div>
              ))}

              {events.length >= MICRO_RENDER_LIMIT || (sm.total || 0) > MICRO_RENDER_LIMIT ? (
                <div
                  style={{
                    padding: "12px 18px",
                    fontSize: 12,
                    color: "var(--ink-muted)",
                    textAlign: "center",
                  }}
                >
                  仅显示前 300 条；如需更细可结合左侧筛选。
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      {/* 悬停详情卡片（对齐标准版：日期 / 原文 / 白话译文 / 来源 / 事件ID） */}
      {hover && hoverPos ? (
        <div
          ref={hoverRef} role="tooltip" className="xuanshi-micro-hover"
          style={{
            position: "fixed",
            left: hoverPos.left,
            top: hoverPos.top,
            zIndex: "var(--xy-z-tooltip)",
          }}
        >
          {hover.omen ? (
            <span
              className="xuanshi-chip is-jade"
              style={{ marginBottom: 8, display: "inline-block" }}
            >
              {hover.omen}
            </span>
          ) : null}
          <div className="xuanshi-mh-field">
            <div className="k">日期</div>
            <div className="v">
              {hover.date_phrase || "—"}
              {hover.modern_date_disp
                ? ` · ${celestialDateWithCalendar(hover, { prefix: true })}`
                : ""}
            </div>
          </div>
          {hover.original ? (
            <div className="xuanshi-mh-field">
              <div className="k">原文</div>
              <div className="v horosa-script-classic" style={{ fontFamily: "var(--xs-serif)" }}>
                {collapseSoftBreaks(hover.original)}
              </div>
            </div>
          ) : null}
          {hover.interpretation ? (
            <div className="xuanshi-mh-field">
              <div className="k">白话译文</div>
              <div
                className="v"
                style={{
                  borderLeft: "3px solid var(--jade)",
                  paddingLeft: 8,
                }}
              >
                {collapseSoftBreaks(hover.interpretation)}
              </div>
            </div>
          ) : null}
          <div className="xuanshi-mh-meta">
            {hover.history ? `来源 《${hover.history}》` : ""}
            {hover.event_id ? `${hover.history ? " · " : ""}事件ID ${hover.event_id}` : ""}
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default XuanShiMicro;

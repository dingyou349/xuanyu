import React, { useEffect, useId, useMemo, useState, useSyncExternalStore } from "react";
import { DeckSectionIndex } from "./DeckSectionIndex";
import { ZH_NAMES, ZH_SYMBOLS } from "./astroDeckConstants";
import * as AstroText from "../astroClassical/astroText.js";
import { CLASSICAL_GLOBALS_EVENT } from "../astroClassical/classicalChartGlobals.js";
import {
  aspectGlyph,
  buildAspectSections,
  getDeckAspectChart,
  readAspectGlobals,
  resolveAstroResult,
  subscribeDeckAspectChart,
  type AspectRowVM,
  type AspectSectionsVM,
} from "./astroAspectSource";

/**
 * 「相位」页签 —— 与原版 `components/astro/AstroAspect.js` 同信息架构：
 *   标准相位（按星分组：入相 → 正合 → 离相 → 无标，每行 = 相位字形 + 对象星 + 「正」+ 相位标 + 误差）
 *   立即相位（每星一行：最近离相 + 最近入相，误差在同相位标的悬停里）
 *   星座相位（每星一格，列其全部整座相位）
 *   映点 · 反映点（两组分列：「A 映 B 误差X」「A 反映 B 误差X」）
 *
 * 取数：原生 `result.aspects.{normalAsp,immediateAsp,signAsp}` + `result.chart.antiscias`。
 * 父级（AstroInfoDeck）只摊平传 normalAsp，故整盘经 AstroResultStudio 发布到
 * `astroAspectSource` 外部 store；父级的扁平数组仅在拿不到原生 Result 时兜底。
 */

export interface DeckAspectsTabProps {
  /** 兼容旧调用：normalAsp 摊平后的精准（Exact）行；仅作无原生结果时的兜底。 */
  allExact?: any[];
  /** 兼容旧调用：normalAsp 摊平后的入相行。 */
  allApp?: any[];
  /** 兼容旧调用：normalAsp 摊平后的离相行。 */
  allSep?: any[];
  /** 原生 Result 或整个 chart（含 result）；缺省时读外部 store。 */
  chartData?: any;
  /** 原生 Result（`chartData.result`）。 */
  result?: any;
  visibleStars?: string[];
  visibleLots?: string[];
  sectionIndex?: boolean;
}

const ASTRO_MSG = ((AstroText as any).AstroMsg || {}) as Record<string, string>;
const ASTRO_TXT = ((AstroText as any).AstroTxtMsg || {}) as Record<string, string>;

/** 扩展分组里的相位中文（原版 AstroAspect.js:394 的 ASP_CN，逐字一致）。 */
const EXTRA_ASP_CN: Record<string, string> = {
  "0": "合",
  "60": "六合",
  "90": "刑",
  "120": "拱",
  "180": "冲",
};

/** 扩展分组只用中文名（原版 `cn(id)` 同口径：不画符号）。 */
function bodyName(id: string): string {
  return ZH_NAMES[id] || ASTRO_TXT[id] || String(id ?? "");
}

const CARD_CLASS: Record<string, string> = {
  applying: "applying",
  separating: "separating",
  exact: "exact",
  none: "none",
};

const TAG_CLASS: Record<string, string> = {
  applying: "app",
  separating: "sep",
  exact: "exact",
};

const ASPECT_SECTIONS = { standard: "标准相位", immediate: "立即相位", sign: "星座相位" };
const ANTISCIA_TITLE = "映点 / 反映点";

/** 星体标签：轨内既有 ZH_SYMBOLS/ZH_NAMES 优先，缺项回退原版 AstroMsg 字形（ywastrochart）/AstroTxtMsg。 */
function BodyRef({ id }: { id: string }) {
  const symbol = ZH_SYMBOLS[id];
  const letter = symbol ? undefined : ASTRO_MSG[id];
  const referenceGlyph = ASTRO_MSG[id];
  return (
    <span className={`asp-body${referenceGlyph ? " asp-body--has-reference-glyph" : ""}`} title={ZH_NAMES[id] || ASTRO_TXT[id] || id}>
      <span
        className="asp-body-glyph"
        style={letter ? { fontFamily: "ywastrochart" } : undefined}
        aria-hidden="true"
      >
        {symbol || letter || "✦"}
      </span>
      {referenceGlyph ? <span className="asp-body-reference-glyph" aria-hidden="true">{referenceGlyph}</span> : null}
      <span className="asp-body-name">{ZH_NAMES[id] || ASTRO_TXT[id] || id}</span>
    </span>
  );
}

/** 误差三位小数；缺值给「--」，不伪造 0。 */
function orbText(orb: number | null): string {
  return orb === null ? "误差--" : `误差${orb}`;
}

/**
 * 标准相位每一行 —— 与原版 `aspPill` 同序：相位字形 + 对象星 → 「正」→ 入相/离相/正合 → 误差。
 * None 桶（原版不渲染相位标）只留 相位字形 + 对象星 + 误差。
 */
function StandardRow({ row }: { row: AspectRowVM }) {
  return (
    <div className={`aspect-item-card ${CARD_CLASS[row.phaseKind]}`}>
      <span className="asp-bodies">
        <span className="asp-asp-glyph">{aspectGlyph(row.asp)}</span>
        <BodyRef id={row.target} />
      </span>
      <span className="asp-phase">
        {row.partile ? (
          <span className="asp-partile" title="正相位（partile）：按 设置→星盘设置 的判据">正</span>
        ) : null}
        {row.phase ? <span className={`asp-type-tag ${TAG_CLASS[row.phaseKind]}`}>{row.phase}</span> : null}
      </span>
      <span className="asp-orb">{orbText(row.orb)}</span>
    </div>
  );
}

export function DeckAspectsTab({
  allExact,
  allApp,
  allSep,
  chartData,
  result,
  visibleStars,
  visibleLots,
  sectionIndex = false,
}: DeckAspectsTabProps) {
  const sectionId = useId();
  // 当前盘的原生 Result：显式传入优先，其次 AstroResultStudio 发布的外部 store。
  const storeChart = useSyncExternalStore(
    subscribeDeckAspectChart,
    getDeckAspectChart,
    getDeckAspectChart,
  );

  // 「相位表只显入相」「离相显示上限」「正相位判据」变更 → 重渲（原版监听 CLASSICAL_GLOBALS_EVENT 同法）。
  const [globalsTick, setGlobalsTick] = useState(0);
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onGlobalsChanged = () => setGlobalsTick((tick) => tick + 1);
    window.addEventListener(CLASSICAL_GLOBALS_EVENT, onGlobalsChanged);
    return () => window.removeEventListener(CLASSICAL_GLOBALS_EVENT, onGlobalsChanged);
  }, []);

  const nativeResult =
    resolveAstroResult(chartData) || resolveAstroResult(result) || resolveAstroResult(storeChart);

  const vm: AspectSectionsVM = useMemo(() => {
    const globals = readAspectGlobals();
    return buildAspectSections(nativeResult, {
      ...globals,
      visibleStars,
      visibleLots,
      legacy: { allExact, allApp, allSep },
    });
    // globalsTick 参与依赖：全局判据变更后重建视图模型。
  }, [nativeResult, allExact, allApp, allSep, visibleStars, visibleLots, globalsTick]);

  return (
    <div className="deck-tab-content deck-aspects-pane" role="region" aria-label="相位">
      {sectionIndex && <DeckSectionIndex name="相位分组" idPrefix={sectionId}
        sections={vm.antiscia.present ? { ...ASPECT_SECTIONS, antiscia: ANTISCIA_TITLE } : ASPECT_SECTIONS} />}
      {/* ── 标准相位 ── */}
      <section className="deck-asp-section" aria-label={ASPECT_SECTIONS.standard} id={`${sectionId}-standard`}>
        <div className="deck-section-header">
          <span className="eyebrow">STANDARD ASPECTS</span>
          <h4 data-deck-section-title="" tabIndex={sectionIndex ? -1 : undefined}>{ASPECT_SECTIONS.standard}</h4>
        </div>
        {vm.standard.length ? (
          <div className="deck-asp-groups">
            {vm.standard.map((group) => (
              <div key={group.key} className="deck-asp-group" data-asp-group={group.body}>
                <div className="deck-asp-group-title">
                  <BodyRef id={group.body} />
                </div>
                <div className="aspects-list-grid">
                  {group.rows.map((row) => (
                    <StandardRow key={row.key} row={row} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="deck-empty-tip">无</div>
        )}
      </section>

      {/* ── 立即相位 ── */}
      <section className="deck-asp-section" aria-label={ASPECT_SECTIONS.immediate} id={`${sectionId}-immediate`}>
        <div className="deck-section-header">
          <span className="eyebrow">IMMEDIATE ASPECTS</span>
          <h4 data-deck-section-title="" tabIndex={sectionIndex ? -1 : undefined}>{ASPECT_SECTIONS.immediate}</h4>
        </div>
        {vm.immediate.length ? (
          <div className="aspects-list-grid deck-asp-rows">
            {vm.immediate.map((row) => (
              <div key={row.key} className="aspect-item-card immediate">
                <BodyRef id={row.body} />
                {row.separating ? (
                  <span className="deck-asp-pair">
                    <span className="asp-asp-glyph">{aspectGlyph(row.separating.asp)}</span>
                    <BodyRef id={row.separating.target} />
                    <span className="asp-type-tag sep" title={orbText(row.separating.orb)}>
                      离相
                    </span>
                  </span>
                ) : null}
                {row.applying ? (
                  <span className="deck-asp-pair">
                    <span className="asp-asp-glyph">{aspectGlyph(row.applying.asp)}</span>
                    <BodyRef id={row.applying.target} />
                    <span className="asp-type-tag app" title={orbText(row.applying.orb)}>
                      入相
                    </span>
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <div className="deck-empty-tip">无</div>
        )}
      </section>

      {/* ── 星座相位 ── */}
      <section className="deck-asp-section" aria-label={ASPECT_SECTIONS.sign} id={`${sectionId}-sign`}>
        <div className="deck-section-header">
          <span className="eyebrow">SIGN ASPECTS</span>
          <h4 data-deck-section-title="" tabIndex={sectionIndex ? -1 : undefined}>{ASPECT_SECTIONS.sign}</h4>
        </div>
        {vm.sign.length ? (
          <div className="deck-sign-asp-grid">
            {vm.sign.map((group) => (
              <div key={group.key} className="deck-asp-group deck-asp-group--sign">
                <div className="deck-asp-group-title">
                  <BodyRef id={group.body} />
                </div>
                <div className="aspects-list-grid">
                  {group.rows.map((row) => (
                    <div key={row.key} className="aspect-item-card sign">
                      <span className="asp-asp-glyph">{aspectGlyph(row.asp)}</span>
                      <BodyRef id={row.target} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="deck-empty-tip">无</div>
        )}
      </section>

      {/* ── 映点 · 反映点 ──
          原版 AstroAspect.genAntisciasDom：`chart.antiscias` 两数组皆空时整段不渲染(null)。
          本页签同口径：仅当任一分区有数据(present)时才渲染本节标题与两组。 */}
      {vm.antiscia.present ? (
        <section className="deck-asp-section" aria-label="映点 反映点" id={`${sectionId}-antiscia`}>
          <div className="deck-section-header">
            <span className="eyebrow">ANTISCIA / CONTRA-ANTISCIA</span>
            <h4 data-deck-section-title="" tabIndex={sectionIndex ? -1 : undefined}>{ANTISCIA_TITLE}</h4>
          </div>
          <div className="deck-asp-groups">
            <div className="deck-asp-group">
              <div className="deck-asp-group-title deck-asp-group-title--plain">映点</div>
              {vm.antiscia.antiscia.length ? (
                <div className="aspects-list-grid">
                  {vm.antiscia.antiscia.map((row) => (
                    <div key={row.key} className="aspect-item-card anti">
                      <BodyRef id={row.source} />
                      <span className="asp-type-tag anti">映</span>
                      <BodyRef id={row.target} />
                      <span className="asp-orb">{orbText(row.orb)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="deck-empty-tip">无</div>
              )}
            </div>
            <div className="deck-asp-group">
              <div className="deck-asp-group-title deck-asp-group-title--plain">反映点</div>
              {vm.antiscia.cantiscia.length ? (
                <div className="aspects-list-grid">
                  {vm.antiscia.cantiscia.map((row) => (
                    <div key={row.key} className="aspect-item-card anti">
                      <BodyRef id={row.source} />
                      <span className="asp-type-tag anti">反映</span>
                      <BodyRef id={row.target} />
                      <span className="asp-orb">{orbText(row.orb)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="deck-empty-tip">无</div>
              )}
            </div>
          </div>
        </section>
      ) : null}

      {/* ── 相位参与对象扩展分组（原版 AstroAspect.js:386-413）──
          宫头相位 / 点位相位 / 中点接触，取自后端 `result.extraAspects.{cusps,lots,midpoints}`。
          对应开关默认全关 → 响应无字段 → 整段不渲染（不造空段）。 */}
      {([
        ["cusps", "宫头相位"],
        ["lots", "点位相位"],
        ["midpoints", "中点接触"],
      ] as const).map(([groupKey, title]) => {
        const rows: any[] = Array.isArray(nativeResult?.extraAspects?.[groupKey])
          ? nativeResult.extraAspects[groupKey]
          : [];
        if (!rows.length) return null;
        return (
          <section className="deck-asp-section" aria-label={title} key={`extra-${groupKey}`}>
            <div className="deck-section-header">
              <span className="eyebrow">EXTRA ASPECTS</span>
              <h4>{title}</h4>
            </div>
            <div className="aspects-list-grid">
              {rows.map((row: any, i: number) => (
                <div className="asp-pill" key={`${groupKey}-${i}`}>
                  <span className="asp-body-name">{bodyName(row.planet)}</span>
                  <span className="asp-type">{EXTRA_ASP_CN[String(row.asp)] || `${row.asp}°`}</span>
                  <span className="asp-body-name">{bodyName(row.target)}</span>
                  <span className="asp-orb">{Math.round(Number(row.orb) * 100) / 100}°</span>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

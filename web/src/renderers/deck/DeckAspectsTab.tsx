import React, { useEffect, useId, useMemo, useState, useSyncExternalStore } from "react";
import { DeckSectionIndex } from "./DeckSectionIndex";
import { ZH_NAMES, ZH_SYMBOLS } from "./astroDeckConstants";
import { PlanetIcon } from "../../components/shared/PlanetIcon";
import { AspectIcon } from "../../components/shared/AspectIcon";
import { AstroMsg, AstroTxtMsg } from "../astro/astroClassicalBridge";
import { asNullableRecord } from "../astro/astroTypes";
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
  type LegacyAspectItem,
} from "./astroAspectSource";

export interface DeckAspectsTabProps {
  allExact?: LegacyAspectItem[];
  allApp?: LegacyAspectItem[];
  allSep?: LegacyAspectItem[];
  chartData?: unknown;
  result?: unknown;
  visibleStars?: string[];
  visibleLots?: string[];
  sectionIndex?: boolean;
  activeAspectPair?: [string, string] | null;
  onSelectAspectPair?: (pair: [string, string] | null) => void;
  onHoverAspectPair?: (pair: [string, string] | null) => void;
}

interface ExtraAspectRow {
  planet?: unknown;
  asp?: unknown;
  target?: unknown;
  orb?: unknown;
}

const EXTRA_ASP_CN: Record<string, string> = {
  "0": "合",
  "60": "六合",
  "90": "刑",
  "120": "拱",
  "180": "冲",
};

function bodyName(id: unknown): string {
  const key = String(id ?? "");
  return ZH_NAMES[key] || AstroTxtMsg[key] || key;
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

function BodyRef({ id }: { id: string }) {
  const symbol = ZH_SYMBOLS[id];
  const letter = symbol ? undefined : AstroMsg[id];
  return (
    <span className="asp-body" title={ZH_NAMES[id] || AstroTxtMsg[id] || id}>
      <span className="asp-body-glyph" aria-hidden="true">
        <PlanetIcon
          planet={id}
          size={14}
          fallback={
            <span style={letter ? { fontFamily: "ywastrochart" } : undefined}>
              {symbol || letter || "✦"}
            </span>
          }
        />
      </span>
      <span className="asp-body-name">{ZH_NAMES[id] || AstroTxtMsg[id] || id}</span>
    </span>
  );
}

function orbText(orb: number | null): string {
  return orb === null ? "误差--" : `误差${orb}`;
}

function StandardRow({
  body,
  row,
  active,
  onSelect,
  onHover,
}: {
  body: string;
  row: AspectRowVM;
  active?: boolean;
  onSelect?: (pair: [string, string] | null) => void;
  onHover?: (pair: [string, string] | null) => void;
}) {
  const interactive = Boolean(onSelect || onHover);
  return (
    <div
      className={`aspect-item-card ${CARD_CLASS[row.phaseKind]}${active ? " is-highlighted" : ""}${interactive ? " is-interactive" : ""}`}
      role={onSelect ? "button" : undefined}
      tabIndex={onSelect ? 0 : undefined}
      aria-pressed={onSelect ? Boolean(active) : undefined}
      onMouseEnter={() => onHover?.([body, row.target])}
      onMouseLeave={() => onHover?.(null)}
      onClick={() => onSelect?.(active ? null : [body, row.target])}
      onKeyDown={(e) => {
        if (onSelect && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onSelect(active ? null : [body, row.target]);
        }
      }}
    >
      <span className="asp-bodies">
        <span className="asp-asp-glyph"><AspectIcon aspect={row.asp} size={13} fallback={aspectGlyph(row.asp)} /></span>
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
  activeAspectPair = null,
  onSelectAspectPair,
  onHoverAspectPair,
}: DeckAspectsTabProps) {
  const sectionId = useId();
  const storeChart = useSyncExternalStore(
    subscribeDeckAspectChart,
    getDeckAspectChart,
    getDeckAspectChart,
  );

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
  }, [nativeResult, allExact, allApp, allSep, visibleStars, visibleLots, globalsTick]);

  const extraAspects = asNullableRecord(nativeResult?.extraAspects);

  return (
    <div className="deck-tab-content deck-aspects-pane" role="region" aria-label="相位">
      {sectionIndex && <DeckSectionIndex name="相位分组" idPrefix={sectionId}
        sections={vm.antiscia.present ? { ...ASPECT_SECTIONS, antiscia: ANTISCIA_TITLE } : ASPECT_SECTIONS} />}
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
                  {group.rows.map((row) => {
                    const isPairActive = Boolean(
                      activeAspectPair &&
                      ((activeAspectPair[0] === group.body && activeAspectPair[1] === row.target) ||
                        (activeAspectPair[0] === row.target && activeAspectPair[1] === group.body)),
                    );
                    return (
                      <StandardRow
                        key={row.key}
                        body={group.body}
                        row={row}
                        active={isPairActive}
                        onSelect={onSelectAspectPair}
                        onHover={onHoverAspectPair}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="deck-empty-tip">无</div>
        )}
      </section>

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
                    <span className="asp-asp-glyph"><AspectIcon aspect={row.separating.asp} size={13} fallback={aspectGlyph(row.separating.asp)} /></span>
                    <BodyRef id={row.separating.target} />
                    <span className="asp-type-tag sep" title={orbText(row.separating.orb)}>
                      离相
                    </span>
                  </span>
                ) : null}
                {row.applying ? (
                  <span className="deck-asp-pair">
                    <span className="asp-asp-glyph"><AspectIcon aspect={row.applying.asp} size={13} fallback={aspectGlyph(row.applying.asp)} /></span>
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
                      <span className="asp-asp-glyph"><AspectIcon aspect={row.asp} size={13} fallback={aspectGlyph(row.asp)} /></span>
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

      {([
        ["cusps", "宫头相位"],
        ["lots", "点位相位"],
        ["midpoints", "中点接触"],
      ] as const).map(([groupKey, title]) => {
        const rawList = extraAspects?.[groupKey];
        const rows: ExtraAspectRow[] = Array.isArray(rawList) ? (rawList as ExtraAspectRow[]) : [];
        if (!rows.length) return null;
        return (
          <section className="deck-asp-section" aria-label={title} key={`extra-${groupKey}`}>
            <div className="deck-section-header">
              <span className="eyebrow">EXTRA ASPECTS</span>
              <h4>{title}</h4>
            </div>
            <div className="aspects-list-grid">
              {rows.map((row, i) => (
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

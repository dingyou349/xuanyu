import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { BaZiShenShaGroups } from "./baziShenShaGroupsSource";
import { getChangSheng, type FlowSelection } from "./BaZiLuckFlowPanel";
import {
  asBaZiResult,
  getStemCell,
  type BaZiPillarLike,
  type BaZiResultInput,
} from "./baziTypes";
import {
  buildBaZiFineColumns,
  computeBaZiSchoolMark,
  type BaZiColumnData,
} from "./fine/baziFineColumns";
import {
  cellElementIndex,
  computeBranchRelations,
  computeStemRelations,
  interactionOf,
  layoutRelations,
} from "./fine/baziFineRelations";
import {
  computeCellInteractions,
  resolveSimpleCellHint,
  type CellFocus,
} from "./fine/baziFineInteractions";
import {
  BaZiFineGlyphRow,
  BaZiFineInfoRow,
  BaZiFineRelationRow,
  BaZiFineTelemetryStrip,
  BaZiFineVConnRow,
  type HorizontalConn,
} from "./fine/BaZiFineBoardRows";

export type { BaZiColumnData };

export interface BaZiFineBoardProps {
  baziResult: BaZiResultInput;
  /** "simple" mirrors the original 简盘: four natal columns, no NaYin/phase/xun rows. */
  mode?: "fine" | "simple";
  /** UX perspective: "plain" surfaces plain-language hints & element tags; "pro" keeps high-density expert ergonomics. */
  viewMode?: "plain" | "pro";
  showDaYun?: boolean;
  activeLuck?: BaZiPillarLike;
  activeYear?: BaZiPillarLike;
  flowSelection?: FlowSelection | null;
  showRelations?: boolean;
  showSchoolMarks?: boolean;
  onlyZiGanShen?: boolean;
  showShenSha?: boolean;
  shenshaGroups?: BaZiShenShaGroups;
  phaseType?: number;
  school?: string;
}

export const BaZiFineBoard: React.FC<BaZiFineBoardProps> = ({
  baziResult,
  mode = "fine",
  viewMode = "pro",
  showDaYun,
  activeLuck,
  activeYear,
  flowSelection,
  showRelations = true,
  showSchoolMarks = false,
  onlyZiGanShen = false,
  showShenSha = true,
  shenshaGroups,
  phaseType,
  school = "zonghe",
}) => {
  const baziData = asBaZiResult(baziResult);

  const columns = useMemo<BaZiColumnData[]>(
    () =>
      buildBaZiFineColumns({
        baziResult,
        mode,
        showDaYun,
        activeLuck,
        activeYear,
        flowSelection,
        showShenSha,
        shenshaGroups,
      }),
    [baziResult, activeLuck, activeYear, flowSelection, showDaYun, mode, showShenSha, shenshaGroups],
  );

  const stemRelations = useMemo(
    () => computeStemRelations(columns.map((c) => c.stem), showRelations),
    [columns, showRelations],
  );

  const branchRelations = useMemo(
    () => computeBranchRelations(columns.map((c) => c.branch), showRelations),
    [columns, showRelations],
  );

  const schoolMark = useMemo(
    () => computeBaZiSchoolMark(baziData, school),
    [baziData, school],
  );

  const N = columns.length;

  const [hoveredCell, setHoveredCell] = useState<CellFocus | null>(null);
  const [pinnedCell, setPinnedCell] = useState<CellFocus | null>(null);

  useEffect(() => {
    setPinnedCell(null);
    setHoveredCell(null);
  }, [baziResult, mode]);

  useEffect(() => {
    if (!pinnedCell) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPinnedCell(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [pinnedCell]);

  const activeCell = useMemo<CellFocus | null>(() => {
    const candidate = pinnedCell ?? hoveredCell;
    if (!candidate || candidate.colIdx >= N) return null;
    return candidate;
  }, [pinnedCell, hoveredCell, N]);

  const interactionTelemetry = useMemo(
    () => computeCellInteractions(columns, activeCell, showRelations !== false),
    [columns, activeCell, showRelations],
  );

  const togglePinCell = useCallback((next: CellFocus) => {
    setPinnedCell((prev) =>
      prev && prev.kind === next.kind && prev.colIdx === next.colIdx ? null : next,
    );
  }, []);

  if (!N) return null;

  const stemElements = columns.map((c) => cellElementIndex(c.stem));
  const branchElements = columns.map((c) => cellElementIndex(c.branch));

  const stemHConns: HorizontalConn[] = [];
  for (let i = 0; i < N - 1; i++) {
    const r = interactionOf(stemElements[i], stemElements[i + 1]);
    if (r && r !== "same") stemHConns.push({ i, rel: r });
  }

  const branchHConns: HorizontalConn[] = [];
  for (let i = 0; i < N - 1; i++) {
    const r = interactionOf(branchElements[i], branchElements[i + 1]);
    if (r && r !== "same") branchHConns.push({ i, rel: r });
  }

  const laidStem = layoutRelations(stemRelations);
  const stemLaneCount = laidStem.reduce((max, it) => Math.max(max, (it.lane || 0) + 1), 1);
  const stemGridH = Math.max(26, stemLaneCount * 22 + 4);

  const laidBranch = layoutRelations(branchRelations);
  const branchLaneCount = laidBranch.reduce((max, it) => Math.max(max, (it.lane || 0) + 1), 1);
  const branchGridH = Math.max(26, branchLaneCount * 22 + 4);

  const siling = baziData.fenYe?.ruler?.gan || "";
  const dayStemCell = getStemCell(baziData.fourColumns?.day);
  const hasActiveFocus = activeCell !== null;
  const hasDynamicCols = columns.some((c) => c.isNatalStart);
  const dynamicColCount = hasDynamicCols ? columns.findIndex((c) => c.isNatalStart) : 0;
  const activeColObj = activeCell ? columns[activeCell.colIdx] : null;
  const isPlainView = viewMode === "plain";
  const simpleCellHint = resolveSimpleCellHint(isPlainView, activeCell, activeColObj);
  const colGrid = `var(--bazi-label-col, 62px) repeat(${N}, minmax(var(--bazi-col-min, 0px), 1fr))`;

  return (
    <div
      className={`xuanyu-bazi-fine-chart xy-song-double-frame ${N === 4 ? "xuanyu-bazi-fine-chart-core" : ""} ${N >= 6 ? "xuanyu-bazi-fine-chart-wide" : ""} ${mode === "simple" ? "xuanyu-bazi-fine-chart-simple" : ""} ${isPlainView ? "is-experience-simple" : ""} ${hasActiveFocus ? "has-cell-focus" : ""}`.trim()}
      style={{ "--bazi-pillar-cols": String(N) } as React.CSSProperties}
      onMouseLeave={() => setHoveredCell(null)}
    >
      {hasDynamicCols && dynamicColCount > 0 && (
        <div className="xuanyu-bazi-fine-row xuanyu-bazi-fine-group-strip" style={{ gridTemplateColumns: colGrid }} aria-hidden="true">
          <div className="xuanyu-bazi-fine-label" />
          <div className="bazi-group-strip-cell is-dynamic" style={{ gridColumn: `2 / span ${dynamicColCount}` }}>
            动态岁运
          </div>
          <div className="bazi-group-strip-cell is-natal" style={{ gridColumn: `${2 + dynamicColCount} / span ${N - dynamicColCount}` }}>
            本命原局四柱
          </div>
        </div>
      )}

      {schoolMark && showSchoolMarks && (
        <div className="xuanyu-bazi-fine-school-bar" title={schoolMark.note || ""}>
          <span className="xuanyu-bazi-fine-school-name">
            {schoolMark.label}
            {schoolMark.verdict ? ` · ${schoolMark.verdict}` : ""}
          </span>
          {schoolMark.xi.length > 0 && (
            <span className="xuanyu-bazi-fine-school-xi">喜 {schoolMark.xi.join(" · ")}</span>
          )}
          {schoolMark.ji.length > 0 && (
            <span className="xuanyu-bazi-fine-school-ji">忌 {schoolMark.ji.join(" · ")}</span>
          )}
          {schoolMark.bar && <span className="xuanyu-bazi-fine-school-role">{schoolMark.bar}</span>}
        </div>
      )}

      <div className="xuanyu-bazi-fine-row xuanyu-bazi-fine-header" style={{ gridTemplateColumns: colGrid }}>
        <div className="xuanyu-bazi-fine-label" />
        {columns.map((c, i) => (
          <div
            key={i}
            data-bazi-day-master={c.kind === "day" ? "true" : undefined}
            className={`xuanyu-bazi-fine-cell ${c.isNatalStart ? "xuanyu-bazi-fine-natal-start" : ""} ${c.kind === "day" ? "is-day-pillar-col" : ""}`.trim()}
          >
            {c.title}
            {showSchoolMarks && schoolMark?.roles?.[c.title.charAt(0)] && (
              <em className={`xuanyu-bazi-fine-role-tag ${schoolMark.roles[c.title.charAt(0)] === "主" ? "is-zhu" : "is-bin"}`}>
                {schoolMark.roles[c.title.charAt(0)]}
              </em>
            )}
          </div>
        ))}
      </div>

      <div className="xuanyu-bazi-fine-row xuanyu-bazi-fine-main-star-row" style={{ gridTemplateColumns: colGrid }}>
        <div className="xuanyu-bazi-fine-label">主星</div>
        {columns.map((c, i) => (
          <div
            key={i}
            className={`xuanyu-bazi-fine-cell ${c.isNatalStart ? "xuanyu-bazi-fine-natal-start" : ""} ${c.kind === "day" ? "is-day-pillar-col" : ""}`.trim()}
          >
            {c.kind === "day" ? (
              <strong className="bazi-day-master-seal">{c.stemRel || "日元"}</strong>
            ) : (
              <strong>{c.stemRel || "—"}</strong>
            )}
          </div>
        ))}
      </div>

      <BaZiFineRelationRow
        kind="stem"
        laid={laidStem}
        gridH={stemGridH}
        colGrid={colGrid}
        colCount={N}
        activeCell={activeCell}
        hasActiveFocus={hasActiveFocus}
        partnerCols={interactionTelemetry.partnerCols}
      />
      <BaZiFineGlyphRow
        kind="stem"
        rowClass="xuanyu-bazi-fine-stem-row"
        rowLabel="天干"
        conns={stemHConns}
        colGrid={colGrid}
        columns={columns}
        activeCell={activeCell}
        pinnedCell={pinnedCell}
        hasActiveFocus={hasActiveFocus}
        interactionTelemetry={interactionTelemetry}
        schoolMark={schoolMark}
        showSchoolMarks={showSchoolMarks}
        isPlainView={isPlainView}
        onHoverCell={setHoveredCell}
        onTogglePinCell={togglePinCell}
      />
      <BaZiFineVConnRow colGrid={colGrid} columns={columns} stemElements={stemElements} branchElements={branchElements} />
      <BaZiFineGlyphRow
        kind="branch"
        rowClass="xuanyu-bazi-fine-branch-row"
        rowLabel="地支"
        conns={branchHConns}
        colGrid={colGrid}
        columns={columns}
        activeCell={activeCell}
        pinnedCell={pinnedCell}
        hasActiveFocus={hasActiveFocus}
        interactionTelemetry={interactionTelemetry}
        schoolMark={schoolMark}
        showSchoolMarks={showSchoolMarks}
        isPlainView={isPlainView}
        onHoverCell={setHoveredCell}
        onTogglePinCell={togglePinCell}
      />
      <BaZiFineRelationRow
        kind="branch"
        laid={laidBranch}
        gridH={branchGridH}
        colGrid={colGrid}
        colCount={N}
        extraRowClass=" xuanyu-bazi-fine-branch-relations"
        activeCell={activeCell}
        hasActiveFocus={hasActiveFocus}
        partnerCols={interactionTelemetry.partnerCols}
      />

      <BaZiFineTelemetryStrip
        hasActiveFocus={hasActiveFocus}
        pinnedCell={pinnedCell}
        simpleCellHint={simpleCellHint}
        interactionTelemetry={interactionTelemetry}
        onClearPin={() => setPinnedCell(null)}
      />

      {onlyZiGanShen === false && (
        <BaZiFineInfoRow label="副星" colGrid={colGrid} columns={columns} getter={(c) => c.branchRel} />
      )}

      <div className="xuanyu-bazi-fine-row xuanyu-bazi-fine-hidden-row" style={{ gridTemplateColumns: colGrid }}>
        <div className="xuanyu-bazi-fine-label">藏干</div>
        {columns.map((c, i) => (
          <div key={i} className={`xuanyu-bazi-fine-cell ${c.isNatalStart ? "xuanyu-bazi-fine-natal-start" : ""}`}>
            {c.hidden.length > 0 ? (
              c.hidden.map((txt, sIdx) => {
                const isSiling = siling && c.title === "月柱" && txt.charAt(0) === siling;
                return (
                  <span key={sIdx} style={isSiling ? { color: "var(--xy-gold)", fontWeight: 800 } : undefined}>
                    {txt}
                  </span>
                );
              })
            ) : (
              <span className="xuanyu-bazi-fine-empty">—</span>
            )}
          </div>
        ))}
      </div>

      {mode === "simple" && showShenSha && (
        <div className="xuanyu-bazi-fine-row xuanyu-bazi-fine-shensha-row" style={{ gridTemplateColumns: colGrid }}>
          <div className="xuanyu-bazi-fine-label">神煞</div>
          {columns.map((c, i) => (
            <div key={i} className={`xuanyu-bazi-fine-cell ${c.isNatalStart ? "xuanyu-bazi-fine-natal-start" : ""}`}>
              {c.shenSha.length > 0 ? (
                c.shenSha.slice(0, 6).map((txt, sIdx) => <span key={sIdx}>{txt}</span>)
              ) : (
                <span className="xuanyu-bazi-fine-empty">—</span>
              )}
            </div>
          ))}
        </div>
      )}

      {mode !== "simple" && ([
        ["纳音", (c: BaZiColumnData) => c.naying],
        ["星运", (c: BaZiColumnData) => getChangSheng(dayStemCell, c.branch, phaseType)],
        ["自坐", (c: BaZiColumnData) => getChangSheng(c.stem, c.branch, phaseType)],
        ["空亡", (c: BaZiColumnData) => c.xunEmpty],
      ] as const).map(([label, getter]) => (
        <BaZiFineInfoRow key={label} label={label} colGrid={colGrid} columns={columns} getter={getter} />
      ))}
    </div>
  );
};

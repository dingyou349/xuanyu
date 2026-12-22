import { useMemo, useState } from "react";
import { LayoutGrid, Sparkles, Table as TableIcon } from "lucide-react";
import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { appendPlanetHouseInfoById, splitPlanetHouseInfoText } from "../ai/original/astro/planetHouseInfo";
import { usePlanetHouseInfo } from "../renderers/astroSettings/planetHouseInfoStore";
import { useCompactViewport } from "../hooks/useCompactViewport";
import { CELESTIAL_NAMES_CN } from "./directionConstants";
import { PlanetIcon } from "../components/shared/PlanetIcon";
import { AspectIcon } from "../components/shared/AspectIcon";
import { dispatchOracleAsk } from "../ai/oracleBridge";
import { asRecordArray, asString, extractRawChart, type DirectionChartLike } from "./directionTypes";
// @ts-expect-error original symbol and translated label maps
import { AstroMsg, AstroMsgCN } from "../renderers/astroClassical/astroText";

const ASPECTS: Record<number, string> = {
  0: "合",
  45: "45°",
  60: "六合",
  90: "刑",
  120: "拱",
  135: "135°",
  180: "冲",
};

const ASPECT_NATURE: Record<number, "fusion" | "harmony" | "tension"> = {
  0: "fusion",
  60: "harmony",
  120: "harmony",
  45: "tension",
  90: "tension",
  135: "tension",
  180: "tension",
};

export interface PredictiveAspectRow {
  directId: string;
  natalId: string;
  aspect?: unknown;
  delta?: unknown;
}

export interface PredictiveAspectTableProps {
  result: DirectionChartLike;
  natal: DirectionChartLike;
  label: string;
  moverTitle: string;
  maxCards?: number;
  activePair?: [string, string] | null;
  onSelectPair?: (pair: [string, string] | null) => void;
}

const MAJOR_BODIES = new Set([
  "Sun",
  "Moon",
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
  "Uranus",
  "Neptune",
  "Pluto",
  "Asc",
  "MC",
  "Desc",
  "IC",
  "North Node",
  "South Node",
  "True Node",
]);

const numberOf = (value: unknown) =>
  value === null || value === undefined || (typeof value === "string" && !value.trim()) ? NaN : Number(value);

/** Display only the returned aspect rows, with positions from the appropriate chart. */
export function PredictiveAspectTable({
  result,
  natal,
  label,
  moverTitle,
  maxCards,
  activePair = null,
  onSelectPair,
}: PredictiveAspectTableProps) {
  const enabled = usePlanetHouseInfo();
  const phone = useCompactViewport("(max-width: 767px)");
  const [mobileView, setMobileView] = useState<"cards" | "table">("cards");
  const name = (id: string) => CELESTIAL_NAMES_CN[id] || AstroMsgCN[id] || id;

  const point = (id: string, source: DirectionChartLike) => {
    const { info } = splitPlanetHouseInfoText(appendPlanetHouseInfoById(name(id), source, id, enabled));
    return (
      <span className="pred-aspect-point">
        <PlanetIcon
          planet={id}
          size={14}
          fallback={
            <span aria-hidden="true" style={{ fontFamily: "ywastrochart" }}>
              {AstroMsg[id] || ""}
            </span>
          }
        />
        <strong>{name(id)}</strong>
        {info && <span className="pred-aspect-point-info"> ({info})</span>}
      </span>
    );
  };

  const rows = useMemo(() => {
    const groups = asRecordArray(extractRawChart(result)?.aspects);
    const list: PredictiveAspectRow[] = groups
      .flatMap((group) => {
        const directId = asString(group.directId);
        return asRecordArray(group.objects).map((row) => ({
          directId,
          natalId: asString(row.natalId),
          aspect: row.aspect,
          delta: row.delta,
        }));
      })
      .slice(0, 160);
    if (maxCards && list.length > maxCards) {
      const rankOf = (row: PredictiveAspectRow) => {
        const majorDirect = MAJOR_BODIES.has(row.directId) ? 0 : 1;
        const majorNatal = MAJOR_BODIES.has(row.natalId) ? 0 : 1;
        return majorDirect + majorNatal;
      };
      return [...list]
        .sort((a, b) => {
          const rankDiff = rankOf(a) - rankOf(b);
          if (rankDiff !== 0) return rankDiff;
          const da = Math.abs(numberOf(a.delta));
          const db = Math.abs(numberOf(b.delta));
          return (Number.isFinite(da) ? da : 99) - (Number.isFinite(db) ? db : 99);
        })
        .slice(0, maxCards);
    }
    return list;
  }, [result, maxCards]);

  if (!rows.length) {
    return (
      <p className="timed-predictive-empty" role="status">
        {result ? "容许度内无相位。" : "取盘后显示相位。"}
      </p>
    );
  }

  const useMobileCards = phone && mobileView === "cards";

  return (
    <div className={`pred-aspect-wrap${useMobileCards ? " is-mobile-cards" : ""}`}>
      {phone && (
        <div className="pred-aspect-mobile-bar">
          <span className="pred-aspect-mobile-count xy-telemetry-num">共 {rows.length} 组相位</span>
          <div className="pred-aspect-view-switch" role="group" aria-label="相位显示方式">
            <button
              type="button"
              className={`pred-aspect-view-btn${mobileView === "cards" ? " is-active" : ""}`}
              aria-pressed={mobileView === "cards"}
              onClick={() => setMobileView("cards")}
            >
              <LayoutGrid size={12} aria-hidden="true" />
              <span>卡片</span>
            </button>
            <button
              type="button"
              className={`pred-aspect-view-btn${mobileView === "table" ? " is-active" : ""}`}
              aria-pressed={mobileView === "table"}
              onClick={() => setMobileView("table")}
            >
              <TableIcon size={12} aria-hidden="true" />
              <span>表格</span>
            </button>
          </div>
        </div>
      )}

      <SharedTable
        stickyHeader={!useMobileCards}
        density="compact"
        containerProps={{ className: `timed-predictive-table-scroll${useMobileCards ? " is-card-list" : ""}` }}
        className={useMobileCards ? "pred-aspect-card-table" : undefined}
        aria-label={label}
      >
        <thead>
          <tr>
            <th>{moverTitle}</th>
            <th>相位</th>
            <th>本命星</th>
            <th>误差</th>
            {phone && <th aria-label="解读操作" />}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const deg = numberOf(row.aspect);
            const rounded = Number.isFinite(deg) ? Math.round(deg) : NaN;
            const aspectLabel = Number.isFinite(rounded) ? ASPECTS[rounded] || `${asString(row.aspect)}°` : "—";
            const nature = Number.isFinite(rounded) ? ASPECT_NATURE[rounded] ?? "fusion" : "fusion";
            const deltaVal = numberOf(row.delta);
            const deltaText = Number.isFinite(deltaVal) ? deltaVal.toFixed(3) : "—";
            const tightness = Number.isFinite(deltaVal) ? Math.max(8, Math.min(100, Math.round((1 - Math.min(Math.abs(deltaVal), 5) / 5) * 100))) : 0;
            const isSelected = Boolean(
              activePair &&
                ((activePair[0] === row.directId && activePair[1] === row.natalId) ||
                  (activePair[0] === row.natalId && activePair[1] === row.directId)),
            );

            return (
              <tr
                key={`${row.directId}-${row.natalId}-${i}`}
                aria-label={`行运${name(row.directId)}相位`}
                className={`${onSelectPair ? "is-interactive " : ""}${isSelected ? "is-selected" : ""}`.trim() || undefined}
                onClick={
                  onSelectPair
                    ? () => onSelectPair(isSelected ? null : [row.directId, row.natalId])
                    : undefined
                }
              >
                <td className="pred-aspect-cell-mover" data-label={moverTitle}>
                  {point(row.directId, result)}
                </td>
                <td className="pred-aspect-cell-badge" data-label="相位">
                  {Number.isFinite(rounded) ? (
                    <span className={`pred-aspect-pill nature-${nature}`}>
                      <AspectIcon aspect={rounded} size={13} />
                      <span>{aspectLabel}</span>
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="pred-aspect-cell-natal" data-label="本命星">
                  {point(row.natalId, natal)}
                </td>
                <td className="pred-aspect-cell-orb xy-telemetry-num" data-label="误差">
                  <span className="pred-aspect-orb-val">{deltaText}</span>
                  {useMobileCards && Number.isFinite(deltaVal) && (
                    <span className="pred-aspect-tight-track" aria-hidden="true">
                      <span className={`pred-aspect-tight-fill nature-${nature}`} style={{ width: `${tightness}%` }} />
                    </span>
                  )}
                </td>
                {phone && (
                  <td className="pred-aspect-cell-ask">
                    <ShadcnButton
                      type="button"
                      size="xs"
                      variant="ghost"
                      className="pred-aspect-ask-btn"
                      aria-label={`问 AI：${moverTitle}${name(row.directId)}${aspectLabel}本命${name(row.natalId)}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        dispatchOracleAsk({
                          label: `${moverTitle}${name(row.directId)} ${aspectLabel} 本命${name(row.natalId)}`,
                          prompt: `请通俗清晰地解读「${moverTitle}${name(row.directId)} ${aspectLabel} 本命${name(row.natalId)}」（误差 ${deltaText}°）：它当下会带来怎样的现实主题与应对建议？`,
                          technique: "direction",
                          anchor: `${name(row.directId)}${aspectLabel}${name(row.natalId)}`,
                        });
                      }}
                    >
                      <Sparkles size={12} aria-hidden="true" />
                      <span>问AI</span>
                    </ShadcnButton>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </SharedTable>
    </div>
  );
}

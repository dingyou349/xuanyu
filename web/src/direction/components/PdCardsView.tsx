import { Button as ShadcnButton } from "@/components/ui/button";
import { VirtualListViewport } from "../../components/shared/dataTable/VirtualListViewport";
import type { PdEventRow } from "../primaryDirectionEngine";
import { formatDegree, formatLegacyDegree } from "../directionConstants";
import { PdSourceText } from "./PdSourceText";

export interface PdCardsViewProps {
  mobileViewMode: "cards" | "table";
  pagedRows: PdEventRow[];
  loading: boolean;
  onSelect?: (row: PdEventRow) => void;
  eventSelectionDisabled?: boolean;
  selectedSeq?: number | null;
  nearestCurrentSeq?: number | null;
  visibleCols?: string[];
  gridLayout?: "single" | "two-col";
  legacyDisplay?: boolean;
}

export function PdCardsView({
  mobileViewMode,
  pagedRows,
  loading,
  onSelect,
  selectedSeq,
  nearestCurrentSeq = null,
  visibleCols,
  gridLayout = "single",
  eventSelectionDisabled = false,
  legacyDisplay = false,
}: PdCardsViewProps) {
  const showPole = Boolean(visibleCols?.includes("pole"));

  const renderCard = (row: PdEventRow) => {
    const isSelected = selectedSeq === row.seq;
    const isNearCurrent = nearestCurrentSeq === row.seq;
    const canSelect = Boolean(onSelect && !eventSelectionDisabled);
    return (
      <article
        key={`card-${row.seq}-${row.degree}`}
        className={`pd-event-stream-card${isSelected ? " is-selected" : ""}${isNearCurrent ? " is-near-current" : ""}`}
        aria-current={isSelected ? "true" : undefined}
        onClick={canSelect ? () => onSelect!(row) : undefined}
      >
        <div className="card-top-header">
          <div className="card-age-pill">
            <span className="age-num xy-telemetry-num">{row.age}</span>
            <span className="age-unit">岁</span>
          </div>
          <span className={`pd-dc-badge ${row.isConverse ? "is-converse" : "is-direct"}`}>{row.dcText}</span>
          {isNearCurrent && <span className="pd-current-age-tag">近今</span>}
          <span className="card-utc-date xy-telemetry-num">{row.date}</span>
        </div>

        <div className="card-event-encounter">
          <span className="card-prom">
            <PdSourceText id={row.promittorId} />
          </span>
          <span className="card-arrow" aria-hidden="true">
            →
          </span>
          <span className="card-sig">
            <PdSourceText id={row.significatorId} />
          </span>
        </div>

        <div className="card-bottom-bar">
          <div className="card-bottom-telemetry">
            <div className="telemetry-item">
              <span className="item-label">{legacyDisplay ? "赤经" : "Arc"}</span>
              <strong className="item-val font-mono-val xy-telemetry-num">
                {(legacyDisplay ? formatLegacyDegree : formatDegree)(row.degree)}
              </strong>
            </div>
            <div className="telemetry-item">
              <span className="item-label">影响期</span>
              <span className="item-val xy-telemetry-num">{row.orbRange}</span>
            </div>
            {showPole && row.pole && row.pole !== "—" && (
              <div className="telemetry-item">
                <span className="item-label">极点</span>
                <span className="item-val xy-telemetry-num">{row.pole}</span>
              </div>
            )}
            {row.lensCoords && (
              <div className="telemetry-item">
                <span className="item-label">黄经</span>
                <span className="item-val xy-telemetry-num">{`λ=${row.lensCoords.prom.lon.toFixed(1)}°`}</span>
              </div>
            )}
          </div>
          {onSelect && (
            <ShadcnButton
              unstyled
              className="pd-card-event-action"
              type="button"
              aria-label={`选择第${row.seq}条主限事件法盘`}
              disabled={eventSelectionDisabled}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(row);
              }}
            >
              查看事件法盘
            </ShadcnButton>
          )}
        </div>
      </article>
    );
  };

  const streamClassName = `mobile-cards-stream ${mobileViewMode === "cards" ? "is-active" : ""}${gridLayout === "two-col" ? " is-two-col" : ""}`;

  if (pagedRows.length === 0) {
    return (
      <div className={streamClassName} tabIndex={0} role="region" aria-label="主限推运事件流卡片">
        <div className="mobile-empty-cards">
          <span className="empty-icon"></span>
          <p>{loading ? "正在计算中…" : "暂无匹配的推运事件"}</p>
        </div>
      </div>
    );
  }

  if (gridLayout === "single" && pagedRows.length >= 60) {
    return (
      <VirtualListViewport
        items={pagedRows}
        getItemKey={(row) => `card-${row.seq}-${row.degree}`}
        renderItem={renderCard}
        estimateSize={132}
        gap={10}
        virtualizeThreshold={60}
        maxHeight="72vh"
        className={streamClassName}
        tabIndex={0}
        role="region"
        ariaLabel="主限推运事件流卡片"
      />
    );
  }

  return (
    <div className={streamClassName} tabIndex={0} role="region" aria-label="主限推运事件流卡片">
      {pagedRows.map(renderCard)}
    </div>
  );
}

import { Button as ShadcnButton } from "@/components/ui/button";
import React from 'react';
import type { PdEventRow } from '../primaryDirectionEngine';
import { formatDegree,formatLegacyDegree } from '../directionConstants';

export interface PdCardsViewProps {
  mobileViewMode: 'cards' | 'table';
  pagedRows: PdEventRow[];
  loading: boolean;
  onSelect?: (row:PdEventRow)=>void;
  eventSelectionDisabled?: boolean;
  selectedSeq?:number|null;
  legacyDisplay?:boolean;
}

export function PdCardsView({
  mobileViewMode,
  pagedRows,
  loading,onSelect,selectedSeq,eventSelectionDisabled=false,legacyDisplay=false,
}: PdCardsViewProps) {
  return (
    <div
      className={`mobile-cards-stream ${mobileViewMode === 'cards' ? 'is-active' : ''}`}
      tabIndex={0}
      role="region"
      aria-label="主限推运事件流卡片"
    >
      {pagedRows.map((row) => (
        <article key={`card-${row.seq}-${row.degree}`} className="pd-event-stream-card"
          aria-current={selectedSeq===row.seq?"true":undefined}>
          <div className="card-top-header">
            <div className="card-age-pill">
              <span className="age-num">{row.age}</span>
              <span className="age-unit">岁</span>
            </div>
            <span className={`dc-tag ${row.isConverse ? 'converse' : 'direct'}`}>
              {row.dcText}
            </span>
            <span className="card-utc-date">{row.date}</span>
          </div>

          <div className="card-aspect-stage">
            <div className="aspect-oppo-row">
              <div className="prom-side">
                <span className="planet-glyph-lg">{row.promittorGlyph}</span>
                <span className="planet-desc-sm">{row.promittorText}</span>
              </div>

              <div className="aspect-center-knot">
                <span className="aspect-knot-glyph">{row.aspectGlyph || '☌'}</span>
                <span className="aspect-knot-line" />
              </div>

              <div className="sig-side">
                <span className="planet-glyph-lg">{row.significatorGlyph}</span>
                <span className="planet-desc-sm">{row.significatorText}</span>
              </div>
            </div>
          </div>

          <div className="card-bottom-telemetry">
            <div className="telemetry-item">
              <span className="item-label">{legacyDisplay?'赤经':'主限弧 Arc'}</span>
              <strong className="item-val font-mono-val">{(legacyDisplay?formatLegacyDegree:formatDegree)(row.degree)}</strong>
            </div>
            <div className="telemetry-item">
              <span className="item-label">影响期</span>
              <span className="item-val font-mono-val">{row.orbRange}</span>
            </div>
            <div className="telemetry-item">
              <span className="item-label">坐标</span>
              <span className="item-val font-mono-val">
                {row.lensCoords ? `λ=${row.lensCoords.prom.lon.toFixed(1)}°` : "行未给出坐标"}
              </span>
            </div>
          </div>
          {onSelect&&<ShadcnButton unstyled className="pd-card-event-action" type="button" aria-label={`选择第${row.seq}条主限事件法盘`}
            disabled={eventSelectionDisabled}
            onClick={()=>onSelect(row)}>查看事件法盘</ShadcnButton>}
        </article>
      ))}
      {pagedRows.length === 0 && (
        <div className="mobile-empty-cards">
          <span className="empty-icon"></span>
          <p>{loading ? '正在计算中…' : '暂无匹配的推运事件'}</p>
        </div>
      )}
    </div>
  );
}

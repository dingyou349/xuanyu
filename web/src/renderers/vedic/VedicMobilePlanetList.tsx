import React, { useMemo } from 'react';
import { buildVedicPlanetSummaryList } from './vedicPlainGuide';

export interface VedicMobilePlanetListProps {
  chartObj: unknown;
  ascSignNumber: number;
  selectedPlanetId?: string | null;
  onSelectPlanet: (planetId: string) => void;
}

export const VedicMobilePlanetList: React.FC<VedicMobilePlanetListProps> = ({
  chartObj,
  ascSignNumber,
  selectedPlanetId,
  onSelectPlanet,
}) => {
  const rows = useMemo(
    () => buildVedicPlanetSummaryList(chartObj, ascSignNumber),
    [chartObj, ascSignNumber],
  );

  if (rows.length === 0) {
    return <p className="vedic-plain-empty">暂无可显示的星曜数据。</p>;
  }

  return (
    <div className="vedic-mobile-planet-list" role="region" aria-label="印占星曜简表" data-testid="vedic-mobile-planet-list">
      {rows.map((row) => {
        const isSelected = selectedPlanetId === row.id || (selectedPlanetId === 'Ascendant' && row.id === 'Asc');
        return (
          <button
            key={row.id}
            type="button"
            className={`vedic-mobile-planet-card ${isSelected ? 'is-selected' : ''}`}
            onClick={() => onSelectPlanet(row.id)}
          >
            <div className="vedic-mpc-left">
              <span className="vedic-mpc-badge" style={{ color: row.color, borderColor: row.color }}>
                {row.shortCn}
              </span>
              <div className="vedic-mpc-title">
                <strong>{row.cnName} <small>{row.abbr}</small></strong>
                <span>{row.nakshatra}{row.pada ? ` · 第${row.pada}步` : ''}</span>
              </div>
            </div>
            <div className="vedic-mpc-right">
              <strong>
                {row.signName.replace(/座$/, '')} {row.degree}
              </strong>
              <div className="vedic-mpc-meta">
                {row.house && <span>第 {row.house} 宫</span>}
                {row.dignityLabel && (
                  <span className={`vedic-mini-tag is-dignity-${row.dignityTone || 'neutral'}`}>
                    {row.dignityLabel}
                  </span>
                )}
                {row.retrograde && <span className="vedic-mini-tag is-retro">R</span>}
                {row.combust && <span className="vedic-mini-tag is-combust">焦</span>}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
};

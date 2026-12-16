import React from 'react';
import { ChevronRight, Sparkles } from 'lucide-react';
import type { VedicBigFourSummary, VedicPlanetRowSummary } from './vedicPlainGuide';

export interface VedicAiPromptItem {
  label: string;
  prompt: string;
}

export interface VedicPlainOverviewTabProps {
  bigFour: VedicBigFourSummary;
  planetRows: VedicPlanetRowSummary[];
  selectedPlanetId?: string | null;
  aiQuickPrompts: VedicAiPromptItem[];
  onFocusPlanet: (planetId: string) => void;
  onOpenDashaTab: () => void;
  onAskAi?: (prompt: string) => void;
}

export const VedicPlainOverviewTab: React.FC<VedicPlainOverviewTabProps> = ({
  bigFour,
  planetRows,
  selectedPlanetId,
  aiQuickPrompts,
  onFocusPlanet,
  onOpenDashaTab,
  onAskAi,
}) => (
  <div className="vedic-plain-stack">
    {/* Big Four Identity Grid */}
    <section className="vedic-plain-card" aria-label="印占四大核心">
      <div className="vedic-plain-card-head">
        <h3>命盘四大核心</h3>
        <span className="vedic-plain-hint">点击卡片在盘面高亮对应星曜</span>
      </div>
      <div className="vedic-big-four-grid">
        <button
          type="button"
          className="vedic-big-four-tile"
          onClick={() => onFocusPlanet('Asc')}
        >
          <span className="vedic-bf-k">上升命宫 Lagna</span>
          <strong className="vedic-bf-v">{bigFour.lagna?.signName || '暂无数据'}</strong>
          <span className="vedic-bf-sub">
            {bigFour.lagna
              ? `命主 ${bigFour.lagna.lordCn}${bigFour.lagna.lordHouse ? ` 落第${bigFour.lagna.lordHouse}宫` : ''}`
              : '待排盘生成'}
          </span>
        </button>

        <button
          type="button"
          className="vedic-big-four-tile"
          onClick={() => onFocusPlanet('Moon')}
        >
          <span className="vedic-bf-k">月亮星座 Rāśi</span>
          <strong className="vedic-bf-v">{bigFour.moon?.signName || '暂无数据'}</strong>
          <span className="vedic-bf-sub">
            {bigFour.moon
              ? `${bigFour.moon.degree}${bigFour.moon.house ? ` · 第${bigFour.moon.house}宫` : ''}`
              : '心性情绪底色'}
          </span>
        </button>

        <button
          type="button"
          className="vedic-big-four-tile"
          onClick={() => onFocusPlanet('Moon')}
        >
          <span className="vedic-bf-k">本命星宿 Nakshatra</span>
          <strong className="vedic-bf-v">
            {bigFour.nakshatra ? bigFour.nakshatra.zhName : '暂无数据'}
          </strong>
          <span className="vedic-bf-sub">
            {bigFour.nakshatra
              ? `${bigFour.nakshatra.name}${bigFour.nakshatra.pada ? ` · ${bigFour.nakshatra.pada}步` : ''} · 宿主${bigFour.nakshatra.lordCn}`
              : '二十七宿'}
          </span>
        </button>

        <button
          type="button"
          className="vedic-big-four-tile"
          disabled={!bigFour.atmakaraka}
          onClick={() => bigFour.atmakaraka && onFocusPlanet(bigFour.atmakaraka.planetId)}
        >
          <span className="vedic-bf-k">灵魂星 Atmakaraka</span>
          <strong className="vedic-bf-v">
            {bigFour.atmakaraka ? bigFour.atmakaraka.planetCn : '暂无数据'}
          </strong>
          <span className="vedic-bf-sub">
            {bigFour.atmakaraka
              ? `${bigFour.atmakaraka.signName} ${bigFour.atmakaraka.degree}`
              : '待排盘生成 Jaimini 数据'}
          </span>
        </button>
      </div>
      {bigFour.nakshatra?.trait && (
        <p className="vedic-nakshatra-callout">
          <strong>{bigFour.nakshatra.zhName}底色：</strong>
          {bigFour.nakshatra.trait}
        </p>
      )}
    </section>

    {/* Current Dasha Spotlight */}
    <section className="vedic-plain-card" aria-label="当前大运进度">
      <div className="vedic-plain-card-head">
        <h3>当前人生大运 · {bigFour.currentDasha?.system || 'Vimshottari'}</h3>
        <button type="button" className="vedic-link-btn" onClick={onOpenDashaTab}>
          完整时序 <ChevronRight size={13} aria-hidden="true" />
        </button>
      </div>
      {bigFour.currentDasha ? (
        <div className="vedic-current-dasha-box">
          <div className="vedic-current-dasha-row">
            <button
              type="button"
              className="vedic-dasha-lord-pill"
              onClick={() => onFocusPlanet(bigFour.currentDasha!.mahaLordId)}
            >
              <strong>{bigFour.currentDasha.mahaLabel}大运</strong>
              <span>{bigFour.currentDasha.mahaRange}</span>
            </button>
            {bigFour.currentDasha.antarLabel && (
              <button
                type="button"
                className="vedic-dasha-lord-pill is-antar"
                onClick={() =>
                  bigFour.currentDasha!.antarLordId && onFocusPlanet(bigFour.currentDasha!.antarLordId)
                }
              >
                <strong>{bigFour.currentDasha.antarLabel}小运</strong>
                <span>{bigFour.currentDasha.antarRange || '进行中'}</span>
              </button>
            )}
          </div>
          {bigFour.currentDasha.progressPct !== null && (
            <div className="vedic-progress-wrap" aria-label={`当前大运已走 ${bigFour.currentDasha.progressPct}%`}>
              <div className="vedic-progress-track">
                <div
                  className="vedic-progress-fill"
                  style={{ width: `${bigFour.currentDasha.progressPct}%` }}
                />
              </div>
              <span className="vedic-progress-label">本步大运已行 {bigFour.currentDasha.progressPct}%</span>
            </div>
          )}
        </div>
      ) : (
        <p className="vedic-plain-empty">当前时段无匹配大运或暂无大运区间数据。</p>
      )}
    </section>

    {/* Nine Grahas Quick List */}
    <section className="vedic-plain-card" aria-label="九曜与上升速览">
      <div className="vedic-plain-card-head">
        <h3>星曜落宫速览</h3>
        <span className="vedic-plain-hint">点任意星曜看精判与照见</span>
      </div>
      <div className="vedic-plain-planet-list">
        {planetRows.map((row) => {
          const isActive = selectedPlanetId === row.id || (selectedPlanetId === 'Ascendant' && row.id === 'Asc');
          return (
            <button
              key={row.id}
              type="button"
              className={`vedic-plain-planet-row ${isActive ? 'is-selected' : ''}`}
              onClick={() => onFocusPlanet(row.id)}
            >
              <span className="vedic-pr-name">
                <span className="vedic-mini-dot" style={{ background: row.color }} aria-hidden="true" />
                <strong>{row.cnName}</strong>
                <em>{row.abbr}</em>
              </span>
              <span className="vedic-pr-pos">
                {row.signName.replace(/座$/, '')} {row.degree}
                {row.house ? ` · ${row.house}宫` : ''}
              </span>
              <span className="vedic-pr-tags">
                {row.dignityLabel && (
                  <span className={`vedic-mini-tag is-dignity-${row.dignityTone || 'neutral'}`}>
                    {row.dignityLabel}
                  </span>
                )}
                {row.retrograde && <span className="vedic-mini-tag is-retro">逆</span>}
                {row.combust && <span className="vedic-mini-tag is-combust">焦</span>}
              </span>
            </button>
          );
        })}
      </div>
    </section>

    {/* AI Quick Prompts */}
    {onAskAi && (
      <section className="vedic-plain-card" aria-label="AI 快捷问策">
        <div className="vedic-plain-card-head">
          <h3><Sparkles size={14} aria-hidden="true" /> 一键 AI 深解</h3>
        </div>
        <div className="vedic-ai-prompt-grid">
          {aiQuickPrompts.map((item) => (
            <button
              key={item.label}
              type="button"
              className="vedic-ai-prompt-chip"
              onClick={() => onAskAi(item.prompt)}
            >
              <span>{item.label}</span>
              <ChevronRight size={13} aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>
    )}
  </div>
);

import React from 'react';
import { ResultFeedback } from "@/components/ui/feedback";
import { Table as SharedTable } from "@/components/ui/table";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { INDIA_PLANET_CN_NAMES, VARGA_LIST } from './vedicConstants';
import { VedicPanchangaPanel } from './VedicPanchangaPanel';
import { VedicChartSummary } from './VedicChartSummary';
import { VedicPlanetDetailPanel } from './VedicPlanetDetailPanel';
import { VedicAshtakavargaPanel } from './VedicAshtakavargaPanel';
import { VedicKpTimingPanel } from './VedicKpTimingPanel';
import { VedicMuhurtaPanel } from './VedicMuhurtaPanel';
import { VedicVargaVariantsPanel } from './VedicVargaVariantsPanel';
import { VedicUnifiedPrashnaPanel } from './VedicUnifiedPrashnaPanel';
import { VedicKpHoraryPanel } from './VedicKpHoraryPanel';
import { VedicTajikaHoraryPanel } from './VedicTajikaHoraryPanel';
import { VedicParashariHoraryPanel } from './VedicParashariHoraryPanel';
import { VedicRectificationScanPanel } from './VedicRectificationScanPanel';
import { VedicRectificationRulesPanel } from './VedicRectificationRulesPanel';
import { VedicExtraTables } from './VedicExtraTables';
import { VedicYogaRuleTable } from './VedicYogaRuleTable';
import { VedicTransitEvents } from './VedicTransitEvents';
import {
  VedicAnnualPanel,
  VedicArudhaPanel,
  VedicFriendshipPanel,
  VedicNadiPanel,
  VedicRemediesPanel,
  VedicTransitPanel,
  VedicUpagrahaPanel,
  VedicYogaPanel,
} from './VedicExtraPanels';
import type { VedicD60Summary, VedicDeckTabId } from './vedicDashaDeckModel';
import {
  asChartObject,
  asRecord,
  asRecordArray,
  asString,
  type VedicFields,
  type VedicRecalculateHandler,
  type VedicRecord,
} from './vedicTypes';

export interface VedicDashaDeckTabsProps {
  activeTab: VedicDeckTabId;
  chartObj: unknown;
  jyotish: VedicRecord;
  chartParams?: VedicFields;
  currentVarga: string;
  onVargaChange?: (vargaKey: string) => void;
  onRecalculate?: VedicRecalculateHandler;
  birthDate: string;
  birthTime: string;
  selectedPlanetId?: string | null;
  onFocusPlanet?: (planetId: string) => void;
  d60Data: VedicD60Summary;
}

const SEVEN_NAMES: Record<string, string> = {
  Sun: '太阳', Moon: '月亮', Mars: '火星', Mercury: '水星',
  Jupiter: '木星', Venus: '金星', Saturn: '土星',
};

export const VedicDashaDeckTabs: React.FC<VedicDashaDeckTabsProps> = ({
  activeTab,
  chartObj,
  jyotish,
  chartParams,
  currentVarga,
  onVargaChange,
  onRecalculate,
  birthDate,
  birthTime,
  selectedPlanetId,
  onFocusPlanet,
  d60Data,
}) => {
  const root = asChartObject(chartObj);
  const nadi = asRecord(jyotish.nadi);
  const nadiD150 = asRecordArray(nadi?.d150);
  const shadbalaBphs = asRecord(jyotish.shadbalaBphs);
  const bhavaBala = asRecord(jyotish.bhavaBala);
  const bhavaHouses = asRecordArray(bhavaBala?.houses);
  const gochara = asRecord(jyotish.gochara);
  const sensitivePoints = asRecord(jyotish.sensitivePoints);
  const gandanta = asRecord(sensitivePoints?.gandanta);
  const chartHouses = Array.isArray(root.chart?.houses) ? root.chart.houses : [];

  if (activeTab === 'vargas') {
    return (
      <div className="xuanyu-india-tab-pane xuanyu-india-split-page">
        <RadioGroup<string>
          className="xuanyu-india-varga-grid"
          aria-label="印占分盘"
          value={currentVarga === 'D1' ? 'Natal' : currentVarga}
          onValueChange={(value) => onVargaChange?.(value)}
        >
          {VARGA_LIST.map((v) => {
            const isActive = currentVarga === v.key || (currentVarga === 'D1' && v.key === 'Natal');
            return (
              <RadioGroupItem
                variant="segment"
                nativeButton
                render={<button type="button" />}
                key={v.key}
                value={v.key}
                className={`xuanyu-india-varga-grid-item ${isActive ? 'is-active' : ''}`}
              >
                <span className="xuanyu-varga-item-d">D{v.fractal}</span>
                <span className="xuanyu-varga-item-name">{v.name}</span>
              </RadioGroupItem>
            );
          })}
        </RadioGroup>

        <div className="xuanyu-india-d60-card">
          <div className="xuanyu-india-d60-head">
            <div className="xuanyu-india-d60-title">
              D60 Ṣaṣṭyaṁśa 六十分盘吉凶
              <span className="xuanyu-india-d60-sub"> (按根本命录梵语几段 · Krūra 表示凶)</span>
            </div>
            <div className="xuanyu-india-d60-stat">
              <span>统计</span>
              <span className="xuanyu-india-stat-pill">吉 {d60Data.shubhaCount} · 凶 {d60Data.kruraCount}</span>
            </div>
          </div>
          {!d60Data.available && (
            <ResultFeedback status={<>当前盘面暂未生成六十分盘数据。</>} />
          )}
          <div className="xuanyu-india-d60-rows">
            {d60Data.rows.map((row) => (
              <div key={row.id} className="xuanyu-india-d60-row">
                <div className="xuanyu-india-d60-planet">
                  <span className={`xuanyu-india-d60-dot ${row.isKrura ? 'is-krura' : 'is-shubha'}`} />
                  <span>{row.name}</span>
                </div>
                <div className="xuanyu-india-d60-desc">
                  第 {String(row.d60Index ?? '')} / 60 · {String(row.deityName ?? '')} · {String(row.d60Sign ?? '')}
                </div>
              </div>
            ))}
          </div>
        </div>
        <VedicVargaVariantsPanel jyotish={jyotish} chartParams={chartParams} onRecalculate={onRecalculate} />
        {nadiD150.length > 0 && (
          <SharedCard as="div" size="sm" className={`${INFO_CARD} xuanyu-info-card`}>
            <SharedSectionHeader title={<>Nāḍī · D150 纳地盘</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
            <div className="xuanyu-india-data-list">
              {nadiD150.map((row, index) => {
                const planet = String(row.planet ?? '');
                return (
                  <div className="xuanyu-india-data-row" key={`${planet}-${index}`}>
                    <strong>{INDIA_PLANET_CN_NAMES[planet] || planet}</strong>
                    <span>第 {String(row.nadiamsa ?? '—')} / 150 · {String(row.signLabel ?? row.sign ?? '—')}</span>
                  </div>
                );
              })}
            </div>
          </SharedCard>
        )}
      </div>
    );
  }

  if (activeTab === 'planets') {
    const display = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? v.toFixed(2) : '—';
    return (
      <div className="xuanyu-india-tab-pane">
        <VedicPlanetDetailPanel
          jyotish={jyotish}
          selectedPlanetId={selectedPlanetId}
          onSelectPlanet={onFocusPlanet}
        />
        <SharedCard as="div" size="sm" className={`${INFO_CARD} xuanyu-info-card`}>
          <SharedSectionHeader title={<>Shadbala 六力总评（帕拉沙拉古法）</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
          {shadbalaBphs ? (
            <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }} className="xuanyu-india-shad-table">
              <thead><tr>
                <th>星曜</th><th>位置力</th><th>方向力</th><th>时间力</th>
                <th>运动力</th><th>自然力</th><th>相映力</th><th>总分</th>
              </tr></thead>
              <tbody>
                {(['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'] as const).map((id) => {
                  const row = asRecord(shadbalaBphs[id]);
                  if (!row) return null;
                  return (
                    <tr key={id}>
                      <td><strong>{SEVEN_NAMES[id]}</strong></td>
                      <td>{display(asRecord(row.sthana)?.virupa)}</td>
                      <td>{display(row.dig)}</td>
                      <td>{display(asRecord(row.kala)?.virupa)}</td>
                      <td>{display(asRecord(row.cheshta)?.virupa)}</td>
                      <td>{display(row.naisargika)}</td>
                      <td>{display(asRecord(row.drik)?.virupa)}</td>
                      <td><strong className="xuanyu-india-emph">{display(row.totalVirupa)}</strong></td>
                    </tr>
                  );
                })}
              </tbody>
            </SharedTable>
          ) : <ResultFeedback status={<>当前盘面暂未生成六力数据。</>} />}
          {Boolean(shadbalaBphs?.anyPending) && (
            <div className="xuanyu-india-card-note">部分六力项目仍标记为待完成，显示数值不代表全部项目已经验证。</div>
          )}
        </SharedCard>
      </div>
    );
  }

  if (activeTab === 'panchanga') {
    return (
      <div className="xuanyu-india-tab-pane">
        <VedicChartSummary chartObj={chartObj} />
        <VedicPanchangaPanel jyotish={jyotish} nakshatraCount={Number(chartParams?.indiaNakScheme || 27)} />
      </div>
    );
  }

  if (activeTab === 'ashtaka') {
    return (
      <div className="xuanyu-india-tab-pane">
        <VedicAshtakavargaPanel jyotish={jyotish} />
        <SharedCard as="div" size="sm" className={`${INFO_CARD} xuanyu-info-card`} style={{ marginTop: 10 }}>
          <SharedSectionHeader title={<>Bhava Chalit · 实际分宫宫头 / 宫力</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
          {chartHouses.length === 12 ? (
            <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }} className="xuanyu-india-shad-table">
              <thead><tr><th>宫位</th><th>宫头星座</th><th>宫头黄经</th><th>Bhava Bala 宫力 (Virupa)</th></tr></thead>
              <tbody>
                {chartHouses.map((h, index) => {
                  const strength = bhavaHouses.find((s) => s.house === index + 1);
                  return (
                    <tr key={h.id || index}>
                      <td>第 {index + 1} 宫</td>
                      <td>{h.sign || '—'}</td>
                      <td>{typeof h.lon === 'number' ? h.lon.toFixed(6) + '°' : '—'}</td>
                      <td>{typeof strength?.totalVirupa === 'number' ? strength.totalVirupa.toFixed(2) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </SharedTable>
          ) : <ResultFeedback status={<>本次排盘未返回十二宫真实宫头坐标。</>} />}
          {Boolean(bhavaBala?.anyPending) && <div className="xuanyu-india-card-note">部分宫力项目尚待计算。</div>}
        </SharedCard>
      </div>
    );
  }

  if (activeTab === 'kp') {
    return (
      <div className="xuanyu-india-tab-pane">
        <VedicKpTimingPanel jyotish={jyotish} />
        <VedicMuhurtaPanel jyotish={jyotish} />
      </div>
    );
  }

  if (activeTab === 'yoga') {
    return (
      <div className="xuanyu-india-tab-pane">
        <VedicYogaPanel jyotish={jyotish} ruleTable={<VedicYogaRuleTable data={jyotish.yogaTable} />} />
      </div>
    );
  }

  if (activeTab === 'upagraha') return <div className="xuanyu-india-tab-pane"><VedicUpagrahaPanel jyotish={jyotish} /></div>;
  if (activeTab === 'arudha') return <div className="xuanyu-india-tab-pane"><VedicArudhaPanel jyotish={jyotish} /></div>;

  if (activeTab === 'transit') {
    return (
      <div className="xuanyu-india-tab-pane">
        <VedicTransitPanel jyotish={jyotish} chartParams={chartParams} onRecalculate={onRecalculate} />
        <VedicTransitEvents
          params={chartParams || (asRecord(root.params) ?? {})}
          start={asString(chartParams?.transitDate) || asString(gochara?.transitDate)}
        />
      </div>
    );
  }

  if (activeTab === 'annual') {
    return <div className="xuanyu-india-tab-pane"><VedicAnnualPanel jyotish={jyotish} chartParams={chartParams} onRecalculate={onRecalculate} /></div>;
  }
  if (activeTab === 'remedies') return <div className="xuanyu-india-tab-pane"><VedicRemediesPanel jyotish={jyotish} /></div>;
  if (activeTab === 'friendship') return <div className="xuanyu-india-tab-pane"><VedicFriendshipPanel jyotish={jyotish} /></div>;

  if (activeTab === 'prashna') {
    const horaryFields = { ...(chartParams || {}), date: birthDate, time: birthTime };
    return (
      <div className="xuanyu-india-tab-pane xuanyu-india-form-pane">
        <VedicUnifiedPrashnaPanel fields={horaryFields} chartParams={chartParams} />
        <details><summary>KP 问事</summary><VedicKpHoraryPanel fields={horaryFields} chartParams={chartParams} /></details>
        <details><summary>Tājika 问事</summary><VedicTajikaHoraryPanel fields={horaryFields} chartParams={chartParams} /></details>
        <details><summary>Parāśarī 问事</summary><VedicParashariHoraryPanel fields={horaryFields} chartParams={chartParams} /></details>
      </div>
    );
  }

  if (activeTab === 'rectify') {
    const gandantaHits = Array.isArray(gandanta?.hits) ? asRecordArray(gandanta.hits) : null;
    const birthTimeDisplay = asString(root.params?.birth)?.split(' ')[1] || asString(chartParams?.time) || '暂无数据';
    return (
      <div className="xuanyu-india-tab-pane xuanyu-india-form-pane">
        <SharedCard as="section" size="sm" className={`${INFO_CARD} xuanyu-info-card`}>
          <SharedSectionHeader title={<>出生时间校正 · 半自动</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
          <div className="xuanyu-info-row"><span>当前采用时间</span><strong>{birthTimeDisplay}</strong></div>
          <div className="xuanyu-info-row"><span>岁差制</span><strong>{asString(root.params?.ayanamsaLabel) || '暂无数据'}</strong></div>
        </SharedCard>
        <SharedCard as="section" size="sm" className={`${INFO_CARD} xuanyu-info-card`}>
          <SharedSectionHeader title={<>边界提示</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
          {gandantaHits ? (
            gandantaHits.length ? (
              <div className="xuanyu-india-data-list">
                {gandantaHits.map((hit, index) => {
                  const hitGandanta = asRecord(hit.gandanta);
                  const hitSandhi = asRecord(hit.rasiSandhi);
                  return (
                    <div className="xuanyu-india-reference-row" key={`${String(hit.body || index)}-${index}`}>
                      <strong>{asString(hit.bodyLabel) || asString(hit.body) || '暂无数据'}</strong>
                      <span className="xuanyu-india-reference-value">
                        {hitGandanta && <small>Gandanta {asString(hitGandanta.junctionLabel) || '暂无数据'} · 距界 {String(hitGandanta.arcminToBoundary ?? '暂无数据')}′</small>}
                        {hitSandhi && <small>Sandhi {hitSandhi.position === 'sign_end' ? '座末' : hitSandhi.position === 'sign_start' ? '座初' : '暂无数据'} · 距界 {String(hitSandhi.arcminToBoundary ?? '暂无数据')}′</small>}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : <p className="xuanyu-india-card-note">本次排盘没有边界命中。</p>
          ) : <ResultFeedback className="xuanyu-india-card-note" status={<>当前盘面暂未生成边界数据。</>} />}
        </SharedCard>
        <details className="xuanyu-info-card xuanyu-india-tool-details">
          <summary>打开校时器</summary>
          <VedicRectificationScanPanel fields={{ ...(chartParams || {}), date: birthDate, time: birthTime }} chartParams={chartParams} />
          <VedicRectificationRulesPanel />
        </details>
      </div>
    );
  }

  if (activeTab === 'nadi') return <div className="xuanyu-india-tab-pane"><VedicNadiPanel jyotish={jyotish} /></div>;
  if (activeTab === 'extra') return <div className="xuanyu-india-tab-pane"><VedicExtraTables data={jyotish.extraTables} /></div>;
  return null;
};

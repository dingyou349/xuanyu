import { ResultFeedback } from "@/components/ui/feedback";
import { Table as SharedTable } from "@/components/ui/table";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React, { useState } from 'react';
import { hasIndiaValue, INDIA_MISSING_TEXT, indiaJoin, indiaText } from './vedicChartDisplay';
import { formatSignLonDms } from '../shared/angleFormat';
import {
  formatVedicPlanetName,
  INDIA_PLANET_CN_NAMES,
  INDIA_PLANET_ORDER,
} from './vedicConstants';
import {
  asRecord,
  asRecordArray,
  asString,
  type VedicCharaKarakaRow,
  type VedicNakshatraInfo,
  type VedicPlanetaryState,
  type VedicShadbalaRow,
} from './vedicTypes';

/**
 * 星曜明细面板 —— 只渲染原生 Rust 真值：
 *   - 宿 / pada / 宿主 / 尊贵 / 逆·燃烧 / 宫位：india_basics.rs::nakshatras 与
 *     india_strengths.rs::planetary_strengths（strengths.planetaryStates）；
 *   - karaka 列：india_basics.rs::jaimini（jaimini.charaKarakas，原生 Chara Karaka）；
 *   - Vimśopaka 20 分力：india_strengths.rs::vimsopaka_bala（shadbalaBphs[planet].vimsopaka）；
 *   - Vimśopaka 逐分盘明细：同一 vimsopaka[group].perChart（键为分盘除数 1/2/3/…/60，
 *     值为原生 dignity 档位键与 contribution 权重分，india_strengths.rs 717-732 挂载）。
 *
 * 严禁造假：缺失字段一律「未取数」，不显示任何未由后端计算的列值。
 */

export interface VedicPlanetDetailPanelProps {
  jyotish?: unknown;
  selectedPlanetId?: string | null;
  onSelectPlanet?: (planetId: string) => void;
}

const MISSING = INDIA_MISSING_TEXT;
const hasValue = hasIndiaValue;
const text = indiaText;
const join = indiaJoin;

const PLANET_ORDER = INDIA_PLANET_ORDER;

const SEVEN = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];

/** Rust dignity 枚举键的中文读数，键缺省时回退显示原生键本身。 */
const DIGNITY_CN: Record<string, string> = {
  deep_exaltation: '极旺',
  exaltation: '旺',
  moolatrikona: '本宫三角',
  own_sign: '入庙',
  adhimitra: '大友',
  friend: '友',
  neutral: '平',
  enemy: '敌',
  adhisatru: '大敌',
  debilitation: '落陷',
};

const VIMSOPAKA_GROUPS: Array<[string, string]> = [
  ['shadvarga', '六分力 Shadvarga'],
  ['saptavarga', '七分力 Saptavarga'],
  ['dasavarga', '十分力 Dasavarga'],
  ['shodasavarga', '十六分力 Shodasavarga'],
];

const planetName = formatVedicPlanetName;

/** 原生 perChart 值为数字（原生 round 后的权重分）时转为文本，null/缺省一律未取数。 */
const numberText = (value: unknown): string =>
  typeof value === 'number' && Number.isFinite(value) ? String(value) : MISSING;

const signDegree = (value: unknown): string => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return MISSING;
  return formatSignLonDms(value);
};

/** 原生 dignity 档位键：中文读数 + 原生键；未知键回退显示原生键本身。 */
const dignityText = (dignity: unknown): string => {
  if (!hasValue(dignity)) return MISSING;
  const key = String(dignity);
  return DIGNITY_CN[key] ? `${DIGNITY_CN[key]} ${key}` : key;
};

export const VedicPlanetDetailPanel: React.FC<VedicPlanetDetailPanelProps> = ({
  jyotish,
  selectedPlanetId,
  onSelectPlanet,
}) => {
  // Vimśopaka 逐分盘钻取：默认取原生首个曜与首个分组，全部取自 shadbalaBphs 真值。
  const [vimsPlanet, setVimsPlanet] = useState<string | null>(null);
  const [vimsGroup, setVimsGroup] = useState<string | null>(null);
  const root = asRecord(jyotish);
  const nakshatras = asRecord(root?.nakshatras);
  const strengths = asRecord(root?.strengths);
  const statesList = asRecordArray(strengths?.planetaryStates) as VedicPlanetaryState[];
  const stateById: Record<string, VedicPlanetaryState> = {};
  statesList.forEach((state) => {
    if (hasValue(state.id)) stateById[String(state.id)] = state;
  });
  const jaimini = asRecord(root?.jaimini);
  const karakaById: Record<string, VedicCharaKarakaRow> = {};
  (asRecordArray(jaimini?.charaKarakas) as VedicCharaKarakaRow[]).forEach(
    (row) => {
      if (hasValue(row.planet)) karakaById[String(row.planet)] = row;
    },
  );
  const shadbala = asRecord(root?.shadbalaBphs);
  const shadbalaRow = (id: string): VedicShadbalaRow | null => asRecord(shadbala?.[id]) as VedicShadbalaRow | null;
  const vimsopakaIds = shadbala ? SEVEN.filter((id) => Boolean(shadbalaRow(id))) : [];

  // 逐分盘明细：仅取原生已给 vimsopaka 对象的曜；分组按原生键存在性列出。
  const perChartPlanetIds = shadbala
    ? SEVEN.filter((id) => Boolean(asRecord(shadbalaRow(id)?.vimsopaka)))
    : [];
  const activeVimsPlanet =
    perChartPlanetIds.find((id) => id === vimsPlanet) ?? perChartPlanetIds[0] ?? null;
  const activeVimsopaka = activeVimsPlanet ? asRecord(shadbalaRow(activeVimsPlanet)?.vimsopaka) : null;
  const activeVimsGroups = activeVimsopaka
    ? VIMSOPAKA_GROUPS.filter(([group]) => Boolean(activeVimsopaka[group])).map(([group]) => group)
    : [];
  const activeVimsGroup =
    activeVimsGroups.find((group) => group === vimsGroup) ?? activeVimsGroups[0] ?? null;
  const activeVims = activeVimsGroup ? asRecord(activeVimsopaka?.[activeVimsGroup]) : null;
  const perChart = asRecord(activeVims?.perChart);
  const perChartKeys = perChart ? Object.keys(perChart) : [];

  const getNakshatra = (id: string, state?: VedicPlanetaryState): VedicNakshatraInfo | null =>
    (asRecord(nakshatras?.[id]) ?? asRecord(state?.nakshatra)) as VedicNakshatraInfo | null;

  const ids = PLANET_ORDER.filter((id) => Boolean(nakshatras?.[id]) || Boolean(stateById[id]));

  if (ids.length === 0 && vimsopakaIds.length === 0) {
    return (
      <SharedCard as="div" size="sm" className={`${INFO_CARD} xuanyu-info-card`} data-testid="vedic-planet-detail-panel">
        <SharedSectionHeader title={<>星曜明细 · 宿/pada/Karaka · Vimśopaka 20 分力</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
        <ResultFeedback className="xuanyu-india-card-note" status={<>
          当前盘面暂缺星曜宿位与强度明细，请重新排盘。
        </>} />
      </SharedCard>
    );
  }

  return (
    <SharedCard as="div" size="sm" className={`${INFO_CARD} xuanyu-info-card`} data-testid="vedic-planet-detail-panel">
      <SharedSectionHeader title={<>行星表 · 经度 / 顺逆 / 宫 / 宿 / Karaka</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
      {ids.length === 0 ? (
        <ResultFeedback className="xuanyu-india-card-note" status={<>当前盘面暂未生成宿位与行星状态数据。</>} />
      ) : (
        <>
        
          <SharedTable density="dense" containerProps={{"className":"xuanyu-india-table-scroll"}} aria-label="行星表" className="xuanyu-india-shad-table xuanyu-india-planet-summary">
            <thead><tr><th scope="col">曜</th><th scope="col">星座 · 度</th><th scope="col">顺逆</th><th scope="col">宫</th><th scope="col">宿 · pada</th><th scope="col">Karaka</th></tr></thead>
            <tbody>{ids.map((id) => {
              const state = stateById[id];
              const nak = getNakshatra(id, state);
              const nakName = nak?.name ?? nak?.label;
              const isSelected = selectedPlanetId === id || (selectedPlanetId === 'Ascendant' && id === 'Asc');
              return <tr key={id} className={onSelectPlanet ? `vedic-table-row-clickable${isSelected ? ' is-selected' : ''}` : undefined}
                onClick={onSelectPlanet ? () => onSelectPlanet(id) : undefined}>
                <th scope="row">
                  {onSelectPlanet ? (
                    <button type="button" className="vedic-table-planet-btn" onClick={(e) => { e.stopPropagation(); onSelectPlanet(id); }}>
                      {INDIA_PLANET_CN_NAMES[id] || id}
                    </button>
                  ) : (INDIA_PLANET_CN_NAMES[id] || id)}
                </th>
                <td>{text(state?.signLabel ?? state?.sign)} {signDegree(state?.signlon)}</td>
                <td>{typeof state?.retrograde === 'boolean' ? state.retrograde ? 'R' : '顺' : MISSING}</td>
                <td>{text(state?.house)}</td>
                <td>{hasValue(nakName) ? `${nakName}${hasValue(nak?.pada) ? `-${nak?.pada}` : ''}` : MISSING}</td>
                <td>{text(karakaById[id]?.karakaLabel)}</td>
              </tr>;
            })}</tbody>
          </SharedTable>
        
        <details className="xuanyu-india-planet-details">
          <summary>展开星曜完整资料</summary>
        
          <SharedTable density="compact" containerProps={{"style":{ overflowX: 'auto' }}} className="xuanyu-india-shad-table">
            <thead>
              <tr>
                <th>星曜</th>
                <th>星座 · 度</th>
                <th>顺逆</th>
                <th>宫</th>
                <th>宿 · pada</th>
                <th>Karaka</th>
              </tr>
            </thead>
            <tbody>
              {ids.map((id) => {
                const state = stateById[id];
                const nak = getNakshatra(id, state);
                const karaka = karakaById[id];
                const dignity = state?.dignity;
                const flags = join([
                  state?.retrograde ? '逆行' : null,
                  state?.combust ? '燃烧' : null,
                  state?.vargottama ? 'Vargottama' : null,
                  hasValue(state?.motion) ? `行度 ${state?.motion}` : null,
                ]);
                return (
                  <tr key={id} data-testid={`planet-row-${id}`}>
                    <td><strong>{planetName(id)}</strong></td>
                    <td>{text(state?.signLabel ?? state?.sign)} {typeof state?.signlon === 'number' && Number.isFinite(state.signlon) ? `${state.signlon.toFixed(2)}°` : ''}
                      <small className="xuanyu-india-cell-detail">黄经 {typeof state?.lon === 'number' && Number.isFinite(state.lon) ? `${state.lon.toFixed(2)}°` : MISSING}</small></td>
                    <td>{state ? state.retrograde ? 'R' : '顺' : MISSING}<small className="xuanyu-india-cell-detail">{flags}</small></td>
                    <td>{hasValue(state?.house) ? `第 ${state?.house} 宫` : MISSING}</td>
                    <td>{nak ? join([asString(nak.name), asString(nak.label)]) : MISSING}<small className="xuanyu-india-cell-detail">{hasValue(nak?.pada) ? `第 ${nak?.pada} pada` : MISSING} · 宿主 {text(nak?.lord)}</small></td>
                    <td>
                      {karaka
                        ? `${text(karaka.karakaLabel)}${hasValue(karaka.karaka) ? `（${karaka.karaka}）` : ''}`
                        : MISSING}
                      <small className="xuanyu-india-cell-detail">{hasValue(dignity) ? dignityText(dignity) : MISSING}</small>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </SharedTable>
        
        </details>
        </>
      )}

      <div className="xuanyu-info-card-title" style={{ marginTop: 10 }}>Vimśopaka 二十分力</div>
      {vimsopakaIds.length === 0 ? (
        <ResultFeedback className="xuanyu-india-card-note" status={<>
          当前盘面暂缺分力明细，请重新排盘。
        </>} />
      ) : (
        <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "二十分力表，可横向滚动" }} className="xuanyu-india-shad-table">
          <thead>
            <tr>
              <th>星曜</th>
              {VIMSOPAKA_GROUPS.map(([, label]) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {vimsopakaIds.map((id) => (
              <tr key={id}>
                <td><strong>{planetName(id)}</strong></td>
                {VIMSOPAKA_GROUPS.map(([group]) => {
                  const vims = asRecord(shadbalaRow(id)?.vimsopaka);
                  const entry = asRecord(vims?.[group]);
                  const ok = entry && typeof entry.total === 'number' && Number.isFinite(entry.total);
                  return (
                    <td key={group} data-testid={`vimsopaka-${id}-${group}`}>
                      {ok ? `${entry.total} / ${hasValue(entry.max) ? entry.max : MISSING}` : MISSING}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </SharedTable>
      )}

      <div data-testid="vimchart-section" style={{ marginTop: 10 }}>
        <div className="xuanyu-india-card-note">
          Vimśopaka 逐分盘明细（分盘除数 → 尊贵档位与权重分）
        </div>
        {perChartPlanetIds.length === 0 ? (
          <ResultFeedback className="xuanyu-india-card-note" status={<>
            当前盘面暂缺 Vimśopaka 逐分盘明细，请重新排盘。
          </>} />
        ) : (
          <>
            <RadioGroup<string> aria-label="逐分盘星曜" value={activeVimsPlanet ?? undefined}
              onValueChange={setVimsPlanet} style={{ display: 'flex', flexWrap: 'wrap', gap: 2, margin: '4px 0' }}>
              {perChartPlanetIds.map((id) => (
                <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
                  key={id}
                  value={id}
                  data-testid={`vimchart-opt-${id}`}
                  className={`xuanyu-deck-tab ${id === activeVimsPlanet ? 'is-active' : ''}`}
                  style={{ flex: '0 0 auto', padding: '4px 10px' }}
                >
                  {planetName(id)}
                </RadioGroupItem>
              ))}
            </RadioGroup>
            <RadioGroup<string> aria-label="逐分盘分组" value={activeVimsGroup ?? undefined}
              onValueChange={setVimsGroup} style={{ display: 'flex', flexWrap: 'wrap', gap: 2, margin: '4px 0' }}>
              {activeVimsGroups.map((group) => {
                const label = VIMSOPAKA_GROUPS.find(([key]) => key === group)?.[1] ?? group;
                return (
                  <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
                    key={group}
                    value={group}
                    data-testid={`vimchart-group-${group}`}
                    className={`xuanyu-deck-tab ${group === activeVimsGroup ? 'is-active' : ''}`}
                    style={{ flex: '0 0 auto', padding: '4px 10px' }}
                  >
                    {label}
                  </RadioGroupItem>
                );
              })}
            </RadioGroup>
            <div className="xuanyu-india-card-note" data-testid="vimchart-summary">
              {activeVimsPlanet && activeVimsGroup
                ? `${planetName(activeVimsPlanet)} · ${VIMSOPAKA_GROUPS.find(([key]) => key === activeVimsGroup)?.[1] ?? activeVimsGroup}：总分 ${text(activeVims?.total)} / ${text(activeVims?.max)}`
                : MISSING}
            </div>
            {!perChart || perChartKeys.length === 0 ? (
              <ResultFeedback className="xuanyu-india-card-note" status={<>
                当前盘面暂未生成该曜该组的逐分盘明细，请重新排盘。
              </>} />
            ) : (
              
                <SharedTable density="compact" containerProps={{"style":{ overflowX: 'auto' }}} className="xuanyu-india-shad-table">
                  <thead>
                    <tr>
                      <th>分盘</th>
                      <th>尊贵档位</th>
                      <th>权重分</th>
                    </tr>
                  </thead>
                  <tbody>
                    {perChartKeys.map((key) => {
                      const entry = asRecord(perChart[key]);
                      return (
                        <tr
                          key={key}
                          data-testid={`vimchart-row-${activeVimsPlanet}-${activeVimsGroup}-${key}`}
                        >
                          <td><strong>D{key}</strong></td>
                          <td data-testid={`vimchart-dignity-${activeVimsPlanet}-${activeVimsGroup}-${key}`}>
                            {dignityText(entry?.dignity)}
                          </td>
                          <td data-testid={`vimchart-contribution-${activeVimsPlanet}-${activeVimsGroup}-${key}`}>
                            {numberText(entry?.contribution)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </SharedTable>
              
            )}
          </>
        )}
      </div>

      <div className="xuanyu-india-card-note">
        Karaka 列取自 Jaimini 动曜法；Vimśopaka 四组权重与尊贵档位按古法逐盘实算，暂缺项保持留空。
      </div>
    </SharedCard>
  );
};

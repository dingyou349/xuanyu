import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Table as SharedTable } from "@/components/ui/table";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React, { useState } from 'react';
import { INDIA_PLANET_CN_NAMES } from './vedicConstants';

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
  jyotish?: any;
}

const MISSING = '未取数';

const hasValue = (value: any): boolean => value !== undefined && value !== null && value !== '';

const text = (value: any): string => (hasValue(value) ? String(value) : MISSING);

const join = (parts: Array<string | null | undefined>): string => {
  const kept = parts.filter((part): part is string => typeof part === 'string' && part.length > 0);
  return kept.length > 0 ? kept.join(' · ') : MISSING;
};

/** 原生 Rasi 九曜 + 上升（Rust JYOTISH_PLANETS 顺序 + Asc）。 */
const PLANET_ORDER = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'North Node', 'South Node', 'Asc'];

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

const planetName = (id: string): string => {
  const cn = INDIA_PLANET_CN_NAMES[id];
  return cn && cn !== id ? `${cn}（${id}）` : id;
};

/** 原生 perChart 值为数字（原生 round 后的权重分）时转为文本，null/缺省一律未取数。 */
const numberText = (value: any): string =>
  typeof value === 'number' && Number.isFinite(value) ? String(value) : MISSING;

const signDegree = (value: any): string => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return MISSING;
  const minutes = Math.floor((((value % 30) + 30) % 30) * 60);
  return `${Math.floor(minutes / 60)}°${String(minutes % 60).padStart(2, '0')}′`;
};

/** 原生 dignity 档位键：中文读数 + 原生键；未知键回退显示原生键本身。 */
const dignityText = (dignity: any): string => {
  if (!hasValue(dignity)) return MISSING;
  const key = String(dignity);
  return DIGNITY_CN[key] ? `${DIGNITY_CN[key]} ${key}` : key;
};

export const VedicPlanetDetailPanel: React.FC<VedicPlanetDetailPanelProps> = ({ jyotish }) => {
  // Vimśopaka 逐分盘钻取：默认取原生首个曜与首个分组，全部取自 shadbalaBphs 真值。
  const [vimsPlanet, setVimsPlanet] = useState<string | null>(null);
  const [vimsGroup, setVimsGroup] = useState<string | null>(null);
  const nakshatras =
    jyotish?.nakshatras && typeof jyotish.nakshatras === 'object' ? jyotish.nakshatras : null;
  const statesList = Array.isArray(jyotish?.strengths?.planetaryStates)
    ? jyotish.strengths.planetaryStates
    : [];
  const stateById: Record<string, any> = {};
  statesList.forEach((state: any) => {
    if (state && hasValue(state.id)) stateById[String(state.id)] = state;
  });
  const karakaById: Record<string, any> = {};
  (Array.isArray(jyotish?.jaimini?.charaKarakas) ? jyotish.jaimini.charaKarakas : []).forEach(
    (row: any) => {
      if (row && hasValue(row.planet)) karakaById[String(row.planet)] = row;
    },
  );
  const shadbala =
    jyotish?.shadbalaBphs && typeof jyotish.shadbalaBphs === 'object' ? jyotish.shadbalaBphs : null;
  const vimsopakaIds = shadbala ? SEVEN.filter((id) => shadbala[id]) : [];

  // 逐分盘明细：仅取原生已给 vimsopaka 对象的曜；分组按原生键存在性列出。
  const perChartPlanetIds = shadbala
    ? SEVEN.filter(
        (id) => shadbala[id]?.vimsopaka && typeof shadbala[id].vimsopaka === 'object',
      )
    : [];
  const activeVimsPlanet =
    perChartPlanetIds.find((id) => id === vimsPlanet) ?? perChartPlanetIds[0] ?? null;
  const activeVimsopaka = activeVimsPlanet ? shadbala?.[activeVimsPlanet]?.vimsopaka : null;
  const activeVimsGroups = activeVimsopaka
    ? VIMSOPAKA_GROUPS.filter(([group]) => activeVimsopaka[group]).map(([group]) => group)
    : [];
  const activeVimsGroup =
    activeVimsGroups.find((group) => group === vimsGroup) ?? activeVimsGroups[0] ?? null;
  const activeVims = activeVimsGroup ? activeVimsopaka?.[activeVimsGroup] : null;
  const perChart =
    activeVims?.perChart && typeof activeVims.perChart === 'object' ? activeVims.perChart : null;
  const perChartKeys = perChart ? Object.keys(perChart) : [];

  const ids = PLANET_ORDER.filter((id) => nakshatras?.[id] || stateById[id]);

  if (ids.length === 0 && vimsopakaIds.length === 0) {
    return (
      <SharedCard as="div" size="sm" className={`${INFO_CARD} horosa-info-card`} data-testid="vedic-planet-detail-panel">
        <SharedSectionHeader title={<>星曜明细 · 宿/pada/Karaka · Vimśopaka 20 分力</>} titleAs="h3" titleClassName="horosa-info-card-title" />
        <ResultFeedback className="horosa-india-card-note" status={<>
          本次排盘未返回原生星曜宿位与强度明细（jyotish.nakshatras / jyotish.strengths /
          jyotish.shadbalaBphs 均缺失），未取数。
        </>} />
      </SharedCard>
    );
  }

  return (
    <SharedCard as="div" size="sm" className={`${INFO_CARD} horosa-info-card`} data-testid="vedic-planet-detail-panel">
      <SharedSectionHeader title={<>行星表 · 经度 / 顺逆 / 宫 / 宿 / Karaka</>} titleAs="h3" titleClassName="horosa-info-card-title" />
      {ids.length === 0 ? (
        <ResultFeedback className="horosa-india-card-note" status={<>本次排盘未返回原生宿位与行星状态数据，未取数。</>} />
      ) : (
        <>
        
          <SharedTable density="dense" containerProps={{"className":"horosa-india-table-scroll"}} aria-label="行星表" className="horosa-india-shad-table horosa-india-planet-summary">
            <thead><tr><th scope="col">曜</th><th scope="col">星座 · 度</th><th scope="col">顺逆</th><th scope="col">宫</th><th scope="col">宿 · pada</th><th scope="col">Karaka</th></tr></thead>
            <tbody>{ids.map((id) => {
              const state = stateById[id];
              const nak = nakshatras?.[id] ?? state?.nakshatra;
              const nakName = nak?.name ?? nak?.label;
              return <tr key={id}>
                <th scope="row">{INDIA_PLANET_CN_NAMES[id] || id}</th>
                <td>{text(state?.signLabel ?? state?.sign)} {signDegree(state?.signlon)}</td>
                <td>{typeof state?.retrograde === 'boolean' ? state.retrograde ? 'R' : '顺' : MISSING}</td>
                <td>{text(state?.house)}</td>
                <td>{hasValue(nakName) ? `${nakName}${hasValue(nak?.pada) ? `-${nak.pada}` : ''}` : MISSING}</td>
                <td>{text(karakaById[id]?.karakaLabel)}</td>
              </tr>;
            })}</tbody>
          </SharedTable>
        
        <details className="horosa-india-planet-details">
          <summary>展开星曜完整资料</summary>
        
          <SharedTable density="compact" containerProps={{"style":{ overflowX: 'auto' }}} className="horosa-india-shad-table">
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
                const nak = nakshatras?.[id] ?? state?.nakshatra;
                const karaka = karakaById[id];
                const dignity = state?.dignity;
                const flags = join([
                  state?.retrograde ? '逆行' : null,
                  state?.combust ? '燃烧' : null,
                  state?.vargottama ? 'Vargottama' : null,
                  hasValue(state?.motion) ? `行度 ${state.motion}` : null,
                ]);
                return (
                  <tr key={id} data-testid={`planet-row-${id}`}>
                    <td><strong>{planetName(id)}</strong></td>
                    <td>{text(state?.signLabel ?? state?.sign)} {typeof state?.signlon === 'number' && Number.isFinite(state.signlon) ? `${state.signlon.toFixed(2)}°` : ''}
                      <small className="horosa-india-cell-detail">黄经 {typeof state?.lon === 'number' && Number.isFinite(state.lon) ? `${state.lon.toFixed(2)}°` : MISSING}</small></td>
                    <td>{state ? state.retrograde ? 'R' : '顺' : MISSING}<small className="horosa-india-cell-detail">{flags}</small></td>
                    <td>{hasValue(state?.house) ? `第 ${state.house} 宫` : MISSING}</td>
                    <td>{nak ? join([nak.name, nak.label]) : MISSING}<small className="horosa-india-cell-detail">{hasValue(nak?.pada) ? `第 ${nak.pada} pada` : MISSING} · 宿主 {text(nak?.lord)}</small></td>
                    <td>
                      {karaka
                        ? `${text(karaka.karakaLabel)}${hasValue(karaka.karaka) ? `（${karaka.karaka}）` : ''}`
                        : MISSING}
                      <small className="horosa-india-cell-detail">{hasValue(dignity) ? dignityText(dignity) : MISSING}</small>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </SharedTable>
        
        </details>
        </>
      )}

      <div className="horosa-info-card-title" style={{ marginTop: 10 }}>Vimśopaka 20 分力（Rust 六力块原生输出）</div>
      {vimsopakaIds.length === 0 ? (
        <ResultFeedback className="horosa-india-card-note" status={<>
          本次排盘未返回原生 Vimśopaka 分力数据（jyotish.shadbalaBphs 缺失），未取数。
        </>} />
      ) : (
        <table className="horosa-india-shad-table">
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
                  const entry = shadbala?.[id]?.vimsopaka?.[group];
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
        </table>
      )}

      <div data-testid="vimchart-section" style={{ marginTop: 10 }}>
        <div className="horosa-india-card-note">
          Vimśopaka 逐分盘明细（perChart：分盘除数 → 原生尊贵档位与权重分）
        </div>
        {perChartPlanetIds.length === 0 ? (
          <ResultFeedback className="horosa-india-card-note" status={<>
            本次排盘未返回原生 Vimśopaka 逐分盘明细（shadbalaBphs[planet].vimsopaka 缺失），未取数。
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
                  className={`horosa-deck-tab ${id === activeVimsPlanet ? 'is-active' : ''}`}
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
                    className={`horosa-deck-tab ${group === activeVimsGroup ? 'is-active' : ''}`}
                    style={{ flex: '0 0 auto', padding: '4px 10px' }}
                  >
                    {label}
                  </RadioGroupItem>
                );
              })}
            </RadioGroup>
            <div className="horosa-india-card-note" data-testid="vimchart-summary">
              {activeVimsPlanet && activeVimsGroup
                ? `${planetName(activeVimsPlanet)} · ${activeVimsGroup}：总分 ${text(activeVims?.total)} / ${text(activeVims?.max)}（原生 vimsopaka.total / max）`
                : MISSING}
            </div>
            {!perChart || perChartKeys.length === 0 ? (
              <ResultFeedback className="horosa-india-card-note" status={<>
                本次排盘未返回该曜该组的原生逐分盘明细（vimsopaka
                {activeVimsGroup ? `.${activeVimsGroup}` : ''}.perChart 缺失），未取数。
              </>} />
            ) : (
              
                <SharedTable density="compact" containerProps={{"style":{ overflowX: 'auto' }}} className="horosa-india-shad-table">
                  <thead>
                    <tr>
                      <th>分盘</th>
                      <th>尊贵档位 dignity</th>
                      <th>权重分 contribution</th>
                    </tr>
                  </thead>
                  <tbody>
                    {perChartKeys.map((key) => {
                      const entry = perChart[key] ?? {};
                      return (
                        <tr
                          key={key}
                          data-testid={`vimchart-row-${activeVimsPlanet}-${activeVimsGroup}-${key}`}
                        >
                          <td><strong>D{key}</strong></td>
                          <td data-testid={`vimchart-dignity-${activeVimsPlanet}-${activeVimsGroup}-${key}`}>
                            {dignityText(entry.dignity)}
                          </td>
                          <td data-testid={`vimchart-contribution-${activeVimsPlanet}-${activeVimsGroup}-${key}`}>
                            {numberText(entry.contribution)}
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

      <div className="horosa-india-card-note">
        Karaka 列为原生 Chara Karaka（Jaimini 分盘取值）；Vimśopaka 四组权重与尊贵档位均由 Rust 计算，未取数项不回退示例值。
      </div>
    </SharedCard>
  );
};

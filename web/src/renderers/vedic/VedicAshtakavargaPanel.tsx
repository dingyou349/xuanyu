import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Table as SharedTable } from "@/components/ui/table";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React, { useState } from 'react';
import { INDIA_PLANET_CN_NAMES } from './vedicConstants';

/**
 * 八分 Ashtakavarga 面板 —— 只渲染原生 Rust jyotish.ashtakavarga 真值
 * （india_basics.rs::ashtakavarga 539-628）：
 *   - bhinna   = BAV 七曜各自 12 座原始分；
 *   - sodhana  = Trikona/Ekadhipatya 归约后逐座数组（原生 reduced）；
 *   - kakshya / kakshyaLords = 逐曜 12 座 × 8 分曜（Saturn..Lagna）0/1 格；
 *   - sarvaBySign / sarva = SAV 十二座总分（原有展示保留于此）；
 *   - sodhyaPinda = 归约后座果/曜果/合计。
 *
 * 严禁造假：缺失字段一律「未取数」，不生成任何前端近似分数。
 */

export interface VedicAshtakavargaPanelProps {
  jyotish?: any;
}

const MISSING = '未取数';

const hasValue = (value: any): boolean => value !== undefined && value !== null && value !== '';

const text = (value: any): string => (hasValue(value) ? String(value) : MISSING);

const SEVEN = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn'];
const PLANET_SHORT: Record<string, string> = { Sun: '日', Moon: '月', Mars: '火', Mercury: '水', Jupiter: '木', Venus: '金', Saturn: '土' };
const SIGN_SHORT: Record<string, string> = { Aries: '白', Taurus: '金', Gemini: '双', Cancer: '巨', Leo: '狮', Virgo: '处', Libra: '秤', Scorpio: '蝎', Sagittarius: '射', Capricorn: '摩', Aquarius: '瓶', Pisces: '鱼' };

const planetName = (id: string): string => {
  const cn = INDIA_PLANET_CN_NAMES[id];
  return cn && cn !== id ? `${cn}` : id;
};

/** KAKSHYA 第八位分曜「Lagna」为命宫（Rust KAKSHYA 常量），其余为七曜。 */
const kakshyaLordName = (id: string): string => {
  if (id === 'Lagna') return '命宫 Lagna';
  return planetName(id);
};

export const VedicAshtakavargaPanel: React.FC<VedicAshtakavargaPanelProps> = ({ jyotish }) => {
  // Kakshya 逐曜切换：默认取原生 kakshya 的第一个曜（Kakshya 选择不产生任何前端推算）。
  const [kakshyaPlanet, setKakshyaPlanet] = useState<string | null>(null);
  const av = jyotish?.ashtakavarga && typeof jyotish.ashtakavarga === 'object' ? jyotish.ashtakavarga : null;

  if (!av || av.available === false) {
    return (
      <SharedCard as="div" size="sm" className={`${INFO_CARD} horosa-info-card`} data-testid="vedic-ashtakavarga-panel">
        <SharedSectionHeader title={<>Ashtakavarga 八分 · BAV 12 座 × 7 曜 / SAV 十二座</>} titleAs="h3" titleClassName="horosa-info-card-title" />
        <ResultFeedback className="horosa-india-card-note" status={<>
          {av && av.available === false
            ? `本次排盘未返回原生 Ashtakavarga 八分数据（available:false${hasValue(av.reason) ? `，reason: ${av.reason}` : ''}），未取数。`
            : '本次排盘未返回原生 Ashtakavarga 八分数据（jyotish.ashtakavarga 缺失），未取数。'}
        </>} />
      </SharedCard>
    );
  }

  const bhinna = av.bhinna && typeof av.bhinna === 'object' ? av.bhinna : null;
  const sarvaBySign = Array.isArray(av.sarvaBySign) ? av.sarvaBySign : null;
  const pinda = av.sodhyaPinda && typeof av.sodhyaPinda === 'object' ? av.sodhyaPinda : null;

  // 星座行顺序取原生并集：sarva（十二座对象，Rust SIGNS 顺序）→ sarvaBySign（带中文标签）
  // → bhinna 首曜的座名键。任何来源缺失都不会虚增行。
  const signRows: Array<{ sign: string; label?: string }> = [];
  const seenSigns = new Set<string>();
  const addSign = (sign: any, label?: any) => {
    if (!hasValue(sign)) return;
    const key = String(sign);
    if (seenSigns.has(key)) {
      // 同一座名已在行内：补全来自 sarvaBySign 的中文标签，不新增行。
      if (hasValue(label)) {
        const existing = signRows.find((row) => row.sign === key);
        if (existing && !existing.label) existing.label = String(label);
      }
      return;
    }
    seenSigns.add(key);
    signRows.push({ sign: key, label: hasValue(label) ? String(label) : undefined });
  };
  if (av.sarva && typeof av.sarva === 'object') {
    Object.keys(av.sarva).forEach((sign) => addSign(sign));
  }
  if (sarvaBySign) {
    sarvaBySign.forEach((row: any) => addSign(row?.sign, row?.label));
  }
  if (bhinna) {
    const firstPlanet = SEVEN.find((id) => bhinna[id]) ?? Object.keys(bhinna)[0];
    if (firstPlanet) Object.keys(bhinna[firstPlanet] ?? {}).forEach((sign) => addSign(sign));
  }

  const savTotal = sarvaBySign?.length === 12 &&
    new Set(sarvaBySign.map((row: any) => row?.sign)).size === 12 &&
    sarvaBySign.every((row: any) => typeof row?.bindu === 'number' && Number.isFinite(row.bindu))
    ? sarvaBySign.reduce((sum: number, row: any) => sum + row.bindu, 0)
    : null;

  const sodhana = av.sodhana && typeof av.sodhana === 'object' ? av.sodhana : null;
  const sodhanaPlanets = sodhana
    ? [...SEVEN.filter((id) => sodhana[id]), ...Object.keys(sodhana).filter((id) => !SEVEN.includes(id))]
    : [];
  const sodhanaCols = sodhanaPlanets.reduce((max, id) => {
    const values = Array.isArray(sodhana?.[id]) ? sodhana[id] : [];
    return Math.max(max, values.length);
  }, 0);

  // Kakshya：kakshya（逐曜 12 座 × 8 分曜 0/1）+ kakshyaLords（分曜名，Rust KAKSHYA 顺序）。
  // 两者缺一都无法给出可用格（缺分曜名则列无意义），按未取数处理。
  const kakshya = av.kakshya && typeof av.kakshya === 'object' ? av.kakshya : null;
  const kakshyaLords = Array.isArray(av.kakshyaLords) && av.kakshyaLords.length > 0
    ? av.kakshyaLords
    : null;
  const kakshyaPlanetIds = kakshya
    ? [...SEVEN.filter((id) => kakshya[id]), ...Object.keys(kakshya).filter((id) => !SEVEN.includes(id))]
    : [];
  const activeKakshyaPlanet =
    kakshyaPlanetIds.find((id) => id === kakshyaPlanet) ?? kakshyaPlanetIds[0] ?? null;
  const kakshyaGrid = activeKakshyaPlanet ? kakshya?.[activeKakshyaPlanet] : null;
  const kakshyaRows = Array.isArray(kakshyaGrid) ? kakshyaGrid : [];
  const kakshyaHasData = Boolean(kakshya && kakshyaLords && activeKakshyaPlanet && kakshyaRows.length > 0);

  const signNameAt = (index: number): string =>
    signRows[index]?.label ? `${signRows[index].label} ${signRows[index].sign}` : signRows[index]?.sign ?? `#${index + 1}`;

  return (
    <div className="horosa-india-stack" data-testid="vedic-ashtakavarga-panel">

      <SharedCard as="div" size="sm" className={`${INFO_CARD} horosa-info-card`} data-testid="sav-section">
        <SharedSectionHeader title={<>Sarvashtakavarga · 十二星座总分</>} titleAs="h3" titleClassName="horosa-info-card-title" />
        {!sarvaBySign ? (
          <ResultFeedback className="horosa-india-card-note" status={<>
            本次排盘未返回原生 SAV 逐座总分（ashtakavarga.sarvaBySign 缺失），未取数。
          </>} />
        ) : (
          <>
            <div className="horosa-india-sav-grid">
              {sarvaBySign.map((s: any, i: number) => (
                <div
                  key={s.sign || i}
                  className={`horosa-india-sav-cell ${typeof s.bindu === 'number' && Number.isFinite(s.bindu) ? s.bindu >= 28 ? 'is-good' : 'is-weak' : ''}`}
                  data-testid={`sav-${s.sign}`}
                >
                  <span className="sav-house">{s.sign}</span>
                  <strong className="sav-score">{text(s.bindu)}</strong>
                  <span className="sav-sign">{s.label}</span>
                </div>
              ))}
            </div>
            <div className="horosa-india-card-note">{savTotal !== null ? `十二座合计：${savTotal}` : '总分未取数（十二座分数不完整）'}</div>
          </>
        )}
      </SharedCard>

      <SharedCard as="div" size="sm" className={`${INFO_CARD} horosa-info-card`} data-testid="bav-section">
        <SharedSectionHeader title={<>Bhinna Ashtakavarga · 逐曜逐座原始分</>} titleAs="h3" titleClassName="horosa-info-card-title" />
        {!bhinna || signRows.length === 0 ? (
          <ResultFeedback className="horosa-india-card-note" status={<>
            本次排盘未返回原生 BAV 逐曜分数（ashtakavarga.bhinna 缺失），未取数。
          </>} />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="horosa-india-shad-table horosa-india-bav-grid">
              <thead>
                <tr>
                  <th>星曜</th>
                  {signRows.map((row) => (
                    <th key={row.sign} title={row.label || row.sign} aria-label={row.label || row.sign}>{SIGN_SHORT[row.sign] || row.label || row.sign}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SEVEN.map((id) => (
                  <tr key={id}>
                    <th scope="row" title={planetName(id)} aria-label={planetName(id)}>{PLANET_SHORT[id] || planetName(id)}</th>
                    {signRows.map((row) => {
                      const value = bhinna[id]?.[row.sign];
                      const ok = typeof value === 'number' && Number.isFinite(value);
                      return (
                        <td key={row.sign} data-testid={`bav-${id}-${row.sign}`}>
                          {ok ? value : MISSING}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SharedCard>

      <SharedCard as="div" size="sm" className={`${INFO_CARD} horosa-info-card`} data-testid="sodhana-section">
        <SharedSectionHeader title={<>
          Sodhana 归约（Trikona / Ekadhipatya 归约后逐座值，Rust 原生 reduced）
        </>} titleAs="h3" titleClassName="horosa-info-card-title" />
        {!sodhana || sodhanaPlanets.length === 0 || sodhanaCols === 0 ? (
          <ResultFeedback className="horosa-india-card-note" status={<>
            本次排盘未返回原生 Sodhana 归约逐座值（ashtakavarga.sodhana 缺失），未取数。
          </>} />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="horosa-india-shad-table">
              <thead>
                <tr>
                  <th>星曜</th>
                  {Array.from({ length: sodhanaCols }, (_, i) => (
                    <th key={i} data-testid={`sodhana-head-${i}`}>{signNameAt(i)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sodhanaPlanets.map((id) => {
                  const values = Array.isArray(sodhana?.[id]) ? sodhana[id] : [];
                  return (
                    <tr key={id}>
                      <td><strong>{planetName(id)}</strong></td>
                      {Array.from({ length: sodhanaCols }, (_, i) => {
                        const value = values[i];
                        const ok = typeof value === 'number' && Number.isFinite(value);
                        return (
                          <td key={i} data-testid={`sodhana-cell-${id}-${i}`}>
                            {ok ? String(value) : MISSING}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SharedCard>

      <SharedCard as="div" size="sm" className={`${INFO_CARD} horosa-info-card`} data-testid="pinda-section">
        <SharedSectionHeader title={<>Sodhya Pinda · 座果 / 曜果 / 合计</>} titleAs="h3" titleClassName="horosa-info-card-title" />
        {!pinda ? (
          <ResultFeedback className="horosa-india-card-note" status={<>
            本次排盘未返回原生 Sodhya Pinda（ashtakavarga.sodhyaPinda 缺失），未取数。
          </>} />
        ) : (
          <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table">
            <thead>
              <tr>
                <th>星曜</th>
                <th>座果 Rasi Pinda</th>
                <th>曜果 Graha Pinda</th>
                <th>合计</th>
              </tr>
            </thead>
            <tbody>
              {SEVEN.map((id) => {
                const row = pinda[id];
                const cell = (value: any) =>
                  typeof value === 'number' && Number.isFinite(value) ? String(value) : MISSING;
                return (
                  <tr key={id} data-testid={`pinda-${id}`}>
                    <td><strong>{planetName(id)}</strong></td>
                    <td>{cell(row?.rasiPinda)}</td>
                    <td>{cell(row?.grahaPinda)}</td>
                    <td>{cell(row?.total)}</td>
                  </tr>
                );
              })}
            </tbody>
          </SharedTable>
        )}
      </SharedCard>

      <SharedCard as="div" size="sm" className={`${INFO_CARD} horosa-info-card`} data-testid="kakshya-section">
        <SharedSectionHeader title={<>
          Kakshya 分曜格（12 座 × 8 分曜 Saturn→Lagna，逐格 0/1，Rust 原生）
        </>} titleAs="h3" titleClassName="horosa-info-card-title" />
        {!kakshyaHasData ? (
          <ResultFeedback className="horosa-india-card-note" status={<>
            本次排盘未返回原生 Kakshya 分曜格（ashtakavarga.kakshya / kakshyaLords
            缺失或为空），未取数。
          </>} />
        ) : (
          <>
            <RadioGroup<string> aria-label="Kakshya 分曜" value={activeKakshyaPlanet ?? undefined}
              onValueChange={setKakshyaPlanet} style={{ display: 'flex', flexWrap: 'wrap', gap: 2, margin: '4px 0' }}>
              {kakshyaPlanetIds.map((id) => (
                <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
                  key={id}
                  value={id}
                  data-testid={`kakshya-opt-${id}`}
                  className={`horosa-deck-tab ${id === activeKakshyaPlanet ? 'is-active' : ''}`}
                  style={{ flex: '0 0 auto', padding: '4px 10px' }}
                >
                  {planetName(id)}
                </RadioGroupItem>
              ))}
            </RadioGroup>
            <div style={{ overflowX: 'auto' }}>
              <table className="horosa-india-shad-table">
                <thead>
                  <tr>
                    <th>星座</th>
                    {(kakshyaLords ?? []).map((lord: any, lordIndex: number) => (
                      <th key={`${lord}-${lordIndex}`} data-testid={`kakshya-lord-head-${lordIndex}`}>
                        {kakshyaLordName(String(lord))}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {kakshyaRows.map((gridRow: any, signIndex: number) => (
                    <tr key={signIndex} data-testid={`kakshya-sign-row-${signIndex}`}>
                      <td><strong>{signNameAt(signIndex)}</strong></td>
                      {(kakshyaLords ?? []).map((_lord: any, lordIndex: number) => {
                        const value = Array.isArray(gridRow) ? gridRow[lordIndex] : undefined;
                        const ok = typeof value === 'number' && Number.isFinite(value);
                        return (
                          <td
                            key={lordIndex}
                            data-testid={`kakshya-cell-${activeKakshyaPlanet}-${signIndex}-${lordIndex}`}
                          >
                            {ok ? String(value) : MISSING}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="horosa-india-card-note">
              1 = 该分曜在此座贡献一分（原生按 Parāśara 恩分表逐座判定），切换分曜不改变任何取值。
            </div>
          </>
        )}
      </SharedCard>

      <div className="horosa-india-card-note">
        所有分数均为原生内核按 Parāśara 恩分表逐曜累加并归约后的真值；未取数项不回退示例分数。
      </div>
    </div>
  );
};

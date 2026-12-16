import { ResultFeedback } from "@/components/ui/feedback";
import { Table as SharedTable } from "@/components/ui/table";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React, { useState } from 'react';
import { hasIndiaValue, INDIA_MISSING_TEXT, indiaText } from './vedicChartDisplay';
import { INDIA_PLANET_CN_NAMES } from './vedicConstants';
import { asRecord, asRecordArray, asString } from './vedicTypes';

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
  jyotish?: unknown;
}

const MISSING = INDIA_MISSING_TEXT;
const hasValue = hasIndiaValue;
const text = indiaText;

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
  const av = asRecord(asRecord(jyotish)?.ashtakavarga);

  if (!av || av.available === false) {
    return (
      <SharedCard as="div" size="sm" className={`${INFO_CARD} xuanyu-info-card`} data-testid="vedic-ashtakavarga-panel">
        <SharedSectionHeader title={<>Ashtakavarga 八分 · BAV 12 座 × 7 曜 / SAV 十二座</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
        <ResultFeedback className="xuanyu-india-card-note" status={<>
          {av && av.available === false
            ? `当前盘面暂未生成八分力（Ashtakavarga）数据${hasValue(av.reason) ? `（${av.reason}）` : ''}。`
            : '当前盘面暂未生成八分力（Ashtakavarga）数据，请重新排盘。'}
        </>} />
      </SharedCard>
    );
  }

  const bhinna = asRecord(av.bhinna);
  const sarvaObj = asRecord(av.sarva);
  const sarvaBySign = Array.isArray(av.sarvaBySign) ? asRecordArray(av.sarvaBySign) : null;
  const pinda = asRecord(av.sodhyaPinda);

  // 星座行顺序取原生并集：sarva（十二座对象，Rust SIGNS 顺序）→ sarvaBySign（带中文标签）
  // → bhinna 首曜的座名键。任何来源缺失都不会虚增行。
  const signRows: Array<{ sign: string; label?: string }> = [];
  const seenSigns = new Set<string>();
  const addSign = (sign: unknown, label?: unknown) => {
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
  if (sarvaObj) {
    Object.keys(sarvaObj).forEach((sign) => addSign(sign));
  }
  if (sarvaBySign) {
    sarvaBySign.forEach((row) => addSign(row.sign, row.label));
  }
  if (bhinna) {
    const firstPlanet = SEVEN.find((id) => Boolean(bhinna[id])) ?? Object.keys(bhinna)[0];
    const firstPlanetMap = firstPlanet ? asRecord(bhinna[firstPlanet]) : null;
    if (firstPlanetMap) Object.keys(firstPlanetMap).forEach((sign) => addSign(sign));
  }

  const savTotal = sarvaBySign?.length === 12 &&
    new Set(sarvaBySign.map((row) => row.sign)).size === 12 &&
    sarvaBySign.every((row) => typeof row.bindu === 'number' && Number.isFinite(row.bindu))
    ? sarvaBySign.reduce((sum, row) => sum + Number(row.bindu), 0)
    : null;

  const sodhana = asRecord(av.sodhana);
  const sodhanaPlanets = sodhana
    ? [...SEVEN.filter((id) => Boolean(sodhana[id])), ...Object.keys(sodhana).filter((id) => !SEVEN.includes(id))]
    : [];
  const sodhanaCols = sodhanaPlanets.reduce((max, id) => {
    const values = Array.isArray(sodhana?.[id]) ? sodhana[id] : [];
    return Math.max(max, values.length);
  }, 0);

  // Kakshya：kakshya（逐曜 12 座 × 8 分曜 0/1）+ kakshyaLords（分曜名，Rust KAKSHYA 顺序）。
  // 两者缺一都无法给出可用格（缺分曜名则列无意义），按未取数处理。
  const kakshya = asRecord(av.kakshya);
  const kakshyaLords = Array.isArray(av.kakshyaLords) && av.kakshyaLords.length > 0
    ? av.kakshyaLords
    : null;
  const kakshyaPlanetIds = kakshya
    ? [...SEVEN.filter((id) => Boolean(kakshya[id])), ...Object.keys(kakshya).filter((id) => !SEVEN.includes(id))]
    : [];
  const activeKakshyaPlanet =
    kakshyaPlanetIds.find((id) => id === kakshyaPlanet) ?? kakshyaPlanetIds[0] ?? null;
  const kakshyaGrid = activeKakshyaPlanet ? kakshya?.[activeKakshyaPlanet] : null;
  const kakshyaRows = Array.isArray(kakshyaGrid) ? kakshyaGrid : [];
  const kakshyaHasData = Boolean(kakshya && kakshyaLords && activeKakshyaPlanet && kakshyaRows.length > 0);

  const signNameAt = (index: number): string =>
    signRows[index]?.label ? `${signRows[index].label} ${signRows[index].sign}` : signRows[index]?.sign ?? `#${index + 1}`;

  return (
    <div className="xuanyu-india-stack" data-testid="vedic-ashtakavarga-panel">

      <SharedCard as="div" size="sm" className={`${INFO_CARD} xuanyu-info-card`} data-testid="sav-section">
        <SharedSectionHeader title={<>Sarvashtakavarga · 十二星座总分</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
        {!sarvaBySign ? (
          <ResultFeedback className="xuanyu-india-card-note" status={<>
            当前盘面暂未生成 SAV 十二座总分，请重新排盘。
          </>} />
        ) : (
          <>
            <div className="xuanyu-india-sav-grid">
              {sarvaBySign.map((s, i) => {
                const signKey = asString(s.sign) ?? '';
                return (
                  <div
                    key={signKey || i}
                    className={`xuanyu-india-sav-cell ${typeof s.bindu === 'number' && Number.isFinite(s.bindu) ? s.bindu >= 28 ? 'is-good' : 'is-weak' : ''}`}
                    data-testid={`sav-${signKey}`}
                  >
                    <span className="sav-house">{signKey}</span>
                    <strong className="sav-score">{text(s.bindu)}</strong>
                    <span className="sav-sign">{asString(s.label)}</span>
                  </div>
                );
              })}
            </div>
            <div className="xuanyu-india-card-note">{savTotal !== null ? `十二座合计：${savTotal}` : '总分暂无数据（十二座分数不完整）'}</div>
          </>
        )}
      </SharedCard>

      <SharedCard as="div" size="sm" className={`${INFO_CARD} xuanyu-info-card`} data-testid="bav-section">
        <SharedSectionHeader title={<>Bhinna Ashtakavarga · 逐曜逐座原始分</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
        {!bhinna || signRows.length === 0 ? (
          <ResultFeedback className="xuanyu-india-card-note" status={<>
            当前盘面暂未生成 BAV 逐曜分数，请重新排盘。
          </>} />
        ) : (
          <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "逐曜逐座原始分表，可横向滚动" }} className="xuanyu-india-shad-table xuanyu-india-bav-grid">
              <thead>
                <tr>
                  <th>星曜</th>
                  {signRows.map((row) => (
                    <th key={row.sign} title={row.label || row.sign} aria-label={row.label || row.sign}>{SIGN_SHORT[row.sign] || row.label || row.sign}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SEVEN.map((id) => {
                  const planetRow = asRecord(bhinna[id]);
                  return (
                    <tr key={id}>
                      <th scope="row" title={planetName(id)} aria-label={planetName(id)}>{PLANET_SHORT[id] || planetName(id)}</th>
                      {signRows.map((row) => {
                        const value = planetRow?.[row.sign];
                        const ok = typeof value === 'number' && Number.isFinite(value);
                        return (
                          <td key={row.sign} data-testid={`bav-${id}-${row.sign}`}>
                            {ok ? value : MISSING}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
          </SharedTable>
        )}
      </SharedCard>

      <SharedCard as="div" size="sm" className={`${INFO_CARD} xuanyu-info-card`} data-testid="sodhana-section">
        <SharedSectionHeader title={<>
          Sodhana 归约（Trikona / Ekadhipatya 归约后逐座值）
        </>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
        {!sodhana || sodhanaPlanets.length === 0 || sodhanaCols === 0 ? (
          <ResultFeedback className="xuanyu-india-card-note" status={<>
            当前盘面暂未生成 Sodhana 归约逐座值，请重新排盘。
          </>} />
        ) : (
          <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "归约逐座值表，可横向滚动" }} className="xuanyu-india-shad-table">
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
                  const rawValues = sodhana[id];
                  const values: unknown[] = Array.isArray(rawValues) ? rawValues : [];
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
          </SharedTable>
        )}
      </SharedCard>

      <SharedCard as="div" size="sm" className={`${INFO_CARD} xuanyu-info-card`} data-testid="pinda-section">
        <SharedSectionHeader title={<>Sodhya Pinda · 座果 / 曜果 / 合计</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
        {!pinda ? (
          <ResultFeedback className="xuanyu-india-card-note" status={<>
            当前盘面暂未生成 Sodhya Pinda 数据，请重新排盘。
          </>} />
        ) : (
          <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="xuanyu-india-shad-table">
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
                const row = asRecord(pinda[id]);
                const cell = (value: unknown) =>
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

      <SharedCard as="div" size="sm" className={`${INFO_CARD} xuanyu-info-card`} data-testid="kakshya-section">
        <SharedSectionHeader title={<>
          Kakshya 分曜格（12 座 × 8 分曜 Saturn→Lagna，逐格 0/1）
        </>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
        {!kakshyaHasData ? (
          <ResultFeedback className="xuanyu-india-card-note" status={<>
            当前盘面暂未生成 Kakshya 分曜格数据，请重新排盘。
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
                  className={`xuanyu-deck-tab ${id === activeKakshyaPlanet ? 'is-active' : ''}`}
                  style={{ flex: '0 0 auto', padding: '4px 10px' }}
                >
                  {planetName(id)}
                </RadioGroupItem>
              ))}
            </RadioGroup>
            <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "分曜格表，可横向滚动" }} className="xuanyu-india-shad-table">
                <thead>
                  <tr>
                    <th>星座</th>
                    {(kakshyaLords ?? []).map((lord, lordIndex) => (
                      <th key={`${String(lord)}-${lordIndex}`} data-testid={`kakshya-lord-head-${lordIndex}`}>
                        {kakshyaLordName(String(lord))}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {kakshyaRows.map((gridRow, signIndex) => (
                    <tr key={signIndex} data-testid={`kakshya-sign-row-${signIndex}`}>
                      <td><strong>{signNameAt(signIndex)}</strong></td>
                      {(kakshyaLords ?? []).map((_lord, lordIndex) => {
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
            </SharedTable>
            <div className="xuanyu-india-card-note">
              1 = 该分曜在此座贡献一分（按 Parāśara 恩分表逐座判定），切换分曜不改变任何取值。
            </div>
          </>
        )}
      </SharedCard>

      <div className="xuanyu-india-card-note">
        所有分数均按 Parāśara 恩分表逐曜累加并归约计算，暂缺项不显示估算值。
      </div>
    </div>
  );
};

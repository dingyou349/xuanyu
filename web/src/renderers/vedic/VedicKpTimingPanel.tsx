import { ResultFeedback } from "@/components/ui/feedback";
import { Table as SharedTable } from "@/components/ui/table";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import React from 'react';
import { hasIndiaValue, INDIA_MISSING_TEXT, indiaText } from './vedicChartDisplay';
import {
  DASHA_BY_KEY,
  formatVedicPlanetName,
  INDIA_PLANET_ORDER,
} from './vedicConstants';
import { asRecord, asRecordArray, asString } from './vedicTypes';

/**
 * KP 择时 / 副星面板 —— 只渲染原生 Rust 真值：
 *   - KP 子主星层级：india_kp_muhurta.rs::kp_levels（Nak → Sub → Prati → Sook → Praana → Deha）；
 *   - 当令星 RP：india_kp_muhurta.rs::ruling_planets（kp.rulingPlanets）；
 *   - 宫位指示星：india_kp_muhurta.rs::significators（kp.significators 的 A/B/C/D 与 ranked）；
 *   - 宫头 KP 子主星：india_kp_muhurta.rs::cuspal_sublords（kp.cuspalSubLords）；
 *   - 日出/日落/Rahu Kalam/Yamaganda/Gulika：india_kp_muhurta.rs::compute_muhurta（jyotish.muhurta）。
 *
 * 严禁造假：缺失字段一律「未取数」，不以任何固定时刻/固定主星替代。
 */

export interface VedicKpTimingPanelProps {
  jyotish?: unknown;
}

const MISSING = INDIA_MISSING_TEXT;
const hasValue = hasIndiaValue;
const text = indiaText;

/** 原生 KP 层级名（Rust LEVELS），按实际提供顺序展示。 */
const LEVEL_NAMES = ['Nak', 'Sub', 'Prati', 'Sook', 'Praana', 'Deha'];

const PLANET_ORDER: readonly string[] = INDIA_PLANET_ORDER;

/** KP 主星键（Ketu..Mercury）→ 中文读数；缺省回退原生键本身。 */
const lordText = (value: unknown): string => {
  if (!hasValue(value)) return MISSING;
  const key = String(value);
  const label = DASHA_BY_KEY[key]?.label;
  return label && label !== key ? `${label} ${key}` : key;
};

const planetText = formatVedicPlanetName;

const RP_ROWS: Array<[string, string]> = [
  ['lagnaSignLord', '上升座主'],
  ['lagnaNakLord', '上升宿主'],
  ['moonSignLord', '月亮座主'],
  ['moonNakLord', '月亮宿主'],
  ['weekdayLord', '值日主'],
];

const intervalText = (interval: unknown): string => {
  const rec = asRecord(interval);
  if (!rec) return MISSING;
  const start = text(rec.start);
  const end = text(rec.end);
  return start === MISSING && end === MISSING ? MISSING : `${start} ~ ${end}`;
};

/** KP 宫位指示星级序键（Rust significators 输出顺序固定 A→B→C→D，ranked 为去重合并序）。 */
const SIG_TIERS: Array<[string, string]> = [
  ['A', 'A 级（宿主所属宫 + 其自宫）'],
  ['B', 'B 级（本星所居宫）'],
  ['C', 'C 级（本星自宫）'],
  ['D', 'D 级（以本星为宿主之星的宫位）'],
  ['ranked', '合并优先序 ranked'],
];

/** 原生宫位序列：数组即真值（空数组＝该级无宫位，非缺失；空元素按未取数逐项标注）。 */
const houseListText = (values: unknown): string => {
  if (!Array.isArray(values)) return MISSING;
  if (values.length === 0) return '（无）';
  return values.map((house) => (hasValue(house) ? String(house) : MISSING)).join('、');
};

export const VedicKpTimingPanel: React.FC<VedicKpTimingPanelProps> = ({ jyotish }) => {
  const root = asRecord(jyotish);
  const kp = asRecord(root?.kp);
  const muhurta = asRecord(root?.muhurta);

  const levels = asRecord(kp?.kpLevels);
  const levelIds = levels ? PLANET_ORDER.filter((id) => Boolean(asRecord(levels[id]))) : [];
  const levelNames = LEVEL_NAMES.filter((name) => levelIds.some((id) => hasValue(asRecord(levels?.[id])?.[name])));
  const sublords = asRecord(kp?.sublords);
  const sublordIds = sublords ? PLANET_ORDER.filter((id) => Boolean(asRecord(sublords[id]))) : [];

  const ruling = asRecord(kp?.rulingPlanets);
  const cuspsRaw = asRecordArray(kp?.cuspalSubLords);
  const cusps = cuspsRaw.length > 0 ? cuspsRaw : null;
  const significators = asRecord(kp?.significators);
  const significatorIds = significators
    ? [
        ...PLANET_ORDER.filter((id) => Boolean(asRecord(significators[id]))),
        ...Object.keys(significators).filter((id) => !PLANET_ORDER.includes(id)),
      ]
    : [];
  const nodeProxy = asRecord(kp?.nodeProxy);

  return (
    <SharedCard as="div" size="sm" className={`${INFO_CARD} xuanyu-info-card`} data-testid="vedic-kp-timing-panel">
      <SharedSectionHeader title={<>KP (Krishnamurti) · 子主星层级 / 当令星 / 择时窗口</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
      {kp?.basis === 'd1' ? <div className="xuanyu-india-card-note" data-testid="kp-basis">
        取本命 D1 真经度 · {kp.cuspMode === 'placidus_sidereal' ? '恒星 Placidus 宫头' : '由上升起等宫'}。
        值日主按出生吠陀日（日出为日界）。
      </div> : kp?.cuspMode === 'display_chart' ? <div className="xuanyu-india-card-note" data-testid="kp-basis">
        跟当前分盘 · 所绘分盘宫头。值日主按出生吠陀日（日出为日界）。
      </div> : null}

      <div className="xuanyu-india-reference-section">
        <div className="xuanyu-info-card-title">KP Sublord · 宿主 / 次主</div>
        {sublordIds.length ? <div className="xuanyu-india-data-list">{sublordIds.map((id) => {
          const row = asRecord(sublords?.[id]);
          const starLord = asRecord(row?.starLord);
          const subLord = asRecord(row?.subLord);
          const nak = asRecord(row?.nakshatra);
          return <div className="xuanyu-india-reference-row" key={id} data-testid={`kp-sublord-${id}`}>
            <strong>{planetText(id)}</strong>
            <span className="xuanyu-india-reference-value"><strong>{lordText(starLord?.key ?? starLord?.id)} / {lordText(subLord?.key ?? subLord?.id)}</strong>
              <small>{asString(nak?.name) ?? MISSING}{hasValue(nak?.pada) ? ` P${nak?.pada}` : ''}</small></span>
          </div>;
        })}</div> : <ResultFeedback className="xuanyu-india-card-note" status={<>当前盘面暂未生成 KP 宿主与次主数据。</>} />}
      </div>

      <div data-testid="kp-levels-section">
        <div className="xuanyu-india-card-note">九曜 + 上升的 KP 逐级子主（Nak/Sub/Prati/Sook/Praana/Deha）</div>
        {levelIds.length === 0 || levelNames.length === 0 ? (
          <ResultFeedback className="xuanyu-india-card-note" status={<>
            当前盘面暂未生成 KP 子主星层级数据，请重新排盘。
          </>} />
        ) : (
          <div className="xuanyu-india-data-list">
            {levelIds.map((id) => {
              const row = asRecord(levels?.[id]);
              return <div className="xuanyu-india-reference-row" key={id} data-testid={`kp-level-${id}`}>
                <strong>{planetText(id)}</strong>
                <span className="xuanyu-india-reference-value">
                  {levelNames.map((name) => <small key={name}><span>{name}</span> {lordText(row?.[name])}</small>)}
                </span>
              </div>;
            })}
          </div>
        )}
      </div>

      <div data-testid="rp-section" style={{ marginTop: 10 }}>
        <div className="xuanyu-india-card-note">当令星 Ruling Planets（上升/月亮座主·宿主与值日主）</div>
        {!ruling ? (
          <ResultFeedback className="xuanyu-india-card-note" status={<>
            当前盘面暂未生成当令星数据，请重新排盘。
          </>} />
        ) : (
          <>
            <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="xuanyu-india-shad-table">
              <tbody>
                {RP_ROWS.map(([key, label]) => (
                  <tr key={key} data-testid={`rp-${key}`}>
                    <td>{label}</td>
                    <td><strong className="xuanyu-india-emph">{lordText(ruling[key])}</strong></td>
                  </tr>
                ))}
              </tbody>
            </SharedTable>
            <div className="xuanyu-india-card-note" data-testid="rp-set">
              RP 集合：
              {Array.isArray(ruling.set) && ruling.set.length > 0
                ? ruling.set.map((lord) => lordText(lord)).join(' / ')
                : MISSING}
            </div>
          </>
        )}
      </div>

      <div data-testid="kp-windows-section" style={{ marginTop: 10 }}>
        <div className="xuanyu-india-card-note">日出 / 日落 与 Rahu Kalam · Yamaganda · Gulika 择时窗口</div>
        {!muhurta ? (
          <ResultFeedback className="xuanyu-india-card-note" status={<>
            当前盘面暂未生成择时窗口数据，请重新排盘。
          </>} />
        ) : (
          <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="xuanyu-india-shad-table">
            <tbody>
              <tr data-testid="kp-window-sunrise">
                <td>日出 Sunrise</td>
                <td>{text(muhurta.sunrise)}</td>
              </tr>
              <tr data-testid="kp-window-sunset">
                <td>日落 Sunset</td>
                <td>{text(muhurta.sunset)}</td>
              </tr>
              <tr data-testid="kp-window-rahuKalam">
                <td>Rahu Kalam</td>
                <td>{intervalText(muhurta.rahuKalam)}</td>
              </tr>
              <tr data-testid="kp-window-yamaganda">
                <td>Yamaganda</td>
                <td>{intervalText(muhurta.yamaganda)}</td>
              </tr>
              <tr data-testid="kp-window-gulika">
                <td>Gulika</td>
                <td>{intervalText(muhurta.gulika)}</td>
              </tr>
            </tbody>
          </SharedTable>
        )}
      </div>

      <div data-testid="cuspal-section" style={{ marginTop: 10 }}>
        <div className="xuanyu-india-card-note">宫头 KP 子主星（宫头黄经 → 宿主 / 子主）</div>
        {!cusps ? (
          <ResultFeedback className="xuanyu-india-card-note" status={<>
            当前盘面暂未生成宫头 KP 子主星数据，请重新排盘。
          </>} />
        ) : (
          <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="xuanyu-india-shad-table">
            <thead>
              <tr>
                <th>宫位</th>
                <th>宫头黄经</th>
                <th>Nak 宿主</th>
                <th>Sub 子主</th>
              </tr>
            </thead>
            <tbody>
              {cusps.map((row, index) => (
                <tr key={String(row.house ?? index)} data-testid={`cusp-${String(row.house ?? index + 1)}`}>
                  <td>第 {text(row.house ?? index + 1)} 宫</td>
                  <td>
                    {typeof row.cuspLon === 'number' && Number.isFinite(row.cuspLon)
                      ? `${row.cuspLon.toFixed(2)}°`
                      : MISSING}
                  </td>
                  <td>{lordText(row.starLord)}</td>
                  <td><strong className="xuanyu-india-emph">{lordText(row.subLord)}</strong></td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
        )}
      </div>

      <div data-testid="sig-section" style={{ marginTop: 10 }}>
        <div className="xuanyu-india-card-note">
          宫位指示星 Significators（A/B/C/D 逐级宫位与合并优先序）
        </div>
        {kp?.houseBasis === 'cusp' && <p className="xuanyu-india-card-note">
          A 宿主占宫 → B 自身占宫 → C 宿主主宫 → D 自身主宫；占宫按真实宫头区间，罗计所主宫取节点代理。
        </p>}
        {nodeProxy && Object.entries(nodeProxy).map(([node, raw]) => {
          const proxy = asRecord(raw);
          const basisKey = asString(proxy?.basis) ?? '';
          const basis = ({ conjunct: '同座合相星', signLord: '座主', starLord: '宿主' } as Record<string, string>)[basisKey] ?? '暂无数据';
          return <p key={node} className="xuanyu-india-card-note" data-testid={`kp-node-proxy-${node}`}>
            {planetText(node)}：{basis} → {Array.isArray(proxy?.houses) ? proxy.houses.join(' / ') : '暂无数据'}
          </p>;
        })}
        {!significators || significatorIds.length === 0 ? (
          <ResultFeedback className="xuanyu-india-card-note" status={<>
            当前盘面暂未生成 KP 宫位指示星数据，请重新排盘。
          </>} />
        ) : (
          <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "宫位指示星表，可横向滚动" }} className="xuanyu-india-shad-table">
              <thead>
                <tr>
                  <th>星曜</th>
                  {SIG_TIERS.map(([tier, label]) => (
                    <th key={tier}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {significatorIds.map((id) => {
                  const sigRow = asRecord(significators[id]);
                  return (
                    <tr key={id} data-testid={`sig-row-${id}`}>
                      <td><strong>{planetText(id)}</strong></td>
                      {SIG_TIERS.map(([tier]) => (
                        <td key={tier} data-testid={`sig-cell-${id}-${tier}`}>
                          {houseListText(sigRow?.[tier])}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
          </SharedTable>
        )}
      </div>

      <div className="xuanyu-india-card-note">
        层级与窗口按本盘时刻与地点实算，暂缺项不显示推测时刻。
      </div>
    </SharedCard>
  );
};

import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Table as SharedTable } from "@/components/ui/table";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import React from 'react';
import { DASHA_BY_KEY, INDIA_PLANET_CN_NAMES } from './vedicConstants';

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
  jyotish?: any;
}

const MISSING = '未取数';

const hasValue = (value: any): boolean => value !== undefined && value !== null && value !== '';

const text = (value: any): string => (hasValue(value) ? String(value) : MISSING);

/** 原生 KP 层级名（Rust LEVELS），按实际提供顺序展示。 */
const LEVEL_NAMES = ['Nak', 'Sub', 'Prati', 'Sook', 'Praana', 'Deha'];

const PLANET_ORDER = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus', 'Saturn', 'North Node', 'South Node', 'Asc'];

/** KP 主星键（Ketu..Mercury）→ 中文读数；缺省回退原生键本身。 */
const lordText = (value: any): string => {
  if (!hasValue(value)) return MISSING;
  const key = String(value);
  const label = DASHA_BY_KEY[key]?.label;
  return label && label !== key ? `${label} ${key}` : key;
};

const planetText = (id: string): string => {
  const cn = INDIA_PLANET_CN_NAMES[id];
  return cn && cn !== id ? `${cn}（${id}）` : id;
};

const RP_ROWS: Array<[string, string]> = [
  ['lagnaSignLord', '上升座主'],
  ['lagnaNakLord', '上升宿主'],
  ['moonSignLord', '月亮座主'],
  ['moonNakLord', '月亮宿主'],
  ['weekdayLord', '值日主'],
];

const intervalText = (interval: any): string => {
  if (!interval || typeof interval !== 'object') return MISSING;
  const start = text(interval.start);
  const end = text(interval.end);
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
const houseListText = (values: any): string => {
  if (!Array.isArray(values)) return MISSING;
  if (values.length === 0) return '（无）';
  return values.map((house) => (hasValue(house) ? String(house) : MISSING)).join('、');
};

export const VedicKpTimingPanel: React.FC<VedicKpTimingPanelProps> = ({ jyotish }) => {
  const kp = jyotish?.kp && typeof jyotish.kp === 'object' ? jyotish.kp : null;
  const muhurta = jyotish?.muhurta && typeof jyotish.muhurta === 'object' ? jyotish.muhurta : null;

  const levels = kp?.kpLevels && typeof kp.kpLevels === 'object' ? kp.kpLevels : null;
  const levelIds = levels ? PLANET_ORDER.filter((id) => levels[id]) : [];
  const levelNames = LEVEL_NAMES.filter((name) => levelIds.some((id) => hasValue(levels?.[id]?.[name])));
  const sublords = kp?.sublords && typeof kp.sublords === 'object' ? kp.sublords : null;
  const sublordIds = sublords ? PLANET_ORDER.filter((id) => sublords[id]) : [];

  const ruling = kp?.rulingPlanets && typeof kp.rulingPlanets === 'object' ? kp.rulingPlanets : null;
  const cusps = Array.isArray(kp?.cuspalSubLords) && kp.cuspalSubLords.length > 0 ? kp.cuspalSubLords : null;
  const significators =
    kp?.significators && typeof kp.significators === 'object' ? kp.significators : null;
  const significatorIds = significators
    ? [
        ...PLANET_ORDER.filter((id) => significators[id]),
        ...Object.keys(significators).filter((id) => !PLANET_ORDER.includes(id)),
      ]
    : [];

  return (
    <SharedCard as="div" size="sm" className={`${INFO_CARD} horosa-info-card`} data-testid="vedic-kp-timing-panel">
      <SharedSectionHeader title={<>KP (Krishnamurti) · 原生子主星层级 / 当令星 / 择时窗口</>} titleAs="h3" titleClassName="horosa-info-card-title" />
      {kp?.basis === 'd1' && <div className="horosa-india-card-note" data-testid="kp-basis">
        本命 D1 真经度 · {kp.cuspMode === 'placidus_sidereal' ? '恒星 Placidus 宫头' : '由上升起等宫'}。
        值日主按出生吠陀日（日出为日界）。
      </div>}

      <div className="horosa-india-reference-section">
        <div className="horosa-info-card-title">KP Sublord · 宿主 / 次主</div>
        {sublordIds.length ? <div className="horosa-india-data-list">{sublordIds.map((id) => {
          const row = sublords[id];
          return <div className="horosa-india-reference-row" key={id} data-testid={`kp-sublord-${id}`}>
            <strong>{planetText(id)}</strong>
            <span className="horosa-india-reference-value"><strong>{lordText(row.starLord?.key ?? row.starLord?.id)} / {lordText(row.subLord?.key ?? row.subLord?.id)}</strong>
              <small>{row.nakshatra?.name ?? MISSING}{hasValue(row.nakshatra?.pada) ? ` P${row.nakshatra.pada}` : ''}</small></span>
          </div>;
        })}</div> : <ResultFeedback className="horosa-india-card-note" status={<>本次排盘未返回 KP 宿主与次主，未取数。</>} />}
      </div>

      <div data-testid="kp-levels-section">
        <div className="horosa-india-card-note">九曜 + 上升的 KP 逐级子主（Nak/Sub/Prati/Sook/Praana/Deha）</div>
        {levelIds.length === 0 || levelNames.length === 0 ? (
          <ResultFeedback className="horosa-india-card-note" status={<>
            本次排盘未返回原生 KP 子主星层级（jyotish.kp.kpLevels 缺失），未取数。
          </>} />
        ) : (
          <div className="horosa-india-data-list">
            {levelIds.map((id) => <div className="horosa-india-reference-row" key={id} data-testid={`kp-level-${id}`}>
              <strong>{planetText(id)}</strong>
              <span className="horosa-india-reference-value">
                {levelNames.map((name) => <small key={name}><span>{name}</span> {lordText(levels?.[id]?.[name])}</small>)}
              </span>
            </div>)}
          </div>
        )}
      </div>

      <div data-testid="rp-section" style={{ marginTop: 10 }}>
        <div className="horosa-india-card-note">当令星 Ruling Planets（原生取上升/月亮座主·宿主与值日主）</div>
        {!ruling ? (
          <ResultFeedback className="horosa-india-card-note" status={<>
            本次排盘未返回原生当令星 RP（jyotish.kp.rulingPlanets 缺失），未取数。
          </>} />
        ) : (
          <>
            <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table">
              <tbody>
                {RP_ROWS.map(([key, label]) => (
                  <tr key={key} data-testid={`rp-${key}`}>
                    <td>{label}</td>
                    <td><strong className="horosa-india-emph">{lordText(ruling[key])}</strong></td>
                  </tr>
                ))}
              </tbody>
            </SharedTable>
            <div className="horosa-india-card-note" data-testid="rp-set">
              RP 集合：
              {Array.isArray(ruling.set) && ruling.set.length > 0
                ? ruling.set.map((lord: any) => lordText(lord)).join(' / ')
                : MISSING}
            </div>
          </>
        )}
      </div>

      <div data-testid="kp-windows-section" style={{ marginTop: 10 }}>
        <div className="horosa-india-card-note">日出 / 日落 与 Rahu Kalam · Yamaganda · Gulika 原生窗口</div>
        {!muhurta ? (
          <ResultFeedback className="horosa-india-card-note" status={<>
            本次排盘未返回原生择时窗口（jyotish.muhurta 缺失），未取数。
          </>} />
        ) : (
          <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table">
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
        <div className="horosa-india-card-note">宫头 KP 子主星（原生宫头黄经 → 宿主 / 子主）</div>
        {!cusps ? (
          <ResultFeedback className="horosa-india-card-note" status={<>
            本次排盘未返回原生宫头 KP 子主星（jyotish.kp.cuspalSubLords 缺失），未取数。
          </>} />
        ) : (
          <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table">
            <thead>
              <tr>
                <th>宫位</th>
                <th>宫头黄经</th>
                <th>Nak 宿主</th>
                <th>Sub 子主</th>
              </tr>
            </thead>
            <tbody>
              {cusps.map((row: any, index: number) => (
                <tr key={row?.house ?? index} data-testid={`cusp-${row?.house ?? index + 1}`}>
                  <td>第 {text(row?.house ?? index + 1)} 宫</td>
                  <td>
                    {typeof row?.cuspLon === 'number' && Number.isFinite(row.cuspLon)
                      ? `${row.cuspLon.toFixed(2)}°`
                      : MISSING}
                  </td>
                  <td>{lordText(row?.starLord)}</td>
                  <td><strong className="horosa-india-emph">{lordText(row?.subLord)}</strong></td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
        )}
      </div>

      <div data-testid="sig-section" style={{ marginTop: 10 }}>
        <div className="horosa-india-card-note">
          宫位指示星 Significators（A/B/C/D 逐级宫位与合并优先序，Rust 原生）
        </div>
        {kp?.houseBasis === 'cusp' && <p className="horosa-india-card-note">
          A 宿主占宫 → B 自身占宫 → C 宿主主宫 → D 自身主宫；占宫按真实宫头区间，罗计所主宫取节点代理。
        </p>}
        {kp?.nodeProxy && Object.entries(kp.nodeProxy).map(([node, raw]) => {
          const proxy = raw as any;
          const basis = ({ conjunct: '同座合相星', signLord: '座主', starLord: '宿主' } as Record<string, string>)[proxy?.basis] ?? '未取数';
          return <p key={node} className="horosa-india-card-note" data-testid={`kp-node-proxy-${node}`}>
            {planetText(node)}：{basis} → {Array.isArray(proxy?.houses) ? proxy.houses.join(' / ') : '未取数'}
          </p>;
        })}
        {!significators || significatorIds.length === 0 ? (
          <ResultFeedback className="horosa-india-card-note" status={<>
            本次排盘未返回原生 KP 宫位指示星（jyotish.kp.significators 缺失），未取数。
          </>} />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="horosa-india-shad-table">
              <thead>
                <tr>
                  <th>星曜</th>
                  {SIG_TIERS.map(([tier, label]) => (
                    <th key={tier}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {significatorIds.map((id) => (
                  <tr key={id} data-testid={`sig-row-${id}`}>
                    <td><strong>{planetText(id)}</strong></td>
                    {SIG_TIERS.map(([tier]) => (
                      <td key={tier} data-testid={`sig-cell-${id}-${tier}`}>
                        {houseListText(significators?.[id]?.[tier])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="horosa-india-card-note">
        层级与窗口均为原生 KP/择时输出；未取数项不回退固定主星或示例时刻。
      </div>
    </SharedCard>
  );
};

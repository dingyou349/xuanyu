import { ResultFeedback } from "@/components/ui/feedback";
import { Table as SharedTable } from "@/components/ui/table";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import React from 'react';
import { hasIndiaValue, INDIA_MISSING_TEXT, indiaJoin, indiaText } from './vedicChartDisplay';
import { asRecord, asString } from './vedicTypes';

/**
 * 五支 Panchanga 面板 —— 只渲染原生 Rust jyotish.panchanga 的真值
 * （india_basics.rs::panchanga / rich_nakshatra 组装）：
 *   - 五支与日出取 panchanga 块；
 *   - 月宿属性（varna/gana/yoniAnimal/deity/...）取 rich_nakshatra 挂载的原生
 *     NAKSHATRA_RICH 逐宿静态表（india_basics.rs 883 行常量）。
 *
 * 严禁造假：任何字段缺失一律显示「未取数」，绝不回退示例值、固定值或前端近似。
 */

export interface VedicPanchangaPanelProps {
  jyotish?: unknown;
  nakshatraCount?: number;
}

const MISSING = INDIA_MISSING_TEXT;
const hasValue = hasIndiaValue;
const text = indiaText;
const join = indiaJoin;

/** Rust 输出的 Shukla/Krishna 为真实取值，此处仅补中文读数。 */
const PAKSHA_CN: Record<string, string> = { Shukla: '白分', Krishna: '黑分' };

const pakshaText = (paksha: unknown): string | null => {
  if (!hasValue(paksha)) return null;
  const key = String(paksha);
  return PAKSHA_CN[key] ? `${key} ${PAKSHA_CN[key]}` : key;
};

const progressText = (progress: unknown): string | null =>
  typeof progress === 'number' && Number.isFinite(progress)
    ? `进度 ${(progress * 100).toFixed(1)}%`
    : null;

const namedText = (entry: unknown): string => {
  const rec = asRecord(entry);
  if (!rec || !hasValue(rec.name)) return MISSING;
  return hasValue(rec.index) ? `${rec.index}. ${rec.name}` : String(rec.name);
};

/** 原生 NAKSHATRA_RICH 静态表的属性键 → 中文读数；键缺省时该行显示未取数。 */
const NAK_DETAIL_ROWS: Array<[string, string]> = [
  ['sanskrit', '梵名 Sanskrit'],
  ['labelCn', '汉字宿名'],
  ['varna', '种姓 Varna'],
  ['gana', '品性 Gana'],
  ['yoniAnimal', '兽相 Yoni'],
  ['deity', '神格 Deity'],
  ['activity', '性向 Activity'],
  ['facing', '朝向 Facing'],
  ['windDir', '风向 Wind'],
  ['element', '元素 Element'],
  ['gender', '阴阳 Gender'],
  ['purushartha', '人生目标 Puruṣārtha'],
  ['gunas', '三性 Gunas'],
  ['bodyPart', '身体部位'],
  ['symbol', '象征 Symbol'],
  ['lord', '宿主 Lord'],
  ['rangeStart', '起点黄经'],
  ['rangeEnd', '终点黄经'],
];

export const VedicPanchangaPanel: React.FC<VedicPanchangaPanelProps> = ({ jyotish, nakshatraCount = 27 }) => {
  const pan = asRecord(asRecord(jyotish)?.panchanga);
  if (!pan) {
    return (
      <SharedCard as="div" size="sm" className={`${INFO_CARD} xuanyu-info-card`} data-testid="vedic-panchanga-panel">
        <SharedSectionHeader title={<>Panchanga 五支 · Tithi / Vara / Nakshatra / Yoga / Karana</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
        <ResultFeedback className="xuanyu-india-card-note" status={<>
          当前盘面暂未生成五支（Panchanga）数据，请重新排盘。
        </>} />
      </SharedCard>
    );
  }

  const tithi = asRecord(pan.tithi);
  const vara = asRecord(pan.vara);
  const varaLord = asRecord(vara?.lord);
  const nakshatra = asRecord(pan.nakshatra);
  const yoga = asRecord(pan.yoga);
  const karana = asRecord(pan.karana);
  const detail = asRecord(nakshatra?.detail);

  const rows: Array<{ id: string; label: string; name: string; detail: string; extra?: string }> = [
    {
      id: 'panchanga-tithi',
      label: '月相 Tithi',
      name: namedText(tithi),
      detail: join([pakshaText(tithi?.paksha), progressText(tithi?.progress)]),
    },
    {
      id: 'panchanga-vara',
      label: '星期 Vara',
      name: join([asString(vara?.label), asString(vara?.name)]),
      detail: varaLord
        ? `值日主 ${text(varaLord.label ?? varaLord.key ?? varaLord.id)}`
        : MISSING,
    },
    {
      id: 'panchanga-nakshatra',
      label: '月宿 Nakshatra',
      name: nakshatra
        ? join([
            hasValue(nakshatra.name)
              ? hasValue(nakshatra.index)
                ? `${nakshatra.index}. ${nakshatra.name}`
                : String(nakshatra.name)
              : null,
            asString(nakshatra.label),
          ])
        : MISSING,
      detail: nakshatra
        ? join([
            hasValue(nakshatra.pada) ? `第 ${nakshatra.pada} pada` : null,
            hasValue(nakshatra.lord) ? `宿主 ${nakshatra.lord}` : null,
            asString(detail?.deity) ? `神格 ${asString(detail?.deity)}` : null,
          ])
        : MISSING,
    },
    {
      id: 'panchanga-yoga',
      label: '瑜伽 Yoga',
      name: namedText(yoga),
      detail: progressText(yoga?.progress) ?? '',
    },
    {
      id: 'panchanga-karana',
      label: '卡拉那 Karana',
      name: namedText(karana),
      detail: '',
    },
  ];

  return (
    <div className="xuanyu-india-stack" data-testid="vedic-panchanga-panel">
      <SharedCard as="section" size="sm" className={`${INFO_CARD} xuanyu-info-card`}>
        <SharedSectionHeader title={<>Panchanga 五支</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
        <div className="xuanyu-india-data-list">
          {rows.map((row) => <div key={row.id} className="xuanyu-india-reference-row" data-testid={row.id}>
            <span className="xuanyu-india-reference-label">{row.label}</span>
            <span className="xuanyu-india-reference-value"><strong>{row.name}</strong>{row.detail && <small>{row.detail}</small>}</span>
          </div>)}
          <div className="xuanyu-india-reference-row" data-testid="panchanga-sunrise">
            <span className="xuanyu-india-reference-label">日出 Sunrise</span><span className="xuanyu-india-reference-value"><strong>{text(pan.sunrise)}</strong></span>
          </div>
        </div>
      </SharedCard>

      <SharedCard as="section" size="sm" className={`${INFO_CARD} xuanyu-info-card`}>
      <SharedSectionHeader title={<>月宿详情 · {text(nakshatra?.name)} {asString(nakshatra?.label) ?? ''}</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
      {!detail ? (
        <p role="status" className="xuanyu-india-card-note" data-testid="nak-detail-status">
          当前盘面暂未生成月宿属性详情，请重新排盘。
        </p>
      ) : (
        <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="xuanyu-india-shad-table" data-testid="panchanga-nakshatra-detail">
          <tbody>
            {nakshatraCount === 28 && nakshatra && <tr>
              <td>28 宿口径</td>
              <td>{nakshatra.isAbhijit ? '牛宿 Abhijit · 第22宿 · 主星 Vega(织女)' :
                hasValue(nakshatra.number28 ?? nakshatra.nak28Index ?? nakshatra.index)
                  ? `第 ${nakshatra.number28 ?? nakshatra.nak28Index ?? nakshatra.index} 宿` : MISSING}</td>
            </tr>}
            {NAK_DETAIL_ROWS.map(([key, label]) => (
              <tr key={key} data-testid={`nak-detail-${key}`}>
                <td>{label}</td>
                <td>{text(detail[key])}</td>
              </tr>
            ))}
          </tbody>
        </SharedTable>
      )}

      <div className="xuanyu-india-card-note">
        Tithi / Yoga / Karana 由 D1 太阳月亮黄经与儒略日直接推得；月宿含 pada 与宿主，取自精确月宿表。
      </div>
      </SharedCard>
    </div>
  );
};

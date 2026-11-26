import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Table as SharedTable } from "@/components/ui/table";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import React from 'react';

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
  jyotish?: any;
  nakshatraCount?: number;
}

const MISSING = '未取数';

const hasValue = (value: any): boolean => value !== undefined && value !== null && value !== '';

const text = (value: any): string => (hasValue(value) ? String(value) : MISSING);

const join = (parts: Array<string | null | undefined>): string => {
  const kept = parts.filter((part): part is string => typeof part === 'string' && part.length > 0);
  return kept.length > 0 ? kept.join(' · ') : MISSING;
};

/** Rust 输出的 Shukla/Krishna 为真实取值，此处仅补中文读数。 */
const PAKSHA_CN: Record<string, string> = { Shukla: '白分', Krishna: '黑分' };

const pakshaText = (paksha: any): string | null => {
  if (!hasValue(paksha)) return null;
  const key = String(paksha);
  return PAKSHA_CN[key] ? `${key} ${PAKSHA_CN[key]}` : key;
};

const progressText = (progress: any): string | null =>
  typeof progress === 'number' && Number.isFinite(progress)
    ? `进度 ${(progress * 100).toFixed(1)}%`
    : null;

const namedText = (entry: any): string => {
  if (!entry || typeof entry !== 'object' || !hasValue(entry.name)) return MISSING;
  return hasValue(entry.index) ? `${entry.index}. ${entry.name}` : String(entry.name);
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
  const pan = jyotish?.panchanga;
  if (!pan || typeof pan !== 'object') {
    return (
      <SharedCard as="div" size="sm" className={`${INFO_CARD} horosa-info-card`} data-testid="vedic-panchanga-panel">
        <SharedSectionHeader title={<>Panchanga 五支 · Tithi / Vara / Nakshatra / Yoga / Karana</>} titleAs="h3" titleClassName="horosa-info-card-title" />
        <ResultFeedback className="horosa-india-card-note" status={<>
          本次排盘未返回原生 Panchanga 五支数据（jyotish.panchanga 缺失），未取数。
        </>} />
      </SharedCard>
    );
  }

  const { tithi, vara, nakshatra, yoga, karana } = pan;
  const detail =
    nakshatra?.detail && typeof nakshatra.detail === 'object' ? nakshatra.detail : null;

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
      name: join([vara?.label, vara?.name]),
      detail: vara?.lord
        ? `值日主 ${text(vara.lord.label ?? vara.lord.key ?? vara.lord.id)}`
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
            nakshatra.label,
          ])
        : MISSING,
      detail: nakshatra
        ? join([
            hasValue(nakshatra.pada) ? `第 ${nakshatra.pada} pada` : null,
            hasValue(nakshatra.lord) ? `宿主 ${nakshatra.lord}` : null,
            nakshatra.detail?.deity ? `神格 ${nakshatra.detail.deity}` : null,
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
    <div className="horosa-india-stack" data-testid="vedic-panchanga-panel">
      <SharedCard as="section" size="sm" className={`${INFO_CARD} horosa-info-card`}>
        <SharedSectionHeader title={<>Panchanga 五支</>} titleAs="h3" titleClassName="horosa-info-card-title" />
        <div className="horosa-india-data-list">
          {rows.map((row) => <div key={row.id} className="horosa-india-reference-row" data-testid={row.id}>
            <span className="horosa-india-reference-label">{row.label}</span>
            <span className="horosa-india-reference-value"><strong>{row.name}</strong>{row.detail && <small>{row.detail}</small>}</span>
          </div>)}
          <div className="horosa-india-reference-row" data-testid="panchanga-sunrise">
            <span className="horosa-india-reference-label">日出 Sunrise</span><span className="horosa-india-reference-value"><strong>{text(pan.sunrise)}</strong></span>
          </div>
        </div>
      </SharedCard>

      <SharedCard as="section" size="sm" className={`${INFO_CARD} horosa-info-card`}>
      <SharedSectionHeader title={<>月宿详情 · {text(nakshatra?.name)} {nakshatra?.label ?? ''}</>} titleAs="h3" titleClassName="horosa-info-card-title" />
      {!detail || typeof detail !== 'object' ? (
        <p role="status" className="horosa-india-card-note" data-testid="nak-detail-status">
          本次排盘未返回原生月宿属性（panchanga.nakshatra.detail 缺失），未取数。
        </p>
      ) : (
        <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="horosa-india-shad-table" data-testid="panchanga-nakshatra-detail">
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
                <td>{text((detail as any)[key])}</td>
              </tr>
            ))}
          </tbody>
        </SharedTable>
      )}

      <div className="horosa-india-card-note">
        Tithi / Yoga / Karana 由原生 D1 太阳月亮黄经与儒略日直接推得；月宿含 pada 与宿主，取自 Rust 原生月宿表。
      </div>
      </SharedCard>
    </div>
  );
};

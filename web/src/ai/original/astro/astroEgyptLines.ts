/**
 * 星阙 AstroEgypt.buildEgyptSectionLines 的纯函数部分。
 * 派生数据、旬名和口径继续使用与埃及页面相同的原版移植模块。
 */
import { SIGNS } from '../../../renderers/astroClassical/signs.js';
import { TAROT_SUIT_CN, TAROT_SUIT_ELEMENT, SOTHIC_CYCLE_YEARS } from '../../../renderers/astroEgypt/egyptianData.js';
import { deriveEgyptView, EGYPT_DECAN_NAMINGS, EGYPT_DECAN_NAMING_DEFAULT } from '../../../renderers/astroEgypt/egyptianSchools.js';

const POINT_CN: Record<string, string> = { Asc: '上升', Sun: '日', Moon: '月', Mercury: '水', Venus: '金', Mars: '火', Jupiter: '木', Saturn: '土', MC: '中天' };
const signName = (id: string) => (SIGNS as Record<string, { cn: string }>)[id]?.cn || id || '-';

export function buildEgyptSectionLines(chartObj: unknown, school: unknown): string[] {
  const lines: string[] = [];
  const v = deriveEgyptView(chartObj, school);
  if (!v.points.length) return lines;

  if (!v.isDefault) lines.push(`◆ 所用口径：${(v.diff as Array<{ label: string; valueLabel: string }>).map((d) => `${d.label}=${d.valueLabel}`).join('；')}`);
  const namingLabel = (EGYPT_DECAN_NAMINGS[v.school?.decanNaming] || EGYPT_DECAN_NAMINGS[EGYPT_DECAN_NAMING_DEFAULT])?.label || '埃及本名';
  const nameTag = namingLabel === '埃及本名' ? '埃及名' : namingLabel;
  lines.push('◆ 各行星落旬');
  (v.points as Array<{ id: string; decan?: { number: number; signId: string; decanInSign: number; range: string; primaryName: string; ruler: string; tarotSuit: string; tarotPip: string; tarotTitle: string } }>).forEach((p) => {
    const d = p.decan;
    if (!d) return;
    lines.push(`${POINT_CN[p.id] || p.id}：第${d.number}旬 ${signName(d.signId)}${d.decanInSign}(${d.range})·${nameTag} ${d.primaryName}·面主${POINT_CN[d.ruler] || d.ruler}·塔罗${TAROT_SUIT_CN[d.tarotSuit]}${d.tarotPip}「${d.tarotTitle}」`);
  });
  const ad = v.ascDecan;
  if (ad) {
    lines.push('◆ 上升旬详情');
    lines.push(`第${ad.number}旬 ${signName(ad.signId)}${ad.decanInSign}(${ad.range})·原位(古代恒星序)第${ad.ancient}旬·星认定 ${ad.star}`);
    lines.push(`旬名：埃及名 ${ad.egyptName} / 科普特-希腊名 ${ad.copticGreek} / 赫尔墨斯名 ${ad.hermesName};面主${POINT_CN[ad.ruler] || ad.ruler}`);
    lines.push(`塔罗：${TAROT_SUIT_CN[ad.tarotSuit]}${ad.tarotPip}(${TAROT_SUIT_ELEMENT[ad.tarotSuit]})「${ad.tarotTitle}」——${ad.tarotMeaning}`);
    const tal = v.ascTalisman;
    if (tal) lines.push(`护符：秘名 ${tal.secretName};身体部位 ${tal.bodyPart};主管疾病 ${tal.disease}`);
  }
  if (v.civil) {
    lines.push('◆ 埃及民用历');
    lines.push(`${v.civil.text}(锚点：${v.anchor.label})${v.civil.decade === null ? '' : `·第${v.civil.decade + 1}旬列`}`);
    if (v.sothic) lines.push(`Sothic 周期：距锚点 ${v.sothic.julianYears.toFixed(1)} 年,周期内位置 ${v.sothic.position.toFixed(1)}/${SOTHIC_CYCLE_YEARS} 年(${v.sothic.percent.toFixed(1)}%);民用历较锚点已漂 ${v.sothic.driftDays.toFixed(1)} 日`);
    if (v.sirius.date) lines.push(`天狼偕日升：${v.sirius.date}${v.sirius.deltaDays === null ? '' : `(本盘生日距其 ${v.sirius.deltaDays} 日)`}`);
  }
  return lines;
}

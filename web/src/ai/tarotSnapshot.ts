import { seedDisplayText } from "../platform/castRandom";
import { sourceDeck, STARQUE_SPREADS, type NativeStarqueRequest, type NativeStarqueResult } from '../renderers/tarot/starqueNativeContract';
import type { NativeTarotContext } from '../renderers/tarot/starqueNativeArchive';

interface TarotDisplayRow {
  cardId?: string;
  nameCn?: string;
  nameEn?: string;
}

/** The reading page and an archived-case mount serialize the same frozen draw. */
export function buildTarotSnapshotText(result: NativeStarqueResult, request: NativeStarqueRequest, context?: NativeTarotContext): string {
  const reading = result?.reading, draws = reading?.draws;
  if (!request || !Array.isArray(draws) || !draws.length) return '';
  const isPhysical = Boolean(reading?.manual || (Array.isArray(request.drawn) && request.drawn.length > 0));
  const seedPart = isPhysical
    ? '实体牌：按报出的牌面成阵'
    : `种子：${seedDisplayText(request.seed || reading.seed) || '未取数'}`;
  const lines = [
    `牌组：${sourceDeck(request.deckId).title}（${request.deckId}）；牌阵：${STARQUE_SPREADS[request.spreadType]?.label || request.spreadType}（${request.spreadType}）`,
    `起卦时间：${context?.castTime || '旧档未记录'}；地点：${context?.cityName || (context?.lat && context?.lon ? `${context.lat}, ${context.lon}` : '未记录')}；时区：${context?.zone || '未记录'}；${seedPart}；报告级别：${result.reportLevel}`,
    `牌位（${draws.length} 张）：`,
    ...draws.map((draw, index: number) => {
      const row = (result.displayRows as TarotDisplayRow[] | undefined)?.[index], display = row && row.cardId === draw.cardId ? row : undefined;
      const orient = draw.crossed ? '横置' : draw.isReversed ? '逆位' : '正位';
      return `· ${draw.position?.label || `牌位${draw.position?.i ?? ''}`}：${display?.nameCn || draw.card?.name_cn || '未取数'}（${display?.nameEn || draw.card?.name_en || '未取数'}）${orient}`;
    }),
    ...(reading.summary ? [`统计：大牌 ${reading.summary.majors ?? '未取数'}；宫廷 ${reading.summary.courts ?? '未取数'}；逆位 ${reading.summary.reversed ?? '未取数'}。`] : []),
    ...(result.reportPreview ? [result.reportPreview] : []),
  ];
  return lines.join('\n');
}

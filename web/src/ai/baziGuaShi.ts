import { getGua64 } from '../platform/liuyao/GuaConst.js';
import { littleEndian } from '../platform/liuyao/helper.js';

const PILLARS = [
  ['tai', '胎元'], ['year', '年柱'], ['month', '月柱'], ['day', '日柱'], ['time', '时柱'],
] as const;

type SourceHexagram = { name?: string; yao?: unknown };
type SourcePillar = {
  ganzi?: string;
  ganZhi?: string;
  gua64?: SourceHexagram | null;
  huGua?: SourceHexagram | null;
  tongGua?: SourceHexagram | null;
};

function hexagramName(gua: SourceHexagram | null | undefined): string {
  const yao = gua?.yao;
  const valid = Array.isArray(yao) && yao.length === 6 && yao.every(line => line === 0 || line === 1);
  return (valid && getGua64(littleEndian(yao))?.name) || gua?.name || '';
}

/** 星阙 v3.15 的卦释取原盘已算的六爻，与旧版卦释页签同源。 */
export function buildBaziGuaShiLines(columns?: Partial<Record<(typeof PILLARS)[number][0], SourcePillar>>): string[] {
  return PILLARS.flatMap(([key, label]) => {
    const pillar = columns?.[key];
    if (!pillar?.gua64) return [];
    return [`${label} ${pillar.ganzi || pillar.ganZhi || ''}:本卦 ${hexagramName(pillar.gua64)} · 互卦 ${hexagramName(pillar.huGua)} · 旁通 ${hexagramName(pillar.tongGua)}`];
  });
}

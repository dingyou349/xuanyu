import { AstroMsgCN, AstroTxtMsg } from '../../../renderers/astroClassical/astroText.js';

type SignedPosition = { sign?: string; signlon?: number | null };
type Result = {
  harmonic?: number;
  nodeLon?: number | null;
  positions?: Array<SignedPosition & { id: string; natalLon?: number | null }>;
  conjunctions?: Array<{ a: string; b: string; orb?: number | null }>;
};
type Settings = { harmonic?: number; draconicHouses?: string; westNodeType?: unknown };

export function derivedPointName(id: string): string {
  return AstroTxtMsg[id] || AstroMsgCN[id] || id;
}

export function derivedSignPosition(position?: SignedPosition): string {
  if (!position) return '—';
  const { sign, signlon } = position;
  return `${sign ? `${derivedPointName(sign)} ` : ''}${signlon != null ? `${Number(signlon).toFixed(2)}°` : ''}`;
}

const fixed = (value: number | null | undefined, digits: number) => value == null ? '—' : Number(value).toFixed(digits);

/** v3.15 derives the specialty from the same calculator result for automatic mounts and the page snapshot. */
export function buildTransformedSnapshotLines(method: 'harmonic' | 'draconic', result: Result, settings: Settings): string[] {
  const word = method === 'harmonic' ? '调波' : '龙盘';
  const lines: string[] = [];
  if (method === 'harmonic') {
    lines.push('[调波盘]', `调波数：H${result.harmonic || settings.harmonic || ''}`);
  } else {
    lines.push('[龙盘]');
    if (result.nodeLon != null) {
      const nodeType = settings.westNodeType === true || settings.westNodeType === 'true' ? '真交点' : '平交点';
      lines.push(`北交点 ${fixed(result.nodeLon, 2)}°（${nodeType}） → 归零白羊 0°（龙盘基准）`);
    }
    const houseMode = settings.draconicHouses === 'shift' ? '本命宫头平移(保留分宫制)，各星落宫与本命一致' : '整宫(随龙盘上升)';
    lines.push(`宫位口径：${houseMode}`);
  }
  for (const point of result.positions ?? []) {
    if (point?.id) lines.push(`${derivedPointName(point.id)}：本命黄经 ${fixed(point.natalLon, 2)}° → ${word} ${derivedSignPosition(point)}`);
  }
  for (const pair of result.conjunctions ?? []) {
    if (pair?.a && pair.b) lines.push(`同频：${derivedPointName(pair.a)} 合 ${derivedPointName(pair.b)}（误差 ${fixed(pair.orb, 3)}）`);
  }
  return lines;
}

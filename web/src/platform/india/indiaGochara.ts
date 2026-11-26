import { INDIA_GRAHA_CN_NAMES } from './indiaPlanetNames';

type TransitVerdict = {
  good?: boolean | null;
  auspicious?: boolean | null;
  vedhaBy?: string | null;
};

type TransitBindus = {
  savBindu?: number | string | null;
  bavBindu?: number | string | null;
};

export function gocharaGood(row: TransitVerdict) {
  return row.good ?? row.auspicious;
}

export function gocharaVedhaBlocker(row: TransitVerdict): string {
  // An unfavorable transit also has effective=false. The engine records actual Vedha in vedhaBy.
  const blocker = row.vedhaBy;
  return blocker ? INDIA_GRAHA_CN_NAMES[blocker] ?? blocker : '';
}

export function gocharaAvText(av: TransitBindus | null | undefined, mode: 'snapshot' | 'display' = 'snapshot'): string {
  if (!av || (mode === 'snapshot' && av.savBindu == null)) return '';
  const space = mode === 'display' ? ' ' : '';
  const scores = [];
  if (av.savBindu != null) scores.push(`SAV${space}${av.savBindu}`);
  if (av.bavBindu != null) scores.push(`BAV${space}${av.bavBindu}`);
  return scores.join(`${space}/${space}`);
}

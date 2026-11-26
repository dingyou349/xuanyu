export { skyAt, castAcg, rectifyIndia } from './astrology';
export { searchRizi, scanElectionMoments, castFengshui } from './election';
export { renderHeadlessDocument, validateHeadlessSkillTriggers } from './content';
export { buildRandomCase } from './random';
export { castTechnique, getHeadlessTechniques } from './mount';
export { headlessBuiltinSkill, headlessHelp } from './readFace';
export { castRelative } from './relative';
import { resolvePlace as findPlace } from './place';
import { ensureScriptConverter, matchesUserQuery, scriptMatchIndex } from '../locale/scriptMode.js';

export const resolvePlace = (args: Record<string, unknown>) => findPlace(String(args.query ?? ''),
  typeof args.dateStr === 'string' ? args.dateStr : undefined, Number(args.limit) || 5);

export async function scriptMatch(args: Record<string, unknown>) {
  await ensureScriptConverter();
  const query = String(args.query ?? '');
  if (args.positions === true && Array.isArray(args.texts)) {
    return args.texts.map(text => scriptMatchIndex(String(text), query, { anyScript: true }));
  }
  const match = (text: unknown) => matchesUserQuery(String(text), query, { anyScript: true });
  return Array.isArray(args.texts) ? args.texts.map(match) : match(args.text);
}

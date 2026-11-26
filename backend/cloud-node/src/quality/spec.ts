export const CASE_IDS = ['d1-default', 'D2', 'D5', 'D7', 'D8', 'D9', 'D11', 'D12', 'D30', 'D60', 'kp-frame', 'system-yogini', 'system-ashtottari', 'system-tribhagi', 'system-chara', 'seed-asc', 'non-default-avastha', 'varga-stream'] as const;
export const SUITES = [
  { id: 'india-smoke-v1', name: '印度占星烟雾', module: 'india', revision: 'india-v1', caseIds: ['d1-default'], description: '固定合成命例的最小双端计算。', supportedStrategies: ['smoke'] },
  { id: 'india-parameters-v1', name: '印度占星参数样例', module: 'india', revision: 'india-v1', caseIds: [...CASE_IDS], description: '源自现有边界脚本的登记参数样例；不代表完整菜单覆盖。', supportedStrategies: ['parameter'] },
] as const;
export const FIXED_BIRTH = { date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'male', hsys: 0, zodiacal: 0 };
export const TRANSIT_DATE = '2026-11-12';
export { QUALITY_CATALOG, REGISTERED_CASES, REGISTERED_SUITES } from './registry.generated.js';
export function parametersFor(id: string): Record<string, unknown> {
  if (!CASE_IDS.includes(id as typeof CASE_IDS[number])) throw new Error('Unregistered case');
  let options: Record<string, unknown> = {};
  if (/^D\d+$/.test(id)) options = { chartnum: Number(id.slice(1)) };
  if (id === 'kp-frame') options = { chartnum: 9, indiaAyanamsa: 'krishnamurti', indiaHsys: 3, indiaNodeType: 'true' };
  if (id.startsWith('system-')) options = { dashaSystem: id.slice(7), dashaYearLength: 360 };
  if (id === 'seed-asc') options = { dashaSeed: 'asc' };
  if (id === 'non-default-avastha') options = { dashaVariants: JSON.stringify({ deeptadiKhala: 'debilitation' }) };
  if (id === 'varga-stream') options = { chartnum: 5, vargaSet: '1,5,8,9,11', vargaVariant: JSON.stringify({ 5: 'parashara', 11: 'cyclic' }) };
  return { ...FIXED_BIRTH, options: { transitDate: TRANSIT_DATE, ...options } };
}

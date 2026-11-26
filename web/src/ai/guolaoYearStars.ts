import rawTables from './guolaoYearStarsTables.json';
import { DIZHI, GAN, SIGN_NAMES } from '../renderers/qizheng/qizhengConstants';
import { SIGN_BRANCH } from '../renderers/qizheng/qizhengMoiraTables';

// Tables are extracted from the reference moira_s.prop by
// scripts/ai-oracle/generate-guolao-yearstars-v3132.py.
const tables: Record<string, string> = rawTables;
const list = (key: string) => (tables[key] || '').split(',').map(s => s.trim()).filter(Boolean);
const norm = (value: number, n: number) => ((value % n) + n) % n;
const poles = Array.from({ length: 60 }, (_, i) => `${GAN[i % 10]}${DIZHI[i % 12]}`);
const planets = ['日', '月', '金', '木', '水', '火', '土', '计', '罗', '炁', '孛'];
const houses = ['命宫', '相貌', '福德', '官禄', '迁移', '疾厄', '夫妻', '奴仆', '男女', '田宅', '兄弟', '财帛'];
const tenGods = ['天禄', '天暗', '天福', '天耗', '天荫', '天贵', '天嗣', '天刑', '天印', '天囚', '天权'];
const alternateGods = ['比肩', '劫财', '食神', '伤官', '偏财', '正财', '七杀', '正官', '偏印', '正印'];
const referenceGroups = [
  ['天禄', '科名', '天马', '生官'], ['天暗', '科甲', '地驿'], ['天福', '文星', '禄元'],
  ['天耗', '魁星', '马元', '值难'], ['天荫', '官星', '天元', '职元'], ['天贵', '印星', '地元', '局主'],
  ['天嗣', '寿元', '人元', '天经'], ['天刑', '催官', '仁元', '地纬'], ['天印', '禄神', '血支'],
  ['天囚', '喜神', '血忌'], ['天权', '爵星', '产星', '伤官'],
];

function pair(key: string, prefix: string): string {
  const item = list(key).find(value => value.split(':')[0] === prefix);
  return item ? item.slice(item.indexOf(':') + 1) : '';
}

/** The Java rule engine uses the actual pillar, the displayed life sign and
 * (for natal only) the actual month branch; missing inputs are not guessed. */
export function guolaoYearStarsSection(yearPole: string, monthPole: string, lifeDegree: number, birth: boolean): string {
  const yearIndex = poles.indexOf(yearPole);
  if (yearIndex < 0 || !Number.isFinite(lifeDegree) || (birth && !poles.includes(monthPole)))
    return `未取数（缺少有效${birth ? '本命年柱、月柱或命度' : '流年年柱或命度'}）`;
  const lifeSign = Math.floor(norm(lifeDegree, 360) / 30);
  const lifeBranch = SIGN_BRANCH[lifeSign];
  const sequence = list('year_star_seq');
  const star = (code: number) => sequence[(yearIndex + code - 90) % sequence.length] || '';
  let text = tables[birth ? 'birth_year_info' : 'current_year_info'].replace('@', ' ');
  list(yearPole).forEach((value, index) => { text = text.replace(String(index + 1).padStart(2, '0'), value); });
  if (birth) {
    const wifeSigns = list('wife_signs');
    text = text.replace('00', wifeSigns[norm(lifeSign - Number(tables.birth_wife_sign), wifeSigns.length)] || ' ');
    text = text.replace('50', pair('值难', monthPole[1]));
    text = text.replace('54', pair('地纬', lifeBranch));
    ['职元', '局主', '天经', '天元', '地元', '人元'].forEach((key, index) => {
      const codes = ['51', '52', '53', '55', '56', '57'];
      text = text.replace(codes[index], pair(`${key}${yearPole[0]}`, lifeBranch));
    });
  } else text = text.replace('00', ' ');
  for (let code = 90; code < 100; code++) text = text.replaceAll(String(code), star(code));

  const byPlanet: Record<string, string[]> = Object.fromEntries(planets.map(name => [name, []]));
  for (const group of text.replaceAll('$', '').replaceAll('@', ' ').split('|')) {
    for (const token of group.split('%')) {
      const match = token.trim().match(/^(.+?)︵(.+?)︶/);
      if (!match) continue;
      const name = match[1].trim(), target = match[2].trim();
      if (byPlanet[target] && !byPlanet[target].includes(name)) byPlanet[target].push(name);
    }
  }
  const out = [`${birth ? '本命年柱' : '流年干支'}：${yearPole}`, birth ? '◆ 本命化曜' : '◆ 流年化曜'];
  for (const name of planets) {
    const items = byPlanet[name];
    const change = items.find(item => tenGods.includes(item)) || '-';
    out.push(`${name}：化${change}${items.length ? `（同归：${items.join('、')}）` : ''}`);
  }
  out.push(birth ? '◆ 命曜落宫' : '◆ 流曜落宫');
  houses.forEach((house, i) => {
    const [code, shortName, quality] = list(`${house}星`);
    const sign = norm(lifeSign - i, 12);
    out.push(`${house}：${star(Number(code)) || '-'}（${shortName || '-'}；${quality} · ${SIGN_BRANCH[sign]} · ${SIGN_NAMES[sign]}）`);
  });
  if (birth) {
    out.push('◆ 十神序（参考）', `原十神序：${tenGods.join('、')}`, `替代十神序：${alternateGods.join('、')}`,
      '◆ 天禄至天权（年曜主项）', ...referenceGroups.map(items => `${items[0]}：${items.slice(1).join('、') || '主项'}`));
  }
  return out.join('\n');
}

import { createSharedPageSettingsStore } from '../platform/sharedPageSettingsStore';
import { safeLocalStorageGet } from '../platform/acg/safeStorage.js';
import { CALENDAR_SUBTAB_SNAPSHOT_KEYS } from './original/misc/keys';

const QIMEN_DEFAULT_OFF = ['八宫克应'];
const CALENDAR_CONTENT_ALIASES = new Set<string>(['rizi', ...CALENDAR_SUBTAB_SNAPSHOT_KEYS]);
const BAZI_SECTIONS = [
  '起盘信息', '四柱与三元', '神煞（四柱与三元）', '五行力量', '格局·用神',
  '盲派结构', '月令司令（分野）', '干支合冲', '卦释', '大运', '流年行运概略', '多运限·指定时段',
];
// Optional text sections and their default states in the 3.14 export settings.
const DEFAULT_OFF_SECTIONS: Record<string, readonly string[]> = {
  astrochart: ['古典·世界范式盘'],
  sixyao: ['判语库·参考诀表'],
  taixuan: ['太玄经全文'],
  huangji: ['经典原文', '历史年表'],
  geomancy: ['图形释义'],
  yizhangjing: ['诗文', '四柱文献', '逐日值星', '时辰细断', '叠断'],
  qimen: QIMEN_DEFAULT_OFF,
  qimenzeri: QIMEN_DEFAULT_OFF,
  liureng: ['取象'],
  tongshefa: ['爻位'],
  calendar: ['所选吉日·完整日课', '年度吉日榜', '本月逐日表'],
  huangli: ['年度吉日榜'],
  tongshu: ['本月逐日表'],
  babylon: ['数理星历', '吉日历', '年历预测'],
};

export const TECHNIQUE_CONTENT_SECTIONS: Record<string, readonly string[]> = {
  ...DEFAULT_OFF_SECTIONS,
  bazi: BAZI_SECTIONS,
  dongya: ['藏历', '藏占', '蒙古 Zurkhai', '算命学', '九星气学', '洛书流年', '易卦星盘'],
  zhufang: ['玛雅历', '十三月亮历', '人类图', '灵名字母'],
  indiachart: ['Yoga 判定表', '印占补充表', '穿界时刻'],
  mundane: ['世运周期表'],
  babylon: ['天象实算', ...DEFAULT_OFF_SECTIONS.babylon],
};

export function techniqueContentModule(module: string): string {
  if (module === 'zeri.huangli' || module === 'huanglizeri') return 'huangli';
  module = module.split('.', 1)[0];
  if (module === 'astro' || module === 'astrology' || module === 'natal') return 'astrochart';
  if (module === 'liuyao' || module === 'guazhan') return 'sixyao';
  if (module === 'dunjia') return 'qimen';
  if (CALENDAR_CONTENT_ALIASES.has(module)) return 'calendar';
  return ['india', 'indiachart_current', 'vedic', 'nakshatra', 'dasha', 'indiazeri'].includes(module) ? 'indiachart' : module;
}

/** 旧星阙导出设置用段名白名单，移动端已保存的勾选优先。 */
function migrateBaziSelection(saved: Partial<Record<string, boolean>>): Record<string, boolean> | undefined {
  if (BAZI_SECTIONS.some(title => typeof saved[`bazi:${title}`] === 'boolean')) return;
  try {
    const legacy = JSON.parse(safeLocalStorageGet('horosa.ai.export.settings.v1') || 'null');
    const titles = legacy?.sections?.bazi;
    if (!Array.isArray(titles)) return;
    const version = Number.parseInt(String(legacy.version), 10) || 0;
    const selected = new Set(titles.filter(title => typeof title === 'string').map(title => title.trim()).filter(Boolean));
    if (!selected.size && version < 45) return;

    if (selected.size && version < 56) selected.add('干支合冲');
    if (selected.size && version < 66) selected.add('卦释');
    return Object.fromEntries(BAZI_SECTIONS.map(title => [`bazi:${title}`, selected.has(title)]));
  } catch {
    return;
  }
}

export const techniqueContentStore = createSharedPageSettingsStore<Record<string, boolean>>('horosa.ai.technique-content.v1',
  Object.fromEntries(Object.entries(TECHNIQUE_CONTENT_SECTIONS).flatMap(([module, titles]) => titles.map(title => {
    const key = `${module}:${title}`;
    return [key, { label: `${module} ${title}`, def: !DEFAULT_OFF_SECTIONS[module]?.includes(title), oneOf: [true, false] }];
  }))),
  migrateBaziSelection,
);

/** Project output at the point of use; keep the original calculation and cache intact. */
export function filterTechniqueContent(module: string, text: string): string {
  module = techniqueContentModule(module);
  const sections = TECHNIQUE_CONTENT_SECTIONS[module];
  if (!sections) return text;

  const settings = techniqueContentStore.read();
  const excluded = new Set(sections.filter(title => !settings[`${module}:${title}`]));
  if (!excluded.size) return text;

  let include = true, removed = false;
  const keptLines: string[] = [];
  for (const line of text.split('\n')) {
    const match = /^(?:\[(.+)\]|【(.+)】)$/.exec(line.trim());
    if (match) {
      include = !excluded.has((match[1] ?? match[2]).trim());
      removed ||= !include;
      if (include && keptLines.length && keptLines.at(-1) !== '') keptLines.push('');
    }
    if (include) keptLines.push(line);
  }
  if (!removed) return text;
  return keptLines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
    || '（未选择要纳入的技法内容，请在内容设置中勾选。）';
}

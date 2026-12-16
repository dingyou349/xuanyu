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
  if (module === 'zeri.qimen' || module === 'qimenzeri') return 'qimenzeri';
  module = module.split('.', 1)[0];
  if (module === 'astro' || module === 'astrology' || module === 'natal') return 'astrochart';
  if (module === 'liuyao' || module === 'guazhan') return 'sixyao';
  if (module === 'dunjia') return 'qimen';
  if (module === 'liureng-gods') return 'liureng';
  if (module === 'wangji') return 'huangji';
  if (CALENDAR_CONTENT_ALIASES.has(module)) return 'calendar';
  return ['india', 'indiachart_current', 'vedic', 'nakshatra', 'dasha'].includes(module) ? 'indiachart' : module;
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

const DYNAMIC_SECTION_STORAGE_KEY = 'xuanyu.ai.technique-dynamic-sections.v1';
const dynamicSectionListeners = new Set<() => void>();
let cachedDynamicSerialized: string | null = null;
let cachedDynamicMap: Record<string, string[]> = {};

function readDynamicExclusionsRaw(): Record<string, string[]> {
  try {
    const raw = (typeof localStorage !== 'undefined' ? localStorage.getItem(DYNAMIC_SECTION_STORAGE_KEY) : null) || '{}';
    if (raw === cachedDynamicSerialized) return cachedDynamicMap;
    const parsed = JSON.parse(raw);
    const clean: Record<string, string[]> = {};
    if (parsed && typeof parsed === 'object') {
      for (const [key, value] of Object.entries(parsed)) {
        if (Array.isArray(value)) {
          const items = [...new Set(value.map(v => String(v || '').trim()).filter(Boolean))];
          if (items.length) clean[key] = items;
        }
      }
    }
    cachedDynamicSerialized = raw;
    cachedDynamicMap = clean;
    return clean;
  } catch {
    return {};
  }
}

function writeDynamicExclusions(next: Record<string, string[]>): void {
  const clean: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(next)) {
    const items = [...new Set((value || []).map(v => String(v || '').trim()).filter(Boolean))];
    if (items.length) clean[key] = items;
  }
  const serialized = JSON.stringify(clean);
  cachedDynamicSerialized = serialized;
  cachedDynamicMap = clean;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(DYNAMIC_SECTION_STORAGE_KEY, serialized);
  } catch {
    // ignore storage quota failure
  }
  dynamicSectionListeners.forEach(listener => listener());
}

export const dynamicTechniqueSectionsStore = {
  read: readDynamicExclusionsRaw,
  serialized: () => {
    readDynamicExclusionsRaw();
    return cachedDynamicSerialized || '{}';
  },
  subscribe: (listener: () => void) => {
    dynamicSectionListeners.add(listener);
    return () => { dynamicSectionListeners.delete(listener); };
  },
};

export function extractSnapshotSections(text: string | undefined): string[] {
  if (!text) return [];
  const seen = new Set<string>();
  const titles: string[] = [];
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    const match = /^(?:\[([^\[\]]+)\]|【([^【】]+)】)$/.exec(trimmed);
    if (!match) continue;
    const title = (match[1] ?? match[2] ?? '').trim();
    if (!title || title.length > 48 || seen.has(title)) continue;
    seen.add(title);
    titles.push(title);
  }
  return titles;
}

export function listTechniqueSectionChoices(module: string, snapshotText?: string): {
  moduleKey: string;
  titles: string[];
  staticTitles: readonly string[];
  selected: string[];
  customized: boolean;
} {
  const moduleKey = techniqueContentModule(module);
  const staticTitles = TECHNIQUE_CONTENT_SECTIONS[moduleKey] || [];
  const dynamicTitles = extractSnapshotSections(snapshotText);
  const titles = [...staticTitles];
  for (const title of dynamicTitles) {
    if (!titles.includes(title)) titles.push(title);
  }
  const staticSettings = techniqueContentStore.read();
  const dynamicExcluded = new Set(readDynamicExclusionsRaw()[moduleKey] || []);
  const selected = titles.filter(title => {
    if (staticTitles.includes(title)) {
      return Boolean(staticSettings[`${moduleKey}:${title}`]);
    }
    return !dynamicExcluded.has(title);
  });
  const staticCustomized = staticTitles.some(title => {
    const def = !DEFAULT_OFF_SECTIONS[moduleKey]?.includes(title);
    return Boolean(staticSettings[`${moduleKey}:${title}`]) !== def;
  });
  const customized = staticCustomized || dynamicExcluded.size > 0;
  return { moduleKey, titles, staticTitles, selected, customized };
}

export function hasCustomTechniqueContent(module: string): boolean {
  const moduleKey = techniqueContentModule(module);
  const staticTitles = TECHNIQUE_CONTENT_SECTIONS[moduleKey] || [];
  const staticSettings = techniqueContentStore.read();
  const staticCustomized = staticTitles.some(title => {
    const def = !DEFAULT_OFF_SECTIONS[moduleKey]?.includes(title);
    return Boolean(staticSettings[`${moduleKey}:${title}`]) !== def;
  });
  if (staticCustomized) return true;
  return (readDynamicExclusionsRaw()[moduleKey] || []).length > 0;
}

export function toggleTechniqueSection(module: string, title: string, enabled: boolean): void {
  const moduleKey = techniqueContentModule(module);
  const staticTitles = TECHNIQUE_CONTENT_SECTIONS[moduleKey] || [];
  if (staticTitles.includes(title)) {
    techniqueContentStore.save({ [`${moduleKey}:${title}`]: enabled });
    return;
  }
  const current = { ...readDynamicExclusionsRaw() };
  const set = new Set(current[moduleKey] || []);
  if (enabled) set.delete(title);
  else set.add(title);
  current[moduleKey] = [...set];
  writeDynamicExclusions(current);
}

export function setAllTechniqueSections(module: string, titles: readonly string[], enabled: boolean): void {
  const moduleKey = techniqueContentModule(module);
  const staticTitles = TECHNIQUE_CONTENT_SECTIONS[moduleKey] || [];
  const staticPatch: Record<string, boolean> = {};
  const dynamicNext: string[] = [];
  for (const title of titles) {
    if (staticTitles.includes(title)) {
      staticPatch[`${moduleKey}:${title}`] = enabled;
    } else if (!enabled) {
      dynamicNext.push(title);
    }
  }
  if (Object.keys(staticPatch).length) techniqueContentStore.save(staticPatch);
  const current = { ...readDynamicExclusionsRaw() };
  current[moduleKey] = dynamicNext;
  writeDynamicExclusions(current);
}

export function resetTechniqueSections(module: string): void {
  const moduleKey = techniqueContentModule(module);
  const staticTitles = TECHNIQUE_CONTENT_SECTIONS[moduleKey] || [];
  if (staticTitles.length) {
    const patch: Record<string, boolean> = {};
    for (const title of staticTitles) {
      patch[`${moduleKey}:${title}`] = !DEFAULT_OFF_SECTIONS[moduleKey]?.includes(title);
    }
    techniqueContentStore.save(patch);
  }
  const current = { ...readDynamicExclusionsRaw() };
  if (current[moduleKey]?.length) {
    delete current[moduleKey];
    writeDynamicExclusions(current);
  }
}

export function extractNamedSection(text: string, sectionTitle: string): string | null {
  if (!text || !sectionTitle.trim()) return null;
  const target = sectionTitle.trim();
  const lines = text.split('\n');
  let capturing = false;
  const collected: string[] = [];
  for (const line of lines) {
    const match = /^(?:\[([^\[\]]+)\]|【([^【】]+)】)$/.exec(line.trim());
    if (match) {
      const heading = (match[1] ?? match[2] ?? '').trim();
      if (capturing) break;
      if (heading === target) {
        capturing = true;
        collected.push(line);
        continue;
      }
    } else if (capturing) {
      collected.push(line);
    }
  }
  const joined = collected.join('\n').trim();
  return joined || null;
}

/** Project output at the point of use; keep the original calculation and cache intact. */
export function filterTechniqueContent(module: string, text: string): string {
  module = techniqueContentModule(module);
  const sections = TECHNIQUE_CONTENT_SECTIONS[module] || [];
  const settings = techniqueContentStore.read();
  const excluded = new Set(sections.filter(title => !settings[`${module}:${title}`]));
  for (const title of readDynamicExclusionsRaw()[module] || []) {
    excluded.add(title);
  }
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

import { TECHNIQUE_METADATA } from "../domainRegistry";
import type { ModuleDefinition } from "../types";
import { TECHNIQUE_MENU, type MenuGroup, type TechniqueMenuItem } from "./techniqueMenu";

export interface TechniquePlainGuideEntry {
  summary: string;
  beginner?: boolean;
  dailyKeywords: string;
}

const TECHNIQUE_PLAIN_GUIDE: Record<string, TechniquePlainGuideEntry> = {
  astrochart: {
    summary: "看性格潜能与人生主线",
    beginner: true,
    dailyKeywords: "性格 天赋 感情 恋爱 桃花 工作 事业 星座 上升",
  },
  direction: {
    summary: "查今年流年运势起伏",
    dailyKeywords: "今年运势 流年 明年运势 月运 运势变化 工作 跳槽",
  },
  bazi: {
    summary: "看一生格局与流年财运",
    beginner: true,
    dailyKeywords: "工作 跳槽 升职 财运 赚钱 创业 感情 婚姻 桃花 今年运势 流年 明年运势",
  },
  ziwei: {
    summary: "看十二宫人生细节走势",
    beginner: true,
    dailyKeywords: "工作 跳槽 升职 财运 赚钱 创业 感情 恋爱 婚姻 桃花 今年运势 流年",
  },
  guolao: {
    summary: "古法星象看一生贵人运",
    dailyKeywords: "工作 升职 财运 事业 贵人 前程 命运",
  },
  indiachart: {
    summary: "印度古占看业力与大运",
    dailyKeywords: "宿命 大运 事业 婚姻 转折 今年运势",
  },
  auxchart: {
    summary: "深入看分盘与隐藏细节",
    dailyKeywords: "进阶 细节 谐波 中点 人生课题 性格深挖",
  },
  relativechart: {
    summary: "测两人恋爱合拍与默契",
    beginner: true,
    dailyKeywords: "感情 恋爱 桃花 婚姻 复合 配对 默契 合盘 相处 分手",
  },
  shusuan: {
    summary: "易数推演测一生关键运",
    dailyKeywords: "工作 事业 财运 赚钱 创业 流年 人生转折",
  },
  mingother: {
    summary: "九星命数换个角度看己",
    dailyKeywords: "性格 灵数 能量 运势 自我探索",
  },
  sanshiunited: {
    summary: "三大古术合参决断大事",
    dailyKeywords: "迷茫 选择 能不能成 重大决策 合作 风险",
  },
  liureng: {
    summary: "推演人情世故与事态走向",
    dailyKeywords: "迷茫 选择 失物 能不能成 人际 合作 官司 出行",
  },
  dunjia: {
    summary: "挑时机定方位谋划决策",
    dailyKeywords: "迷茫 选择 失物 能不能成 谈判 面试 方位 时机",
  },
  guazhan: {
    summary: "针对具体小事占问吉凶",
    beginner: true,
    dailyKeywords: "迷茫 选择 失物 能不能成 考试 面试 找东西 短期结果",
  },
  taiyi: {
    summary: "宏观看年度大势与气候",
    dailyKeywords: "大势 今年运势 明年运势 宏观 趋势",
  },
  jieqichart: {
    summary: "看节气交节能量与年运",
    dailyKeywords: "节气 换季 今年运势 流年 运势 养生 挑好日子",
  },
  fengshui: {
    summary: "看户型朝向与居住气场",
    dailyKeywords: "搬家 装修 买房 租房 办公桌 朝向 布局 好日子",
  },
  tarot: {
    summary: "抽牌看当前困惑与建议",
    beginner: true,
    dailyKeywords: "感情 恋爱 复合 桃花 迷茫 选择 能不能成 工作 跳槽 心情",
  },
  cnyibu: {
    summary: "日常测字抽签快速解惑",
    dailyKeywords: "迷茫 选择 能不能成 测字 抽签 今日提示 问事",
  },
  aianalysis: {
    summary: "结合盘面自由提问与解读",
    dailyKeywords: "解盘 问答 分析 提问 总结 建议",
  },
  planetarium: {
    summary: "3D 漫游实时天球星空",
    beginner: true,
    dailyKeywords: "星空 天象 月相 星座 星官 观星 科普 天文",
  },
  calendar: {
    summary: "查每日宜忌黄历与节气",
    beginner: true,
    dailyKeywords: "搬家 结婚 领证 开业 装修 出行 好日子 黄历 宜忌 节气",
  },
  cntradition: {
    summary: "查阅古代历法与术语规则",
    dailyKeywords: "古籍 术语 规则 查表 口诀 历法 知识库",
  },
  xuanshi: {
    summary: "漫游中外星象术数简史",
    dailyKeywords: "历史 文化 起源 天文史 典故 科普 故事",
  },
  astrochart3D: {
    summary: "立体看行星轨迹与落宫",
    dailyKeywords: "3D 星盘 天球 行星 相位 立体 星空",
  },
  astrodata: {
    summary: "翻阅名人档案与星盘库",
    dailyKeywords: "名人 案例 参考 历史人物 档案",
  },
  zeri: {
    summary: "结婚搬家挑黄道好日子",
    dailyKeywords: "搬家 结婚 领证 开业 装修 出行 好日子 吉日 吉时 领证日期",
  },
  dianji: {
    summary: "翻阅 186 种术数古籍原文与全文检索",
    beginner: true,
    dailyKeywords: "典籍 古籍 书库 检索 渊海子平 三命通会 滴天髓 奇门 六壬 紫微 原文 批注",
  },
  verify: {
    summary: "用精确统计检验断语命题与事盘回访",
    dailyKeywords: "验证 统计 检验 命题 显著性 Fisher 事盘 回访 命中率 预注册",
  },
};

export function techniquePlainGuide(menuId: string): TechniquePlainGuideEntry | undefined {
  return TECHNIQUE_PLAIN_GUIDE[menuId];
}

export const TECHNIQUE_DIRECTORY_GROUPS = [
  { id: "命", icon: "natalWheel", label: "命盘与推运" },
  { id: "卜", icon: "hexagram", label: "易与三式" },
  { id: "工具", icon: "planetariumDome", label: "工具工作台" },
] as const;

export const SMALL_TOOLS_DIRECTORY_ID = "smalltools";

export interface TechniqueDirectoryEntry {
  id: string;
  kind: string;
  label: string;
  group: MenuGroup;
  description?: string;
  plainSummary?: string;
  beginner?: boolean;
  keywords: string;
  menu?: TechniqueMenuItem;
}

const DIRECTORY_LABELS: Record<string, string> = {
  mingother: "其他命理",
  cnyibu: "其他易卜",
};

function moduleSearchTerms(kind: string, module: ModuleDefinition | undefined) {
  const metadata = TECHNIQUE_METADATA[kind];
  return [module?.label, module?.description, metadata?.tag, metadata?.subTitle, metadata?.keywords]
    .filter(Boolean).join(" ");
}

/** 万象技法库与切换技法面板保持严格一致，返回 29 项规范入口。 */
export function techniqueDirectory(modules: readonly ModuleDefinition[]): TechniqueDirectoryEntry[] {
  const byKind = new Map(modules.map(module => [module.kind, module]));
  return TECHNIQUE_MENU.map(menu => {
    const kind = menu.kind ?? menu.id;
    const module = byKind.get(kind);
    // Module metadata describes a child only when it owns a distinct kind.
    const tabs = menu.subtabs?.map((tab, index, siblings) => {
      if (!tab.kind || siblings.some((sibling, other) => other !== index && sibling.kind === tab.kind)) return tab;
      const terms = moduleSearchTerms(tab.kind, byKind.get(tab.kind));
      return terms ? { ...tab, searchAliases: [tab.searchAliases, terms].filter(Boolean).join(" ") } : tab;
    });
    const label = DIRECTORY_LABELS[menu.id] ?? menu.label;
    const guide = TECHNIQUE_PLAIN_GUIDE[menu.id];
    const dailyKeywords = guide?.dailyKeywords ?? "";
    return {
      id: menu.id, kind, label, group: menu.group, menu: tabs ? { ...menu, subtabs: tabs } : menu,
      description: tabs?.length
        ? `${tabs.length} 个子技法`
        : menu.entryHint ?? module?.description,
      plainSummary: guide?.summary,
      beginner: guide?.beginner,
      keywords: `${menu.keywords ?? ""} ${moduleSearchTerms(kind, module)} ${dailyKeywords}`.trim(),
    } satisfies TechniqueDirectoryEntry;
  });
}

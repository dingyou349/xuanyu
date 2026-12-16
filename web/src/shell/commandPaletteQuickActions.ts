import type { IconName } from "../design/icons";
import { commercialFeaturesEnabled, communityEnabled } from "../cloudCapabilities";
import type { TechniqueMenuId } from "../design/techniqueMenu";
import type { AppearanceMode } from "./PrecisionTopRail";
import type { CommandCategory, PaletteItem } from "./commandPaletteCatalog";

export const SCOPE_OPTIONS: readonly { id: CommandCategory; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "technique", label: "技法" },
  { id: "glossary", label: "术语" },
  { id: "profile", label: "档案" },
  { id: "page", label: "页面" },
  { id: "action", label: "指令" },
];

export const FLAGSHIP_TECHNIQUES: readonly {
  menuId: TechniqueMenuId;
  title: string;
  subtitle: string;
  icon: IconName;
  kind: string;
}[] = [
  { menuId: "bazi", title: "四柱八字", subtitle: "四柱干支、十神格局与大运流年", icon: "baziPillars", kind: "bazi" },
  { menuId: "ziwei", title: "紫微斗数", subtitle: "十二宫方盘、三方四正与四化飞星", icon: "ziweiGrid", kind: "ziwei" },
  { menuId: "astrochart", title: "西洋占星", subtitle: "本命星盘、相位隔离与游标校时", icon: "astroChart", kind: "astrology" },
  { menuId: "guolao", title: "七政四余", subtitle: "果老星宗、政余曜度与流年行限", icon: "qizhengWheel", kind: "qizhengkin" },
  { menuId: "dunjia", title: "奇门遁甲", subtitle: "即时排局、九星八门与用神推演", icon: "qimenGrid", kind: "qimen" },
  { menuId: "liureng", title: "大六壬", subtitle: "天地盘、四课三传与神将课体", icon: "liurenPlate", kind: "liureng-gods" },
];

export const SPATIAL_PAGES: readonly {
  page: string;
  title: string;
  subtitle: string;
  icon: IconName;
  keywords: string;
}[] = [
  { page: "home", title: "星台同屏对照主界面", subtitle: "AI 问策 × 实时星象仪同屏对照", icon: "home", keywords: "星台 观象 首页 home observatory dual core ai" },
  { page: "ai", title: "全屏问策工作室", subtitle: "多技法合参与深度推演对话工作台", icon: "ai", keywords: "问策 AI 智算 对话 解读 studio chat oracle" },
  ...(communityEnabled() ? [{ page: "community", title: "星社 · 活盘研习与隐私合盘", subtitle: "活盘共研、盲测挑战、每日天象共鸣墙与好友隐私合盘", icon: "sparkle" as IconName, keywords: "星社 社区 论坛 活盘 盲测 共鸣 隐私合盘 community xingshe social synastry" }] : []),
  { page: "techniques", title: "万象完整技法库", subtitle: "浏览全部命理、象数与辅助术数目录", icon: "grid", keywords: "万象 技法库 目录 全部 techniques catalog" },
  { page: "planetarium", title: "3D 实时天文馆", subtitle: "三维天球、二十八宿与行星实时天象", icon: "planetariumDome", keywords: "天文馆 星空 3D 星象仪 天球 planetarium sky" },
  { page: "xuanshi", title: "中国玄学史", subtitle: "历代天象、术数脉络与史料时间线", icon: "book", keywords: "玄学史 玄史 历史 典籍 时间线 xuanshi history" },
  { page: "astrodata", title: "名人星盘数据库", subtitle: "检索历史名人命例与精准生辰资料", icon: "database", keywords: "名人 数据库 命例 星盘库 astrodata rodden celebrity" },
  { page: "dianji", title: "典籍古籍书库", subtitle: "186 种术数古籍全文检索、繁简互通与双层校勘阅读", icon: "book", keywords: "典籍 古籍 书库 检索 渊海子平 三命通会 滴天髓 dianji classics library" },
  { page: "verify", title: "命题验证与事盘回访", subtitle: "精准统计假设检验、分层对比与事盘回访统计", icon: "success", keywords: "验证 统计 检验 命题 显著性 Fisher 事盘 回访 verify statistics" },
  { page: "lidian", title: "节气通书", subtitle: "二十四节气、七十二候与历典博物", icon: "compass", keywords: "历典 节气 通书 黄历 宜忌 lidian solar term" },
  { page: "history", title: "命盘存档", subtitle: "已保存的本地与云端命盘记录", icon: "folder", keywords: "存档 历史 命盘列表 我的命盘 history archive" },
  { page: "profile", title: "个人中心与设置", subtitle: "生辰档案管理、偏好与账号设置", icon: "user", keywords: "个人中心 我的 设置 档案 profile settings" },
  ...(commercialFeaturesEnabled() ? [{ page: "member", title: "美学工坊与会员中心", subtitle: "典藏皮肤试穿买断、语音音色、AI 订阅与长效加油包", icon: "ai" as IconName, keywords: "美学工坊 皮肤 主题 音色 会员 订阅 加油包 商城 member store cosmetic" }] : []),
];

export function buildQuickActionItems(params: {
  commandShortcutLabel: string;
  isApplePlatform: boolean;
  activeAppearance?: AppearanceMode;
  defaultViewMode: "plain" | "pro";
  setDefaultViewModeAll: (mode: "plain" | "pro") => void;
  execute: (fn: () => void) => void;
  onNavigatePage: (page: string) => void;
  onSelectAppearance: (mode: AppearanceMode) => void;
  onQuickCastQimen: () => void;
  onOpenTools: () => void;
  onNewChart: () => void;
  onOpenTechniquePicker?: () => void;
}): PaletteItem[] {
  const {
    commandShortcutLabel,
    isApplePlatform,
    activeAppearance,
    defaultViewMode,
    setDefaultViewModeAll,
    execute,
    onNavigatePage,
    onSelectAppearance,
    onQuickCastQimen,
    onOpenTools,
    onNewChart,
    onOpenTechniquePicker,
  } = params;

  const quickActions: Omit<PaletteItem, "category" | "section">[] = [
    {
      id: "action:new-profile",
      title: "新建生辰档案",
      subtitle: "录入本人或亲友出生时间与出生地点建立新档案",
      icon: "user",
      badge: "建档",
      searchText: "新建生辰档案 新建档案 建档 添加档案 出生时间 new profile birth",
      scoreBoost: 9,
      run: () =>
        execute(() => {
          const evt = new CustomEvent("xuanyu:open-new-profile", { cancelable: true });
          window.dispatchEvent(evt);
          if (!evt.defaultPrevented) {
            onNavigatePage("profile");
            requestAnimationFrame(() => {
              const btn = Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find((el) =>
                el.textContent?.includes("新建档案"),
              );
              btn?.click();
            });
          }
        }),
    },
    {
      id: "action:shortcuts",
      title: "查看快捷键 ?",
      subtitle: `全局导航、研盘切换与灵枢 ${commandShortcutLabel} 快捷键速查`,
      icon: "info",
      badge: "?",
      searchText: "查看快捷键 快捷键 键盘 keyboard shortcuts ?",
      scoreBoost: 7,
      run: () => execute(() => { window.dispatchEvent(new CustomEvent("xuanyu:open-shortcuts", { cancelable: true })); }),
    },
    {
      id: "action:reopen-onboarding",
      title: "重新打开新手引导",
      subtitle: "返回星台重温新手引导与默认读盘方式",
      icon: "sparkle",
      badge: "引导",
      searchText: "重新打开新手引导 新手 引导 入门 onboarding welcome guide",
      scoreBoost: 6,
      run: () =>
        execute(() => {
          onNavigatePage("home");
          window.dispatchEvent(new CustomEvent("xuanyu:reopen-onboarding"));
        }),
    },
    {
      id: "action:qimen",
      title: "奇门一键起局",
      subtitle: "按当前主档案时区此刻即时排布奇门遁甲",
      icon: "qimenGrid",
      badge: "即时",
      searchText: "奇门一键起局 奇门 遁甲 起局 qimen quick cast",
      scoreBoost: 8,
      run: () => execute(onQuickCastQimen),
    },
    {
      id: "action:new-chart",
      title: "新起命盘",
      subtitle: "以当前时刻创建临时起盘输入页",
      icon: "plus",
      badge: "排盘",
      searchText: "新起命盘 新命盘 新建 起盘 new chart",
      scoreBoost: 7,
      run: () => execute(onNewChart),
    },
    {
      id: "action:tools",
      title: "小工具箱",
      subtitle: "实用测算、真太阳时与民俗辅助工具",
      icon: "compass",
      badge: "工具",
      searchText: "小工具箱 小工具 工具箱 tools utility",
      scoreBoost: 5,
      run: () => execute(onOpenTools),
    },
    {
      id: "action:theme-ink",
      title: "切换松墨外观",
      subtitle: "深邃曜石底色与柔和鎏金刻度，适合沉浸专注",
      icon: "moon",
      badge: activeAppearance === "ink" ? "当前" : "外观",
      badgeActive: activeAppearance === "ink",
      searchText: "切换松墨 松墨 黑漆 暗房 曜石 暗色 深色 dark ink songmo obsidian theme",
      scoreBoost: 4,
      run: () => execute(() => onSelectAppearance("ink")),
    },
    {
      id: "action:theme-xuan",
      title: "切换宣纸外观",
      subtitle: "温润书房暖纸与玄青墨色，柔和耐读",
      icon: "sun",
      badge: activeAppearance === "xuan" ? "当前" : "外观",
      badgeActive: activeAppearance === "xuan",
      searchText: "切换宣纸 宣纸 宋刻 浅色 亮色 light paper xuan theme",
      scoreBoost: 4,
      run: () => execute(() => onSelectAppearance("xuan")),
    },
    {
      id: "action:theme-snow",
      title: "切换素白外观",
      subtitle: "纯净明亮的画廊白布，清晰层级与强光阅读首选",
      icon: "image",
      badge: activeAppearance === "snow" ? "当前" : "外观",
      badgeActive: activeAppearance === "snow",
      searchText: "切换素白 素白 纯白 浅色 亮色 light snow white alabaster theme",
      scoreBoost: 4,
      run: () => execute(() => onSelectAppearance("snow")),
    },
    {
      id: "action:identity-plain",
      title: "全站默认：简明解读",
      subtitle: "所有排盘板块默认呈现白话释义与读盘导览",
      icon: "sparkle",
      badge: defaultViewMode === "plain" ? "当前" : "偏好",
      badgeActive: defaultViewMode === "plain",
      searchText: "简明解读 小白 新手 默认模式 plain beginner mode",
      scoreBoost: 4,
      run: () => execute(() => setDefaultViewModeAll("plain")),
    },
    ...(onOpenTechniquePicker
      ? [
          {
            id: "action:technique-picker",
            title: "打开技法全览切换台",
            subtitle: "按分类与场景浏览全部 29 项技法及子技法",
            icon: "grid" as IconName,
            badge: isApplePlatform ? "⌥T" : "Alt+T",
            searchText: "切换技法 全览 技法目录 排盘切换 Launchpad technique picker",
            scoreBoost: 12,
            run: () => execute(onOpenTechniquePicker),
          },
        ]
      : []),
    {
      id: "action:identity-pro",
      title: "全站默认：专业研盘",
      subtitle: "所有排盘板块默认展开完整数据表与专业细节",
      icon: "grid",
      badge: defaultViewMode === "pro" ? "当前" : "偏好",
      badgeActive: defaultViewMode === "pro",
      searchText: "专业研盘 专业 高级 默认模式 pro expert mode",
      scoreBoost: 4,
      run: () => execute(() => setDefaultViewModeAll("pro")),
    },
  ];

  return quickActions.map((action) => ({ ...action, category: "action", section: "快捷指令" }));
}

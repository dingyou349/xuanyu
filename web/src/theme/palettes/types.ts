/**
 * Web 运行时主题结构：通用语义色来自共享令牌，图表和技法色由调色板维护。
 * 历史 ID 可以传入调用边界，解析后映射到现行的 ink 或 paper。
 */

export type BuiltinThemeId = "ink" | "paper";
export type ThemeId = BuiltinThemeId | (string & {});

export interface ThemeMeta {
  id: ThemeId;
  name: string; // 中文显示名
  enName: string; // 英文名
  title: string; // 完整标题提示
  icon: string; // 图标或标识
  isDark: boolean; // 是否为暗黑基底
  description?: string;
}

export interface ThemeBrandTokens {
  primary: string;
  primaryLight: string;
  primaryDeep: string;
  primaryGlow: string;
  gradient: string;
  accent: string;
  glowButtonShadow: string;
}

export interface ThemeSurfaceTokens {
  bgSpace: string;
  bgCanvas: string;
  bgSurface: string;
  bgSurfaceElevated: string;
  bgSurfaceHover: string;
  bgInput: string;
  bgGlassCard: string;
  borderSubtle: string;
  borderHairline: string;
  borderPrimary: string;
  borderPrimaryGlow: string;
  // 液态玻璃拟态特性 Token
  glassSurfaceBg: string;
  glassSheen: string;
  glassSpecularBorder: string;
  glassRimColor: string;
  glassElevationShadow: string;
  // 侧边栏/导航条
  bgSidebar: string;
  bgSidebarMobile: string;
  borderSidebar: string;
  shadowSidebar: string;
}

export interface ThemeTextTokens {
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  textMuted: string;
  textAccent: string;
}

export interface ThemeChartTokens {
  wheelBg: string; // 占星盘/罗盘背景渐变
  centerDisc: string; // 中央相位核/星盘轴心填充
  ringStroke: string; // 外环与主要轨道主描边
  ringStrokeSubtle: string; // 次级描边、细分刻度圈
  horizonAxis: string; // Asc-Desc 地平线高亮强调色
  meridianAxis: string; // MC-IC 子午线强调色
  houseSpoke: string; // 宫位分隔辐条色
  houseNum: string; // 宫位序号数字色
  degText: string; // 黄经主度数文字色
  minText: string; // 黄经分数文字色
  retroColor: string; // 行星逆行符号色
  // 相位线配色
  aspectConjunction: string;
  aspectOpposition: string;
  aspectTrine: string;
  aspectSquare: string;
  aspectSextile: string;
}

export interface ThemeTechniqueTokens {
  // 八字五行与干支
  baziWood: string;
  baziFire: string;
  baziEarth: string;
  baziMetal: string;
  baziWater: string;
  baziInteraction: string;
  // 紫微斗数
  ziweiMajorStar: string;
  ziweiMinorStar: string;
  ziweiPalaceBg: string;
  ziweiBorder: string;
  // 奇门遁甲
  qimenGate: string;
  qimenStar: string;
  qimenDeity: string;
  // 六爻易道
  liuyaoYang: string;
  liuyaoYin: string;
  // 通用面板容器
  panelBg: string;
  panelBorder: string;
  chipBg: string;
  chipBorder: string;
}

export interface ThemeAppleHigTokens {
  bgGrouped: string;
  bgCard: string;
  bgControl: string;
  bgPopover: string;
  borderSpecular: string;
  borderActive: string;
  separator: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  shadowPopover: string;
  hoverBg: string;
}

export interface ThemeDefinition {
  meta: ThemeMeta;
  brand: ThemeBrandTokens;
  surface: ThemeSurfaceTokens;
  text: ThemeTextTokens;
  chart: ThemeChartTokens;
  technique: ThemeTechniqueTokens;
  appleHig?: Partial<ThemeAppleHigTokens>;
}


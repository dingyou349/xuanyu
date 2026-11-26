// ChuangChart 仅使用 AstroColor.Stroke（绘图颜色）；本 shim 提供同值常量，
// 使三传算法与原版 ChuangChart 代码逐字一致，且不引入原版 20 个配色模块。
export const AstroColor = {
  Stroke: '#cbd5e1',
  Fill: '#0b1220',
  Red: '#ef4444',
  Green: '#10b981',
  Blue: '#38bdf8',
  Gold: '#d4af37',
};

export const LIST_SIGNS = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
// 七政星曜 id：与原版 constants/AstroConst.js 的同名常量逐字一致（右栏七政/上下文取太阳月亮用）。
export const SUN = "Sun";
export const MOON = "Moon";
export const MERCURY = "Mercury";
export const VENUS = "Venus";
export const MARS = "Mars";
export const JUPITER = "Jupiter";
export const SATURN = "Saturn";
// 原版 AstroColor 为不同星座/元素提供颜色；算法路径不使用，绘图路径给出稳定回退。
AstroColor.SignFill = Object.fromEntries(LIST_SIGNS.map((s) => [s, '#94a3b8']));
for (const s of LIST_SIGNS) AstroColor[s] = '#94a3b8';

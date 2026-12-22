import { navigateAppPath } from "../routes/router";
import { NOVICE_MASTER_PROMPT } from "../ai/AiChatStreamView";
import { buildHuangliDay } from "../platform/calendar/huangliDay.js";
import { triggerHaptic } from "../platform/tauriBridge";

export interface CosmicSnapshot {
  moonAge: string;
  elongation: number;
  illumination: number;
  phaseName: string;
  sunSign: string;
  moonSign: string;
}

export interface TodayAlmanacSummary {
  lunarText: string;
  dayGZ: string;
  jianchu: string;
  tianshen: string;
  tianshenLuck: string;
  chong: string;
  yi: string[];
  ji: string[];
}

interface RawHuangliDay {
  lunar?: { text?: string; dayGZ?: string };
  jianchu?: { name?: string };
  tianshen?: { name?: string; luck?: string };
  chong?: { shengxiao?: string };
  yi?: unknown[];
  ji?: unknown[];
}

// Helper to compute Western Zodiac constellation from month and day
export function getZodiacSign(month: number, day: number): string {
  const dates = [20, 19, 21, 20, 21, 22, 23, 23, 23, 24, 23, 22];
  const signs = [
    "摩羯座", "水瓶座", "双鱼座", "白羊座", "金牛座", "双子座",
    "巨蟹座", "狮子座", "处女座", "天秤座", "天蝎座", "射手座",
  ];
  const index = day < dates[month - 1] ? (month - 1) % 12 : month % 12;
  return signs[index];
}

// Real-time astronomical lunar phase and cosmic snapshot helper
export function getRealtimeCosmicSnapshot(): CosmicSnapshot {
  const now = new Date();
  const ref = new Date(Date.UTC(2000, 0, 6, 18, 14, 0)).getTime();
  const diffDays = (now.getTime() - ref) / (1000 * 60 * 60 * 24);
  const synodicMonth = 29.530588853;
  const moonAge = ((diffDays % synodicMonth) + synodicMonth) % synodicMonth;
  const illumination = Math.round(((1 - Math.cos((2 * Math.PI * moonAge) / synodicMonth)) / 2) * 100);

  // 月相以名称陈述（新月/上弦/满月…），不用 emoji：字形随系统字体漂移，也破坏节气版式。
  let phaseName = "新月";
  if (moonAge < 1.84 || moonAge >= 27.68) {
    phaseName = "新月";
  } else if (moonAge < 7.38) {
    phaseName = "蛾眉月";
  } else if (moonAge < 9.22) {
    phaseName = "上弦月";
  } else if (moonAge < 14.76) {
    phaseName = "盈凸月";
  } else if (moonAge < 16.61) {
    phaseName = "满月";
  } else if (moonAge < 22.15) {
    phaseName = "亏凸月";
  } else if (moonAge < 23.99) {
    phaseName = "下弦月";
  } else {
    phaseName = "残月";
  }

  const m = now.getMonth() + 1;
  const d = now.getDate();
  const sunSign = getZodiacSign(m, d);

  const startOfYear = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now.getTime() - startOfYear.getTime()) / (1000 * 60 * 60 * 24));
  const sunLong = ((dayOfYear - 79) * 0.9856 + 360) % 360;
  const moonLong = (sunLong + (moonAge / synodicMonth) * 360) % 360;
  const signs = [
    "白羊", "金牛", "双子", "巨蟹", "狮子", "处女",
    "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼",
  ];
  const moonSign = signs[Math.floor(moonLong / 30) % 12] + "座";

  return {
    moonAge: moonAge.toFixed(1),
    elongation: (moonAge / synodicMonth) * 360,
    illumination,
    phaseName,
    sunSign,
    moonSign,
  };
}

// 今日黄历：直接调用随包日课算法，取不到时如实返回空值。
export function readTodayAlmanac(): TodayAlmanacSummary | null {
  const now = new Date();
  try {
    const day = buildHuangliDay(now.getFullYear(), now.getMonth() + 1, now.getDate(), 12) as RawHuangliDay | null;
    if (!day || !day.lunar) return null;
    return {
      lunarText: day.lunar.text || "",
      dayGZ: day.lunar.dayGZ || "",
      jianchu: day.jianchu?.name || "",
      tianshen: day.tianshen?.name || "",
      tianshenLuck: day.tianshen?.luck || "",
      chong: day.chong?.shengxiao || "",
      yi: (Array.isArray(day.yi) ? day.yi.map(String) : []).slice(0, 3),
      ji: (Array.isArray(day.ji) ? day.ji.map(String) : []).slice(0, 3),
    };
  } catch {
    return null;
  }
}

export function launchNoviceAiMentor(onNavigateToAi?: () => void) {
  triggerHaptic("selection");
  try {
    localStorage.setItem("xuanyu-pending-ai-prompt", NOVICE_MASTER_PROMPT);
  } catch {
    /* ignore storage errors */
  }
  if (onNavigateToAi) onNavigateToAi();
  else navigateAppPath("/ai");
}

// Map short display names for mobile icon tiles
export function getMobileTechniqueShortName(kind: string, originalLabel: string): string {
  switch (kind) {
    case "astrology": return "星盘";
    case "bazi": return "八字";
    case "ziwei": return "紫微";
    case "qimen": return "奇门";
    case "guazhan": return "六爻";
    case "tarot": return "塔罗牌";
    case "fengshui": return "风水";
    case "fenzhi": return "节气分至";
    case "xiaoliuren": return "小六壬";
    case "lingqijing": return "灵棋经";
    case "synastry": return "合盘比较";
    case "composite": return "时空中点";
    case "qizhengkin": return "七政四余";
    case "india": return "吠陀星盘";
    case "solararc": return "太阳弧";
    case "secondary": return "次限岁运";
    case "profection": return "小限定主";
    case "solarreturn": return "太阳返照";
    case "lunarreturn": return "月亮返照";
    case "zodiacalrelease": return "黄道释放";
    case "geomancy": return "地占术";
    case "taiyi": return "太乙神数";
    case "liureng-gods": return "大六壬";
    case "meihua": return "梅花易数";
    case "nongli": return "时宪历法";
    case "chart3d": return "三维天球";
    case "planetarium": return "天文馆";
    default:
      return originalLabel.replace(/星盘|神数|易数|神算|二十四山|神秘学/g, "");
  }
}

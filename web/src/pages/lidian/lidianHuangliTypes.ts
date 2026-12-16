import type { AlmanacHourItem } from "./LidianHoursRibbon";

export interface HuangliNineStar {
  number: string;
  color: string;
  wuxing: string;
  position: string;
  name: string;
}

export interface HuangliYearGods {
  taisui?: { zhi?: string; dir?: string };
  suipo?: { zhi?: string; dir?: string };
  sansha?: { ju?: string; zhi?: string[]; dir?: string | null };
}

export interface HuangliDayData {
  input: { y: number; m: number; d: number; hour: number };
  solar: {
    ymd: string;
    week: string;
    festivals: string[];
  };
  lunar: {
    text: string;
    monthCn: string;
    dayCn: string;
    yearGZ: string;
    monthGZ: string;
    dayGZ: string;
    shengxiao: string;
    jieqi: string;
    jieqiTime: string;
  };
  yi: string[];
  ji: string[];
  jianchu?: { name: string; jx: string };
  huanghei?: { shen: string; dao: string; jx: string };
  tianshen?: { name: string; type: string; luck: string };
  xiu?: {
    name: string;
    xiang: string;
    zheng: string;
    animal: string;
    luck: string;
    jx: string;
  };
  pengzu?: { gan: string; zhi: string };
  jishen: string[];
  xiongsha: string[];
  chong?: { desc: string; shengxiao: string; sha: string };
  tai: string;
  positions?: {
    xi: string;
    fu: string;
    cai: string;
    yangGui: string;
    yinGui: string;
  };
  nayin: string;
  lu: string;
  nineStar: HuangliNineStar | null;
  hou: string;
  liuyao: string;
  yuexiang: string;
  shujiu: string | null;
  fu: string | null;
  times?: AlmanacHourItem[];
  yearGods: HuangliYearGods | null;
}

export interface DonggongDayData {
  y: number;
  m: number;
  d: number;
  dayGZ: string;
  dayZhi: string;
  monthName: string;
  monthNum: number;
  monthGroup: number | string;
  jianchu: string;
  zhi: string;
  text: string;
  jinshen?: { hit: boolean; xiu?: string; full?: string };
  sanxing: string | null;
  sansha?: { ju: string | null; zhi: string[]; dir: string | null };
  notes: string[];
  verdict?: { level: "good" | "bad" | "neutral"; text: string };
}

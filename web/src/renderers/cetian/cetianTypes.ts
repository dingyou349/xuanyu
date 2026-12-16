export type CetianPalace = {
  index: number;
  name: string;
  branch: number;
  branch_name: string;
  stem: number;
  stem_name: string;
  stars: string[];
  aux_stars: string[];
  brightness: Record<string, string>;
  sihua: Record<string, string>;
  da_xian: string;
  da_xian_start: number;
  flying_stars: Record<string, string>;
  patterns: string[];
};

export type CetianMissingSection = {
  section: string;
  reason: string;
  required?: string[];
};

export type CetianFullChart = {
  year: number | null;
  month: number | null;
  day: number | null;
  hour: number | null;
  minute: number | null;
  timezone: number | null;
  latitude: number | null;
  longitude: number | null;
  location_name: string;
  julian_day: number | null;
  gender: string;
  lunar_year: number;
  lunar_month: number;
  lunar_day: number;
  is_leap_month: boolean;
  lunar_year_stem: number;
  lunar_year_branch: number;
  hour_branch: number;
  ming_gong_branch: number;
  shen_gong_branch: number;
  wu_xing_ju: number;
  ziwei_branch: number;
  yin_yang: string;
  sihua: Record<string, string>;
  palaces: CetianPalace[];
  star_flight: Record<string, { from_branch: number; to_branch: number; nature: string }>;
  solar_term_influence: string | null;
  sanhe_groups: number[][];
  active_patterns: Array<{ name: string; stars: string[]; meaning: string; palace_branch: number }>;
  method: string;
  lunar_mode: string;
  star_order: string;
  shen_gong_mode: string;
  daxian_mode: string;
  brightness_school: string;
  completeCetianAvailable: boolean;
  coreChartAvailable: boolean;
  fullyCompleteCetianAvailable?: boolean;
  requiresVerifiedLunarBirthInput: boolean;
  lunar_input_source: string;
  lunar_conversion_performed: boolean;
  solar_term_source: string | null;
  missing_sections: CetianMissingSection[];
  hour_branch_name?: string;
  wu_xing_ju_name?: string;
  lunar_month_name?: string;
  lunar_day_name?: string;
  lunar_year_ganzhi?: string;
};

export type CetianPalaceRelation = "selected" | "opposite" | "trine" | "none";

export function cetianSanfangSizheng(branch: number): {
  selected: number;
  opposite: number;
  trines: [number, number];
} {
  const norm = ((branch % 12) + 12) % 12;
  return {
    selected: norm,
    opposite: (norm + 6) % 12,
    trines: [(norm + 4) % 12, (norm + 8) % 12],
  };
}

export function cetianPalaceRelation(branch: number, selectedBranch: number | null): CetianPalaceRelation {
  if (selectedBranch === null) return "none";
  const rel = cetianSanfangSizheng(selectedBranch);
  const norm = ((branch % 12) + 12) % 12;
  if (norm === rel.selected) return "selected";
  if (norm === rel.opposite) return "opposite";
  if (norm === rel.trines[0] || norm === rel.trines[1]) return "trine";
  return "none";
}

export type CetianSettings = {
  cetianGender: "male" | "female";
  cetianMethod: "book" | "kentang";
  cetianLunarMode: "sxtwl" | "classic";
  cetianStarOrder: "reverse" | "forward";
  cetianBrightnessSchool: "yiyu" | "quanji";
  cetianShenGongMode: "yizheng" | "literal";
  cetianDaxianMode: "yiyu" | "legacy";
  cetianTianluoMode: "benshu" | "zhongtian";
  cetianPalaceNameMode: "common" | "monk";
  cetianLiunianQishaMode: "shengshi" | "suishu";
  cetianLiunianYear: number;
  cetianCenterContent: "clean" | "bazi" | "full";
  cetianShowBrightness: boolean;
  cetianShowLiunian: boolean;
  cetianShowShensha: boolean;
  cetianShowZaYao: boolean;
  cetianShowDuanjue: boolean;
  cetianShowXiu: boolean;
  cetianShowBianyao: boolean;
  cetianShowSolarTerm: boolean;
  cetianShowWuXingJu: boolean;
  cetianShowSihua: boolean;
  cetianShowFlying: boolean;
};

export type CetianShiqiRow = { star: string; branch: number; text: string };
export type CetianLiunian = {
  zhuxu?: Record<string, number>;
  qisha?: Record<string, number>;
  feiku?: number;
  xiaoku?: number;
  shiqi?: CetianShiqiRow[];
};

export type CetianShenshaKey = "suiqian" | "suihou" | "niangan_benming" | "niangan_liunian" | "yuesha";
export type CetianShenshaRow = { name: string; branch: number };
export type CetianShensha = Partial<Record<CetianShenshaKey, CetianShenshaRow[]>>;

export type CetianBianyaoKey = "benming" | "liunian";
export type CetianBianyaoRow = { bianyao: string; yao: string };
export type CetianBianyao = Partial<Record<CetianBianyaoKey, CetianBianyaoRow[]>>;

export type CetianDaxianRow = {
  branch: number;
  branch_name?: string;
  range: string;
  palace: string;
  xian_name?: string;
  buwei?: string;
  ji?: boolean;
};
export type CetianTongxianRow = { age: number; palace: string; branch_name: string };
export type CetianXiongxianRow = { stars?: string[]; hit: string; ages: number[] | string; text: string };
export type CetianYunxian = {
  daxian?: CetianDaxianRow[];
  tongxian?: CetianTongxianRow[];
  xiongxian?: CetianXiongxianRow[];
};

export type CetianHuizhao = {
  sizheng?: number[];
  sanhe?: number[];
  duizhao?: number;
  per_palace?: Record<string, string[]>;
  note?: string;
};

export type CetianYinyangItem = {
  star: string;
  branch: number;
  yinyang: string;
  branch_name: string;
  gong_yinyang: string;
  verdict: string;
};

export type CetianNayin = { ganzhi: string; wuxing: string };
export type CetianDuanjueRow = { group: string; title: string; text: string };
export type CetianXinggeRow = { star: string; branch_name: string; jie: string; yunxian: string };

export type CetianAux = {
  zayao?: Record<string, number>;
  zayaoNotes?: unknown;
  liunian?: CetianLiunian;
  shensha?: CetianShensha;
  huizhao?: CetianHuizhao;
  yunxian?: CetianYunxian;
  bianyao?: CetianBianyao;
  yinyang?: { items?: CetianYinyangItem[] };
  nayin?: CetianNayin;
  xingge?: CetianXinggeRow[];
  ruyuan?: unknown;
  duanjue?: CetianDuanjueRow[];
};

export type CetianClassicChapter = { title: string; sections: { subtitle: string; body: string }[] };
export type CetianClassicsState =
  | { status: "idle" | "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; chapters: [string, CetianClassicChapter][] };

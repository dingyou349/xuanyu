import { isChinaHistoricalDST, searchRegions } from "../data/chinaRegions";

export interface SmartParsedProfile {
  name?: string;
  gender?: "male" | "female";
  category?: string;
  date?: string;
  time?: string;
  cityName?: string;
  longitude?: number;
  latitude?: number;
  zone?: string;
  isDst?: boolean;
  shichenNote?: string;
  matchedFields: string[];
}

const SHICHEN_MAP: Record<string, { hour: number; label: string }> = {
  子: { hour: 0, label: "子时 (00:00)" },
  丑: { hour: 2, label: "丑时 (02:00)" },
  寅: { hour: 4, label: "寅时 (04:00)" },
  卯: { hour: 6, label: "卯时 (06:00)" },
  辰: { hour: 8, label: "辰时 (08:00)" },
  巳: { hour: 10, label: "巳时 (10:00)" },
  午: { hour: 12, label: "午时 (12:00)" },
  未: { hour: 14, label: "未时 (14:00)" },
  申: { hour: 16, label: "申时 (16:00)" },
  酉: { hour: 18, label: "酉时 (18:00)" },
  戌: { hour: 20, label: "戌时 (20:00)" },
  亥: { hour: 22, label: "亥时 (22:00)" },
};

const CATEGORY_HINTS: readonly [RegExp, string][] = [
  [/自己|本人/, "自己"],
  [/家人|配偶|伴侣|父母|孩子|子女/, "家人"],
  [/朋友|好友|闺蜜|同学|同事/, "朋友"],
  [/客户|咨询|来访/, "客户"],
  [/长辈|老师|师长/, "长辈"],
  [/案例|命例|参考/, "案例"],
];

const pad2 = (n: number) => String(n).padStart(2, "0");

function validCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1800 || year > 2150 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return dt.getUTCFullYear() === year && dt.getUTCMonth() === month - 1 && dt.getUTCDate() === day;
}

/**
 * Parse natural Chinese / ISO profile snippets such as:
 *   "张三 1990年5月18日 10:30 杭州 男"
 *   "1998-08-18 09:15 上海 坤造 好友"
 *   "1988.12.03 辰时 北京海淀 女"
 */
export function parseSmartProfileText(input: string): SmartParsedProfile {
  const raw = input.trim();
  const result: SmartParsedProfile = { matchedFields: [] };
  if (!raw) return result;

  let rest = raw.replace(/[，,、;；\t\r\n]+/g, " ").replace(/\s+/g, " ").trim();

  // 1. Date: YYYY-MM-DD / YYYY/MM/DD / YYYY.MM.DD / YYYY年M月D日
  const datePatterns = [
    /(?<!\d)(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]?/,
    /(?<!\d)(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/,
  ];
  for (const re of datePatterns) {
    const m = re.exec(rest);
    if (m) {
      const y = Number(m[1]);
      const mo = Number(m[2]);
      const d = Number(m[3]);
      if (validCalendarDate(y, mo, d)) {
        result.date = `${y}-${pad2(mo)}-${pad2(d)}`;
        result.matchedFields.push("出生日期");
        if (isChinaHistoricalDST(result.date)) {
          result.isDst = true;
          result.matchedFields.push("历史夏令时");
        }
        rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`.trim();
        break;
      }
    }
  }

  // 2. Time: HH:MM(:SS) | HH点MM分 | 十二时辰
  const colonTime = /(?<!\d)([01]?\d|2[0-3])[:：]([0-5]\d)(?:[:：]([0-5]\d))?(?!\d)/.exec(rest);
  const cnTime = !colonTime
    ? /(上午|下午|晚上|凌晨|早上)?\s*([01]?\d|2[0-3])\s*[点时]\s*(?:([0-5]?\d)\s*分?|半)?/.exec(rest)
    : null;
  const shichenMatch = !colonTime && !cnTime ? /([子丑寅卯辰巳午未申酉戌亥])时/.exec(rest) : null;

  if (colonTime) {
    const h = Number(colonTime[1]);
    const mi = Number(colonTime[2]);
    const s = Number(colonTime[3] ?? "0");
    result.time = `${pad2(h)}:${pad2(mi)}:${pad2(s)}`;
    result.matchedFields.push("出生时间");
    rest = `${rest.slice(0, colonTime.index)} ${rest.slice(colonTime.index + colonTime[0].length)}`.trim();
  } else if (cnTime) {
    const period = cnTime[1] ?? "";
    let h = Number(cnTime[2]);
    if ((period === "下午" || period === "晚上") && h < 12) h += 12;
    if (period === "凌晨" && h === 12) h = 0;
    const mi = cnTime[0].includes("半") ? 30 : Number(cnTime[3] ?? "0");
    if (h >= 0 && h <= 23 && mi >= 0 && mi <= 59) {
      result.time = `${pad2(h)}:${pad2(mi)}:00`;
      result.matchedFields.push("出生时间");
      rest = `${rest.slice(0, cnTime.index)} ${rest.slice(cnTime.index + cnTime[0].length)}`.trim();
    }
  } else if (shichenMatch) {
    const info = SHICHEN_MAP[shichenMatch[1]];
    if (info) {
      result.time = `${pad2(info.hour)}:00:00`;
      result.shichenNote = info.label;
      result.matchedFields.push("时辰时间");
      rest = `${rest.slice(0, shichenMatch.index)} ${rest.slice(shichenMatch.index + shichenMatch[0].length)}`.trim();
    }
  }

  // 3. Gender: 乾造/男/♂ vs 坤造/女/♀
  const maleRe = /(?:^|\s)(乾造|男性|男生|男|♂)(?=\s|$)/;
  const femaleRe = /(?:^|\s)(坤造|女性|女生|女|♀)(?=\s|$)/;
  const mMale = maleRe.exec(rest);
  const mFemale = femaleRe.exec(rest);
  if (mMale) {
    result.gender = "male";
    result.matchedFields.push("性别");
    rest = rest.replace(maleRe, " ").trim();
  } else if (mFemale) {
    result.gender = "female";
    result.matchedFields.push("性别");
    rest = rest.replace(femaleRe, " ").trim();
  }

  // 4. Category hint
  const tokens = rest.split(/\s+/).filter(Boolean);
  const remainingTokens: string[] = [];
  for (const tok of tokens) {
    let matchedCat = false;
    if (!result.category) {
      for (const [re, cat] of CATEGORY_HINTS) {
        if (re.test(tok) && tok.length <= 4) {
          result.category = cat;
          result.matchedFields.push("分类");
          matchedCat = true;
          break;
        }
      }
    }
    if (!matchedCat) remainingTokens.push(tok);
  }

  // 5. City lookup against chinaRegions (try tokens from right to left, or combined pairs)
  const usedCityIdx = new Set<number>();
  for (let i = remainingTokens.length - 1; i >= 0; i -= 1) {
    const token = remainingTokens[i];
    if (token.length < 2) continue;
    const clean = token.replace(/^(出生(?:于|地)?[:：]?|在)/, "").replace(/[省市区县]$/, "");
    if (clean.length < 2) continue;
    // Try combined adjacent token (e.g. "北京 海淀")
    if (i > 0) {
      const pair = `${remainingTokens[i - 1]} ${token}`;
      const pairHits = searchRegions(pair);
      if (pairHits.length > 0 && pairHits[0].title.includes(clean)) {
        const best = pairHits[0];
        result.cityName = best.title;
        result.longitude = Number(best.lng.toFixed(4));
        result.latitude = Number(best.lat.toFixed(4));
        result.zone = best.zone;
        result.matchedFields.push("出生地点");
        usedCityIdx.add(i);
        usedCityIdx.add(i - 1);
        break;
      }
    }
    const hits = searchRegions(clean);
    if (hits.length > 0) {
      const exact = hits.find((h) => h.title.endsWith(clean) || h.title === clean) ?? hits[0];
      // Require the token to match the city/district/province cleanly so random person names don't falsely match
      const parts = exact.title.split(/\s+/);
      const isDirectMatch = parts.some((p) => p === clean || p === token || p.replace(/[省市区县]$/, "") === clean);
      if (isDirectMatch) {
        result.cityName = exact.title;
        result.longitude = Number(exact.lng.toFixed(4));
        result.latitude = Number(exact.lat.toFixed(4));
        result.zone = exact.zone;
        result.matchedFields.push("出生地点");
        usedCityIdx.add(i);
        break;
      }
    }
  }

  // 6. Remaining leading token(s) as profile name
  const nameTokens = remainingTokens
    .filter((_, idx) => !usedCityIdx.has(idx))
    .map((t) => t.replace(/^(姓名|名字|称呼)[:：]/, "").trim())
    .filter((t) => t.length > 0 && !/^(公历|阳历|生辰|出生)$/.test(t));
  if (nameTokens.length > 0) {
    result.name = nameTokens.join(" ").slice(0, 40);
    result.matchedFields.push("姓名");
  }

  return result;
}

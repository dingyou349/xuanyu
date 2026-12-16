import { computeLiurenCase } from "../../platform/liureng/compute";
import type { Chart } from "../../types";
import type {
  AstroBigThreeItem,
  AstroElementKey,
  AstroSignal,
  ElementScoreBar,
  GenericChip,
  GenericSignal,
} from "./chartFactSignals";

const ZODIAC_ORDER = [
  "白羊", "金牛", "双子", "巨蟹", "狮子", "处女",
  "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼",
] as const;

const ZH_SIGN: Record<string, string> = {
  Aries: "白羊", Taurus: "金牛", Gemini: "双子", Cancer: "巨蟹",
  Leo: "狮子", Virgo: "处女", Libra: "天秤", Scorpio: "天蝎",
  Sagittarius: "射手", Capricorn: "摩羯", Aquarius: "水瓶", Pisces: "双鱼",
  白羊座: "白羊", 金牛座: "金牛", 双子座: "双子", 巨蟹座: "巨蟹",
  狮子座: "狮子", 处女座: "处女", 天秤座: "天秤", 天蝎座: "天蝎",
  射手座: "射手", 摩羯座: "摩羯", 水瓶座: "水瓶", 双鱼座: "双鱼",
};

const SIGN_ELEMENT: Record<string, AstroElementKey> = {
  白羊: "fire", 狮子: "fire", 射手: "fire",
  金牛: "earth", 处女: "earth", 摩羯: "earth",
  双子: "air", 天秤: "air", 水瓶: "air",
  巨蟹: "water", 天蝎: "water", 双鱼: "water",
};

const ZH_PLANET: Record<string, string> = {
  Sun: "太阳", Moon: "月亮", Mercury: "水星", Venus: "金星", Mars: "火星",
  Jupiter: "木星", Saturn: "土星", Uranus: "天王", Neptune: "海王", Pluto: "冥王",
  Asc: "上升", ASC: "上升", MC: "中天",
};

const ZH_ASPECT: Record<string, string> = {
  Conjunction: "合", Opposition: "冲", Trine: "拱", Square: "刑", Sextile: "六合",
  合相: "合", 冲相: "冲", 拱相: "拱", 刑相: "刑", 六合: "六合",
  "0": "合", "60": "六合", "90": "刑", "120": "拱", "180": "冲",
};

const TRAD_TO_SIMP: Record<string, string> = {
  陰: "阴", 陽: "阳", 驚: "惊", 開: "开", 傷: "伤",
  兌: "兑", 離: "离", 宮: "宫", 門: "门", 輔: "辅",
  沖: "冲", 臺: "台", 氣: "气", 歲: "岁", 數: "数",
};

function toSimplifiedZh(raw: unknown): string {
  return String(raw ?? "").replace(/[陰陽驚開傷兌離宮門輔沖臺氣歲數]/g, (ch) => TRAD_TO_SIMP[ch] || ch);
}

const MAJOR_PLANET_KEYS = [
  "Sun", "Moon", "Mercury", "Venus", "Mars",
  "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
] as const;

function normalizeSign(raw: unknown, lon?: unknown): string {
  const s = String(raw ?? "").trim();
  if (s) return ZH_SIGN[s] || s.replace(/座$/, "");
  const n = Number(lon);
  if (Number.isFinite(n)) {
    const idx = Math.floor((((n % 360) + 360) % 360) / 30);
    return ZODIAC_ORDER[idx] || "";
  }
  return "";
}

function fmtDeg(val: unknown): string {
  const n = Number(val);
  if (!Number.isFinite(n)) return "";
  const inSign = ((n % 30) + 30) % 30;
  return `${Math.floor(inSign)}°`;
}

function fmtHouse(raw: unknown): string | undefined {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return `${raw}宫`;
  const m = String(raw ?? "").match(/(\d+)/);
  return m ? `${m[1]}宫` : undefined;
}

type JsonRecord = Record<string, unknown>;

function asRec(value: unknown): JsonRecord {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as JsonRecord) : {};
}

function asRecArray(value: unknown): JsonRecord[] {
  return Array.isArray(value)
    ? value.filter((item): item is JsonRecord => Boolean(item && typeof item === "object" && !Array.isArray(item)))
    : [];
}

function buildAstroObjectMap(res: JsonRecord): {
  byId: Map<string, JsonRecord>;
  houses: JsonRecord[];
} {
  const byId = new Map<string, JsonRecord>();
  const chartNode = asRec(res.chart);
  const rawObjects: JsonRecord[] = Array.isArray(chartNode.objects)
    ? asRecArray(chartNode.objects)
    : Array.isArray(res.objects)
      ? asRecArray(res.objects)
      : res.objects && typeof res.objects === "object"
        ? Object.entries(asRec(res.objects)).map(([k, v]) => ({ id: k, ...asRec(v) }))
        : res.planets && typeof res.planets === "object"
          ? Object.entries(asRec(res.planets)).map(([k, v]) => ({ id: k, ...asRec(v) }))
          : [];

  for (const item of rawObjects) {
    const id = String(item.id || item.name || "").trim();
    if (!id) continue;
    byId.set(id, item);
    byId.set(id.toLowerCase(), item);
  }

  const rawHouses: JsonRecord[] = Array.isArray(chartNode.houses)
    ? asRecArray(chartNode.houses)
    : Array.isArray(res.houses)
      ? asRecArray(res.houses)
      : res.houses && typeof res.houses === "object"
        ? Object.entries(asRec(res.houses)).map(([k, v]) => ({ id: k, ...asRec(v) }))
        : [];

  return { byId, houses: rawHouses };
}

function extractTightAspects(res: JsonRecord): string[] {
  const pairs: Array<{ p1: string; p2: string; asp: string; orb: number }> = [];
  const seen = new Set<string>();
  const coreSet = new Set<string>([...MAJOR_PLANET_KEYS, "Asc", "ASC", "MC"]);

  const pushPair = (p1: string, p2: string, aspRaw: unknown, orbRaw: unknown) => {
    const asp = ZH_ASPECT[String(aspRaw ?? "")];
    if (!asp || !coreSet.has(p1) || !coreSet.has(p2) || p1 === p2) return;
    const key = `${[p1, p2].sort().join(":")}:${asp}`;
    if (seen.has(key)) return;
    seen.add(key);
    const orb = Math.abs(Number(orbRaw));
    pairs.push({ p1, p2, asp, orb: Number.isFinite(orb) ? orb : 99 });
  };

  if (Array.isArray(res.aspects)) {
    for (const rawAspect of res.aspects) {
      const a = asRec(rawAspect);
      if (a.name1 && a.name2 && a.aspect !== undefined) {
        pushPair(String(a.name1), String(a.name2), a.aspect, a.orb);
      }
    }
  } else {
    const normalAsp = asRec(asRec(res.aspects).normalAsp);
    for (const [body, rawBuckets] of Object.entries(normalAsp)) {
      const buckets = asRec(rawBuckets);
      if (!Object.keys(buckets).length) continue;
      for (const bucketKey of ["Exact", "Applicative", "Separative", "None"]) {
        const list = buckets[bucketKey];
        if (!Array.isArray(list)) continue;
        for (const rawItem of list) {
          const item = asRec(rawItem);
          if (item.id && item.asp !== undefined) {
            pushPair(body, String(item.id), item.asp, item.orb);
          }
        }
      }
    }
  }

  return pairs
    .sort((a, b) => a.orb - b.orb)
    .slice(0, 3)
    .map((a) => `${ZH_PLANET[a.p1] || a.p1}${a.asp}${ZH_PLANET[a.p2] || a.p2}`);
}

export function extractAstroSignal(chart: Chart | null | undefined): AstroSignal | null {
  if (!chart || !["astrology", "hellenastro"].includes(chart.kind)) return null;
  const res = asRec(chart.result);
  const { byId, houses } = buildAstroObjectMap(res);
  const bigThree: AstroBigThreeItem[] = [];

  const pushBody = (role: AstroBigThreeItem["role"], glyph: string, body: JsonRecord | undefined, withHouse = true) => {
    if (!body) return;
    const sign = normalizeSign(body.sign, body.lon ?? body.cusp);
    if (!sign) return;
    bigThree.push({
      role,
      glyph,
      sign,
      degree: fmtDeg(body.signlon ?? body.signLon ?? body.lon ?? body.cusp),
      house: withHouse ? fmtHouse(body.house) : undefined,
    });
  };

  pushBody("太阳", "☉", byId.get("Sun") || byId.get("sun"));
  pushBody("月亮", "☽", byId.get("Moon") || byId.get("moon"));

  const h1 = houses.find((h) => h?.id === "House1" || h?.id === "Asc" || h?.id === "1" || h?.house === 1 || h?.num === 1) || houses[0];
  pushBody("上升", "AC", byId.get("Asc") || byId.get("ASC") || h1, false);

  const h10 = houses.find((h) => h?.id === "House10" || h?.id === "MC" || h?.id === "10" || h?.house === 10 || h?.num === 10) || houses[9];
  pushBody("中天", "MC", byId.get("MC") || byId.get("mc") || h10, false);

  if (bigThree.length === 0) return null;

  // Align 1:1 with AstroPlainDeck.tsx: count 10 main planets + Asc (11 bodies total)
  const counts: Record<AstroElementKey, number> = { fire: 0, earth: 0, air: 0, water: 0 };
  let totalBodies = 0;
  for (const pk of MAJOR_PLANET_KEYS) {
    const p = byId.get(pk) || byId.get(pk.toLowerCase());
    if (!p) continue;
    const el = SIGN_ELEMENT[normalizeSign(p.sign, p.lon)];
    if (el) {
      counts[el] += 1;
      totalBodies += 1;
    }
  }
  const ascBodyForEl = byId.get("Asc") || byId.get("ASC") || h1;
  if (ascBodyForEl) {
    const ascEl = SIGN_ELEMENT[normalizeSign(ascBodyForEl.sign, ascBodyForEl.lon ?? ascBodyForEl.cusp)];
    if (ascEl) {
      counts[ascEl] += 1;
      totalBodies += 1;
    }
  }
  const elLabels: Record<AstroElementKey, string> = { fire: "火象", earth: "土象", air: "风象", water: "水象" };
  const elementBars: ElementScoreBar[] = (["fire", "earth", "air", "water"] as AstroElementKey[]).map((k) => ({
    key: k,
    label: elLabels[k],
    percent: totalBodies > 0 ? Math.round((counts[k] / totalBodies) * 100) : 0,
    tone: k,
  }));

  const tightAspects = extractTightAspects(res);
  const summaryParts = [
    bigThree.slice(0, 3).map((b) => `${b.role}${b.sign}${b.house ? `(${b.house})` : ""}`).join(" · "),
    tightAspects.length ? `紧相位 ${tightAspects.slice(0, 2).join("、")}` : "",
  ].filter(Boolean);

  return { bigThree, elementBars, tightAspects, summaryLine: summaryParts.join(" · ") };
}

function readLiurenBranch(item: unknown): string {
  if (typeof item === "string") return item;
  if (!item || typeof item !== "object") return "";
  const rec = item as JsonRecord;
  return String(rec.zi || rec.zhi || rec.branch || rec.name || "");
}

function extractLiurenChips(chart: Chart, res: JsonRecord): GenericChip[] {
  const chips: GenericChip[] = [];
  const meta = asRec(res.meta);
  const lr = asRec(res.liureng);
  const nongli = asRec(lr.nongli);

  let san: unknown = res.sanChuan ?? lr.keCuang;
  let yue = meta.yue ? String(meta.yue) : "";
  const dayGanZi = String(meta.dayGanZi || nongli.dayGanZi || "");
  const timeGanZi = String(meta.timeGanZi || nongli.time || "");
  const xunKong = String(asRec(lr.xun)["旬空"] || "");

  // Rust /charts/calculate(liureng-gods) returns calendar/gods skeleton with keCuang=null;
  // derive authentic 三传与月将 via verbatim Horosa TS engine when date/time exist.
  if ((!san || !yue) && chart.params?.date && chart.params?.time) {
    try {
      const local = computeLiurenCase({
        date: String(chart.params.date),
        time: String(chart.params.time),
        zone: chart.params.zone ? String(chart.params.zone) : "+08:00",
      });
      if (local.ok) {
        if (!san && local.sanChuan) san = local.sanChuan;
        if (!yue && local.meta?.yue) yue = String(local.meta.yue);
      }
    } catch {
      /* keep calendar fields if local computation refuses boundary date */
    }
  }

  const sanRec = asRec(san);
  const chuanList = Array.isArray(sanRec.cuang)
    ? sanRec.cuang.slice(0, 3).map(readLiurenBranch).filter(Boolean)
    : Array.isArray(san)
      ? san.slice(0, 3).map(readLiurenBranch).filter(Boolean)
      : san && typeof san === "object"
        ? [readLiurenBranch(sanRec.chu), readLiurenBranch(sanRec.zhong), readLiurenBranch(sanRec.mo)].filter(Boolean)
        : [];
  const keName = typeof sanRec.name === "string" ? sanRec.name.trim() : "";

  if (dayGanZi) chips.push({ label: "日柱", value: dayGanZi });
  if (yue) chips.push({ label: "月将", value: `${yue}将` });
  if (chuanList.length) chips.push({ label: "三传", value: chuanList.join("→") });
  if (keName) chips.push({ label: "课体", value: keName });
  if (xunKong) chips.push({ label: "旬空", value: xunKong });
  else if (!keName && timeGanZi) chips.push({ label: "占时", value: timeGanZi });
  return chips;
}

function extractQizhengChips(res: JsonRecord): GenericChip[] {
  const chips: GenericChip[] = [];
  const qz = res.qizheng && typeof res.qizheng === "object" && !Array.isArray(res.qizheng) ? asRec(res.qizheng) : null;
  if (qz) {
    const qzChart = asRec(qz.chart);
    const mingHouse = Array.isArray(qz.houses) ? asRec(qz.houses[0]) : {};
    const ming =
      mingHouse.signChinese ||
      (qzChart.mingGongBranchName ? `${qzChart.mingGongBranchName}宫` : "");
    const planets = asRecArray(qz.planets);
    const sun = planets.find((p) => p.name === "太阳" || p.element === "日");
    const moon = planets.find((p) => p.name === "太阴" || p.element === "月");
    if (ming) chips.push({ label: "命宫", value: String(ming) });
    if (sun?.mansionText) chips.push({ label: "太阳", value: String(sun.mansionText) });
    if (moon?.mansionText) chips.push({ label: "太阴", value: String(moon.mansionText) });
    if (qzChart.limingText) chips.push({ label: "立命度", value: String(qzChart.limingText) });
    return chips;
  }
  const chartRec = asRec(res.chart);
  const ming = res.mingGong || chartRec.mingGong || asRec(res.lifeHouse).sign || "";
  const shen = res.shenGong || chartRec.shenGong || "";
  const { byId } = buildAstroObjectMap(res);
  const sunSign = normalizeSign(byId.get("Sun")?.sign, byId.get("Sun")?.lon);
  if (ming) chips.push({ label: "命宫", value: String(ming) });
  if (shen) chips.push({ label: "身宫", value: String(shen) });
  if (sunSign) chips.push({ label: "太阳躔次", value: `${sunSign}宫` });
  return chips;
}

function extractSynastryChips(res: JsonRecord): GenericChip[] {
  const chips: GenericChip[] = [];
  const inToOut = asRecArray(res.inToOutAsp);
  const outToIn = asRecArray(res.outToInAsp);
  const total = inToOut.length + outToIn.length;
  if (typeof res.totalScore === "number" && Number.isFinite(res.totalScore)) {
    chips.push({ label: "合盘评分", value: `${Math.round(res.totalScore)}分` });
  }
  if (total > 0) chips.push({ label: "互摄相位", value: `${total} 组` });
  const topPair = [...inToOut, ...outToIn]
    .filter((a) => Boolean(a.id1 && a.id2 && a.asp !== undefined))
    .sort((a, b) => Math.abs(Number(a.orb ?? 99)) - Math.abs(Number(b.orb ?? 99)))[0];
  if (topPair) {
    const id1 = String(topPair.id1);
    const id2 = String(topPair.id2);
    const p1 = ZH_PLANET[id1] || id1;
    const p2 = ZH_PLANET[id2] || id2;
    const asp = ZH_ASPECT[String(topPair.asp)] || `${topPair.asp}°`;
    chips.push({ label: "最紧互动", value: `${p1}${asp}${p2}` });
  }
  return chips;
}

export function extractGenericSignal(chart: Chart | null | undefined, techniqueKey: string): GenericSignal | null {
  if (!chart) return null;
  const res = asRec(chart.result);
  let chips: GenericChip[] = [];

  if (chart.kind === "qimen") {
    const pan = asRec(res.pan);
    const sel = asRec(res.selected);
    const zfzs = asRec(sel["值符值使"]);
    const zfPair = zfzs["值符星宫"] || zfzs["值符星宮"];
    const zsPair = zfzs["值使门宫"] || zfzs["值使門宮"];
    const dun = res.ju || pan.juText || sel["排局"] || res.juText || res.juName || "";
    const zhiFu = pan.zhiFu || (Array.isArray(zfPair) ? zfPair.filter(Boolean).join("·") : "") || asRec(res.zhiFu).name || (typeof res.zhiFu === "string" ? res.zhiFu : "");
    const zhiShi = pan.zhiShi || (Array.isArray(zsPair) ? zsPair.filter(Boolean).join("·") : "") || asRec(res.zhiShi).name || (typeof res.zhiShi === "string" ? res.zhiShi : "");
    const xun = pan.xunShou || sel["旬首"] || res.xunShou || "";
    if (dun) chips.push({ label: "局数", value: toSimplifiedZh(dun) });
    if (zhiFu) chips.push({ label: "值符", value: toSimplifiedZh(zhiFu) });
    if (zhiShi) chips.push({ label: "值使", value: toSimplifiedZh(zhiShi) });
    if (xun) chips.push({ label: "旬首", value: toSimplifiedZh(xun) });
  } else if (chart.kind === "guazhan") {
    const cast = asRec(res.cast);
    const analysis = asRec(res.analysis);
    const ben = cast.guaName || asRec(analysis.benGua).name || res.guaName || "";
    const bian = asRec(analysis.bianGua).name || "";
    const moving = Array.isArray(cast.moving) && cast.moving.length ? `第${cast.moving.join("、")}爻动` : "静卦";
    const dayGz = asRec(res.nongli).dayGanZi || "";
    if (ben) chips.push({ label: "本卦", value: String(ben) });
    if (bian) chips.push({ label: "之卦", value: String(bian) });
    chips.push({ label: "动静", value: moving });
    if (dayGz) chips.push({ label: "日柱", value: String(dayGz) });
  } else if (chart.kind === "liureng-gods") {
    chips = extractLiurenChips(chart, res);
  } else if (chart.kind === "taiyi") {
    const p = res.pan && typeof res.pan === "object" && !Array.isArray(res.pan) ? asRec(res.pan) : res;
    // Never fall back to p.zhao ("乾造"/"坤造" is gender, not the Taiyi局).
    const kookRec = asRec(p.kook);
    const ju =
      asRec(asRec(p.raw)["局式"])["文"] ||
      p.juText ||
      p.juName ||
      (typeof p.kook === "string" ? p.kook : kookRec.text || "") ||
      (p.ju !== undefined ? `第${p.ju}局` : "");
    const tyPalace = p.taiyiPalace;
    const zhu = p.homeCal ?? res.hostCount ?? res.zhuSuan;
    const ke = p.awayCal ?? res.guestCount ?? res.keSuan;
    if (ju) chips.push({ label: "太乙局", value: toSimplifiedZh(ju) });
    if (tyPalace) chips.push({ label: "太乙落宫", value: `${toSimplifiedZh(tyPalace)}宫` });
    if (zhu !== undefined) chips.push({ label: "主算", value: String(zhu) });
    if (ke !== undefined) chips.push({ label: "客算", value: String(ke) });
    if (p.skyeyes) chips.push({ label: "文昌", value: `${toSimplifiedZh(p.skyeyes)}宫` });
  } else if (chart.kind === "qizhengkin" || chart.kind === "qizheng" || techniqueKey === "qizheng") {
    chips = extractQizhengChips(res);
  } else if (chart.kind === "india" || techniqueKey === "vedic") {
    const { byId, houses } = buildAstroObjectMap(res);
    const ascBody = byId.get("Asc") || byId.get("ASC") || houses[0];
    const asc = asRec(res.ascendant).sign || asRec(res.lagna).sign || normalizeSign(ascBody?.sign, ascBody?.lon);
    const jyotish = asRec(res.jyotish);
    const moonNakObj = asRec(asRec(jyotish.nakshatras).Moon);
    const nakZh = moonNakObj.label || asRec(moonNakObj.detail).labelCn;
    const nakPada = moonNakObj.pada ? `${moonNakObj.pada}足` : "";
    const moonNak = nakZh
      ? `${nakZh}宿${nakPada}`
      : asRec(res.moonNakshatra).name || moonNakObj.name || res.nakshatra || "";
    const currentDasha = asRec(asRec(asRec(asRec(jyotish.dasha).vimshottari).current).lord).label;
    if (asc) chips.push({ label: "恒星上升", value: `${normalizeSign(asc)}座` });
    if (moonNak) chips.push({ label: "月亮星宿", value: String(moonNak) });
    if (currentDasha) chips.push({ label: "当前大运", value: `${currentDasha}大运` });
  } else if (chart.kind === "synastry" || techniqueKey === "relative") {
    chips = extractSynastryChips(res);
  }

  if (chips.length === 0) return null;
  return {
    chips,
    summaryLine: chips.map((c) => `${c.label} ${c.value}`).join(" · "),
  };
}

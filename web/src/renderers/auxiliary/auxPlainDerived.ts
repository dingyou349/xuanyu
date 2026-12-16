import { asArray, asRecord } from "../astro/astroTypes";
import type { TransformResult, ZodiacResult } from "./labResults";
import { degreeMinute, longitudeText, numericText } from "./labText";
import { transformKindDefinition, type TransformSettings } from "./transform/transformSettings";
import { zodiacVersionLabel } from "./zodiac/zodiacSettings";
import {
  CORE_PLANET_IDS,
  HOUSE_PLAIN,
  SIGN_PLAIN,
  angularDistance,
  auxPlanetCn,
  auxSignCn,
  fmtOptNum,
  parseHouseNumber,
  signedShortestArc,
  type AuxPlainHighlight,
  type AuxPlainModel,
  type AuxPoint,
} from "./auxPlainShared";

const HARMONIC_THEMES: Record<number, { title: string; plain: string }> = {
  1: { title: "H1 本命基频", plain: "与本命黄经一致，代表最直接显性的整体生命底盘。" },
  2: { title: "H2 对立与极性", plain: "将本命 180° 对冲关系折合为合相，聚焦自我与他者、内在拉锯与平衡课题。" },
  3: { title: "H3 三分顺流", plain: "将 120° 三分相折合为合相，呈现最自然省力的天赋流动、喜悦与享受方式。" },
  4: { title: "H4 突破与承压", plain: "将 90°/180° 硬相位折叠合相，直指奋斗张力、抗压爆发力与现实成就驱动。" },
  5: { title: "H5 创造才华", plain: "将 72° 五分相系列折叠合相（John Addey 经典频率），揭示独特审美、工艺巧思与从无到有的创造力。" },
  7: { title: "H7 灵感与宿命", plain: "将 51°25′ 七分相折叠合相，象征直觉灵感、艺术灵光与非理性的人生转折使命。" },
  8: { title: "H8 成果与执着", plain: "将 45°/135° 八分相折叠合相，展现高度聚焦的执行动能与物质显化效率。" },
  9: { title: "H9 内在圆满与伴侣", plain: "将 40° 九分相折叠合相（结构对应印占 D9 Navamsa），主内在满足感、精神成熟度与深度伴侣契合。" },
  12: { title: "H12 潜意识背景", plain: "将 30° 十二分相折叠合相，揭示不易察觉的日常惯性、微调机制与潜意识驱动（注意：不同于古典十二分盘）。" },
};

export function buildHarmonicPlainModel(input: {
  harmonic: number;
  positions: AuxPoint[];
  conjunctions: Array<{ a: string; b: string; orb: number }>;
}): AuxPlainModel {
  const h = input.harmonic;
  const theme = HARMONIC_THEMES[h] ?? {
    title: `H${h} 谐波频率`,
    plain: `将本命相隔 360°/${h}（约 ${(360 / h).toFixed(2)}°）整数倍的星体折叠为合相，用于观察该高频共振下的隐性同调关系。`,
  };
  const seenPairs = new Set<string>();
  const sortedConj = input.conjunctions
    .toSorted((a, b) => a.orb - b.orb)
    .filter((c) => {
      const pairKey = [c.a, c.b].sort().join("::");
      if (seenPairs.has(pairKey)) return false;
      seenPairs.add(pairKey);
      return true;
    });
  const tightCount = sortedConj.filter((c) => c.orb <= 0.5).length;

  const highlights: AuxPlainHighlight[] = sortedConj.slice(0, 4).map((c, idx) => ({
    id: `h-conj-${idx}-${c.a}-${c.b}`,
    label: `${auxPlanetCn(c.a)} ☌ ${auxPlanetCn(c.b)} 同频合相`,
    badge: `误差 ${c.orb.toFixed(2)}°`,
    tone: c.orb <= 0.5 ? "warn" : "accent",
    detail: `在 H${h} 频段下，${auxPlanetCn(c.a)}与${auxPlanetCn(c.b)}紧密重叠，代表两者能量在「${theme.title}」维度产生隐性共振。`,
    focusId: c.a,
  }));

  if (!highlights.length) {
    highlights.push({
      id: "h-no-conj",
      label: `H${h} 在 2° 容许度内无紧密同频对`,
      badge: "清淡频段",
      tone: "neutral",
      detail: `说明 H${h} 不是你本命最密集的共振频率，可试切 H5（才华）、H7（灵感）或 H9（圆满）对照观察。`,
    });
  }

  return {
    eyebrow: `调波盘 H${h} · 简明解读`,
    headline: `${theme.title}：检出 ${sortedConj.length} 组同频合相`,
    lead: theme.plain,
    guideLine: `H${h} 将相隔 ${(360 / h).toFixed(1)}° 整数倍的隐藏相位叠成合相，直观定位深层同频星群`,
    metrics: [
      { label: "当前谐波", value: `H${h}`, tone: "accent" },
      { label: "折合基角", value: `${(360 / h).toFixed(2)}°` },
      { label: "同频星对 (≤2°)", value: `${sortedConj.length} 组`, tone: sortedConj.length ? "accent" : "neutral" },
      { label: "极紧共振 (≤0.5°)", value: `${tightCount} 组`, tone: tightCount ? "warn" : "neutral" },
    ],
    highlights,
    primerTitle: "调波盘读盘导览",
    primerPoints: [
      "把 360° 黄经乘以 H 再取余：原本肉眼难辨的分数相位（如 72°、40°）会直接聚成 0° 合相。",
      "误差越接近 0°（特别是 ≤0.5°），说明这两颗星在该主题频率上的联动越强烈。",
      "常用速选：H5 看创作才华、H7 看灵感使命、H9 看伴侣与内在圆满、H4 看抗压突破。",
    ],
    aiPrompts: [
      {
        label: `解读我的 H${h} 同频星群与隐藏天赋`,
        prompt: `请结合我当前 H${h} 调波盘的实算位置与同频合相对，清晰解读这组频率揭示的核心天赋、行为驱动及如何回到本命盘发挥。`,
      },
    ],
    proSwitchText: "查看全部调波黄经对照表、完整同频误差排序与盘面联动",
  };
}

export function buildDraconicPlainModel(input: {
  nodeLon?: number;
  isTrueNode: boolean;
  houseMode: "whole" | "shift";
  natalChart: unknown;
  positions: AuxPoint[];
  conjunctions: Array<{ a: string; b: string; orb: number }>;
}): AuxPlainModel {
  const posMap = new Map(input.positions.map((p) => [p.id, p]));
  const natalObjs = asArray<AuxPoint>(asRecord(asRecord(asRecord(input.natalChart).result).chart).objects);
  const natalMap = new Map(natalObjs.map((p) => [p.id, p]));

  const sun = posMap.get("Sun");
  const moon = posMap.get("Moon");
  const asc = posMap.get("Asc");

  const crossContacts: Array<{ dracId: string; natalId: string; orb: number }> = [];
  for (const dracId of ["Sun", "Moon", "Mercury", "Venus", "Mars", "Asc", "MC"]) {
    const dp = posMap.get(dracId);
    if (!dp || typeof dp.lon !== "number") continue;
    for (const natalId of ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Asc", "MC"]) {
      const np = natalMap.get(natalId);
      const orb = angularDistance(dp.lon, np?.lon);
      if (orb !== null && orb <= 2) {
        crossContacts.push({ dracId, natalId, orb });
      }
    }
  }
  crossContacts.sort((a, b) => a.orb - b.orb);

  const highlights: AuxPlainHighlight[] = [];
  if (sun) {
    const nSun = natalMap.get("Sun");
    highlights.push({
      id: "drac-sun",
      label: `龙盘太阳落${auxSignCn(sun.sign)}座`,
      badge: nSun?.sign && nSun.sign !== sun.sign ? `本命${auxSignCn(nSun.sign)} → 龙盘${auxSignCn(sun.sign)}` : "同座强化",
      tone: "accent",
      detail: `代表你内在灵魂底色与终极认同倾向于「${SIGN_PLAIN[sun.sign || ""] ?? auxSignCn(sun.sign)}」。`,
      focusId: "Sun",
    });
  }
  if (moon) {
    const nMoon = natalMap.get("Moon");
    highlights.push({
      id: "drac-moon",
      label: `龙盘月亮落${auxSignCn(moon.sign)}座`,
      badge: nMoon?.sign && nMoon.sign !== moon.sign ? `本命${auxSignCn(nMoon.sign)} → 龙盘${auxSignCn(moon.sign)}` : "同座强化",
      tone: "shift",
      detail: `揭示你最深层的情绪本能与心灵安定来源：${SIGN_PLAIN[moon.sign || ""] ?? auxSignCn(moon.sign)}。`,
      focusId: "Moon",
    });
  }
  for (const hit of crossContacts.slice(0, 2)) {
    highlights.push({
      id: `drac-cross-${hit.dracId}-${hit.natalId}`,
      label: `龙盘${auxPlanetCn(hit.dracId)} ☌ 本命${auxPlanetCn(hit.natalId)}`,
      badge: `叠合 Δ${hit.orb.toFixed(2)}°`,
      tone: "angular",
      detail: `内在龙盘的${auxPlanetCn(hit.dracId)}直接重合现实本命的${auxPlanetCn(hit.natalId)}，是灵魂意图与现实人生高度对齐的宿命焦点。`,
      focusId: hit.dracId,
    });
  }

  return {
    eyebrow: "龙盘 Draconic · 简明解读",
    headline: `灵魂底色：日${auxSignCn(sun?.sign)} · 月${auxSignCn(moon?.sign)} · 升${auxSignCn(asc?.sign)}`,
    lead: `以出生刻北交点 ${fmtOptNum(input.nodeLon)}°（${input.isTrueNode ? "真交点" : "平交点"}）归零作白羊 0° 平移整盘，展示现实人格背后最原初的内在动机与灵魂取向。`,
    guideLine: "北交点归零白羊 0° 的灵魂坐标系，重点对照龙盘日/月/上升与本命盘的紧密合相",
    metrics: [
      { label: "北交归零点", value: `${fmtOptNum(input.nodeLon)}°`, tone: "accent" },
      { label: "龙盘太阳", value: `${auxSignCn(sun?.sign)} ${fmtOptNum(sun?.signlon, 1)}°` },
      { label: "龙盘月亮", value: `${auxSignCn(moon?.sign)} ${fmtOptNum(moon?.signlon, 1)}°` },
      { label: "龙本叠合 (≤2°)", value: `${crossContacts.length} 组`, tone: crossContacts.length ? "angular" : "neutral" },
    ],
    highlights,
    primerTitle: "龙盘读盘导览",
    primerPoints: [
      "回归本命盘描述「你在现实世界怎么活」，龙盘描述「你内心深处真正渴望成为谁」。",
      "因为整盘统一减去北交点黄经，盘内行星相对相位不变，真正的看点在于「新星座底色」与「龙盘落在本命星体上的合相」。",
      `当前宫位口径为「${input.houseMode === "whole" ? "整宫（随龙盘上升）" : "本命宫头平移（落宫不变只换座）"}」，可在参数中随时切换。`,
    ],
    aiPrompts: [
      {
        label: "对比我的龙盘与本命盘内在反差",
        prompt: "请结合我的龙盘与本命盘实算位置，分析我外在人格与内在灵魂需求的一致处与反差，并指出龙盘与本命盘紧密重合的焦点星体。",
      },
    ],
    proSwitchText: "查看全量龙盘黄经对照表、同频误差表与宫位口径设置",
  };
}

export function buildDivisionalPlainModel(input: {
  method: "chart13" | "chart12";
  natalChart: unknown;
  derivedChart: unknown;
}): AuxPlainModel {
  const is13 = input.method === "chart13";
  const natalObjs = asArray<AuxPoint>(asRecord(asRecord(asRecord(input.natalChart).result).chart).objects);
  const derivedObjs = asArray<AuxPoint>(asRecord(asRecord(asRecord(input.derivedChart).result).chart).objects);
  const natalMap = new Map(natalObjs.map((p) => [p.id, p]));
  const derivedMap = new Map(derivedObjs.map((p) => [p.id, p]));

  const shifted = CORE_PLANET_IDS.filter((id) => derivedMap.has(id)).map((id) => {
    const n = natalMap.get(id);
    const d = derivedMap.get(id)!;
    const h = parseHouseNumber(d.house);
    return {
      id,
      natalSign: n?.sign,
      derivedSign: d.sign,
      derivedLon: d.signlon,
      house: h,
      signChanged: Boolean(n?.sign && d.sign && n.sign !== d.sign),
      isAngular: h !== null && [1, 4, 7, 10].includes(h),
    };
  });

  const angularOnes = shifted.filter((item) => item.isAngular);
  const signChangedCount = shifted.filter((item) => item.signChanged).length;
  const asc = derivedMap.get("Asc");
  const sun = derivedMap.get("Sun");
  const moon = derivedMap.get("Moon");

  const highlights: AuxPlainHighlight[] = angularOnes.slice(0, 3).map((item) => ({
    id: `div-ang-${item.id}`,
    label: `${auxPlanetCn(item.id)} 落分盘 ${item.house} 宫（${auxSignCn(item.derivedSign)}座）`,
    badge: item.signChanged ? `${auxSignCn(item.natalSign)}→${auxSignCn(item.derivedSign)}` : "角宫凸显",
    tone: "angular",
    detail: `折算放大后，${auxPlanetCn(item.id)}落入强有力的角宫 ${HOUSE_PLAIN[item.house!] ?? `${item.house}宫`}，说明其在细节层面是本命的隐藏放大器。`,
    focusId: item.id,
  }));

  if (highlights.length < 4 && sun) {
    highlights.push({
      id: "div-luminary",
      label: `分盘日落${auxSignCn(sun.sign)} · 月落${auxSignCn(moon?.sign)}`,
      badge: "核心双曜",
      tone: "accent",
      detail: is13
        ? "十三分盘依据你出生刻真实的月亮/太阳日行速比（通常略大于 13）细分放大，生时误差几分钟就会跳座，请先确认生时准确。"
        : "十二分盘按每座 12 段（每段 2°30′）折算，与希腊化 Dodecatemoria 及印占 D12 同口径，可兼察隐性动机与父母祖业底色。",
      focusId: "Sun",
    });
  }

  return {
    eyebrow: is13 ? "十三分盘 · 简明解读" : "十二分盘 · 简明解读",
    headline: `${is13 ? "月日速比放大镜" : "希腊化十二分度"}：${angularOnes.length} 颗主星入角宫`,
    lead: is13
      ? "十三分盘取出生时刻月亮与太阳的真实日行速比细分每座，把本命里不易察觉的细微度数差放大到整座与角宫维度。"
      : "十二分盘将每座 30° 均分为 12 段（每段 2°30′），由本座顺推再放大 12 倍，揭示每颗本命星背后更深一层的潜台词与家族底色。",
    guideLine: is13
      ? "按出生刻真实月/日行速比细分放大的微黄道盘，重点看入角宫与新成合相"
      : "每座 2°30′ 十二分度（希腊化 Dodecatemoria / 印占 D12），严区分于 H12 调波",
    metrics: [
      { label: "分盘上升", value: `${auxSignCn(asc?.sign)} ${fmtOptNum(asc?.signlon, 1)}°`, tone: "accent" },
      { label: "入角宫星体", value: `${angularOnes.length} 颗`, tone: angularOnes.length ? "angular" : "neutral" },
      { label: "换座主星", value: `${signChangedCount} 颗`, tone: "shift" },
      { label: "分宫口径", value: "折算整宫" },
    ],
    highlights,
    primerTitle: is13 ? "十三分盘读盘导览" : "十二分盘读盘导览",
    primerPoints: is13
      ? [
          "比例 r 来自出生当刻地心月速 ÷ 日速（并非固定乘 13），遵循十三分盘传统口径。",
          "优先观察：本命不起眼的行星，是否在十三分盘落入 1/4/7/10 角宫或与日月合相。",
          "高度依赖准确生时：出生时间偏差几分钟可能导致上升和宫位整体跳变。",
        ]
      : [
          "公式为自本座起数段序再放大 12 倍，与「从白羊 0° 算起的 H12 调波盘」完全不同。",
          "传统古典常看本命星的十二分度是否落入吉星主宰或庙旺之座，用以评估该星的隐性加持。",
          "可对照本命四宫与十宫，作为父母与家族传承脉络的补充参考。",
        ],
    aiPrompts: [
      {
        label: `对照本命盘解读我的${is13 ? "十三分盘" : "十二分盘"}亮点`,
        prompt: `请结合我当前${is13 ? "十三分盘" : "十二分盘"}与本命盘的实算落点，重点分析落入角宫和发生关键换座的行星带来了哪些隐藏特质。`,
      },
    ],
    proSwitchText: "查看本命→分盘对照表与完整 8 页古典/希腊点/格局明细",
  };
}

export function buildTransformPlainModel(result: TransformResult, settings: TransformSettings): AuxPlainModel {
  const def = transformKindDefinition(settings.kind);
  const positions = result.positions || [];
  const shifted = positions
    .map((row) => ({
      id: row.id,
      natalLon: row.natalLon,
      lon: row.lon,
      shift: signedShortestArc(row.natalLon, row.lon) ?? 0,
    }))
    .sort((a, b) => Math.abs(b.shift) - Math.abs(a.shift));

  const goldenHits = (result.golden || []).filter((g) => g.near?.length > 0);
  const outOfBounds = (result.vertical || []).filter((v) => v.outside);

  const highlights: AuxPlainHighlight[] = [];
  if (result.momentFailed) {
    highlights.push({
      id: "tf-unsolved",
      label: "当前变换无天文解",
      badge: "高纬无解",
      tone: "warn",
      detail: "如高纬受孕盘等依赖特定地平几何条件的变换，部分纬度或时刻可能不存在几何解。",
    });
  }
  for (const row of shifted.slice(0, 3)) {
    highlights.push({
      id: `tf-pos-${row.id}`,
      label: `${auxPlanetCn(row.id)} 变换至 ${longitudeText(row.lon)}`,
      badge: Math.abs(row.shift) < 0.01 ? "保持原位" : `Δ${row.shift > 0 ? "+" : ""}${degreeMinute(row.shift)}`,
      tone: Math.abs(row.shift) > 150 ? "shift" : "accent",
      detail: `由本命 ${longitudeText(row.natalLon)} 换算而来，可通过点击专业表行在左侧圆盘上直接高亮定位。`,
      focusId: row.id,
    });
  }
  if (goldenHits.length) {
    const first = goldenHits[0];
    highlights.push({
      id: "tf-golden",
      label: `黄金分割点命中：${first.near.map((id) => auxPlanetCn(id)).join("、")}`,
      badge: `比例 ${numericText(first.ratio, 3)}`,
      tone: "angular",
      detail: `本命盘共有 ${goldenHits.length} 处黄金分割点 1° 内落有星体，代表结构美学与关键转折比例位。`,
      focusId: first.near[0],
    });
  }
  if (outOfBounds.length) {
    highlights.push({
      id: "tf-oob",
      label: `${outOfBounds.map((v) => auxPlanetCn(v.id)).join("、")} 出黄道带`,
      badge: "越界星",
      tone: "caution",
      detail: "赤纬超过黄赤交角，垂直黄道反推无实解，提示该星能量更具突破常规的越界特征。",
      focusId: outOfBounds[0].id,
    });
  }

  return {
    eyebrow: `变换盘 · ${def.label}`,
    headline: `${def.label}${result.moment ? `（起盘 ${result.moment}）` : ""}`,
    lead: def.desc || "按所选几何或天文变换规则重排本命星盘，作为观察本命结构的补充视角。",
    guideLine: "六组 33 种几何/天文变换（倒置、日升、映点、旬/九分、换中心与人格/受孕盘）",
    tone: result.momentFailed ? "caution" : "neutral",
    metrics: [
      { label: "当前变换", value: def.label, tone: "accent" },
      { label: "实算点位", value: `${positions.length} 项` },
      { label: "黄金分割命中", value: `${goldenHits.length} 处`, tone: goldenHits.length ? "angular" : "neutral" },
      { label: "口径档", value: settings.variant === "classic" ? "经典对照" : "改进（推荐）" },
    ],
    highlights,
    primerTitle: "变换盘读盘导览",
    primerPoints: [
      "变换盘是「换一个坐标视角重看本命」，用于辅助洞察，不替代本命盘基础论断。",
      "常见入门选法：「日升盘」看太阳当上升时的外显重心；「映点盘」找隐藏的至点轴对称连接。",
      "若出现「改进 / 经典」口径，下判断建议优先采用改进档，经典档仅保留作古籍对照。",
    ],
    aiPrompts: [
      {
        label: `帮我解读「${def.label}」的新视角`,
        prompt: `请基于我当前变换盘（${def.label}）的实算位移与落点，解释这种变换角度揭示了哪些本命盘里容易忽略的线索。`,
      },
    ],
    proSwitchText: "查看前后位置完整位移表、现代宫主、黄金分割与赤纬两解",
  };
}

export function buildZodiacPlainModel(result: ZodiacResult): AuxPlainModel {
  const versionLabel = zodiacVersionLabel(result.version);
  const offEcliptic = result.rows.filter((r) => !r.onZodiac);
  const ophiuchus = result.rows.filter((r) => {
    const seg = r.versions[result.version];
    return seg && /蛇夫|鲸鱼/.test(seg.sign);
  });
  const nextIngress = result.year[0];

  const highlights: AuxPlainHighlight[] = [];
  if (ophiuchus.length) {
    highlights.push({
      id: "zodiac-extra-sign",
      label: `落入蛇夫/鲸鱼段：${ophiuchus.map((r) => auxPlanetCn(r.id)).join("、")}`,
      badge: "非十二座段",
      tone: "angular",
      detail: `在「${versionLabel}」分段口径下，这些星体落在了传统回归十二座之外的天区段，体现不等分实测边界的独特性。`,
      focusId: ophiuchus[0].id,
    });
  }
  if (offEcliptic.length) {
    highlights.push({
      id: "zodiac-off-ecliptic",
      label: `黄道外天文星座：${offEcliptic.slice(0, 4).map((r) => `${auxPlanetCn(r.id)}(${r.conName})`).join("、")}`,
      badge: `${offEcliptic.length} 颗带 *`,
      tone: "shift",
      detail: "按真实赤经赤纬查 IAU 88 星座边界，因带有黄纬倾角，这些天体在真实星空背景中位于黄道带之外的星座。",
      focusId: offEcliptic[0].id,
    });
  }
  const sun = result.rows.find((r) => r.id === "Sun");
  if (sun) {
    const seg = sun.versions[result.version];
    highlights.push({
      id: "zodiac-sun",
      label: `太阳：回归 ${longitudeText(sun.lon)} · 天文 ${sun.conName}`,
      badge: seg ? `${versionLabel} ${seg.sign}` : "实测对照",
      tone: "accent",
      detail: `同一颗太阳在回归黄道、${versionLabel}、IAU 88 天文星座与银河黄道（${sun.galactic ? `${sun.galactic.sign} ${degreeMinute(sun.galactic.deg)}` : "—"}）中的精确映射一览无余。`,
      focusId: "Sun",
    });
  }
  if (nextIngress) {
    highlights.push({
      id: "zodiac-next",
      label: `近期天文跨界：${auxPlanetCn(nextIngress.id)} ${nextIngress.fromName} → ${nextIngress.toName}`,
      badge: nextIngress.date,
      tone: "neutral",
      detail: "按真实赤经赤纬边界搜索的最近一次跨星座时刻（一年跨界表已滤除高频月亮）。",
      focusId: nextIngress.id,
    });
  }

  return {
    eyebrow: `黄道制 · ${versionLabel}`,
    headline: `只换分段、不改黄经：${ophiuchus.length ? `${ophiuchus.length} 星落蛇夫/鲸鱼段` : `${offEcliptic.length} 星位于黄道外天文星座`}`,
    lead: `外圈展示「${versionLabel}」不等分边界，内圈对照回归十二座；同步核对 IAU 88 天文星座与以银心（${numericText(result.galacticCenter)}°）归零的银河黄道。`,
    guideLine: "同一批星位横向对比回归十二座、十三/十四星座、天文 88 星座与银河黄道",
    metrics: [
      { label: "当前版本", value: versionLabel, tone: "accent" },
      { label: "银心黄经", value: `${numericText(result.galacticCenter)}°` },
      { label: "黄道外天体 (*)", value: `${offEcliptic.length} 颗`, tone: offEcliptic.length ? "shift" : "neutral" },
      { label: "一年跨界事件", value: `${result.year.length} 次` },
    ],
    highlights,
    primerTitle: "黄道制读盘导览",
    primerPoints: [
      "回归黄道以春分点定 12 等分，天文 88 星座以真实恒星边界划分，两者因岁差而错位，属于不同坐标系而非对错。",
      "黄道环内圈固定为回归十二座，外圈随你选择的 19 种分段版本即时切换，粗金线标出银河中心位置。",
      "点击右侧专业表格任意星体行，即可直接在左侧黄道环上锁定高亮该星。",
    ],
    aiPrompts: [{
      label: "科普对比我星盘里的回归座与真实天文星座",
      prompt: `请根据我当前黄道制（${versionLabel}）的实算对照结果，清晰说明我的日月及主星在回归十二座、当前分段版本与天文 88 星座中的差异及象征含义。`,
    }],
    proSwitchText: "查看各点落段对照、十三宫、上次/下次换座与一年跨界表",
  };
}

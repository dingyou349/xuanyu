import { asArray, asRecord } from "../astro/astroTypes";
import {
  HOUSE_PLAIN,
  PLANET_PLAIN,
  SIGN_PLAIN,
  auxPlanetCn,
  auxSignCn,
  fmtOptNum,
  type AuxPlainHighlight,
  type AuxPlainModel,
  type AuxPoint,
} from "./auxPlainShared";

export function buildDicePlainModel(input: {
  rolled: unknown;
  question: string;
}): AuxPlainModel {
  if (!input.rolled || typeof input.rolled !== "object") {
    return {
      eyebrow: "占星骰子 · 简明导览",
      headline: "默念具体问题，一次掷出三枚占星骰",
      lead: "占星骰子由「行星（什么力量）× 星座（何种方式）× 宫位（哪个领域）」三要素组成，同时按投掷瞬间起出骰子盘与真实天象盘。",
      guideLine: "适合轻巧具体的单件事快问快答：行星定主角、星座定方式、宫位定场景",
      tone: "prompt",
      actionHint: {
        text: "先在左侧或参数区写下你想问的一件事，再点击「见证奇迹」投掷。",
        buttonLabel: "立即投掷",
      },
      metrics: [
        { label: "第一枚 · 行星", value: "什么力量/人" },
        { label: "第二枚 · 星座", value: "以何种方式" },
        { label: "第三枚 · 宫位", value: "在哪个领域" },
        { label: "占断原则", value: "一事一掷" },
      ],
      highlights: [
        {
          id: "dice-guide-1",
          label: "三要素如何串读成句？",
          badge: "速读公式",
          tone: "accent",
          detail: "例如掷出「金星 · 双子 · 十宫」，即可读为：借灵活沟通与多方联络（双子），在事业声望领域（十宫）迎来好感与合作助益（金星）。",
        },
        {
          id: "dice-guide-2",
          label: "为何同时起天象盘？",
          badge: "双盘互参",
          tone: "neutral",
          detail: "掷骰瞬间的真实天象盘，能辅助核查这颗被抽中的行星此刻是否逆行、受克或得吉星拱照。",
        },
      ],
      primerTitle: "投掷小贴士",
      primerPoints: [
        "问题尽量具体明确（如「这次合作推进顺利吗」「对方目前对我的想法」），避免过于空泛。",
        "同一件事以第一次投掷为准，切忌因结果不合心意而反复重掷。",
      ],
      aiPrompts: [],
      proSwitchText: "展开完整坐标、星池口径设置与骰子/天象双盘相位细节",
    };
  }

  const rolled = asRecord(input.rolled);
  const planetId = String(rolled.planet || "");
  const signId = String(rolled.sign || "");
  const houseNum = Number(rolled.house) + 1;
  const pName = auxPlanetCn(planetId);
  const sName = auxSignCn(signId);
  const pPlain = PLANET_PLAIN[planetId] ?? `${pName}所象征的核心力量`;
  const sPlain = SIGN_PLAIN[signId] ?? `${sName}座的表达气质`;
  const hPlain = HOUSE_PLAIN[houseNum] ?? `第 ${houseNum} 宫领域`;

  const skyObjs = asArray<AuxPoint>(asRecord(asRecord(rolled.chart).chart).objects);
  const skyPlanet = skyObjs.find((o) => o.id === planetId);

  return {
    eyebrow: "占星骰子 · 简明解读",
    headline: `${pName} · ${sName}座 · 第 ${houseNum} 宫`,
    lead: `${input.question ? `针对「${input.question}」：` : ""}本次核心指向「${pPlain}」，倾向以「${sPlain}」，作用于「${hPlain}」。`,
    guideLine: "把三枚骰子连读成一句：主角力量 × 呈现方式 × 发生场景，再对照此刻天象盘核实状态",
    metrics: [
      { label: "此刻天象位", value: skyPlanet?.sign ? `${auxSignCn(skyPlanet.sign)} ${fmtOptNum(skyPlanet.signlon, 1)}°` : "见天象盘", tone: "accent" },
      { label: "此刻行度", value: typeof skyPlanet?.lonspeed === "number" && Number.isFinite(skyPlanet.lonspeed) ? (skyPlanet.lonspeed < 0 ? "逆行" : "顺行") : "见天象盘" },
    ],
    highlights: [
      { id: "dice-planet", label: `主角力量 · ${pName}`, badge: "行星", tone: "accent", detail: pPlain, focusId: planetId },
      { id: "dice-sign", label: `呈现风格 · ${sName}座`, badge: "星座", tone: "shift", detail: sPlain },
      { id: "dice-house", label: `落点领域 · 第 ${houseNum} 宫`, badge: "宫位", tone: "angular", detail: hPlain },
    ],
    primerTitle: "进阶参考",
    primerPoints: [
      "可在顶部切换「天象盘」，查看抽中行星在此刻真实天空中是否得到吉相或受制。",
      "已自动保存本次掷骰快照，点击下方按钮即可让灵枢结合你的具体问题深度展开。",
    ],
    aiPrompts: [
      {
        label: "结合我的问题深度解读这组骰子",
        prompt: `我刚掷出占星骰子：${pName} · ${sName}座 · 第${houseNum}宫${input.question ? `，问题是：「${input.question}」` : ""}。请结合同刻天象盘快照给我具体可执行的解读与建议。`,
      },
    ],
    proSwitchText: "查看经纬度/星池设置、天象盘对照与完整相位明细",
  };
}

export function buildMidpointPlainModel(input: {
  midpoints: Array<{ idA: string; idB: string; lon: number; sign: string; signlon: number }>;
  aspects: Record<string, Array<{ idA: string; idB: string; aspect: number; delta: number }>>;
  coord: "lon" | "ra" | "decl";
}): AuxPlainModel {
  const flatContacts: Array<{ target: string; idA: string; idB: string; aspect: number; delta: number }> = [];
  for (const [target, list] of Object.entries(input.aspects || {})) {
    if (!Array.isArray(list)) continue;
    for (const c of list) {
      if (typeof c?.delta === "number" && Number.isFinite(c.delta)) {
        flatContacts.push({ target, idA: c.idA, idB: c.idB, aspect: c.aspect, delta: Math.abs(c.delta) });
      }
    }
  }
  flatContacts.sort((a, b) => a.delta - b.delta);

  const personalTargets = new Set(["Sun", "Moon", "Asc", "MC"]);
  const personalHits = flatContacts.filter((c) => personalTargets.has(c.target));
  const topHits = (personalHits.length ? personalHits : flatContacts).slice(0, 4);

  const highlights: AuxPlainHighlight[] = topHits.map((hit, idx) => ({
    id: `mp-${idx}-${hit.target}-${hit.idA}-${hit.idB}`,
    label: `${auxPlanetCn(hit.target)} = ${auxPlanetCn(hit.idA)} / ${auxPlanetCn(hit.idB)}`,
    badge: `${hit.aspect}° 差 ${hit.delta.toFixed(2)}°`,
    tone: hit.delta <= 0.5 ? "warn" : "accent",
    detail: `${auxPlanetCn(hit.target)}落在${auxPlanetCn(hit.idA)}与${auxPlanetCn(hit.idB)}的中点轴线上，将这两股星体能量直接合成并投射到你的${PLANET_PLAIN[hit.target] ?? "核心维度"}。`,
    focusId: hit.target,
  }));

  if (!highlights.length) {
    highlights.push({
      id: "mp-empty",
      label: input.midpoints.length ? "暂无容许度内中点相位" : "等待中点实算结果",
      badge: `${input.midpoints.length} 组中点`,
      tone: "neutral",
      detail: "可切至「90°中点盘」直观拖动指针，或放宽容许度查看完整中点树。",
    });
  }

  return {
    eyebrow: "汉堡量化 · 行星中点简明解读",
    headline: `共算得 ${input.midpoints.length} 组中点 · ${personalHits.length} 组个人敏感轴命中`,
    lead: "中点是两颗星的精确几何中位点；当第三颗星（特别是日、月、上升、天顶）落在中点轴线上，会形成高度具象的「行星图（Planetary Picture）」事件配方。",
    guideLine: "用几何中点捕捉「A/B = C」三体共振配方，精准定位性格驱动与事件触发点",
    metrics: [
      { label: "坐标口径", value: input.coord === "ra" ? "赤经中点" : input.coord === "decl" ? "赤纬中点" : "黄经中点" },
      { label: "实算中点", value: `${input.midpoints.length} 组` },
      { label: "中点相位", value: `${flatContacts.length} 组`, tone: "accent" },
      { label: "日月轴命中", value: `${personalHits.length} 组`, tone: personalHits.length ? "angular" : "neutral" },
    ],
    highlights,
    primerTitle: "行星中点读盘导览",
    primerPoints: [
      "公式「C = A / B」读作：C 激活并表达了 A 与 B 合成后的主题（如 太阳/月亮 = 伴侣与身心整合）。",
      "汉堡学派最看重紧轨硬相位（0°/45°/90°/135°/180°），误差 ≤ 0.5° 往往是生命中反复显化的主旋律。",
      "点击专业表格中的任意星体行，左侧星盘会自动锁定高亮对应星体。",
    ],
    aiPrompts: [
      {
        label: "解析我最紧的 3 组中点配方",
        prompt: "请结合我当前量化盘实算出的最紧密中点接触（特别是日月/上升/天顶命中的中点树），清晰具体地解读它们在性格与人生事件中的表现。",
      },
    ],
    proSwitchText: "查看完整中点列表、赤经/赤纬坐标与全部接触表",
  };
}

export function buildSixHousePlainModel(input: {
  frameLabel: string;
  frameDesc: string;
  rows: Array<{ point: { id: string; lon: number }; house: number }>;
}): AuxPlainModel {
  const angularRows = input.rows.filter((r) => [1, 4, 7, 10].includes(r.house));
  const highlights: AuxPlainHighlight[] = angularRows.slice(0, 4).map((r) => ({
    id: `six-${r.point.id}`,
    label: `${auxPlanetCn(r.point.id)} 落 ${input.frameLabel} 第 ${r.house} 宫`,
    badge: "角宫显象",
    tone: "angular",
    detail: `在「${input.frameLabel}」坐标系下，${auxPlanetCn(r.point.id)}处于强有力的 ${HOUSE_PLAIN[r.house] ?? `第 ${r.house} 宫`}，是该参考框架下的核心显性力量。`,
    focusId: r.point.id,
  }));

  if (!highlights.length) {
    highlights.push({
      id: "six-none",
      label: "当前框角宫较清淡",
      badge: input.frameLabel,
      tone: "neutral",
      detail: "可切换其他宫框（子午/地球/太阳/月亮/交点/上升）或开启「六框缩略全览」横向比对。",
    });
  }

  return {
    eyebrow: `六宫框 · ${input.frameLabel}`,
    headline: `${input.frameLabel}：${angularRows.length} 颗点位落入角宫`,
    lead: input.frameDesc || "汉堡学派六宫框分别以子午、地球（白羊点）、太阳、月亮、交点与上升作第一轴，多维拆解同一张星盘。",
    guideLine: "以六个不同锚点重排十二宫（子午/地球/太阳/月亮/交点/上升），逐层透视公众、自我与情绪脉络",
    metrics: [
      { label: "当前宫框", value: input.frameLabel, tone: "accent" },
      { label: "实算星点", value: `${input.rows.length} 项` },
      { label: "角宫落点", value: `${angularRows.length} 项`, tone: angularRows.length ? "angular" : "neutral" },
      { label: "对比视角", value: "六框全览" },
    ],
    highlights,
    primerTitle: "六宫框读盘导览",
    primerPoints: [
      "地球框（白羊 0° 起）看面向大众/世界的公共舞台；子午框看个人事业抱负；上升框看肉身与外在环境。",
      "太阳框聚焦男性/自我活力与身体，月亮框聚焦情绪/女性与公众反响，交点框聚焦人际缘分联结。",
      "点击专业表中的点位，可直接在左侧轮盘锁定对应星体。",
    ],
    aiPrompts: [
      {
        label: `解读「${input.frameLabel}」下的角宫星体`,
        prompt: `请基于我当前六宫框（${input.frameLabel}）的实算落宫结果，说明落入 1/4/7/10 角宫的星体与虚星代表什么主题。`,
      },
    ],
    proSwitchText: "查看全部落宫排序表、六框缩略全览与十二宫头实算黄经",
  };
}

export function buildDial90PlainModel(input: {
  base: number;
  orb: number;
  hubsCount: number;
  picturesCount: number;
  topHubs: Array<{ id?: string; a?: string; b?: string; count?: number; sep?: number }>;
  schoolLabel: string;
}): AuxPlainModel {
  const highlights: AuxPlainHighlight[] = input.topHubs.slice(0, 4).map((h, i) => ({
    id: `dial-hub-${i}`,
    label: h.id ? `${auxPlanetCn(h.id)} 枢轴共振` : `${auxPlanetCn(h.a)} / ${auxPlanetCn(h.b)}`,
    badge: h.count ? `命中 ${h.count} 组` : typeof h.sep === "number" ? `差 ${h.sep.toFixed(2)}°` : `${input.base}°盘`,
    tone: "accent",
    detail: `在 ${input.base}° 折叠盘（容许 ${input.orb}°）下高度聚合，代表当前最活跃的几何共振轴。`,
  }));

  if (!highlights.length) {
    highlights.push({
      id: "dial-guide",
      label: "转动左侧指针扫描行星图",
      badge: `${input.base}° 折叠`,
      tone: "neutral",
      detail: "点击盘面任意星体，指针会自动对准该点并列出所有处于同一轴线（0°/45°/90°/135°/180°）的中点树与八虚星。",
    });
  }

  return {
    eyebrow: `汉堡 ${input.base}° 中点盘 · 简明解读`,
    headline: `${input.schoolLabel}：共检出 ${input.picturesCount} 组行星图 · ${input.hubsCount} 处枢纽`,
    lead: `${input.base}° 盘把整圈 360° 折叠压缩，让 0°、90°、180° 及 45°/135° 等所有强硬相位落在同一条指针直线上，一眼看穿隐藏的对称事件配方。`,
    guideLine: "90° 折叠转盘把所有硬相位聚到同一轴线，转动指针即可扫描中点树与八虚星（TNP）",
    metrics: [
      { label: "当前流派", value: input.schoolLabel, tone: "accent" },
      { label: "折叠盘基", value: `${input.base}°` },
      { label: "容许度", value: `${input.orb}°` },
      { label: "行星图数", value: `${input.picturesCount} 组`, tone: input.picturesCount ? "angular" : "neutral" },
    ],
    highlights,
    primerTitle: "90° 中点盘与八虚星导览",
    primerPoints: [
      "八虚星（TNP）是汉堡学派标志：丘比特（社群婚姻）、哈迪斯（深藏蜕变）、宙斯（创造行动力）、克洛诺斯（权威巅峰）、阿波罗（扩张学术）、阿德墨托斯（深耕阻力）、伏尔甘（极强能量）、波塞冬（灵性启蒙）。",
      "看盘可先点太阳、月亮、上升、天顶四颗个人敏感点，观察指针轴线上叠加了哪些中点。",
    ],
    aiPrompts: [
      {
        label: "解析当前 90° 盘最显著的行星图",
        prompt: "请结合我当前 90° 中点盘与八虚星（TNP）的实算命中，挑出最值得关注的 3 组行星图做清晰解析。",
      },
    ],
    proSwitchText: "展开完整中点树、太阳弧到期表、赤纬平行、矫正与公式计算器",
  };
}

interface AcgPointHit {
  planet?: string;
  angle?: string;
  orb?: number;
}

export function buildAcgPlainModel(input: {
  lineCount: number;
  pointReport: unknown;
  clickMarker: { lat: number; lon: number } | null;
}): AuxPlainModel {
  const hits = asArray<AcgPointHit>(asRecord(input.pointReport).hits);
  const highlights: AuxPlainHighlight[] = hits.slice(0, 4).map((hit, idx) => {
    const orb = Number(hit.orb);
    return {
      id: `acg-hit-${idx}`,
      label: `${auxPlanetCn(hit.planet)} · ${String(hit.angle)} 线命中`,
      badge: Number.isFinite(orb) ? `偏差 ${orb.toFixed(2)}°` : "命中",
      tone: Number.isFinite(orb) && orb <= 1 ? "warn" : "angular",
      detail: `所选地点紧邻你的 ${auxPlanetCn(hit.planet)} ${String(hit.angle)} 角化线（${orb <= 1 ? "极强核心影响带" : orb <= 3 ? "明显日常感受带" : "外围轻度影响带"}）。`,
    };
  });

  if (!highlights.length) {
    highlights.push({
      id: "acg-click-hint",
      label: input.clickMarker ? "该点附近暂无紧轨行星线命中" : "点击世界地图任意城市查看落点",
      badge: input.clickMarker ? "清淡地带" : "交互引导",
      tone: input.clickMarker ? "neutral" : "caution",
      detail: input.clickMarker
        ? "说明此处没有落入强行星线核心容许度内，生活体验更接近你的本命基础状态；可结合「重置盘」进一步核对落宫变化。"
        : "在地图上点击你感兴趣的发展城市或旅行目的地，系统会立刻实时计算该地命中的所有角化行星线与容许度。",
    });
  }

  return {
    eyebrow: "占星地图 ACG · 简明解读",
    headline: hits.length ? `目标地点命中 ${hits.length} 条行星角化线` : `已投影 ${input.lineCount} 条本命行星角化线`,
    lead: "占星地图将出生瞬间正好处于上升（AC）、天顶（MC）、下降（DC）、天底（IC）的行星投影到全球经纬网上：靠近哪条线，那颗星的能量就在当地被放大。",
    guideLine: "纵向走线看四轴角化放大带，横向纬度 Parans 看同纬双星共振带",
    tone: !input.clickMarker ? "prompt" : "neutral",
    metrics: [
      { label: "已投影走线", value: `${input.lineCount} 条`, tone: "accent" },
      { label: "落点命中数", value: input.clickMarker ? `${hits.length} 条` : "未选点", tone: hits.length ? "angular" : "neutral" },
      { label: "极强带", value: "≤ 1° (~110km)" },
      { label: "有效带", value: "1°–3°" },
    ],
    highlights,
    primerTitle: "占星地图读盘导览",
    primerPoints: [
      "MC 线主事业声望、AC 线主自我形象活力、DC 线主伴侣合作人缘、IC 线主居家安定与内在根基。",
      "吉星（金/木/日）走线通常对应顺遂、人缘或贵人机会；土/火/冥走线常带来高压考验或深度蜕变。",
      "先在占星地图筛出意向城市，再切到「重置盘」核对整张十二宫排布，是地理占星的标准组合拳。",
    ],
    aiPrompts: [
      {
        label: "结合我的占星地图推荐适合发展的方位",
        prompt: "请基于我当前占星地图（ACG）的行星线分布与选定落点数据，分析哪些区域的线组最利于事业拓展、感情合作与身心安居。",
      },
    ],
    proSwitchText: "展开全量线选择器、经纬数值表、世运事件与参考表",
  };
}

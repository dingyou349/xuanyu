import { asArray, asNullableRecord, asRecord } from "../astro/astroTypes";
import {
  ANGLE_LABEL,
  CORE_PLANET_IDS,
  HOUSE_PLAIN,
  PLANET_PLAIN,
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

export interface RelocationAngularHit {
  planetId: string;
  angleId: string;
  orb: number;
  house: number | null;
}

export interface RelocationAngleDelta {
  id: string;
  natal?: AuxPoint;
  moved?: AuxPoint;
  deltaDeg: number | null;
  signChanged: boolean;
}

export interface RelocationHouseShift {
  id: string;
  sign?: string;
  signlon?: number;
  natalHouse: number | null;
  movedHouse: number | null;
  changed: boolean;
  angularHit: RelocationAngularHit | null;
}

export interface RelocationPlainInput {
  natalChart: unknown;
  relocChart: unknown;
  birthLat: number | null;
  birthLon: number | null;
  targetLat: number | null;
  targetLon: number | null;
  placeName?: string;
}

export function analyzeRelocationData(input: RelocationPlainInput) {
  const natalEnv = asRecord(input.natalChart);
  const natalBody = asNullableRecord(asRecord(natalEnv.result).chart) ?? asRecord(natalEnv.chart);
  const movedEnv = asRecord(input.relocChart);
  const movedBody = asNullableRecord(movedEnv.chart) ?? asRecord(asRecord(movedEnv.result).chart);
  const natalObjs = asArray<AuxPoint>(natalBody.objects);
  const movedObjs = asArray<AuxPoint>(movedBody.objects);
  const natalMap = new Map(natalObjs.map((p) => [p.id, p]));
  const movedMap = new Map(movedObjs.map((p) => [p.id, p]));

  const sameCoord =
    input.birthLat !== null &&
    input.birthLon !== null &&
    input.targetLat !== null &&
    input.targetLon !== null &&
    Math.abs(input.birthLat - input.targetLat) < 0.01 &&
    Math.abs(input.birthLon - input.targetLon) < 0.01;

  const angleIds = ["Asc", "MC", "Desc", "IC"] as const;
  const angleDeltas: RelocationAngleDelta[] = angleIds
    .filter((id) => natalMap.has(id) || movedMap.has(id))
    .map((id) => {
      const natal = natalMap.get(id);
      const moved = movedMap.get(id);
      const deltaDeg = signedShortestArc(natal?.lon, moved?.lon);
      return {
        id,
        natal,
        moved,
        deltaDeg,
        signChanged: Boolean(natal?.sign && moved?.sign && natal.sign !== moved.sign),
      };
    });

  const angularHits: RelocationAngularHit[] = [];
  for (const planetId of CORE_PLANET_IDS) {
    const p = movedMap.get(planetId);
    if (!p || typeof p.lon !== "number") continue;
    let best: RelocationAngularHit | null = null;
    for (const angleId of angleIds) {
      const ang = movedMap.get(angleId);
      const orb = angularDistance(p.lon, ang?.lon);
      if (orb !== null && orb <= 5 && (!best || orb < best.orb)) {
        best = { planetId, angleId, orb, house: parseHouseNumber(p.house) };
      }
    }
    if (best) angularHits.push(best);
  }
  angularHits.sort((a, b) => a.orb - b.orb);

  const angularByPlanet = new Map(angularHits.map((hit) => [hit.planetId, hit]));
  const houseShifts: RelocationHouseShift[] = CORE_PLANET_IDS
    .filter((id) => movedMap.has(id))
    .map((id) => {
      const natal = natalMap.get(id);
      const moved = movedMap.get(id)!;
      const natalHouse = parseHouseNumber(natal?.house);
      const movedHouse = parseHouseNumber(moved.house);
      return {
        id,
        sign: moved.sign,
        signlon: moved.signlon ?? (typeof moved.lon === "number" ? ((moved.lon % 30) + 30) % 30 : undefined),
        natalHouse,
        movedHouse,
        changed: natalHouse !== null && movedHouse !== null && natalHouse !== movedHouse,
        angularHit: angularByPlanet.get(id) ?? null,
      };
    });

  const natalDiurnal = typeof natalBody.isDiurnal === "boolean" ? natalBody.isDiurnal : null;
  const movedDiurnal = typeof movedBody.isDiurnal === "boolean" ? movedBody.isDiurnal : null;
  const sectFlipped = natalDiurnal !== null && movedDiurnal !== null && natalDiurnal !== movedDiurnal;

  const natalFortune = natalMap.get("Pars Fortuna");
  const movedFortune = movedMap.get("Pars Fortuna");
  const fortuneMoved = Boolean(
    natalFortune?.sign &&
      movedFortune?.sign &&
      (natalFortune.sign !== movedFortune.sign ||
        (angularDistance(natalFortune.lon, movedFortune.lon) ?? 0) > 1),
  );

  return {
    sameCoord,
    angleDeltas,
    angularHits,
    houseShifts,
    sectFlipped,
    natalDiurnal,
    movedDiurnal,
    fortuneMoved,
    natalFortune,
    movedFortune,
  };
}

export function buildRelocationPlainModel(input: RelocationPlainInput): AuxPlainModel {
  const analysis = analyzeRelocationData(input);
  const cityLabel = input.placeName || "出生地（未重置）";
  const changedAngles = analysis.angleDeltas.filter((a) => a.signChanged);
  const movedPlanetsCount = analysis.houseShifts.filter((s) => s.changed).length;

  const highlights: AuxPlainHighlight[] = [];

  if (analysis.sameCoord) {
    highlights.push({
      id: "reloc-unmoved",
      label: "尚未切换目标城市",
      badge: "等待选点",
      tone: "caution",
      detail: "当前重置坐标与出生地一致，四轴和十二宫与本命盘完全相同。点击上方「选择目标城市」即可看到迁居后的四轴偏移与行星角化。",
    });
  }

  for (const hit of analysis.angularHits.slice(0, 3)) {
    const angInfo = ANGLE_LABEL[hit.angleId] ?? { name: hit.angleId, theme: "核心轴线" };
    highlights.push({
      id: `ang-${hit.planetId}-${hit.angleId}`,
      label: `${auxPlanetCn(hit.planetId)} 合 ${angInfo.name}`,
      badge: `角化 Δ${hit.orb.toFixed(2)}°`,
      tone: hit.orb <= 1.5 ? "warn" : "angular",
      detail: `${auxPlanetCn(hit.planetId)}（${PLANET_PLAIN[hit.planetId] ?? "行星能量"}）紧密贴近新${angInfo.name}，在「${cityLabel}」会直接放大「${angInfo.theme}」维度的体验。`,
      focusId: hit.planetId,
    });
  }

  if (analysis.sectFlipped) {
    highlights.push({
      id: "reloc-sect-flip",
      label: "昼夜盘翻面",
      badge: `${analysis.natalDiurnal ? "日生→夜生" : "夜生→日生"}`,
      tone: "sect",
      detail: `跨经度重置后太阳越过了新地平线，本盘由${analysis.natalDiurnal ? "日间盘转为夜间盘" : "夜间盘转为日间盘"}，古典得时失时与希腊点（如福点）口径同步改观。`,
    });
  }

  for (const ang of changedAngles.slice(0, 2)) {
    const info = ANGLE_LABEL[ang.id];
    highlights.push({
      id: `angle-shift-${ang.id}`,
      label: `${info?.name ?? ang.id}换座：${auxSignCn(ang.natal?.sign)} → ${auxSignCn(ang.moved?.sign)}`,
      badge: ang.deltaDeg !== null ? `${ang.deltaDeg > 0 ? "+" : ""}${ang.deltaDeg.toFixed(1)}°` : "换座",
      tone: "shift",
      detail: `在「${cityLabel}」，你的${info?.theme ?? "轴线风格"}转向${auxSignCn(ang.moved?.sign)}座（${SIGN_PLAIN[ang.moved?.sign || ""] ?? "新落座气质"}）。`,
      focusId: ang.id,
    });
  }

  const keyHouseMove = analysis.houseShifts.find(
    (s) => s.changed && s.movedHouse !== null && [1, 4, 7, 10].includes(s.movedHouse) && !s.angularHit,
  );
  if (keyHouseMove && highlights.length < 5) {
    highlights.push({
      id: `house-move-${keyHouseMove.id}`,
      label: `${auxPlanetCn(keyHouseMove.id)} 迁入 ${keyHouseMove.movedHouse} 宫`,
      badge: `${keyHouseMove.natalHouse}宫 → ${keyHouseMove.movedHouse}宫`,
      tone: "accent",
      detail: `${auxPlanetCn(keyHouseMove.id)}从本命 ${keyHouseMove.natalHouse} 宫进入新地点角宫 ${HOUSE_PLAIN[keyHouseMove.movedHouse!] ?? `${keyHouseMove.movedHouse}宫`}，该星主题在该地更容易显化。`,
      focusId: keyHouseMove.id,
    });
  }

  const ascRow = analysis.angleDeltas.find((a) => a.id === "Asc");
  const mcRow = analysis.angleDeltas.find((a) => a.id === "MC");

  return {
    eyebrow: "异地重置 · 简明解读",
    headline: analysis.sameCoord
      ? "当前为出生地基准盘，选一座目标城市看变化"
      : `${cityLabel}：${analysis.angularHits.length ? `${analysis.angularHits.length} 颗星体角化放大` : `${movedPlanetsCount} 颗行星落宫迁移`}`,
    lead: analysis.sameCoord
      ? "重置盘保留你的真实出生瞬间，只换城市经纬度重算四轴与十二宫，用来判断去某座城市定居、求学或发展事业时，本命里哪些特质最容易被激活。"
      : `移居至「${cityLabel}」后，新上升落${auxSignCn(ascRow?.moved?.sign)}座、新天顶落${auxSignCn(mcRow?.moved?.sign)}座；共有 ${changedAngles.length} 条轴线换座、${movedPlanetsCount} 颗主星换宫${analysis.sectFlipped ? "，且触发昼夜翻面" : ""}。`,
    guideLine: "保留出生瞬间、只换地点重算四轴与十二宫，看异地发展时哪颗星被角化放大",
    tone: analysis.sameCoord ? "prompt" : "neutral",
    actionHint: analysis.sameCoord
      ? { text: "当前重置地点与出生地一致，尚未产生异地偏移。", buttonLabel: "选择目标城市" }
      : undefined,
    metrics: [
      { label: "新上升 AC", value: `${auxSignCn(ascRow?.moved?.sign)} ${fmtOptNum(ascRow?.moved?.signlon, 1)}°`, tone: ascRow?.signChanged ? "shift" : "neutral" },
      { label: "新天顶 MC", value: `${auxSignCn(mcRow?.moved?.sign)} ${fmtOptNum(mcRow?.moved?.signlon, 1)}°`, tone: mcRow?.signChanged ? "shift" : "neutral" },
      { label: "角化行星 (≤5°)", value: `${analysis.angularHits.length} 颗`, tone: analysis.angularHits.length ? "angular" : "neutral" },
      { label: "昼夜状态", value: analysis.sectFlipped ? "已翻面" : analysis.movedDiurnal === null ? "暂无数据" : analysis.movedDiurnal ? "日间盘" : "夜间盘", tone: analysis.sectFlipped ? "sect" : "neutral" },
    ],
    highlights,
    primerTitle: "重置盘读盘导览",
    primerPoints: [
      "行星黄经由出生瞬间决定，换城市不会改变你的本命太阳星座与行星相位，但会大幅移动四轴和十二宫。",
      "优先看「角化行星」（距新 AC/MC/DC/IC 5° 内）：它就像在该地把这颗星的音量拧到最大。",
      "可与「占星地图 ACG」互证：地图上穿过该城的星体走线，正对应重置盘里贴近该轴的行星。",
    ],
    aiPrompts: [
      {
        label: `解读我在「${cityLabel}」的事业与生活重心`,
        prompt: `请结合我当前重置盘（目标地点：${cityLabel}）的四轴变化、角化行星与落宫迁移，用通俗清晰的语言分析我在这座城市的事业发展、人际缘分与居住感受。`,
      },
      {
        label: "评估是否适合长期定居或拓展事业",
        prompt: `基于当前重置盘（${cityLabel}）的实算数据，对比本命盘说明去这里发展的最大加分项与需要注意的课题。`,
      },
    ],
    proSwitchText: "查看四角 Δ 偏移表、完整重置宫位、古典尊贵与行星落宫明细",
  };
}

export function buildRelocationProSummary(input: RelocationPlainInput): string {
  const analysis = analyzeRelocationData(input);
  const lines = [
    `【异地重置盘摘要】地点：${input.placeName || "出生地（未重置）"}`,
    `四角对比（本命 → 重置）：`,
    ...analysis.angleDeltas.map((a) => {
      const n = a.natal ? `${auxSignCn(a.natal.sign)} ${fmtOptNum(a.natal.signlon)}°` : "—";
      const m = a.moved ? `${auxSignCn(a.moved.sign)} ${fmtOptNum(a.moved.signlon)}°` : "—";
      const d = a.deltaDeg !== null ? ` (Δ${a.deltaDeg > 0 ? "+" : ""}${a.deltaDeg.toFixed(2)}°${a.signChanged ? " 换座" : ""})` : "";
      return `  ${a.id}: ${n} → ${m}${d}`;
    }),
  ];
  if (analysis.angularHits.length) {
    lines.push("角化行星（≤5°）：");
    for (const h of analysis.angularHits) {
      lines.push(`  ${auxPlanetCn(h.planetId)} 合 ${h.angleId}（误差 ${h.orb.toFixed(2)}°）`);
    }
  }
  if (analysis.sectFlipped) {
    lines.push(`昼夜盘翻面：${analysis.natalDiurnal ? "日间盘 → 夜间盘" : "夜间盘 → 日间盘"}`);
  }
  return lines.join("\n");
}

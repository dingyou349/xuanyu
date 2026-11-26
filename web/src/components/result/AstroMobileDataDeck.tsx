import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import React, { useEffect, useId, useState, useMemo, useRef } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "../ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible";
import { AstroMeaningContent, bodyMeaning, houseMeaning, signMeaning } from "../../renderers/astro/AstroMeaningTooltip";
import { ZodiacGlyph } from "../../renderers/astro/ZodiacGlyph";
import {
  UNICODE_FALLBACK,
  ZODIAC_SIGNS,
  PLANET_ZH,
  HOUSE_ZH_NAMES,
  formatRulership,
  splitDeg,
} from "../../renderers/astro/astroConstants";
import {
  ZH_NAMES,
  ZH_SYMBOLS,
} from "../../renderers/deck/astroDeckConstants";

export interface AstroMobileDataDeckProps {
  chartData: any;
  settings?: any;
  focusedPlanetId?: string;
}

export type DeckTabId = "planets" | "aspects" | "houses" | "elements" | "classical";

const EXTRA_POINT_NAMES: Record<string, string> = {
  Ceres: "谷神星", Pallas: "智神星", Juno: "婚神星", Vesta: "灶神星", Pholus: "福洛斯",
  "Purple Clouds": "紫气", Intp_Apog: "月远地点", Intp_Perg: "月近地点", LifeMasterDeg74: "命度",
};
const planetName = (id: string) => PLANET_ZH[id] || ZH_NAMES[id] || EXTRA_POINT_NAMES[id] || id;
const planetGlyph = (id: string) => UNICODE_FALLBACK.planets[id] || ZH_SYMBOLS[id] || "";
const finiteNumber = (value: unknown): number | null => {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};
const aspectAngleByName: Record<string, number> = { Conjunction: 0, Sextile: 60, Square: 90, Trine: 120, Opposition: 180 };

function PlanetMeaningActions({ id, name, signId, signName, house, defaultExpanded }: {
  id: string; name: string; signId: string; signName: string; house: number | null; defaultExpanded: boolean;
}) {
  const panelId = useId();
  const entries = [
    { key: "planet", label: `${name}释义`, tip: bodyMeaning(id) },
    { key: "sign", label: `${signName}释义`, tip: signMeaning(signId) },
    ...(house === null ? [] : [{ key: "house", label: `第${house}宫释义`, tip: houseMeaning(`House${house}`) }]),
  ].filter((entry) => entry.tip !== null);
  const [active, setActive] = useState(defaultExpanded ? entries[0]?.key ?? null : null);
  const selected = entries.find((entry) => entry.key === active);
  const tip = selected?.tip;
  const repeatsHeading = defaultExpanded && selected?.key === "planet" && tip?.title?.replace(/[：:]$/, "") === name;
  if (!entries.length) return null;

  return <section className="min-w-0" aria-label={`${name}相关释义`}>
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,5rem),1fr))] gap-1.5">
      {entries.map((entry) => <Button type="button" size="sm" variant="outline" key={entry.key}
        className="h-auto min-h-9 px-2 py-1.5 leading-tight whitespace-normal aria-expanded:bg-xy-accent-soft aria-expanded:font-semibold"
        aria-expanded={active === entry.key} aria-controls={panelId}
        onClick={() => setActive((previous) => previous === entry.key ? null : entry.key)}>
        {entry.label}
      </Button>)}
    </div>
    <div id={panelId} className="planet-meaning-content" role="region" aria-label={selected?.label} hidden={!selected}>
      {tip && <AstroMeaningContent tip={repeatsHeading ? { ...tip, title: undefined } : tip} />}
    </div>
  </section>;
}

function chartObjects(result: any): any[] {
  return Array.isArray(result?.chart?.objects) ? result.chart.objects
    : result?.planets && typeof result.planets === "object" ? Object.values(result.planets) : [];
}

export function hasAstroDataPoint(chartData: any, id: string) {
  return chartObjects(chartData?.result).some((point) => (point?.id || point?.name) === id && Number.isFinite(point.lon));
}

export function AstroMobileDataDeck({ chartData, settings, focusedPlanetId }: AstroMobileDataDeckProps) {
  const [activeTab, setActiveTab] = useState<DeckTabId>("planets");
  const readingTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const title = readingTitle.current;
    title?.focus({ preventScroll: true });
    title?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [focusedPlanetId]);
  const handleTabKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const current = tabs.indexOf(event.target as HTMLButtonElement);
    if (!tabs.length || current < 0) return;
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
      : (current + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    const nextTab = tabs[next];
    event.preventDefault();
    event.stopPropagation();
    nextTab.focus();
    if (nextTab.dataset.deckTab) setActiveTab(nextTab.dataset.deckTab as DeckTabId);
  };

  const r = chartData?.result || {};
  const c = r.chart || {};
  const params = chartData?.params || r.params || {};
  const rawAspectMap = c.normalAsp ?? r.normalAsp ?? c.aspects?.normalAsp ?? r.aspects?.normalAsp ??
    (typeof r.aspects === "object" ? r.aspects : null);

  const diurnalValue = c.isDiurnal ?? r.isDiurnal;
  const isDiurnal = typeof diurnalValue === "boolean" ? diurnalValue : null;
  const rawHouseList: any[] = Array.isArray(c.houses) && c.houses.length > 0
    ? c.houses
    : Array.isArray(r.houses) && r.houses.length > 0
    ? r.houses
    : [];

  const rawObjects = chartObjects(r);

  // Helper to safely parse house number from formats like "House1" or 1
  const parseHouseNum = (h: any): number | null => {
    const m = typeof h === "string" ? h.match(/\d+/) : null;
    const value = typeof h === "number" ? h : m ? Number(m[0]) : NaN;
    return Number.isInteger(value) && value >= 1 && value <= 12 ? value : null;
  };

  const PLANET_ORDER_PRIORITY: Record<string, number> = {
    Sun: 1,
    Moon: 2,
    Mercury: 3,
    Venus: 4,
    Mars: 5,
    Jupiter: 6,
    Saturn: 7,
    Uranus: 8,
    Neptune: 9,
    Pluto: 10,
    Asc: 11,
    Ascendant: 11,
    MC: 12,
    Midheaven: 12,
    Dsc: 13,
    Descendant: 13,
    IC: 14,
    TrueNode: 15,
    NorthNode: 15,
    SouthNode: 16,
    Lilith: 17,
    Chiron: 18,
    Ceres: 19,
    Pallas: 20,
    Juno: 21,
    Vesta: 22,
    Fortune: 23,
    LotOfFortune: 23,
  };

  // 1. Process Planets
  const planetsList = useMemo(() => {
    return rawObjects
      .filter((o: any) => typeof o?.lon === "number" && Number.isFinite(o.lon))
      .map((o: any) => {
        const id = o.id || o.name || "";
        const signIdx = Math.floor(((o.lon % 360) + 360) % 360 / 30);
        const signObj = ZODIAC_SIGNS[signIdx] || ZODIAC_SIGNS[0];
        const signDeg = typeof o.signlon === "number" ? o.signlon : o.lon % 30;
        const [deg, min] = splitDeg(signDeg);
        const isRetrograde = o.movedir === "Retrograde" || (typeof o.lonspeed === "number" && o.lonspeed < 0);
        const glyph = planetGlyph(id);
        const zh = planetName(id);
        const signZh = (signObj.zh || "") + "座";
        const dignity = o.dignity || o.rulership || o.essentialDignity;

        return {
          id,
          zh,
          glyph,
          signId: signObj.id,
          signZh,
          signColor: signObj.color,
          deg,
          min,
          lon: o.lon,
          isRetrograde,
          house: parseHouseNum(o.house),
          dignity: dignity ? formatRulership(dignity) : undefined,
          speed: typeof o.lonspeed === "number" ? o.lonspeed.toFixed(2) : undefined,
        };
      })
      .sort((a, b) => {
        const pA = PLANET_ORDER_PRIORITY[a.id] ?? 99;
        const pB = PLANET_ORDER_PRIORITY[b.id] ?? 99;
        if (pA !== pB) return pA - pB;
        return a.lon - b.lon;
      });
  }, [rawObjects]);

  // 2. Process Aspects
  const aspectsList = useMemo(() => {
    const aspectItems: any[] = [];
    const processedPairs = new Set<string>();

    if (rawAspectMap && typeof rawAspectMap === "object" && !Array.isArray(rawAspectMap)) {
      for (const [p1Key, p1Obj] of Object.entries(rawAspectMap as Record<string, any>)) {
        if (!p1Obj || typeof p1Obj !== "object") continue;
        const allP1Asp = [
          ...(Array.isArray(p1Obj.Exact) ? p1Obj.Exact : []),
          ...(Array.isArray(p1Obj.Applicative) ? p1Obj.Applicative : []),
          ...(Array.isArray(p1Obj.Separative) ? p1Obj.Separative : []),
          ...(Array.isArray(p1Obj.None) ? p1Obj.None : []),
          ...(Array.isArray(p1Obj.Obvious) ? p1Obj.Obvious : []),
        ];
        for (const asp of allP1Asp) {
          const p2Key = asp.id || asp.target || asp.p2;
          if (!p2Key) continue;
          const pairKey = [p1Key, p2Key].sort().join("-");
          if (processedPairs.has(pairKey)) continue;
          processedPairs.add(pairKey);

          const deg = finiteNumber(asp.asp ?? asp.deg);
          const rawOrb = finiteNumber(asp.orb);
          const orb = rawOrb === null ? null : Math.abs(rawOrb);
          const [orbDeg, orbMin] = orb === null ? [null, null] : splitDeg(orb);

          let glyph = "✦";
          let nature: "harmonic" | "tense" | "neutral" = "neutral";
          if (deg === 0) { glyph = "☌"; nature = "neutral"; }
          else if (deg === 60) { glyph = "⚹"; nature = "harmonic"; }
          else if (deg === 90) { glyph = "□"; nature = "tense"; }
          else if (deg === 120) { glyph = "△"; nature = "harmonic"; }
          else if (deg === 180) { glyph = "☍"; nature = "tense"; }

          aspectItems.push({
            id: `asp-${p1Key}-${p2Key}`,
            p1Id: p1Key,
            p1Zh: planetName(p1Key),
            p1Glyph: planetGlyph(p1Key),
            p2Id: p2Key,
            p2Zh: planetName(p2Key),
            p2Glyph: planetGlyph(p2Key),
            type: deg === null ? "相位角度未提供" : `${deg}°`,
            deg,
            glyph,
            nature,
            orb,
            orbText: orbDeg === null ? null : `${orbDeg}°${String(orbMin).padStart(2, "0")}′`,
          });
        }
      }
    } else if (Array.isArray(rawAspectMap)) {
      rawAspectMap.forEach((asp: any, idx: number) => {
        const p1 = asp.p1 || asp.planet1 || "P1";
        const p2 = asp.p2 || asp.planet2 || "P2";
        const type = asp.type || asp.aspect || "Aspect";
        const deg = finiteNumber(asp.aspectDeg ?? asp.deg ?? asp.asp) ?? aspectAngleByName[type] ?? null;
        const rawOrb = finiteNumber(asp.orb);
        const orb = rawOrb === null ? null : Math.abs(rawOrb);
        const [orbDeg, orbMin] = orb === null ? [null, null] : splitDeg(orb);

        let glyph = "✦";
        let nature: "harmonic" | "tense" | "neutral" = "neutral";
        if (deg === 0 || type === "Conjunction") { glyph = "☌"; nature = "neutral"; }
        else if (deg === 60 || type === "Sextile") { glyph = "⚹"; nature = "harmonic"; }
        else if (deg === 90 || type === "Square") { glyph = "□"; nature = "tense"; }
        else if (deg === 120 || type === "Trine") { glyph = "△"; nature = "harmonic"; }
        else if (deg === 180 || type === "Opposition") { glyph = "☍"; nature = "tense"; }

        aspectItems.push({
          id: `asp-${idx}`,
          p1Id: p1,
          p1Zh: planetName(p1),
          p1Glyph: planetGlyph(p1),
          p2Id: p2,
          p2Zh: planetName(p2),
          p2Glyph: planetGlyph(p2),
          type,
          deg,
          glyph,
          nature,
          orb,
          orbText: orbDeg === null ? null : `${orbDeg}°${String(orbMin).padStart(2, "0")}′`,
        });
      });
    }

    return aspectItems.sort((a, b) => (a.orb ?? Infinity) - (b.orb ?? Infinity));
  }, [rawAspectMap]);

  // 相位的入离状态以当前星体的原始记录为准，不能沿用反向记录。
  const aspectPhase = (body: string, target: string): string | null => {
    if (!rawAspectMap || Array.isArray(rawAspectMap)) return null;
    const group = rawAspectMap[body];
    if (!group || typeof group !== "object") return null;
    for (const [bucket, label] of [["Exact", "正合"], ["Applicative", "入相"], ["Separative", "离相"]] as const) {
      if (Array.isArray(group[bucket]) && group[bucket].some((item: any) => (item.id || item.target || item.p2) === target)) return label;
    }
    return null;
  };

  // 3. Process 12 Houses
  const housesList = useMemo(() => {
    return rawHouseList.slice(0, 12).filter((h: any) => h && typeof h === "object").map((h: any) => {
      const houseNum = parseHouseNum(h.house ?? h.num ?? h.id);
      const lon = typeof h.lon === "number" && Number.isFinite(h.lon) ? h.lon : null;
      const signIdx = lon === null ? -1 : Math.floor(((lon % 360) + 360) % 360 / 30);
      const signObj = signIdx < 0 ? ZODIAC_SIGNS.find((sign) => sign.id === h.sign) : ZODIAC_SIGNS[signIdx];
      const [deg, min] = lon === null ? [null, null] : splitDeg(lon % 30);

      // Occupant planets
      const occupants = houseNum === null ? [] : planetsList.filter((p) => p.house === houseNum);

      return {
        houseNum,
        nameZh: houseNum === null ? "宫位编号未提供" : HOUSE_ZH_NAMES[houseNum] || `第${houseNum}宫`,
        lon,
        signZh: signObj ? signObj.zh + "座" : null,
        signId: signObj?.id,
        signColor: signObj?.color,
        cuspText: deg === null ? null : `${deg}°${String(min).padStart(2, "0")}′`,
        occupants,
      };
    });
  }, [rawHouseList, planetsList]);

  // 4. Elements & Modalities Balance
  const elementalBalance = useMemo(() => {
    const counts = {
      fire: 0,
      earth: 0,
      air: 0,
      water: 0,
      cardinal: 0,
      fixed: 0,
      mutable: 0,
    };

    const CORE_STARS = new Set(["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Asc", "MC"]);
    const countedStars = new Set<string>();
    let totalScore = 0;
    let includedCount = 0;

    planetsList.forEach((p) => {
      if (!CORE_STARS.has(p.id) || countedStars.has(p.id)) return;
      countedStars.add(p.id);
      const weight = p.id === "Sun" || p.id === "Moon" || p.id === "Asc" ? 2 : 1;
      totalScore += weight;
      includedCount += 1;

      // Element
      const signIdx = Math.floor(((p.lon % 360) + 360) % 360 / 30);
      const elemIdx = signIdx % 4; // 0 Fire, 1 Earth, 2 Air, 3 Water
      if (elemIdx === 0) counts.fire += weight;
      else if (elemIdx === 1) counts.earth += weight;
      else if (elemIdx === 2) counts.air += weight;
      else if (elemIdx === 3) counts.water += weight;

      // Modality: 0 Cardinal, 1 Fixed, 2 Mutable
      const modIdx = signIdx % 3;
      if (modIdx === 0) counts.cardinal += weight;
      else if (modIdx === 1) counts.fixed += weight;
      else if (modIdx === 2) counts.mutable += weight;
    });

    const safeTotal = totalScore || 1;
    return {
      totalScore,
      includedCount,
      firePct: Math.round((counts.fire / safeTotal) * 100),
      earthPct: Math.round((counts.earth / safeTotal) * 100),
      airPct: Math.round((counts.air / safeTotal) * 100),
      waterPct: Math.round((counts.water / safeTotal) * 100),
      fireCount: counts.fire,
      earthCount: counts.earth,
      airCount: counts.air,
      waterCount: counts.water,
      cardinalPct: Math.round((counts.cardinal / safeTotal) * 100),
      fixedPct: Math.round((counts.fixed / safeTotal) * 100),
      mutablePct: Math.round((counts.mutable / safeTotal) * 100),
      cardinalCount: counts.cardinal,
      fixedCount: counts.fixed,
      mutableCount: counts.mutable,
    };
  }, [planetsList]);

  // 5. Classical Receptions & Surroundings
  const classicalData = useMemo(() => {
    const mutuals = r.mutualReceptions || r.configurations?.mutual || {};
    const receptions = r.receptions || r.configurations?.receptions || {};
    const surround = r.configurations?.surroundings || r.surroundings || {};

    const list: Array<{ tag: string; label: string; desc: string }> = [];

    // Sect
    list.push(isDiurnal === null ? {
      tag: "昼夜", label: "昼夜状态未提供", desc: "当前盘未提供昼夜状态。",
    } : {
      tag: "宗派",
      label: isDiurnal ? "日间星盘 (Diurnal)" : "夜间星盘 (Nocturnal)",
      desc: isDiurnal ? "太阳位于地平线上方，以太阳、木星、土星为发光尊者" : "太阳位于地平线下方，以月亮、金星、火星为发光夜曜",
    });

    // Mutuals
    if (Array.isArray(mutuals.normal)) {
      mutuals.normal.forEach((m: any) => {
        const idA = m.p1 || m.idA || "星体A";
        const idB = m.p2 || m.idB || "星体B";
        list.push({
          tag: "互容",
          label: `${PLANET_ZH[idA] || idA} ⇄ ${PLANET_ZH[idB] || idB}`,
          desc: "双曜互居彼此庙旺界道之位，彼此帮扶共振",
        });
      });
    }

    // Receptions
    if (Array.isArray(receptions.normal)) {
      receptions.normal.forEach((rc: any) => {
        const b = rc.beneficiary || rc.p1 || "星体";
        const s = rc.supplier || rc.p2 || "星体";
        list.push({
          tag: "接纳",
          label: `${PLANET_ZH[s] || s} 接纳 ${PLANET_ZH[b] || b}`,
          desc: "定位主星提供能量庇护与接纳赋能",
        });
      });
    }

    return list;
  }, [r, isDiurnal]);

  function renderPlanetDetails(p: (typeof planetsList)[number], defaultExpanded = false) {
    const related = aspectsList.filter((asp) => asp.p1Id === p.id || asp.p2Id === p.id);
    return <div className="grid min-w-0 gap-3">
      <PlanetMeaningActions key={p.id} id={p.id} name={p.zh} signId={p.signId} signName={p.signZh}
        house={p.house} defaultExpanded={defaultExpanded} />
      <div className="min-w-0">
        <h5 className="planet-aspect-heading">相关相位</h5>
        {related.length ? <ul className="planet-aspect-list" role="list">
          {related.map((asp) => {
            const otherId = asp.p1Id === p.id ? asp.p2Id : asp.p1Id;
            const otherName = asp.p1Id === p.id ? asp.p2Zh : asp.p1Zh;
            const phase = aspectPhase(p.id, otherId);
            return <li className="planet-aspect-item" key={asp.id}>
              <span className="planet-aspect-target">
                {planetGlyph(otherId) && <span className="text-xy-gold" aria-hidden="true">{planetGlyph(otherId)} </span>}
                <strong>{otherName}</strong>
              </span>
              <span className={`planet-aspect-angle nature-${asp.nature}`}>
                {asp.deg === null ? "相位角度未提供" : <><span aria-hidden="true">{asp.glyph}</span> <span>{asp.deg}°</span></>}
              </span>
              <span className="planet-aspect-orb">
                {asp.orbText === null ? "容许度未提供" : <>容许度 <strong>{asp.orbText}</strong></>}
              </span>
              {phase && <span className="planet-aspect-phase">{phase}</span>}
            </li>;
          })}
        </ul> : <p className="planet-aspect-empty">{rawAspectMap == null ? "当前盘未提供相位数据" : "暂无相位数据"}</p>}
      </div>
    </div>;
  }

  if (focusedPlanetId) {
    const p = planetsList.find((point) => point.id === focusedPlanetId);
    if (!p) return null;
    return <section className="grid min-w-0 gap-3" aria-label={`${p.zh}详情`}>
      <div className="xy-workbench-section overflow-hidden rounded-lg border border-xy-border">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-xy-border px-3 py-2.5">
          {p.glyph && <span aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-full border border-xy-border bg-xy-surface-raised text-xl text-xy-accent">{p.glyph}</span>}
          <h4 ref={readingTitle} tabIndex={-1}
            className="m-0 min-w-0 break-words rounded-sm font-[family-name:var(--xy-font-display)] text-[20px] font-semibold leading-tight text-xy-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-xy-focus">
            {p.zh}
          </h4>
          {p.isRetrograde && <span className="ml-auto whitespace-nowrap rounded-full border border-xy-border bg-xy-surface px-2 py-0.5 text-xs font-semibold text-xy-danger">
            <span aria-hidden="true">℞ </span>逆行
          </span>}
        </div>
        <dl className="m-0 flex flex-wrap gap-x-4 gap-y-2 px-3 py-2.5 text-sm leading-snug text-xy-text">
          <div className="grid min-w-0 grow basis-28 gap-1">
            <dt className="text-xs text-xy-text-secondary">星座度数</dt>
            <dd className="m-0 flex flex-wrap items-baseline gap-x-1.5 font-semibold tabular-nums">
              <span><ZodiacGlyph sign={p.signId} className="mr-1" style={{ color: p.signColor }} />{p.signZh}</span>
              <span>{p.deg}°{String(p.min).padStart(2, "0")}′</span>
            </dd>
          </div>
          <div className="grid min-w-0 grow content-start gap-1">
            <dt className="text-xs text-xy-text-secondary">落宫</dt>
            <dd className="m-0 font-semibold">{p.house === null ? "未知" : `第${p.house}宫`}</dd>
          </div>
          {p.dignity && <div className="grid min-w-0 grow content-start gap-1">
            <dt className="text-xs text-xy-text-secondary">尊贵</dt>
            <dd className="m-0 font-semibold text-xy-accent">{p.dignity}</dd>
          </div>}
        </dl>
      </div>
      {renderPlanetDetails(p, true)}
    </section>;
  }

  const planetRows = <div className="deck-panel-planets">
            <div className="planets-table-header">
              <span>星曜</span>
              <span>星座度数</span>
              <span>落宫</span>
              <span>尊贵</span>
              <span aria-hidden="true" />
            </div>
            <div className="planets-table-rows">
              {planetsList.map((p) => (
                <Collapsible key={p.id} className="planet-row-collapsible">
                  <CollapsibleTrigger className="planet-table-row" aria-label={`${p.zh}，${p.signZh} ${p.deg}度${p.min}分，${p.house === null ? "落宫未知" : `第${p.house}宫`}${p.isRetrograde ? "，逆行" : ""}${p.dignity ? `，${p.dignity}` : ""}，查看相位与释义`}>
                  <span className="planet-col-name">
                    {p.glyph && <span className="p-glyph" aria-hidden="true">{p.glyph}</span>}
                    <strong className="p-name">{p.zh}</strong>
                    {p.isRetrograde && <span className="retrograde-badge">℞</span>}
                  </span>
                  <span className="planet-col-deg">
                    <ZodiacGlyph sign={p.signId} className="sign-glyph" style={{ color: p.signColor }} />
                    <span className="sign-name">{p.signZh}</span>
                    <strong className="deg-num">
                      {p.deg}°{String(p.min).padStart(2, "0")}′
                    </strong>
                  </span>
                  <span className="planet-col-house">
                    <span className="house-tag">{p.house === null ? "未知" : `第${p.house}宫`}</span>
                  </span>
                  <span className="planet-col-dignity">
                    {p.dignity ? (
                      <span className="dignity-badge">{p.dignity}</span>
                    ) : (
                      <span className="dignity-none">-</span>
                    )}
                  </span>
                  <ChevronDown className="planet-row-chevron" aria-hidden="true" />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="planet-aspect-content" role="region" aria-label={`${p.zh}详情`}>
                    {renderPlanetDetails(p)}
                  </CollapsibleContent>
                </Collapsible>
              ))}
            </div>
          </div>;

  return (
    <Tabs unstyled value={activeTab} onValueChange={(value) => {
      if (typeof value === "string") setActiveTab(value as DeckTabId);
    }} className="astro-mobile-data-deck" role="region" aria-label="占星数据分栏">
      <TabsList unstyled activateOnFocus onKeyDownCapture={handleTabKey} className="mobile-deck-tabs-ribbon" aria-label="占星数据分类">
        <TabsTrigger unstyled value="planets" data-deck-tab="planets" className={`deck-tab-btn ${activeTab === "planets" ? "active" : ""}`}>
          <span>行星落点</span>
          <small>{planetsList.length}</small>
        </TabsTrigger>
        <TabsTrigger unstyled value="aspects" data-deck-tab="aspects" className={`deck-tab-btn ${activeTab === "aspects" ? "active" : ""}`}>
          <span>相位网格</span>
          <small>{rawAspectMap == null ? "—" : aspectsList.length}</small>
        </TabsTrigger>
        <TabsTrigger unstyled value="houses" data-deck-tab="houses" className={`deck-tab-btn ${activeTab === "houses" ? "active" : ""}`}>
          <span>十二宫位</span>
          <small>{housesList.length}</small>
        </TabsTrigger>
        <TabsTrigger unstyled value="elements" data-deck-tab="elements" className={`deck-tab-btn ${activeTab === "elements" ? "active" : ""}`}>
          <span>元素形态</span>
        </TabsTrigger>
        <TabsTrigger unstyled value="classical" data-deck-tab="classical" className={`deck-tab-btn ${activeTab === "classical" ? "active" : ""}`}>
          <span>古典格局</span>
        </TabsTrigger>
      </TabsList>
      <div className="mobile-deck-panel-body">
        <TabsContent unstyled keepMounted value="planets">
          {activeTab === "planets" && planetRows}
        </TabsContent>

        {/* 2. Aspects List Tab */}
        <TabsContent unstyled keepMounted value="aspects">
          {activeTab === "aspects" && <div className="deck-panel-aspects">
            {aspectsList.length === 0 ? (
              <div className="deck-empty-tip">{rawAspectMap == null ? "当前盘未提供相位数据" : "暂无相位数据"}</div>
            ) : (
              <div className="aspects-cards-grid">
                {aspectsList.map((asp: any) => (
                  <div key={asp.id} className={`aspect-card nature-${asp.nature}`}>
                    <div className="asp-planets-pair">
                      <span className="pair-p1">
                        <strong>{asp.p1Glyph}</strong> {asp.p1Zh}
                      </span>
                      <span className="asp-symbol-tag" title={asp.deg === null ? "相位角度未提供" : `${asp.type} ${asp.deg}°`}>
                        {asp.deg === null ? "相位角度未提供" : `${asp.glyph} ${asp.deg}°`}
                      </span>
                      <span className="pair-p2">
                        <strong>{asp.p2Glyph}</strong> {asp.p2Zh}
                      </span>
                    </div>
                    <div className="asp-meta-bar">
                      <span className="orb-tag">{asp.orbText === null ? "容许度未提供" : `容许度 ${asp.orbText}`}</span>
                      <span className={`nature-tag ${asp.nature}`}>
                        {asp.nature === "harmonic" ? "柔和吉" : asp.nature === "tense" ? "张力刑" : asp.deg === 0 ? "合相" : "其他相位"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>}
        </TabsContent>

        {/* 3. Houses List Tab */}
        <TabsContent unstyled keepMounted value="houses">
          {activeTab === "houses" && <div className="deck-panel-houses">
            {housesList.length === 0 ? <div className="deck-empty-tip">当前盘未提供宫位数据</div> : <div className="houses-grid-cards">
              {housesList.map((h, index) => (
                <div key={h.houseNum ?? `unknown-${index}`} className="house-card">
                  <div className="house-card-header">
                    <span className="house-number-badge">{h.houseNum === null ? "宫头" : `Cusp ${h.houseNum}`}</span>
                    <span className="house-zh-title">{h.nameZh}</span>
                  </div>
                  <div className="house-cusp-info">
                    {h.signId && <ZodiacGlyph sign={h.signId} className="sign-glyph" style={{ color: h.signColor }} />}
                    <span>{h.signZh ?? "宫头星座未提供"}</span>
                    <strong>{h.cuspText ?? "度数未提供"}</strong>
                  </div>
                  <div className="house-occupants-list">
                    {h.occupants.length === 0 ? (
                      <span className="empty-occupant">当前数据无落宫星体</span>
                    ) : (
                      h.occupants.map((occ) => (
                        <span key={occ.id} className="occupant-pill" title={`${occ.zh} ${occ.deg}°`}>
                          <span className="occ-glyph">{occ.glyph}</span>
                          <span className="occ-name">{occ.zh}</span>
                        </span>
                      ))
                    )}
                    {planetsList.length === 0 ? <span className="empty-occupant">星体落宫未提供</span> : planetsList.some((p) => p.house === null) && <span className="empty-occupant">部分星体落宫未提供</span>}
                  </div>
                </div>
              ))}
            </div>}
          </div>}
        </TabsContent>

        {/* 4. Elements & Modalities Tab */}
        <TabsContent unstyled keepMounted value="elements">
          {activeTab === "elements" && <div className="deck-panel-elements">
            <p className="planet-balance-note">按已提供的 {elementalBalance.includedCount}/9 项统计：太阳、月亮和上升各计 2 分，水星、金星、火星、木星、土星和天顶各计 1 分。</p>
            {elementalBalance.totalScore === 0 ? <div className="deck-empty-tip">当前盘未提供可统计的星曜数据</div> : <>
            <div className="balance-section">
              <h4>四大元素平衡 (Elements)</h4>
              <div className="element-bars-list">
                <div className="elem-bar-row">
                  <span className="elem-label">火象 (白羊/狮子/射手)</span>
                  <div className="progress-track">
                    <div className="progress-fill fire" style={{ width: `${elementalBalance.firePct}%` }} />
                  </div>
                  <strong className="elem-stat">{elementalBalance.fireCount}分 ({elementalBalance.firePct}%)</strong>
                </div>

                <div className="elem-bar-row">
                  <span className="elem-label">土象 (金牛/处女/摩羯)</span>
                  <div className="progress-track">
                    <div className="progress-fill earth" style={{ width: `${elementalBalance.earthPct}%` }} />
                  </div>
                  <strong className="elem-stat">{elementalBalance.earthCount}分 ({elementalBalance.earthPct}%)</strong>
                </div>

                <div className="elem-bar-row">
                  <span className="elem-label">风象 (双子/天秤/水瓶)</span>
                  <div className="progress-track">
                    <div className="progress-fill air" style={{ width: `${elementalBalance.airPct}%` }} />
                  </div>
                  <strong className="elem-stat">{elementalBalance.airCount}分 ({elementalBalance.airPct}%)</strong>
                </div>

                <div className="elem-bar-row">
                  <span className="elem-label">水象 (巨蟹/天蝎/双鱼)</span>
                  <div className="progress-track">
                    <div className="progress-fill water" style={{ width: `${elementalBalance.waterPct}%` }} />
                  </div>
                  <strong className="elem-stat">{elementalBalance.waterCount}分 ({elementalBalance.waterPct}%)</strong>
                </div>
              </div>
            </div>

            <div className="balance-section">
              <h4>三大动力形态 (Modalities)</h4>
              <div className="element-bars-list">
                <div className="elem-bar-row">
                  <span className="elem-label">本位开创 (Cardinal)</span>
                  <div className="progress-track">
                    <div className="progress-fill cardinal" style={{ width: `${elementalBalance.cardinalPct}%` }} />
                  </div>
                  <strong className="elem-stat">{elementalBalance.cardinalCount}分 ({elementalBalance.cardinalPct}%)</strong>
                </div>

                <div className="elem-bar-row">
                  <span className="elem-label">固定稳健 (Fixed)</span>
                  <div className="progress-track">
                    <div className="progress-fill fixed" style={{ width: `${elementalBalance.fixedPct}%` }} />
                  </div>
                  <strong className="elem-stat">{elementalBalance.fixedCount}分 ({elementalBalance.fixedPct}%)</strong>
                </div>

                <div className="elem-bar-row">
                  <span className="elem-label">变动适应 (Mutable)</span>
                  <div className="progress-track">
                    <div className="progress-fill mutable" style={{ width: `${elementalBalance.mutablePct}%` }} />
                  </div>
                  <strong className="elem-stat">{elementalBalance.mutableCount}分 ({elementalBalance.mutablePct}%)</strong>
                </div>
              </div>
            </div></>}
          </div>}
        </TabsContent>

        {/* 5. Classical Patterns Tab */}
        <TabsContent unstyled keepMounted value="classical">
          {activeTab === "classical" && <div className="deck-panel-classical">
            <div className="classical-patterns-list">
              {classicalData.map((item, idx) => (
                <SharedCard as="div" size="sm" key={idx} className={`${INFO_CARD} classical-card`}>
                  <div className="classical-card-header">
                    <span className="tag-badge">{item.tag}</span>
                    <strong className="classical-title">{item.label}</strong>
                  </div>
                  <p className="classical-desc">{item.desc}</p>
                </SharedCard>
              ))}
            </div>
          </div>}
        </TabsContent>
      </div>
    </Tabs>
  );
}

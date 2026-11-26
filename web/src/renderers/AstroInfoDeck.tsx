import { Button as ShadcnButton } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AstroInfoDeckProps,
  ZH_NAMES,
  ZH_SYMBOLS,
  formatRulership,
  formatHouseSystemName,
} from "./deck/astroDeckConstants";
import { DeckInfoTab } from "./deck/DeckInfoTab";
import { useOnlyRulerExaltReception } from "./astroSettings/astroInfoDisplayStore";
import { DeckAspectsTab } from "./deck/DeckAspectsTab";
import { DeckPlanetsTab } from "./deck/DeckPlanetsTab";
import { DeckClassicalTab } from "./deck/DeckClassicalTab";
import { DeckPossibilitiesTab } from "./deck/DeckPossibilitiesTab";
import { DeckPatternsTab } from "./deck/DeckPatternsTab";
import { DeckTabBar } from "./deck/DeckTabBar";
import type { AstroInfoDeckTab } from "./deck/astroDeckConstants";
import * as AstroText from "./astroClassical/astroText.js";
import {AstroEgyptDecanPanel} from "./astroEgypt/AstroEgyptDecanPanel";
import { AstroNotePanel } from "../components/result/AstroNotePanel";
import { AstroChartDetails } from "./deck/AstroChartDetails";
import { AI_SNAPSHOT_EVENT, collectAiSnapshots, type AiSnapshot } from "../ai/snapshotRegistry";
import { saveAstroSnapshotForChart } from "../ai/original/astro/astroSnapshotPersist";
import "./deck/astro-natal-deck.css";

export type { AstroInfoDeckProps };
export { formatHouseSystemName };

function InfoDeckPanel({ value, active, withTabs, preserve = false, scrollEgypt = true, children }: {
  value: AstroInfoDeckTab; active: boolean; withTabs: boolean; preserve?: boolean; scrollEgypt?: boolean; children: ReactNode;
}) {
  if (!withTabs && !preserve) return active ? <>{children}</> : null;
  return <TabsContent unstyled keepMounted value={value} className="info-deck-panel"
    {...(!withTabs ? { role: "presentation" as const, tabIndex: -1 } : {})}
    style={!withTabs ? { display: active ? "contents" : "none" } : value === "egypt" && scrollEgypt ? { overflowY: "auto" } : undefined}>
    {(active || preserve) ? children : null}
  </TabsContent>;
}

function formatZodiacal(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  const text = String(value);
  if (text === "0" || text.toLowerCase() === "tropical" || text === "回归黄道") return "回归黄道";
  if (text === "1" || text.toLowerCase() === "sidereal" || text === "恒星黄道") return "恒星黄道";
  return text;
}

function formatReferenceRulership(value: unknown): string {
  const values = Array.isArray(value) ? value : value == null ? [] : [value];
  const labels = (AstroText as any).AstroMsg || {};
  return values.map(item => labels[item] || String(item)).join("+");
}

/**
 * 「解读」页签（原版 `AstroChartMain.js` key=interpret 的盘内 AI 解读文本块）。
 *
 * 数据源 = 既有 `ai/snapshotRegistry` 已注册的技法快照（各面板只有在**拿到真实原生结果**时才注册）。
 * 契约（严禁造假）：
 *   · 有快照 → 逐条渲染其真实标题与正文（即原版解读页消费的盘内素材，逐字来自各技法引擎）；
 *   · 无快照 → 显式「尚未生成解读」，并给出跳 AI 解读页的入口；
 *   · 本组件**不生成任何解读文本**，也不把示例文案当解读。
 * 说明：本机 AI 生成结果按会话保存在「AI 分析」页（无命盘级结果存储），故此处如实标注来源为「快照素材」。
 */
export function DeckInterpretTab({ chartData }: { chartData: any }) {
  const [, setRevision] = useState(0);
  useEffect(() => {
    const refresh = () => setRevision(value => value + 1);
    if (typeof window !== "undefined") window.addEventListener(AI_SNAPSHOT_EVENT, refresh);
    refresh();
    return () => {
      if (typeof window !== "undefined") window.removeEventListener(AI_SNAPSHOT_EVENT, refresh);
    };
  }, []);

  // Derive from the current chart during render so a chart switch cannot show
  // the preceding chart's snapshot while a refresh effect is still pending.
  let snapshots: AiSnapshot[] = [];
  try { snapshots = collectAiSnapshots(chartData); } catch { /* empty on read failure */ }

  const clip = (text: string, max = 1600) => (text.length > max ? `${text.slice(0, max)}…（截断）` : text);
  const goAi = () => {
    if (typeof window !== "undefined") window.location.hash = "#ai";
  };

  if (!snapshots.length) {
    return (
      <Card as="section" variant="default" size="sm" aria-label="盘内解读（尚未生成）" className="gap-2 px-3">
        <p role="status" className="m-0 text-sm font-semibold text-xy-text">
          尚未生成解读：当前命盘还没有可展示的解读素材。
        </p>
        <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">
          AI 解读在「AI 分析」页按会话生成与保存；此处只呈现当前命盘的解读素材，无素材时留空。
        </p>
        <div>
          <ShadcnButton size="sm" variant="outline" type="button" onClick={goAi}>去 AI 解读页</ShadcnButton>
        </div>
      </Card>
    );
  }
  return (
    <section aria-label="盘内解读素材" className="grid min-w-0 gap-3">
      <p className="m-0 text-xs text-xy-text-secondary">
        以下 {snapshots.length} 段为当前命盘的解读素材：
      </p>
      {snapshots.map((snapshot) => (
        <Card as="article" key={snapshot.id} variant="default" size="sm" aria-label={`解读素材 ${snapshot.title}`}
          className="min-w-0 gap-0 rounded-lg border-xy-border py-0">
          <h4 className="m-0 border-b border-xy-border bg-xy-surface-sunken/40 px-3 py-2 text-sm font-semibold text-xy-text [overflow-wrap:anywhere]">{snapshot.title}</h4>
          <CardContent className="py-3">
            <pre className="astro-deck-interpret-text m-0 whitespace-pre-wrap text-xs leading-relaxed text-xy-text [overflow-wrap:anywhere]">
              {clip(snapshot.text)}
            </pre>
          </CardContent>
        </Card>
      ))}
      <div>
        <ShadcnButton size="sm" variant="outline" type="button" onClick={goAi}>去 AI 解读页</ShadcnButton>
      </div>
    </section>
  );
}

export function AstroInfoDeck({ chartData, settings, natalLayout = false, footer, persistNatalSnapshot = true, referenceTabsOnly = false, hideEgyptTab = false, hideTabBar = false, showPlanetLots = true, initialTab = "info", onTabChange, initialEgyptState, onEgyptStateChange }: AstroInfoDeckProps) {
  // PC AstroChartMain.js has seven tabs; Egypt E1 is grounded in its full 36 original Decans.
  // 移动端另补原版两页签：解读（interpret，盘内 AI 解读素材）与批注（memo，档案 memos 字段）。
  const [tab, setTab] = useState(initialTab);
  const [egyptVisited, setEgyptVisited] = useState(initialTab === "egypt");
  const scrollBody = useRef<HTMLDivElement>(null);
  const selectTab = (next: typeof tab) => {
    if (next === "egypt") setEgyptVisited(true);
    if (next !== tab && scrollBody.current) scrollBody.current.scrollTop = 0;
    setTab(next);
    onTabChange?.(next);
  };
  const [monomoiriaSystem, setMonomoiriaSystem] = useState<"chaldean" | "triplicity">("chaldean");
  const onlyRulerExalt = useOnlyRulerExaltReception();

  // [AI 挂载 task-14] 本命「astro」模块快照：原版 AstroChartMain 在本命盘算出后调
  // saveAstroAISnapshot → 本仓落 `saveTechniqueSnapshot('astro', …)`（正文由逐字移植的
  // buildAstroSnapshotContent 产出）。只在**拿到真实结果**时写；空/失败不写、不覆盖旧值。
  useEffect(() => {
    if (!persistNatalSnapshot || !chartData?.result?.chart?.objects?.length) return;
    saveAstroSnapshotForChart(chartData, { tab: "info" });
  }, [chartData, persistNatalSnapshot]);

  const r = chartData?.result || {};
  const c = r.chart || {};
  const params = chartData?.params || r.params || {};

  const isDiurnal = c.isDiurnal ?? r.isDiurnal;
  const hasSect=typeof isDiurnal==='boolean';
  const rawHsys = c.hsys ?? params.hsys ?? 1;
  const hsys = r.params?.hsysDerived === "wholeFromAsc" ? "整宫(变换后上升)" : formatHouseSystemName(rawHsys);
  // Like the reference information panel, prefer the submitted setting and
  // fall back to the returned chart; an explicit numeric zero is meaningful.
  const zodiacal = formatZodiacal(params.zodiacal ?? c.zodiacal ?? r.params?.zodiacal);

  const rawObjects: any[] = Array.isArray(c.objects)
    ? c.objects
    : typeof r.planets === "object" && r.planets
      ? Object.values(r.planets)
      : [];

  const planets = rawObjects.filter((o) => typeof o?.lon === "number" && !isNaN(o.lon));

  // Determine key stars (Dayer, Timer, Ascendant Lord)
  // 原版 `/chart` 把 timerStar/dayerStar 放在 `Result.chart` 内（不是 Result 顶层）。
  const dayerStar = c.dayerStar || r.dayerStar || (hasSect?(isDiurnal ? "Sun" : "Moon"):'');
  // Planetary-hour lord is not derivable from day/night alone.
  const timerStar = c.timerStar || r.timerStar || '';
  const houses: any[] = Array.isArray(c.houses) ? c.houses : [];
  const house1 = houses.find((h) => h.id === "House1");
  // In an influence chart the other person's Asc is relocated while the
  // original house cusps remain; its ruler follows that displayed Asc.
  const ascSign = planets.find((p) => p.id === "Asc")?.sign || house1?.sign;

  // Ascendant Lord
  const signRulers: Record<string, string> = {
    Aries: "Mars",
    Taurus: "Venus",
    Gemini: "Mercury",
    Cancer: "Moon",
    Leo: "Sun",
    Virgo: "Mercury",
    Libra: "Venus",
    Scorpio: "Mars",
    Sagittarius: "Jupiter",
    Capricorn: "Saturn",
    Aquarius: "Saturn",
    Pisces: "Jupiter",
  };
  const ascLord = r.ascLord || (ascSign?signRulers[ascSign]:'') || '';
  const natalLots=[...(Array.isArray(r.lots)?r.lots:[]),
    ...(Array.isArray(c.pars)?c.pars:[])];
  const knownLots=natalLots.filter((x:any)=>x&&typeof x.id==='string'&&
    typeof x.lon==='number'&&Number.isFinite(x.lon));
  const fortune=planets.find((x:any)=>x.id==='Pars Fortuna');
  if(fortune&&!knownLots.some((x:any)=>x.id==='Pars Fortuna'))knownLots.unshift(fortune);

  // Data sets from engine
  const mutuals = r.mutuals || r.mutualReceptions || r.configurations?.mutual || {};
  const receptions = r.receptions || r.configurations?.receptions || {};
  const surround = r.configurations?.surroundings || r.surroundings || {};
  const declParallel = r.declinationParallel || r.declParallel || {};
  const antiscias = r.antiscias || {};

  // 1. Process Mutual Receptions (互容)
  const mutualList: {
    kind: "正互容" | "邪互容";
    badgeClass: string;
    pA: string;
    idA: string;
    symA: string;
    ruleA: string;
    referenceRuleA: string;
    pB: string;
    idB: string;
    symB: string;
    ruleB: string;
    referenceRuleB: string;
  }[] = [];

  const hasRulerExalt = (values: unknown) => Array.isArray(values) && values.some(value => value === "ruler" || value === "exalt");
  const addMutual = (m: any, kind: "正互容" | "邪互容") => {
    if (!m) return;
    if (onlyRulerExalt && !(hasRulerExalt(m.planetA?.rulerShip) && hasRulerExalt(m.planetB?.rulerShip))) return;
    const planetA = m.planetA || {};
    const planetB = m.planetB || {};
    const idA = planetA.id || m.p1 || m.id || "星体A";
    const idB = planetB.id || m.p2 || m.idB || "星体B";
    const ruleA = formatRulership(planetA.rulerShip || m.dignitiesA || m.dignities);
    const ruleB = formatRulership(planetB.rulerShip || m.dignitiesB || m.dignities);
    mutualList.push({
      kind,
      badgeClass: kind === "正互容" ? "mutual" : "mutual-abnormal",
      pA: ZH_NAMES[idA] || idA,
      idA,
      symA: ZH_SYMBOLS[idA] || "✦",
      ruleA,
      referenceRuleA: formatReferenceRulership(planetA.rulerShip || m.dignitiesA || m.dignities),
      pB: ZH_NAMES[idB] || idB,
      idB,
      symB: ZH_SYMBOLS[idB] || "✦",
      ruleB,
      referenceRuleB: formatReferenceRulership(planetB.rulerShip || m.dignitiesB || m.dignities),
    });
  };

  if (Array.isArray(mutuals.normal)) {
    mutuals.normal.forEach((m: any) => addMutual(m, "正互容"));
  }
  if (Array.isArray(mutuals.abnormal)) {
    mutuals.abnormal.forEach((m: any) => addMutual(m, "邪互容"));
  }
  if (Array.isArray(mutuals)) {
    mutuals.forEach((m: any) => addMutual(m, "正互容"));
  }

  // 2. Process Receptions (接纳)
  const receptionList: {
    kind: "正接纳" | "邪接纳";
    badgeClass: string;
    bene: string;
    beneId: string;
    symBene: string;
    beneDignity: string;
    referenceBeneDignity: string;
    supp: string;
    suppId: string;
    symSupp: string;
    suppRules: string;
    referenceSuppRules: string;
    isRefused: boolean;
    referenceRefused: boolean;
  }[] = [];

  const addReception = (rItem: any, kind: "正接纳" | "邪接纳") => {
    if (!rItem) return;
    if (onlyRulerExalt && !(hasRulerExalt(rItem.supplierRulerShip) || (kind === "邪接纳" && hasRulerExalt(rItem.beneficiaryDignity)))) return;
    const beneId = rItem.beneficiary || rItem.p1 || "星体";
    const suppId = rItem.supplier || rItem.id || rItem.p2 || "星体";
    const suppRules = formatRulership(rItem.supplierRulerShip || rItem.dignities);
    const beneDignity = formatRulership(rItem.beneficiaryDignity);
    const sList = Array.isArray(rItem.supplierRulerShip) ? rItem.supplierRulerShip : [];
    const isRefused = sList.some((s: string) => s === "exile" || s === "fall" || s === "detriment");

    receptionList.push({
      kind,
      badgeClass: kind === "正接纳" ? "reception" : "reception-abnormal",
      bene: ZH_NAMES[beneId] || beneId,
      beneId,
      symBene: ZH_SYMBOLS[beneId] || "✦",
      beneDignity,
      referenceBeneDignity: formatReferenceRulership(rItem.beneficiaryDignity),
      supp: ZH_NAMES[suppId] || suppId,
      suppId,
      symSupp: ZH_SYMBOLS[suppId] || "✦",
      suppRules,
      referenceSuppRules: formatReferenceRulership(rItem.supplierRulerShip || rItem.dignities),
      isRefused,
      referenceRefused: sList.some((s: string) => s === "exile" || s === "fall"),
    });
  };

  if (Array.isArray(receptions.normal)) {
    receptions.normal.forEach((rItem: any) => addReception(rItem, "正接纳"));
  }
  if (Array.isArray(receptions.abnormal)) {
    receptions.abnormal.forEach((rItem: any) => addReception(rItem, "邪接纳"));
  }
  if (Array.isArray(receptions)) {
    receptions.forEach((rItem: any) => addReception(rItem, "正接纳"));
  }

  // 3. Process Surroundings (光线围攻 / 夹宫 / 夹星)
  const surroundItems: { tag: string; desc: string; ids?: string[] }[] = [];
  if (surround?.attacks && typeof surround.attacks === "object") {
    for (const [target, list] of Object.entries(surround.attacks as Record<string, any>)) {
      if (Array.isArray(list) && list.length >= 2) {
        const tName = ZH_NAMES[target] || target;
        const p1 = ZH_NAMES[list[0].id || list[0]] || list[0].id || list[0];
        const p2 = ZH_NAMES[list[1].id || list[1]] || list[1].id || list[1];
        const asp = list[0].aspect ? `(经 ${list[0].aspect}° 相位)` : "";
        surroundItems.push({
          tag: "围攻",
          ids: [target, list[0].id || list[0], list[1].id || list[1]],
          desc: `${tName} 被 ${p1} 与 ${p2} ${asp} 光线围攻`,
        });
      }
    }
  }
  if (surround?.houses && typeof surround.houses === "object") {
    for (const [house, list] of Object.entries(surround.houses as Record<string, any>)) {
      if (Array.isArray(list) && list.length >= 2) {
        const hName = ZH_NAMES[house] || house;
        const p1 = ZH_NAMES[list[0].id || list[0]] || list[0].id || list[0];
        const p2 = ZH_NAMES[list[1].id || list[1]] || list[1].id || list[1];
        surroundItems.push({
          tag: "夹宫",
          ids: [list[0].id || list[0], list[1].id || list[1]],
          desc: `${p1} 与 ${p2} 夹 ${hName}`,
        });
      }
    }
  }
  if (surround?.planets && typeof surround.planets === "object") {
    for (const [planet, list] of Object.entries(surround.planets as Record<string, any>)) {
      if (Array.isArray(list) && list.length >= 2) {
        const pName = ZH_NAMES[planet] || planet;
        const p1 = ZH_NAMES[list[0].id || list[0]] || list[0].id || list[0];
        const p2 = ZH_NAMES[list[1].id || list[1]] || list[1].id || list[1];
        surroundItems.push({
          tag: "夹星",
          ids: [planet, list[0].id || list[0], list[1].id || list[1]],
          desc: `${p1} 与 ${p2} 夹 ${pName}`,
        });
      }
    }
  }

  // 4. Declination Parallels (赤纬纬照)
  const parallelItems: { desc: string }[] = [];
  if (Array.isArray(declParallel?.parallel)) {
    declParallel.parallel.forEach((pair: any) => {
      if (Array.isArray(pair) && pair.length >= 2) {
        const p1 = ZH_NAMES[pair[0]] || pair[0];
        const p2 = ZH_NAMES[pair[1]] || pair[1];
        parallelItems.push({ desc: `${p1} 与 ${p2} 赤纬平行` });
      }
    });
  }

  // 5. Antiscia (映点与反映点)
  const antisciaItems: { desc: string }[] = [];
  if (antiscias && typeof antiscias === "object") {
    for (const [p1, p2] of Object.entries(antiscias as Record<string, any>)) {
      if (p2) {
        antisciaItems.push({
          desc: `${ZH_NAMES[p1] || p1} 与 ${ZH_NAMES[p2] || p2} 互成映点`,
        });
      }
    }
  }

  // Extract Aspects from normalAsp
  const normalAsp = r.aspects?.normalAsp || {};
  const exactAsp: any[] = [];
  const appAsp: any[] = [];
  const sepAsp: any[] = [];

  for (const [p1, obj] of Object.entries(normalAsp as Record<string, any>)) {
    if (!obj || typeof obj !== "object") continue;
    (obj.Exact || []).forEach((a: any) => exactAsp.push({ p1, ...a, status: "精准" }));
    (obj.Applicative || []).forEach((a: any) => appAsp.push({ p1, ...a, status: "入相" }));
    (obj.Separative || []).forEach((a: any) => sepAsp.push({ p1, ...a, status: "离相" }));
  }

  const dedupeAspects = (list: any[]) => {
    const seen = new Set<string>();
    const out: any[] = [];
    list.forEach((item) => {
      const pairKey = [item.p1, item.id].sort().join("-") + `-${item.asp}`;
      if (!seen.has(pairKey)) {
        seen.add(pairKey);
        out.push(item);
      }
    });
    return out;
  };

  const allExact = dedupeAspects(exactAsp);
  const allApp = dedupeAspects(appAsp);
  const allSep = dedupeAspects(sepAsp);

  // Four Elements & Three Modalities tally
  const elements = { 火: 0, 土: 0, 风: 0, 水: 0 };
  const modalities = { 基本: 0, 固定: 0, 变动: 0 };
  const signElementMap: Record<string, "火" | "土" | "风" | "水"> = {
    Aries: "火", Leo: "火", Sagittarius: "火",
    Taurus: "土", Virgo: "土", Capricorn: "土",
    Gemini: "风", Libra: "风", Aquarius: "风",
    Cancer: "水", Scorpio: "水", Pisces: "水",
  };
  const signModalityMap: Record<string, "基本" | "固定" | "变动"> = {
    Aries: "基本", Cancer: "基本", Libra: "基本", Capricorn: "基本",
    Taurus: "固定", Leo: "固定", Scorpio: "固定", Aquarius: "固定",
    Gemini: "变动", Virgo: "变动", Sagittarius: "变动", Pisces: "变动",
  };

  planets.forEach((p) => {
    const s = p.sign || "";
    if (signElementMap[s]) elements[signElementMap[s]]++;
    if (signModalityMap[s]) modalities[signModalityMap[s]]++;
  });

  const panels = <>
      {/* Tab 1: Basic Info, Primary Lords & Authentic PC 格局速览 */}
      <InfoDeckPanel value="info" active={tab === "info"} withTabs={!hideTabBar}>
        <DeckInfoTab
          chartData={chartData}
          referenceLayout={referenceTabsOnly}
          natalLayout={natalLayout}
          params={params}
          zodiacal={zodiacal}
          hsys={hsys}
          dayerStar={dayerStar}
          timerStar={timerStar}
          ascLord={ascLord}
          houses={houses}
          planets={planets}
          mutualList={mutualList}
          receptionList={receptionList}
          surroundItems={surroundItems}
        />
      </InfoDeckPanel>

      {/* Tab 2: Aspects */}
      <InfoDeckPanel value="aspects" active={tab === "aspects"} withTabs={!hideTabBar}>
        <DeckAspectsTab
          chartData={chartData}
          sectionIndex={natalLayout}
          visibleStars={settings?.visibleStars}
          visibleLots={settings?.visibleLots}
          allExact={allExact}
          allApp={allApp}
          allSep={allSep}
        />
      </InfoDeckPanel>

      {/* Tab 3: Planets Table (Contains lon.toFixed(2) for backward-compatible tests) */}
      <InfoDeckPanel value="planets" active={tab === "planets"} withTabs={!hideTabBar}>
        <DeckPlanetsTab planets={planets} chartData={chartData} showLots={showPlanetLots} compactEntries={natalLayout} />
      </InfoDeckPanel>

      {/* Tab 4: Classical (古典) —— 与原版 AstroInfo.js mode="classical" + AstroChartMain 古典 TabPane 同分节/同标签/同顺序。
          关系卡(接纳/互容/光线围攻/围攻详断/夹宫/夹星/围绕) → 主宰星链与宫主两表 → 相位动态 → 状态 → 度数 → 医疗 → 寿命 → 衍化。 */}
      <InfoDeckPanel value="classical" active={tab === "classical"} withTabs={!hideTabBar}>
        <DeckClassicalTab
          mutualList={mutualList}
          receptionList={receptionList}
          surroundItems={surroundItems}
          parallelItems={parallelItems}
          antisciaItems={antisciaItems}
          visibleStars={settings?.visibleStars}
          monomoiriaSystem={monomoiriaSystem}
          setMonomoiriaSystem={setMonomoiriaSystem}
          chartData={chartData}
          referenceLayout={referenceTabsOnly}
          sectionIndex={natalLayout}
        />
      </InfoDeckPanel>

      {/* Tab 5: Possibilities (可能性 = 原版 AstroPredictPlanetSign：predict.PlanetSign 逐星落座解读) */}
      <InfoDeckPanel value="possibilities" active={tab === "possibilities"} withTabs={!hideTabBar}>
        <DeckPossibilitiesTab chartData={chartData} />
      </InfoDeckPanel>

      {/* Tab 6: Patterns & Geometric Alignments */}
      <InfoDeckPanel value="patterns" active={tab === "patterns"} withTabs={!hideTabBar}>
        <DeckPatternsTab elements={elements} modalities={modalities} chartData={chartData} referenceLayout={referenceTabsOnly} />
      </InfoDeckPanel>
      {/* Tab 7: Original Egyptian 36-Decan data and school axes (E1). */}
      <InfoDeckPanel value="egypt" active={tab === "egypt"} withTabs={!hideTabBar && !hideEgyptTab} preserve={egyptVisited} scrollEgypt={!natalLayout}>
        {egyptVisited && <AstroEgyptDecanPanel chartData={chartData} referenceLayout={referenceTabsOnly} active={tab === "egypt"}
          initialState={initialEgyptState} onStateChange={onEgyptStateChange} />}
      </InfoDeckPanel>
      {persistNatalSnapshot && <InfoDeckPanel value="details" active={tab === "details"} withTabs={!hideTabBar}>
        <AstroChartDetails chartData={chartData} />
      </InfoDeckPanel>}
      {/* Tab 8: 解读（原版 key=interpret）—— 盘内已注册的原生快照素材；无素材显式「尚未生成」。 */}
      <InfoDeckPanel value="interpret" active={tab === "interpret"} withTabs={!hideTabBar && !referenceTabsOnly}><DeckInterpretTab chartData={chartData} /></InfoDeckPanel>
      {/* Tab 9: 批注（原版 key=memo）—— 档案 memos[kind] 字段，与「笔记」notes 字段分开存储。 */}
      <InfoDeckPanel value="note" active={tab === "note"} withTabs={!hideTabBar && !referenceTabsOnly}>
        <AstroNotePanel
          chart={chartData}
          mode="notes"
          hash={typeof window !== "undefined" ? window.location.hash : ""}
        />
      </InfoDeckPanel>
      <InfoDeckPanel value="memo" active={tab === "memo"} withTabs={!hideTabBar && !referenceTabsOnly}><AstroNotePanel chart={chartData} mode="memo" /></InfoDeckPanel>
    </>;

  const items: { key: AstroInfoDeckTab; label: string }[] = [
    { key: "info", label: "信息" }, { key: "aspects", label: "相位" },
    { key: "planets", label: "行星" }, { key: "classical", label: "古典" },
    { key: "possibilities", label: "可能性" }, { key: "patterns", label: "格局" },
  ];
  if (!hideEgyptTab) items.push({ key: "egypt", label: "埃及" });
  if (persistNatalSnapshot) items.push({ key: "details", label: "细节" });
  if (!referenceTabsOnly) items.push({ key: "interpret", label: "解读" }, { key: "note", label: "笔记" }, { key: "memo", label: "批注" });

  return (
    <Tabs unstyled value={tab} onValueChange={(next) => { if (typeof next === "string") selectTab(next as AstroInfoDeckTab); }}
      className={`pc-astro-info-deck${referenceTabsOnly ? " pc-astro-info-deck--reference" : ""}${natalLayout ? " astro-natal-deck" : ""}`}
      data-workbench-inspector="pane" role="region" aria-label={natalLayout ? "命盘资料" : "PC端星盘全量信息矩阵"}>
      {!hideTabBar && (natalLayout ? <div className="astro-natal-deck-header">
        <h3 className="astro-natal-deck-title" data-inspector-title>命盘资料</h3>
        <TabsList activateOnFocus className="astro-natal-deck-tabs" aria-label="命盘资料分类">
          {items.map(({ key, label }) => <TabsTrigger key={key} value={key}>{label}</TabsTrigger>)}
        </TabsList>
      </div> : <DeckTabBar inTabs value={tab} onSelect={selectTab} items={items} />)}
      {natalLayout ? <div ref={scrollBody} className="astro-natal-deck-scroll">{panels}</div> : panels}
      {footer}
    </Tabs>
  );
}

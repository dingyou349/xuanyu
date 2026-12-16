import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DeckTabBar } from "../deck/DeckTabBar";
import nativeRequest, { chartParamsForAnalysis, ServerRoot } from "../../platform/mundane/nativeRequest";
import {
  PARAN_ORB_DEFAULT,
  currentEgyptSchool,
  egyptViewOf,
  normalizeEgyptSchool,
  persistEgyptSchool,
  type EgyptSchoolConfig,
} from "./EgyptViewSource";
import {
  EgyptAscCard,
  EgyptDegreeTab,
  EgyptRosterTab,
  EgyptTalismanTab,
  EgyptTarotTab,
} from "./EgyptPrimaryTabs";
import {
  EgyptCivilTab,
  EgyptNumerologyTab,
  EgyptParansTab,
  EgyptStarClockTab,
} from "./EgyptCalendarStarTabs";
import {
  EgyptChorographyTab,
  EgyptGodsTab,
  EgyptHemerologyTab,
  EgyptSettingsTab,
  EgyptStarNamesTab,
} from "./EgyptReferenceTabs";

const EGYPT_TABS = [
  { key: "roster", label: "旬名录" },
  { key: "tarot", label: "旬塔罗" },
  { key: "talisman", label: "护符" },
  { key: "degree", label: "度数细分" },
  { key: "starclock", label: "星钟" },
  { key: "parans", label: "共升星" },
  { key: "numerology", label: "数字占" },
  { key: "hemerology", label: "吉凶日" },
  { key: "starnames", label: "星名" },
  { key: "calendar", label: "民用历" },
  { key: "gods", label: "众神" },
  { key: "chorography", label: "占星地理" },
  { key: "settings", label: "设置" },
] as const;

type EgyptTabKey = (typeof EGYPT_TABS)[number]["key"];

export type EgyptPanelState = {
  tab: EgyptTabKey;
  school: Record<string, unknown>;
  selectedGreek: number | null;
  greekName: string;
  lunarDay: number | string;
  paranOrb: number;
  extraState: { key: string; data: Record<string, unknown> | null } | null;
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

export function AstroEgyptDecanPanel({ chartData, referenceLayout = false, active = true, initialState, onStateChange }: {
  chartData: unknown;
  referenceLayout?: boolean;
  active?: boolean;
  initialState?: EgyptPanelState;
  onStateChange?: (state: EgyptPanelState) => void;
}) {
  const [tab, setTab] = useState<EgyptTabKey>(initialState?.tab ?? "roster");
  const [school, setSchool] = useState<EgyptSchoolConfig>(() => normalizeEgyptSchool(initialState?.school ?? currentEgyptSchool()));
  const [selectedGreek, setSelectedGreek] = useState<number | null>(initialState?.selectedGreek ?? null);
  const [greekName, setGreekName] = useState(initialState?.greekName ?? "");
  const [lunarDay, setLunarDay] = useState(String(initialState?.lunarDay ?? "1"));
  const [paranOrb, setParanOrb] = useState<number>(initialState?.paranOrb ?? PARAN_ORB_DEFAULT);

  const setAxis = (key: string, value: unknown) => {
    setSchool((prev) => {
      const next = normalizeEgyptSchool({ ...prev, [key]: value });
      persistEgyptSchool(next);
      return next;
    });
  };

  const analysisResult = useMemo(() => {
    const root = asRecord(chartData);
    const res = asRecord(root?.result);
    return res && res.chart ? res : root;
  }, [chartData]);

  const analysisParams = useMemo(() => {
    if (!analysisResult?.chart) return null;
    const root = asRecord(chartData);
    const params = { ...(asRecord(root?.params) || {}), ...(asRecord(analysisResult.params) || {}) };
    const rawLat = params.lat ?? params.latitude;
    const rawLon = params.lon ?? params.longitude;
    return chartParamsForAnalysis({ ...analysisResult, params }, {
      zone: typeof params.zone === "string" ? params.zone : undefined,
      lat: typeof rawLat === "string" || typeof rawLat === "number" ? rawLat : undefined,
      lon: typeof rawLon === "string" || typeof rawLon === "number" ? rawLon : undefined,
    });
  }, [analysisResult, chartData]);

  const analysisKey = analysisParams ? JSON.stringify(analysisParams) : "";
  const [extraState, setExtraState] = useState<{ key: string; data: Record<string, unknown> | null } | null>(initialState?.extraState ?? null);
  const completedKeyRef = useRef<string>(initialState?.extraState?.key ?? "");

  useEffect(() => {
    onStateChange?.({ tab, school, selectedGreek, greekName, lunarDay, paranOrb, extraState });
  }, [tab, school, selectedGreek, greekName, lunarDay, paranOrb, extraState, onStateChange]);

  useEffect(() => {
    if (!active || tab !== "calendar" || !analysisKey || completedKeyRef.current === analysisKey) return;
    let current = true;
    (async () => {
      try {
        const res = await nativeRequest(`${ServerRoot}/astroextra/analysis`, { body: analysisKey });
        const wrapped = asRecord(res);
        const data = wrapped && "Result" in wrapped ? wrapped.Result : res;
        if (current) {
          completedKeyRef.current = analysisKey;
          setExtraState({ key: analysisKey, data: asRecord(data) });
        }
      } catch {
        if (current) {
          completedKeyRef.current = analysisKey;
          setExtraState({ key: analysisKey, data: null });
        }
      }
    })();
    return () => { current = false; };
  }, [active, tab, analysisKey]);

  const egyptExtra = extraState?.key === analysisKey ? extraState.data : null;
  const view = useMemo(
    () => egyptViewOf(
      egyptExtra && egyptExtra.egyptianCalendar && analysisResult
        ? { ...analysisResult, egyptianCalendar: egyptExtra.egyptianCalendar }
        : analysisResult,
      school,
    ),
    [analysisResult, school, egyptExtra],
  );

  const decans = view.decans || [];
  const points = view.points || [];
  const ascDecan = view.ascDecan;
  const school0 = view.school;
  const rootChart = asRecord(chartData);
  const hasChart = Boolean(rootChart && (asRecord(rootChart.result)?.chart || rootChart.chart));

  const pointDecans = useMemo(() => {
    const map: Record<number, string[]> = {};
    points.forEach((p) => {
      if (!p.decan) return;
      (map[p.decan.greek] = map[p.decan.greek] || []).push(p.id);
    });
    return map;
  }, [points]);

  const modulo = Number(school0.petosirisMod) === 30 ? 30 : 29;

  const renderTabContent = (key: EgyptTabKey): ReactNode => {
    switch (key) {
      case "roster":
        return <EgyptRosterTab decans={decans} points={points} ascDecan={ascDecan} school0={school0} pointDecans={pointDecans} referenceLayout={referenceLayout} selectedGreek={selectedGreek} onSelectGreek={setSelectedGreek} />;
      case "tarot":
        return <EgyptTarotTab decans={decans} school0={school0} pointDecans={pointDecans} referenceLayout={referenceLayout} />;
      case "talisman":
        return <EgyptTalismanTab decans={decans} points={points} ascDecan={ascDecan} referenceLayout={referenceLayout} />;
      case "degree":
        return <EgyptDegreeTab chartData={chartData} view={view} referenceLayout={referenceLayout} />;
      case "starclock":
        return <EgyptStarClockTab view={view} ascDecan={ascDecan} school0={school0} referenceLayout={referenceLayout} setAxis={setAxis} />;
      case "parans":
        return <EgyptParansTab chartData={chartData} view={view} paranOrb={paranOrb} onParanOrbChange={setParanOrb} referenceLayout={referenceLayout} />;
      case "numerology":
        return <EgyptNumerologyTab greekName={greekName} lunarDay={lunarDay} modulo={modulo} referenceLayout={referenceLayout} onGreekNameChange={setGreekName} onLunarDayChange={setLunarDay} setAxis={setAxis} />;
      case "hemerology":
        return <EgyptHemerologyTab referenceLayout={referenceLayout} />;
      case "starnames":
        return <EgyptStarNamesTab referenceLayout={referenceLayout} />;
      case "calendar":
        return <EgyptCivilTab view={view} school0={school0} referenceLayout={referenceLayout} setAxis={setAxis} />;
      case "gods":
        return <EgyptGodsTab view={view} school0={school0} referenceLayout={referenceLayout} />;
      case "chorography":
        return <EgyptChorographyTab chartData={chartData} referenceLayout={referenceLayout} />;
      case "settings":
        return <EgyptSettingsTab view={view} school0={school0} referenceLayout={referenceLayout} setAxis={setAxis} />;
    }
  };

  return (
    <section aria-label="埃及占星三十六旬" className={`astro-egypt-original${referenceLayout ? " astro-egypt-reference" : ""}`}>
      {!referenceLayout && (
        <>
          <h3>埃及 · 三十六旬</h3>
          <p>源于三十六旬、埃及游移民用历、星钟、数字占及古籍旬像。史料待核的宝石、草木和墓本观测数值不会编造。</p>
          <div className="astro-egypt-main-settings">
            <label>旬主星制 <ShadcnNativeSelect aria-label="埃及旬主星制" value={school0.decanRuler}
              onChange={(e) => setAxis("decanRuler", e.target.value)}>
              <option value="chaldean">迦勒底外貌</option><option value="triplicity">三分性旬星</option>
            </ShadcnNativeSelect></label>
            <label>旬序锚定 <ShadcnNativeSelect aria-label="埃及旬序锚定" value={school0.decanAnchor}
              onChange={(e) => setAxis("decanAnchor", e.target.value)}>
              <option value="greek">希腊化回归</option><option value="ancient">古代恒星（天狼）</option>
            </ShadcnNativeSelect></label>
            <label>旬名录传统 <ShadcnNativeSelect aria-label="埃及旬名录传统" value={school0.decanNaming}
              onChange={(e) => setAxis("decanNaming", e.target.value)}>
              <option value="egypt">埃及本名</option><option value="coptic">科普特-希腊名</option><option value="hermes">赫尔墨斯名</option>
            </ShadcnNativeSelect></label>
            <label>众神版本 <ShadcnNativeSelect aria-label="埃及众神版本" value={school0.godEdition}
              onChange={(e) => setAxis("godEdition", e.target.value)}>
              <option value="seamless">无缺口自洽版</option><option value="variant">通行变体</option>
            </ShadcnNativeSelect></label>
          </div>
        </>
      )}
      {hasChart ? <EgyptAscCard ascDecan={ascDecan} referenceLayout={referenceLayout} /> : (
        <p role="status" style={{ fontSize: 12, opacity: 0.7 }}>请先起本命盘，以读取上升与行星落旬。</p>
      )}
      <Tabs className="gap-0" value={tab} onValueChange={(next) => { if (typeof next === "string") setTab(next as EgyptTabKey); }}>
        {referenceLayout ? <DeckTabBar inTabs items={EGYPT_TABS} value={tab} onSelect={setTab} ariaLabel="埃及页签" moreLabel="更多埃及页签" /> : (
          <TabsList variant="line" fill activateOnFocus aria-label="埃及页签" className="my-2.5 w-full">
            {EGYPT_TABS.map((t) => (
              <TabsTrigger key={t.key} value={t.key}
                className={`flex-none ${tab === t.key ? "active" : ""}`}>{t.label}</TabsTrigger>
            ))}
          </TabsList>
        )}
        {EGYPT_TABS.map(({ key }) => (
          <TabsContent keepMounted key={key} value={key}>
            {tab === key ? renderTabContent(key) : null}
          </TabsContent>
        ))}
      </Tabs>
    </section>
  );
}

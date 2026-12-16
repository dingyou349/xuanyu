import { ResultFeedback } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Dices } from "lucide-react";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveMiscSnapshot } from "../../ai/original/misc/save";
import { CityPickerModal } from "../../components/CityPickerModal";
import { AstroDiceTriad, FieldSelect } from "../../components/shared";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { buildDiceSnapshotText, castDice, predictDiceNative, type PredictDiceParams } from "../../platform/dice/index";
import { AstroWheel } from "../astro/AstroWheel";
import { chartZoneCurrentCivil } from "../shared/civilTime";
import * as AstroConst from "../astroClassical/astroConst.js";
import { AstroMsg, AstroMsgCN } from "../astro/astroClassicalBridge";
import { asRecord } from "../astro/astroTypes";
import { diceResponseOf, withChartAspects } from "../dice/DicePanel";
import { useRelativeWheelSettings, toggleRelativeAspectLines } from "../relative/useRelativeWheelSettings";
import { useWheelArt, writeWheelArt } from "../astroSettings/wheelArtStore";
import { classicalBackendOverrides, classicalGlobalValue } from "../astroClassical/classicalChartGlobals.js";
import { InspectorSection } from "../../components/workbench/InspectorSection";
import { StudioCommandBar, StudioModeSwitch } from "../../components/workbench/StudioCommandBar";
import { StudioProActions } from "../../components/workbench/StudioProActions";
import { StudioProTable } from "../../components/workbench/StudioProTable";
import { auxTableHighlightProps } from "./labText";
import { StudioWorkspaceShell } from "../../components/workbench/StudioWorkspaceShell";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import { useChartCrossHighlight } from "../../hooks/useChartCrossHighlight";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useStudioPreferences } from "../../hooks/useStudioPreferences";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import { buildDicePlainModel } from "./auxPlainInsights";
import { AuxiliaryPlainDeck } from "./AuxiliaryPlainDeck";
import { AUX_TIMEZONES } from "./MidpointTimeControls";
import {
  CoordinateInput,
  DICE_SKY_COLUMNS,
  DiceQuestionField,
  coordinate,
  coordinateValue,
  dicePoolOptions,
  formatDiceError,
  zoneOptions,
  type DiceResponseData,
  type DiceResult,
  type DiceSkyObject,
} from "./AuxiliaryDiceControls";
import "./auxiliary-quant-workbench.css";

const LIST_SMALL_PLANETS = (AstroConst.LIST_SMALL_PLANETS || []) as string[];

export function AuxiliaryDicePanel({ params, active = true }: {
  params: Record<string, unknown>;
  active?: boolean;
  desktopFill?: boolean;
}) {
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const { viewMode, setViewMode, pinnedSidebar, togglePinnedSidebar } = useStudioPreferences("auxiliary");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const parentVisible = useContext(TechniqueVisibility);
  const paramOptions = asRecord(params.options);
  const [lat, setLat] = useState(() => coordinate(params.latitude ?? params.lat, true));
  const [lon, setLon] = useState(() => coordinate(params.longitude ?? params.lon, false));
  const [zone, setZone] = useState(() => String(params.zone || "+08:00"));
  const [tradition, setTradition] = useState(() => (Number(params.tradition ?? paramOptions.tradition) === 1 ? 1 : 0));
  const [question, setQuestion] = useState("");
  const [tab, setTab] = useState<"dice" | "sky">("dice");
  const [result, setResult] = useState<DiceResult | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const sequence = useRef(0);
  const wheelSettings = useRelativeWheelSettings();
  const wheelArt = useWheelArt();
  const highlight = useChartCrossHighlight(`${sequence.current}:${tab}`);

  useEffect(() => () => { sequence.current += 1; }, []);
  useEffect(() => {
    if (!active || !parentVisible) setPickerOpen(false);
  }, [active, parentVisible]);

  useEffect(() => {
    if (!result || !active) return;
    const text = buildDiceSnapshotText(result.request, result.response, result.text);
    return registerAiSnapshot("dice.cast", () => ({ id: "dice.cast", title: "骰子占·投掷", text }));
  }, [result, active]);

  const roll = async () => {
    const seq = ++sequence.current;
    const submittedQuestion = question.trim();
    setError("");
    const latitude = coordinateValue(lat, true);
    const longitude = coordinateValue(lon, false);
    if (!latitude || !longitude) {
      setPending(false);
      setError("请输入有效的经纬度。纬度不超过 90°，经度不超过 180°，分数小于 60。");
      return;
    }
    let moment: { date: string; time: string };
    try {
      moment = chartZoneCurrentCivil(new Date(), zone);
    } catch (cause) {
      setPending(false);
      setError(cause instanceof Error ? cause.message : String(cause));
      return;
    }
    setPending(true);
    try {
      const option = (key: string) => params[key] ?? paramOptions[key];
      const extra: Record<string, unknown> = {};
      for (const key of ["hsys", "zodiacal", "siderealAyanamsa", "virtualPointReceiveAsp", "sectBuffer"] as const) {
        const value = option(key);
        if (value !== undefined && value !== null && value !== "") extra[key] = value;
      }
      const request: PredictDiceParams = {
        ...moment,
        zone,
        lat: latitude.text,
        lon: longitude.text,
        ad: 1,
        ...castDice(tradition),
        tradition,
        ...extra,
        ...(classicalBackendOverrides(classicalGlobalValue) as Record<string, unknown>),
      };
      const payload = await predictDiceNative(request);
      if (seq !== sequence.current) return;
      const checked = diceResponseOf(payload, request);
      if (!checked.result) throw new Error(checked.reason);
      const response: DiceResponseData = {
        ...checked.result,
        planet: String(checked.result.planet ?? request.planet),
        sign: String(checked.result.sign ?? request.sign),
        house: Number(checked.result.house ?? request.house),
        chart: withChartAspects(checked.result.chart),
        diceChart: withChartAspects(checked.result.diceChart),
      };
      const snapshot = buildDiceSnapshotText(request, response, submittedQuestion);
      saveMiscSnapshot("otherbu", snapshot, {
        tab: "cast",
        planet: request.planet,
        sign: request.sign,
        house: request.house,
        reproducible: false,
        builder: "buildDiceSnapshotText",
      });
      setResult({ request, response, text: submittedQuestion });
      setPending(false);
    } catch (cause) {
      if (seq !== sequence.current) return;
      setError(formatDiceError(cause instanceof Error ? cause.message : String(cause)));
      setPending(false);
    }
  };

  const latitude = coordinateValue(lat, true);
  const longitude = coordinateValue(lon, false);
  const rolled = result?.response;
  const diceObjects = (rolled?.diceChart?.chart?.objects || [])
    .map((o) => (typeof o.id === "string" ? o.id : ""))
    .filter(Boolean);
  const displayStars = new Set<string>([
    ...(wheelSettings.visibleStars || []),
    ...diceObjects,
  ]);
  for (const id of [...LIST_SMALL_PLANETS, "Asc", "Desc", "MC", "IC"]) displayStars.delete(id);
  for (const id of ["Uranus", "Neptune", "Pluto"]) tradition ? displayStars.delete(id) : displayStars.add(id);
  const activeChart = tab === "dice" ? rolled?.diceChart : rolled?.chart;
  const glyph = (id: string) => AstroMsg[id] || id;
  const cn = (id: string) => AstroMsgCN[id] || id;

  const plainModel = useMemo(
    () => buildDicePlainModel({ rolled, question: result?.text || question }),
    [rolled, result?.text, question],
  );

  const skyObjects: DiceSkyObject[] = useMemo(
    () =>
      (activeChart?.chart?.objects || [])
        .filter((o): o is Record<string, unknown> & { id: string } => typeof o.id === "string")
        .map((o) => ({
          id: o.id,
          sign: typeof o.sign === "string" ? o.sign : undefined,
          lon: typeof o.lon === "number" ? o.lon : undefined,
          signlon: typeof o.signlon === "number" ? o.signlon : undefined,
          house: typeof o.house === "number" || typeof o.house === "string" ? o.house : undefined,
        })),
    [activeChart],
  );

  const feedback = (
    <>
      {pending && <ResultFeedback status={<>正在起盘…</>} />}
      {error && <ResultFeedback error={<>起盘失败：{error}</>} />}
    </>
  );

  const rollButton = (className?: string, size: "xs" | "sm" = "sm") => (
    <Button variant="default" size={size} onClick={roll} type="button" className={className}>
      <Dices size={size === "xs" ? 13 : 14} aria-hidden="true" />
      <span>见证奇迹</span>
    </Button>
  );

  const chartTabs = (
    <TabsList variant="segmented" shape="rounded" fill={false} activateOnFocus aria-label="骰子盘面" className="aux-dice-tabs">
      <TabsTrigger value="dice">骰子盘</TabsTrigger>
      <TabsTrigger value="sky">天象盘</TabsTrigger>
    </TabsList>
  );

  const summary = rolled ? (
    <section className="aux-dice-deck-result" aria-label="骰子结果">
      <div className="aux-dice-deck-result-head">
        <span className="aux-dice-deck-eyebrow">掷骰结果</span>
        {result?.text ? <div className="aux-dice-question">{result.text}</div> : null}
      </div>
      <AstroDiceTriad
        planet={rolled.planet}
        sign={rolled.sign}
        house={Number(rolled.house)}
        planetLabel={cn(rolled.planet)}
        signLabel={cn(rolled.sign)}
        houseLabel={glyph(`House${Number(rolled.house) + 1}`)}
        planetFallback={glyph(rolled.planet)}
        rollKey={sequence.current}
        compact
      />
    </section>
  ) : null;

  const stage = (
    <div className="aux-lab-stage-wrap aux-dice-stage-wrap">
      {phone ? (
        <div className="aux-dice-cast-bar">
          <DiceQuestionField value={question} onChange={setQuestion} action={rollButton("aux-dice-roll-btn")} />
          {feedback}
        </div>
      ) : null}

      <WorkbenchCanvas key="dice-chart-panel" fit="flow" className="aux-dice-chart-panel">
        {phone ? <div className="aux-dice-tabs-bar">{chartTabs}</div> : null}
        {(["dice", "sky"] as const).map((value) => (
          <TabsContent
            key={value}
            value={value}
            keepMounted
            className={`aux-dice-wheel${activeChart ? "" : " aux-dice-wheel--empty"}`}
          >
            {value === tab && (
              <WorkbenchCanvas fit="square" className="aux-dice-canvas">
                {activeChart ? (
                  <AstroWheel
                    onToggleAspectLines={toggleRelativeAspectLines}
                    chartData={{ result: activeChart, params: result?.request }}
                    ariaLabel={tab === "dice" ? "骰子星盘" : "天象星盘"}
                    selectedId={highlight.selectedId}
                    hoveredId={highlight.hoveredId}
                    onSelectObject={(obj) => obj?.id && highlight.toggleSelect(String(obj.id))}
                    settings={{
                      ...wheelSettings,
                      wheelStyle: wheelArt,
                      referencePalette: true,
                      ...(tab === "dice" && rolled ? { visibleStars: [...displayStars], keyPlanets: [rolled.planet] } : {}),
                    }}
                    panZoomEnabled
                    onCycleWheelStyle={writeWheelArt}
                  />
                ) : (
                  <div className="aux-dice-empty" aria-label="尚未投掷">
                    <div className="aux-dice-guide">
                      <p>投掷后显示骰子盘与同刻天象盘</p>
                      <div className="aux-dice-guide-items" aria-label="三枚骰子的含义">
                        <div><strong>行星</strong><span>什么力量</span></div>
                        <div><strong>星座</strong><span>如何发生</span></div>
                        <div><strong>宫位</strong><span>生活领域</span></div>
                      </div>
                    </div>
                  </div>
                )}
              </WorkbenchCanvas>
            )}
          </TabsContent>
        ))}
      </WorkbenchCanvas>
    </div>
  );

  const settingsPanel = (
    <section data-workbench-settings="" className="aux-dice-inspector grid gap-2" aria-label="骰子起盘设置">
      {!phone ? (
        <InspectorSection title="所问与投掷">
          <DiceQuestionField value={question} onChange={setQuestion} />
          {rollButton("aux-dice-roll-btn w-full")}
          {feedback}
        </InspectorSection>
      ) : null}
      <InspectorSection title="起盘坐标与星池">
        <CoordinateInput label="纬度" value={lat} onChange={setLat} />
        <CoordinateInput label="经度" value={lon} onChange={setLon} />
        <div className="aux-dice-pair">
          <Button onClick={() => setPickerOpen(true)} variant="outline" size="sm" type="button">
            经纬度选择
          </Button>
          <FieldSelect
            ariaLabel="骰子时区"
            value={zone}
            onChange={setZone}
            selectClassName="aux-dice-select"
            options={AUX_TIMEZONES.some(([value]) => value === zone) ? zoneOptions : [{ value: zone, label: zone }, ...zoneOptions]}
          />
        </div>
        <FieldSelect
          label="掷星星池"
          ariaLabel="掷星星池"
          value={tradition}
          onChange={setTradition}
          options={dicePoolOptions}
        />
      </InspectorSection>
    </section>
  );

  const proDeck = (
    <div className="aux-lab-stack" data-testid="aux-dice-pro-deck">
      <StudioProTable
        title={tab === "dice" ? "骰子盘星体位置" : "此刻天象盘星体位置"}
        note={rolled ? `起盘时刻：${result?.request.date} ${result?.request.time} (${result?.request.zone})` : "投掷后列出完整星位，点击行联动盘面高亮。"}
        rows={skyObjects}
        columns={DICE_SKY_COLUMNS}
        {...auxTableHighlightProps(highlight)}
        searchable
        emptyText="尚未投掷，点击「见证奇迹」起盘"
        interactionHint="点击星体行，联动高亮当前星盘"
      />
    </div>
  );

  const deck = (
    <div className="aux-dice-deck-wrap">
      {!phone && !pinnedSidebar && !drawerOpen ? feedback : null}
      {summary}
      {viewMode === "plain" ? (
        <AuxiliaryPlainDeck
          model={plainModel}
          onSwitchToPro={() => setViewMode("pro")}
          onPrimaryAction={() => void roll()}
          onFocusPoint={highlight.toggleSelect}
          selectedFocusId={highlight.selectedId}
          testId="aux-dice-plain-deck"
        />
      ) : proDeck}
    </div>
  );

  return (
    <TechniqueVisibility.Provider value={parentVisible && active}>
      <Tabs className="aux-dice-tabs-root" value={tab} onValueChange={(value) => { if (value === "dice" || value === "sky") setTab(value); }}>
        <StudioWorkspaceShell
          dataMode={viewMode}
          dataTestId="aux-dice-studio"
          commandBar={
            <StudioCommandBar
              ariaLabel="占星骰子工作台控制栏"
              left={<StudioModeSwitch value={viewMode} onChange={setViewMode} compact={phone} ariaLabel="占星骰子视图模式" />}
              center={!phone ? chartTabs : (
                <span className="text-xs text-xy-text-secondary">
                  {rolled ? `${cn(rolled.planet)} · ${cn(rolled.sign)} · 第 ${Number(rolled.house) + 1} 宫` : "行星 · 星座 · 宫位三枚占星骰子"}
                </span>
              )}
              actions={
                <>
                  {!phone && !pinnedSidebar ? rollButton("aux-dice-bar-roll-btn", "xs") : null}
                  <StudioProActions compact={phone} disabled={!result} getSummaryText={result ? () => buildDiceSnapshotText(result.request, result.response, result.text) : undefined} aiPrompt={plainModel.aiPrompts[0]?.prompt} />
                </>
              }
              sidebarControl={{ canPin: !phone, pinned: pinnedSidebar, onTogglePin: togglePinnedSidebar, drawerOpen, onOpenDrawer: () => setDrawerOpen(true), settingsLabel: "坐标星池" }}
            />
          }
          settings={settingsPanel}
          pinnedSidebar={!phone && pinnedSidebar}
          settingsDrawerOpen={drawerOpen}
          onSettingsDrawerClose={() => setDrawerOpen(false)}
          settingsDrawerTitle="骰子坐标与星池"
          stage={stage}
          deck={deck}
          overlays={
            <CityPickerModal
              staged
              isOpen={pickerOpen}
              resetOnReopen
              initialCityName="当前坐标"
              initialLatitude={latitude?.number}
              initialLongitude={longitude?.number}
              initialZone={zone}
              onCancel={() => setPickerOpen(false)}
              onConfirm={(location) => {
                setLat(coordinate(location.latitude, true));
                setLon(coordinate(location.longitude, false));
                if (location.zone) setZone(location.zone);
                setPickerOpen(false);
              }}
            />
          }
        />
      </Tabs>
    </TechniqueVisibility.Provider>
  );
}

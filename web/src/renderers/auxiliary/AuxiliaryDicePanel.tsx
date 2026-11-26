import { FieldRow } from "@/components/shared/FieldLayout";
import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Button } from "@/components/ui/button";
import { useContext, useEffect, useRef, useState } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveMiscSnapshot } from "../../ai/original/misc/save";
import { CityPickerModal } from "../../components/CityPickerModal";
import { XQSelect } from "../../components/xq-ui";
import { Input } from "../../components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import "./auxiliaryDiceControls.css";
import { buildDiceSnapshotText, castDice, predictDiceNative, type PredictDiceParams } from "../../platform/dice/index";
import { AstroWheel } from "../AstroWheel";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import * as AstroConst from "../astroClassical/astroConst.js";
import * as AstroText from "../astroClassical/astroText.js";
import { diceResponseOf, withChartAspects } from "../dice/DicePanel";
import { useRelativeWheelSettings, toggleRelativeAspectLines } from "../relative/useRelativeWheelSettings";
import { useWheelArt, writeWheelArt } from "../astroSettings/wheelArtStore";
import { classicalBackendOverrides, classicalGlobalValue } from "../astroClassical/classicalChartGlobals.js";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { WorkbenchCanvas } from "../../components/workbench/WorkbenchCanvas";
import "./auxiliaryQuantWorkbench.css";
import { useCompactViewport } from "../../pages/home/useCompactViewport";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";

type Coordinate = { direction: string; degree: string; minute: string };
type DiceResult = { request: PredictDiceParams; response: any; text: string };
const zones = [
  ["+00:00", "东0区"], ["+01:00", "东1区"], ["+02:00", "东2区"], ["+03:00", "东3区"],
  ["+04:00", "东4区"], ["+04:30", "东4.5"], ["+05:00", "东5区"], ["+05:30", "东5.5"],
  ["+06:00", "东6区"], ["+07:00", "东7区"], ["+08:00", "东8区"], ["+09:00", "东9区"],
  ["+10:00", "东10"], ["+11:00", "东11"], ["+12:00", "东12"], ["-01:00", "西1区"],
  ["-02:00", "西2区"], ["-03:00", "西3区"], ["-04:00", "西4区"], ["-04:30", "西4.5"],
  ["-05:00", "西5区"], ["-05:30", "西5.5"], ["-06:00", "西6区"], ["-07:00", "西7区"],
  ["-07:30", "西7.5"], ["-08:00", "西8区"], ["-09:00", "西9区"], ["-10:00", "西10"], ["-11:00", "西11"],
] as const;
const zoneOptions = zones.map(([value, label]) => ({ value, label }));
const minuteOptions = Array.from({ length: 60 }, (_, minute) => ({ value: String(minute), label: String(minute).padStart(2, "0") }));
const latitudeOptions = [{ value: "n", label: "北纬" }, { value: "s", label: "南纬" }];
const longitudeOptions = [{ value: "e", label: "东经" }, { value: "w", label: "西经" }];
const dicePoolOptions = [{ value: 0, label: "掷星含三王星" }, { value: 1, label: "掷星不含三王星" }];

function coordinate(raw: unknown, latitude: boolean): Coordinate {
  const text = String(raw ?? "").trim();
  const direction = latitude ? "n" : "e";
  if (!text) return { direction, degree: "", minute: "0" };
  const match = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(text);
  if (match && (latitude ? /[ns]/i : /[ew]/i).test(match[2])) {
    const degree = Number(match[1]), minute = Number(match[3]);
    if (minute < 60 && Number(match[4] || 0) < 60 && degree + minute / 60 + Number(match[4] || 0) / 3600 <= (latitude ? 90 : 180)) {
      return { direction: match[2].toLowerCase(), degree: String(degree), minute: String(minute) };
    }
  }
  const value = Number(text);
  if (!Number.isFinite(value) || Math.abs(value) > (latitude ? 90 : 180)) return { direction, degree: "", minute: "0" };
  const totalMinutes = Math.floor(Math.abs(value) * 60 + 1e-8);
  return { direction: value < 0 || Object.is(value, -0) ? (latitude ? "s" : "w") : direction,
    degree: String(Math.floor(totalMinutes / 60)), minute: String(totalMinutes % 60) };
}

function coordinateValue(value: Coordinate, latitude: boolean): { text: string; number: number } | null {
  if (!/^\d{1,3}$/.test(value.degree) || !/^\d{1,2}$/.test(value.minute)) return null;
  const degree = Number(value.degree), minute = Number(value.minute);
  const limit = latitude ? 90 : 180;
  if (minute >= 60 || degree + minute / 60 > limit) return null;
  return { text: `${degree}${value.direction}${String(minute).padStart(2, "0")}`,
    number: (degree + minute / 60) * (value.direction === "s" || value.direction === "w" ? -1 : 1) };
}

function CoordinateInput({ label, value, onChange }: { label: "纬度" | "经度"; value: Coordinate; onChange: (next: Coordinate) => void }) {
  const latitude = label === "纬度";
  return <div className="aux-dice-coordinate">
    <XQSelect ariaLabel={`${label}方向`} value={value.direction} onChange={direction => onChange({ ...value, direction })}
      options={latitude ? latitudeOptions : longitudeOptions} selectClassName="aux-dice-select" />
    <Input unstyled aria-label={`${label}度数`} type="number" min="0" max={latitude ? 90 : 180} step="1" value={value.degree} onChange={e => onChange({ ...value, degree: e.target.value })} />
    <span>度</span>
    <XQSelect ariaLabel={`${label}分`} value={value.minute} onChange={minute => onChange({ ...value, minute })}
      options={minuteOptions} selectClassName="aux-dice-select" />
    <span>分</span>
  </div>;
}

function DiceQuestionField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <FieldRow label="所问之事（可选）" density="compact" wrapControl>
    <Input placeholder="用一句话写下问题" value={value} onChange={event => onChange(event.target.value)} />
  </FieldRow>;
}

/** The auxiliary dice chart is cast at the current instant, independently of the natal chart. */
export function AuxiliaryDicePanel({ params, active = true, desktopFill = false }: { params: Record<string, any>; active?: boolean; desktopFill?: boolean }) {
  const phone = useCompactViewport("(max-width: 767px)");
  const parentVisible = useContext(TechniqueVisibility);
  const [lat, setLat] = useState(() => coordinate(params.latitude ?? params.lat, true));
  const [lon, setLon] = useState(() => coordinate(params.longitude ?? params.lon, false));
  const [zone, setZone] = useState(() => String(params.zone || "+08:00"));
  const [tradition, setTradition] = useState(() => Number(params.tradition ?? params.options?.tradition) === 1 ? 1 : 0);
  const [question, setQuestion] = useState("");
  const [tab, setTab] = useState<"dice" | "sky">("dice");
  const [result, setResult] = useState<DiceResult | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const sequence = useRef(0);
  const wheelSettings = useRelativeWheelSettings();
  const wheelArt = useWheelArt();
  useEffect(() => () => { sequence.current += 1; }, []);
  useEffect(() => { if (!active || !parentVisible) setPickerOpen(false); }, [active, parentVisible]);

  useEffect(() => {
    if (!result || !active) return;
    const text = buildDiceSnapshotText(result.request, result.response, result.text);
    return registerAiSnapshot("dice.cast", () => ({ id: "dice.cast", title: "骰子占·投掷", text }));
  }, [result, active]);

  const roll = async () => {
    const seq = ++sequence.current;
    const submittedQuestion = question.trim();
    setError("");
    const latitude = coordinateValue(lat, true), longitude = coordinateValue(lon, false);
    if (!latitude || !longitude) { setPending(false); setError("请输入有效的经纬度。纬度不超过 90°，经度不超过 180°，分数小于 60。"); return; }
    let moment: { date: string; time: string };
    try { moment = chartZoneCurrentCivil(new Date(), zone); }
    catch (cause) { setPending(false); setError(cause instanceof Error ? cause.message : String(cause)); return; }
    setPending(true);
    try {
      const option = (key: string) => params[key] ?? params.options?.[key];
      const request: PredictDiceParams = { ...moment, zone, lat: latitude.text, lon: longitude.text,
        ad: 1, ...castDice(tradition), tradition };
      for (const key of ["hsys", "zodiacal", "siderealAyanamsa", "virtualPointReceiveAsp", "sectBuffer"] as const) {
        const value = option(key);
        if (value !== undefined && value !== null && value !== "") (request as any)[key] = value;
      }
      Object.assign(request, classicalBackendOverrides(classicalGlobalValue));
      const payload = await predictDiceNative(request);
      if (seq !== sequence.current) return;
      const checked = diceResponseOf(payload, request);
      if (!checked.result) throw new Error(checked.reason);
      const response = { ...checked.result, chart: withChartAspects(checked.result.chart), diceChart: withChartAspects(checked.result.diceChart) };
      const snapshot = buildDiceSnapshotText(request, response, submittedQuestion);
      saveMiscSnapshot("otherbu", snapshot, { tab: "cast", planet: request.planet, sign: request.sign, house: request.house,
        reproducible: false, builder: "buildDiceSnapshotText" });
      setResult({ request, response, text: submittedQuestion });
      setPending(false);
    } catch (cause) {
      if (seq !== sequence.current) return;
      setError(cause instanceof Error ? cause.message : String(cause));
      setPending(false);
    }
  };

  const latitude = coordinateValue(lat, true), longitude = coordinateValue(lon, false);
  const rolled = result?.response;
  const displayStars = new Set<string>([...(wheelSettings.visibleStars || []), ...(rolled?.diceChart?.chart?.objects || []).map((o: any) => o.id)]);
  for (const id of [...AstroConst.LIST_SMALL_PLANETS, "Asc", "Desc", "MC", "IC"]) displayStars.delete(id);
  for (const id of ["Uranus", "Neptune", "Pluto"]) tradition ? displayStars.delete(id) : displayStars.add(id);
  const activeChart = tab === "dice" ? rolled?.diceChart : rolled?.chart;
  const glyph = (id: string) => AstroText.AstroMsg[id] || id;
  const cn = (id: string) => AstroText.AstroMsgCN[id] || id;

  const feedback = <>
    {pending && <ResultFeedback  status={<>正在起盘…</>} />}
    {error && <ResultFeedback  error={<>起盘失败：{error}</>} />}
  </>;
  const summary = <div className="aux-dice-result" aria-label="骰子结果">
    <div className="aux-dice-result-heading">骰子结果</div>
    {rolled && <>
      {result?.text && <div className="aux-dice-question">{result.text}</div>}
      <div className="aux-dice-result-values">
        <span aria-label={cn(rolled.planet)}>{glyph(rolled.planet)}</span>
        <span aria-label={cn(rolled.sign)}>{glyph(rolled.sign)}</span>
        <span>{glyph(`House${Number(rolled.house) + 1}`)}</span>
      </div></>}
  </div>;
  const stage = <WorkbenchCanvas fit="flow" className="aux-dice-chart-panel">
      <Tabs unstyled className="aux-dice-tab-shell" value={tab} onValueChange={value => { if (value === "dice" || value === "sky") setTab(value); }}>
        {(["dice", "sky"] as const).map(value => <TabsContent unstyled key={value} value={value} keepMounted className={`aux-dice-wheel${activeChart ? "" : " aux-dice-wheel--empty"}`}>
          {value === tab && <WorkbenchCanvas fit="square" className="aux-dice-canvas">
        {activeChart ? <AstroWheel onToggleAspectLines={toggleRelativeAspectLines} chartData={{ result: activeChart, params: result?.request }} ariaLabel={tab === "dice" ? "骰子星盘" : "天象星盘"}
          settings={{ ...wheelSettings, wheelStyle: wheelArt, referencePalette: true,
            ...(tab === "dice" ? { visibleStars: [...displayStars], keyPlanets: [rolled.planet] } : {}) }}
          onCycleWheelStyle={writeWheelArt} /> : <div className="aux-dice-empty" aria-label="尚未投掷">{phone && <div className="aux-dice-guide">
            <p>投掷后显示骰子盘与天象盘</p>
            <div className="aux-dice-guide-items" aria-label="三枚骰子的含义">
              <div><strong>行星</strong><span>什么力量</span></div>
              <div><strong>星座</strong><span>如何发生</span></div>
              <div><strong>宫位</strong><span>生活领域</span></div>
            </div>
          </div>}</div>}</WorkbenchCanvas>}
        </TabsContent>)}
        <TabsList unstyled activateOnFocus aria-label="骰子盘面" className="aux-dice-tabs">
          <TabsTrigger unstyled value="dice">骰子盘</TabsTrigger>
          <TabsTrigger unstyled value="sky">天象盘</TabsTrigger>
        </TabsList>
      </Tabs>
      {phone && <div className="aux-dice-mobile-action">
        <DiceQuestionField value={question} onChange={setQuestion} />
        <p className="aux-dice-snapshot-note">投掷成功后，问题和结果会生成本机最近一次快照，可用于 AI 解读。</p>
        <Button variant="default" onClick={roll} type="button">投掷骰子</Button>{feedback}{rolled && summary}
      </div>}
    </WorkbenchCanvas>;
  const settings = <section data-workbench-settings="" className="aux-dice-inspector" aria-label="骰子起盘设置">
      <CoordinateInput label="纬度" value={lat} onChange={setLat} />
      <CoordinateInput label="经度" value={lon} onChange={setLon} />
      <div className="aux-dice-pair">
        <Button onClick={() => setPickerOpen(true)} variant="outline" type="button">经纬度选择</Button>
        <XQSelect ariaLabel="骰子时区" value={zone} onChange={setZone} selectClassName="aux-dice-select"
          options={zones.some(([value]) => value === zone) ? zoneOptions : [{ value: zone, label: zone }, ...zoneOptions]} />
      </div>
      <DiceQuestionField value={question} onChange={setQuestion} />
      <div className="aux-dice-pair">
        <XQSelect ariaLabel="掷星星池" value={tradition} onChange={setTradition} options={dicePoolOptions} selectClassName="aux-dice-select" />
        <Button variant="default" onClick={roll} type="button">{phone ? "投掷骰子" : "见证奇迹"}</Button>
      </div>
      {feedback}
      {!phone && summary}
      <CityPickerModal staged isOpen={pickerOpen} resetOnReopen initialCityName="当前坐标" initialLatitude={latitude?.number} initialLongitude={longitude?.number}
        initialZone={zone} onCancel={() => setPickerOpen(false)} onConfirm={location => {
          setLat(coordinate(location.latitude, true)); setLon(coordinate(location.longitude, false));
          if (location.zone) setZone(location.zone); setPickerOpen(false);
        }} />
    </section>;
  return <TechniqueVisibility.Provider value={parentVisible && active}>
    <ResponsiveWorkbench title="骰子" className="aux-dice-layout" workspaceLabel="辅盘骰子" desktopFill={desktopFill}
      overlayClassName="aux-dice-mobile-overlay" desktopStageFirst preserveStage settings={settings}
      stage={stage} details={null} showDetails={false} />
  </TechniqueVisibility.Provider>;
}

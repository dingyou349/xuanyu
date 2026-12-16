import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRitualMotion } from "@/components/ritual";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveMiscSnapshot } from "../../ai/original/misc/save";
import { calculateChartNative, isTauri } from "../../platform/tauriBridge";
import { fetchFailed, notFetched } from "../degradeCopy";
import {
  buildChartAspectLines,
  buildChartObjectLines,
  buildDiceSnapshotText,
  castDice,
  predictDiceNative,
} from "../../platform/dice/index";
import { buildMeaningTipByCategory } from "../../renderers/astroClassical/astroMeaningData.js";
import {
  DICE_STYLES,
  SKY_PROBE,
  TRADITION_OPTIONS,
  asRecord,
  diceResponseOf,
  diceSkyChartOf,
  diceText,
  hostParamOf,
  normalizeDate,
  normalizeTime,
  valueText,
  withChartAspects,
  type DiceCastState,
  type DiceChartEnvelope,
  type DiceMeaningTip,
  type DicePanelProps,
  type DicePredictPayload,
} from "./dicePanelModel";
import { DiceBoardsSection, DiceResultSection } from "./DiceChartSections";

export { diceResponseOf, withChartAspects };
export type { DicePanelProps };

export function DicePanel({ chart, dateStr, timeStr, zone, lat, lon, random }: DicePanelProps) {
  const { fireTossCue, fireLandCue } = useRitualMotion();
  const [questionText, setQuestionText] = useState("");
  const [tradition, setTradition] = useState(1);
  const [latText, setLatText] = useState(valueText(lat));
  const [lonText, setLonText] = useState(valueText(lon));
  const [cast, setCast] = useState<DiceCastState | null>(null);
  const rollSeqRef = useRef(0);
  const prevDicePendingRef = useRef(false);
  const [sky, setSky] = useState<{
    result: DiceChartEnvelope | null; error: string | null; pending: boolean;
    source: "calculate_chart" | "predict_dice" | null;
  }>({
    result: null, error: null, pending: false, source: null,
  });
  const [dice, setDice] = useState<{ result: DicePredictPayload | null; error: string | null; pending: boolean }>({
    result: null, error: null, pending: false,
  });

  useEffect(() => { setLatText(valueText(lat)); }, [lat]);
  useEffect(() => { setLonText(valueText(lon)); }, [lon]);

  const hostDiceChart = useMemo(() => {
    const root = asRecord(chart);
    const host = root ? asRecord(root.diceChart) : null;
    if (!host) return null;
    return diceSkyChartOf(host).result;
  }, [chart]);

  const missingInputs = useMemo(() => {
    const missing: string[] = [];
    if (!normalizeDate(dateStr)) missing.push("起盘日期（YYYY-MM-DD）");
    if (!normalizeTime(timeStr)) missing.push("起盘时刻（HH:MM:SS）");
    if (!(zone || "").trim()) missing.push("时区");
    if (!latText.trim()) missing.push("纬度");
    if (!lonText.trim()) missing.push("经度");
    return missing;
  }, [dateStr, timeStr, zone, latText, lonText]);

  useEffect(() => {
    setSky({ result: null, error: null, pending: false, source: null });
    if (missingInputs.length || !isTauri()) return undefined;
    const date = normalizeDate(dateStr);
    const time = normalizeTime(timeStr);
    if (!date || !time) return undefined;
    let gone = false;
    setSky({ result: null, error: null, pending: true, source: "calculate_chart" });
    const hostHsys = hostParamOf(chart, "hsys");
    calculateChartNative<unknown>({
      kind: "astrology",
      name: "骰子天象盘",
      params: {
        date, time, zone: (zone || "").trim(), lat: latText.trim(), lon: lonText.trim(),
        hsys: typeof hostHsys === "number" ? hostHsys : 0, tradition: 0,
      },
    })
      .then((response) => {
        if (gone) return;
        const checked = diceSkyChartOf(response);
        if (checked.result) setSky({ result: checked.result, error: null, pending: false, source: "calculate_chart" });
        else setSky({ result: null, error: `天象盘返回结构不可用：${checked.reason}（不画近似盘）`, pending: false, source: null });
      })
      .catch((reason) => {
        if (gone) return;
        setSky({ result: null, error: reason instanceof Error ? reason.message : String(reason), pending: false, source: null });
      });
    return () => { gone = true; };
  }, [dateStr, timeStr, zone, latText, lonText, missingInputs.length, chart]);

  useEffect(() => {
    if (isTauri()) return undefined;
    if (cast) {
      setSky({ result: null, error: null, pending: false, source: null });
      return undefined;
    }
    setSky({ result: null, error: null, pending: false, source: null });
    if (missingInputs.length) return undefined;
    const date = normalizeDate(dateStr);
    const time = normalizeTime(timeStr);
    if (!date || !time) return undefined;
    let gone = false;
    setSky({ result: null, error: null, pending: true, source: "predict_dice" });
    const hostHsys = hostParamOf(chart, "hsys");
    const hostZodiacal = hostParamOf(chart, "zodiacal");
    const zodiacal = hostZodiacal === "Sidereal" || Number(hostZodiacal) === 1 ? 1 : 0;
    predictDiceNative<Record<string, unknown>>({
      date, time, zone: (zone || "").trim(), lat: latText.trim(), lon: lonText.trim(),
      hsys: typeof hostHsys === "number" ? hostHsys : 0, zodiacal,
      planet: SKY_PROBE.planet, sign: SKY_PROBE.sign, house: SKY_PROBE.house, tradition: 0, ad: 1,
    })
      .then((response) => {
        if (gone) return;
        const checked = diceSkyChartOf(response?.chart);
        if (checked.result) setSky({ result: checked.result, error: null, pending: false, source: "predict_dice" });
        else setSky({ result: null, error: `/predict/dice 返回的本命 chart 不可用：${checked.reason}（不画近似盘）`, pending: false, source: null });
      })
      .catch((reason) => {
        if (gone) return;
        setSky({ result: null, error: reason instanceof Error ? reason.message : String(reason), pending: false, source: null });
      });
    return () => { gone = true; };
  }, [cast, dateStr, timeStr, zone, latText, lonText, missingInputs.length, chart]);

  useEffect(() => {
    setDice({ result: null, error: null, pending: false });
    if (!cast || missingInputs.length) return undefined;
    const date = normalizeDate(dateStr);
    const time = normalizeTime(timeStr);
    if (!date || !time) return undefined;
    let gone = false;
    setDice({ result: null, error: null, pending: true });
    const hostHsys = hostParamOf(chart, "hsys");
    const hostZodiacal = hostParamOf(chart, "zodiacal");
    const zodiacal = hostZodiacal === "Sidereal" || Number(hostZodiacal) === 1 ? 1 : 0;
    predictDiceNative<unknown>({
      date, time, zone: (zone || "").trim(), lat: latText.trim(), lon: lonText.trim(),
      hsys: typeof hostHsys === "number" ? hostHsys : 0, zodiacal,
      planet: cast.planet, sign: cast.sign, house: cast.house, tradition, ad: 1,
    })
      .then((response) => {
        if (gone) return;
        const checked = diceResponseOf(response, cast);
        if (checked.result) setDice({ result: checked.result, error: null, pending: false });
        else setDice({ result: null, error: `/predict/dice 返回结构不可用：${checked.reason}（不画近似盘）`, pending: false });
      })
      .catch((reason) => {
        if (gone) return;
        setDice({ result: null, error: reason instanceof Error ? reason.message : String(reason), pending: false });
      });
    return () => { gone = true; };
  }, [cast, dateStr, timeStr, zone, latText, lonText, missingInputs.length, chart, tradition]);

  useEffect(() => {
    if (prevDicePendingRef.current && !dice.pending && dice.result) fireLandCue();
    prevDicePendingRef.current = dice.pending;
  }, [dice.pending, dice.result, fireLandCue]);

  const roll = () => {
    try {
      const next = castDice(tradition, random);
      rollSeqRef.current += 1;
      const uid = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `r${rollSeqRef.current}`;
      fireTossCue();
      setCast({ ...next, rollId: `${rollSeqRef.current}-${uid}` });
    } catch (cause) {
      setDice(prev => ({ ...prev, pending: false, error: cause instanceof Error ? cause.message : String(cause) }));
    }
  };

  const params = useMemo(() => ({
    date: diceText(dateStr), time: diceText(timeStr), zone: diceText(zone),
    lon: lonText.trim() === "" ? "暂无数据" : lonText.trim(),
    lat: latText.trim() === "" ? "暂无数据" : latText.trim(),
    tradition,
  }), [dateStr, timeStr, zone, latText, lonText, tradition]);

  const endpointSkyChart = useMemo(() => (dice.result ? diceSkyChartOf(dice.result.chart).result : null), [dice.result]);
  const skyChart = sky.result || endpointSkyChart;
  const skyPanelChart = useMemo(() => (skyChart ? withChartAspects(skyChart) : null), [skyChart]);
  const skyObjectLines = useMemo(() => (skyPanelChart ? buildChartObjectLines(skyPanelChart) : []), [skyPanelChart]);
  const skyAspectLines = useMemo(() => (skyPanelChart ? buildChartAspectLines(skyPanelChart) : []), [skyPanelChart]);

  const fetchedDiceChart = useMemo(() => (dice.result ? diceSkyChartOf(dice.result.diceChart).result : null), [dice.result]);
  const diceChart = fetchedDiceChart || hostDiceChart;
  const dicePanelChart = useMemo(() => (diceChart ? withChartAspects(diceChart) : null), [diceChart]);
  const diceObjectLines = useMemo(() => (dicePanelChart ? buildChartObjectLines(dicePanelChart) : []), [dicePanelChart]);
  const diceAspectLines = useMemo(() => (dicePanelChart ? buildChartAspectLines(dicePanelChart) : []), [dicePanelChart]);

  const skySourceLabel = sky.result
    ? (sky.source === "calculate_chart" ? "本次起占星盘" : "骰子盘附带的起占天象盘")
    : "骰子盘附带的起占天象盘";

  const skyStatus = useMemo(() => {
    if (skyChart) return "";
    if (sky.error) {
      return /返回结构不可用|本命 chart 不可用/.test(sky.error)
        ? notFetched(`天象盘——${sky.error}`)
        : fetchFailed(`天象盘——${sky.error}`);
    }
    if (missingInputs.length) return `暂无数据：缺少 ${missingInputs.join("、")}`;
    if (sky.pending || (!isTauri() && cast && dice.pending)) return "天象盘推算中…";
    if (!isTauri() && cast && dice.error) return fetchFailed(`骰子盘：${dice.error}`);
    if (!isTauri()) return "暂无数据：暂未生成可用的起占天象盘";
    return "暂无数据：盘面数据不完整";
  }, [skyChart, sky.error, sky.pending, missingInputs, cast, dice.error, dice.pending]);

  const diceStatus = useMemo(() => {
    if (dice.error) return fetchFailed(dice.error);
    if (!cast) return "未投掷：投掷后生成骰子盘";
    if (missingInputs.length) return `暂无数据：缺少 ${missingInputs.join("、")}`;
    if (dice.pending) return "推算中…";
    if (!diceChart) return notFetched("暂未取到骰子盘");
    return "来源：骰子盘按本次投掷实算";
  }, [dice.error, dice.pending, diceChart, cast, missingInputs]);

  useEffect(() => {
    if (!cast) return undefined;
    const skySource = skySourceLabel;
    const diceSource = dicePanelChart
      ? "[骰子盘] 来源：本次投掷实算。"
      : hostDiceChart ? "[骰子盘] 来源：本次投掷结果。" : `骰子盘暂无数据：${diceStatus}`;
    const moduleText = [
      buildDiceSnapshotText(
        params,
        { planet: cast.planet, sign: cast.sign, house: cast.house, diceChart: dicePanelChart || null, chart: skyPanelChart || null },
        questionText,
      ),
      "",
      diceSource,
      skyChart
        ? `[天象盘] 来源：${skySource}（真实星历真算），起盘 ${params.date} ${params.time} 时区 ${params.zone}。`
        : `天象盘暂无数据：${skyStatus}`,
      "[不可复算] 本快照保存当次真实掷出的行星、星座和宫位。",
    ].join("\n");
    saveMiscSnapshot("otherbu", moduleText, {
      tab: "cast", planet: cast.planet, sign: cast.sign, house: cast.house,
      reproducible: false, builder: "buildDiceSnapshotText",
    });
    return registerAiSnapshot("dice.cast", () => {
      const core = buildDiceSnapshotText(
        params,
        { planet: cast.planet, sign: cast.sign, house: cast.house, diceChart: dicePanelChart || null, chart: skyPanelChart || null },
        questionText,
      );
      const lines = [core, "", diceSource];
      if (skyChart) lines.push(`[天象盘] 来源：${skySource}（真实星历真算），起盘 ${params.date} ${params.time} 时区 ${params.zone}。`);
      else lines.push(`天象盘暂无数据：${skyStatus}`);
      return { id: "dice.cast", title: "骰子占·投掷", text: lines.join("\n") };
    });
  }, [cast, params, questionText, skyChart, skyPanelChart, skyStatus, skySourceLabel, dicePanelChart, diceStatus, hostDiceChart]);

  const meaning = useMemo(() => {
    if (!cast) return null;
    return {
      planet: buildMeaningTipByCategory("planet", cast.planet) as DiceMeaningTip | null,
      sign: buildMeaningTipByCategory("sign", cast.sign) as DiceMeaningTip | null,
      house: buildMeaningTipByCategory("house", `House${cast.house + 1}`) as DiceMeaningTip | null,
    };
  }, [cast]);

  const poolLabel = tradition ? "掷星不含三王星（传统七政 + 交点 / 虚点）" : "掷星含三王星（完整星集）";

  return (
    <main className="xuanyu-kinastro-board" aria-label="骰子占面板" style={{ padding: 14, display: "grid", gap: 0, alignContent: "start" }}>
      <section style={DICE_STYLES.section} aria-label="起盘信息">
        <h2 style={DICE_STYLES.head}>占星骰子</h2>
        <p style={DICE_STYLES.note}>
          投掷给出行星 / 星座 / 宫位三元组，释义取释义表中的真实词条。
          天象盘按该起盘时地实时计算，骰子盘按本次投掷生成。
          缺少起盘时地或计算暂未完成时将提示「暂无数据」。
        </p>
        <p style={DICE_STYLES.line} aria-label="起盘信息摘要">
          日期：{diceText(dateStr)}　时刻：{diceText(timeStr)}　时区：{diceText(zone)}　经纬度：{lonText.trim() === "" ? "暂无数据" : lonText} / {latText.trim() === "" ? "暂无数据" : latText}
        </p>
        <p style={DICE_STYLES.line}>掷星星池：{poolLabel}（背景盘面仍按完整星集绘制）</p>
        <div style={DICE_STYLES.grid}>
          <label style={DICE_STYLES.field}>所问之事
            <ShadcnInput unstyled aria-label="所问之事" value={questionText} placeholder="用一句话写下所问之事" onChange={(e) => setQuestionText(e.target.value)} />
          </label>
          <label style={DICE_STYLES.field}>掷星星池
            <ShadcnNativeSelect unstyled aria-label="掷星星池" value={String(tradition)} onChange={(e) => setTradition(Number(e.target.value))}>
              {TRADITION_OPTIONS.map((o) => <option key={o.value} value={String(o.value)}>{o.label}</option>)}
            </ShadcnNativeSelect>
          </label>
          <label style={DICE_STYLES.field}>纬度（如 31n14）
            <ShadcnInput unstyled aria-label="纬度" value={latText} placeholder="请输入纬度" onChange={(e) => setLatText(e.target.value)} />
          </label>
          <label style={DICE_STYLES.field}>经度（如 121e28）
            <ShadcnInput unstyled aria-label="经度" value={lonText} placeholder="请输入经度" onChange={(e) => setLonText(e.target.value)} />
          </label>
        </div>
        <ShadcnButton variant="default" size="default" type="button" aria-label="投掷六面骰" onClick={roll} disabled={dice.pending} style={{ marginTop: 8 }}>
          {dice.pending ? "掷骰推算中…" : "投掷（见证奇迹）"}
        </ShadcnButton>
      </section>

      <DiceBoardsSection
        skyChart={skyChart}
        skySourceLabel={skySourceLabel}
        skyObjectLines={skyObjectLines}
        skyAspectLines={skyAspectLines}
        skyError={sky.error}
        skyStatus={skyStatus}
        diceChart={diceChart}
        hasFetchedDice={Boolean(dice.result)}
        diceObjectLines={diceObjectLines}
        diceAspectLines={diceAspectLines}
        diceError={dice.error}
        diceStatus={diceStatus}
        cast={cast}
      />

      <DiceResultSection cast={cast} questionText={questionText} dicePending={dice.pending} meaning={meaning} />
    </main>
  );
}

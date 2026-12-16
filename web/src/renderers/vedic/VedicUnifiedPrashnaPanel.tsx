import { fetchFailed, notFetched } from "../degradeCopy";
import { ResultFeedback } from "@/components/ui/feedback";
import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Checkbox } from "@/components/ui/checkbox";
import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useEffect, useRef, useState } from "react";
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import { normalizedQuestionTime, questionTimeInput } from "./vedicQuestionTime";
import { asRecord, type VedicRpcEnvelope } from "./vedicTypes";
import {
  PRASHNA_SCHOOL_LABELS as labels,
  kpHousesByPlanet,
  kpJudgeInputs,
  moonLonOf,
  prashnaVal as val,
  type JudgeResult,
  type PrashnaSchool as School,
  type PrashnaSector as Sector,
  type SegmentResult,
  type TajakaAnnual,
  type TimingResult,
  type UnifiedPrashnaEnvelope as Envelope,
  type UnifiedPrashnaResult as Unified,
} from "./vedicUnifiedPrashnaHelpers";
import { VedicUnifiedPrashnaSectors } from "./VedicUnifiedPrashnaSectors";

export { kpHousesByPlanet, kpJudgeInputs, moonLonOf };

export function VedicUnifiedPrashnaPanel({ fields, chartParams }: {
  fields: Record<string, unknown>;
  chartParams?: Record<string, unknown>;
}) {
  const [time, setTime] = useState(questionTimeInput(chartParams?.prashnaTime));
  const [schools, setSchools] = useState<School[]>(["kp", "parashari", "tajika"]);
  const [number, setNumber] = useState(String(chartParams?.prashnaNumber ?? "127"));
  const [matter, setMatter] = useState(String(chartParams?.prashnaMatter || "general"));
  const [cuspMode, setCuspMode] = useState(chartParams?.prashnaCuspMode === "time_placidus" ? "time_placidus" : "asc_driven_placidus");
  const [primaryHouse, setPrimaryHouse] = useState(String(chartParams?.prashnaPrimaryHouse ?? ""));
  const [includeNatal, setIncludeNatal] = useState(true);
  const [result, setResult] = useState<Unified | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // 三段式 + 年盘：各自 {data,error,pending} 三态显式
  const [segment, setSegment] = useState<Sector<SegmentResult>>({ data: null, error: "", pending: false });
  const [judge, setJudge] = useState<Sector<JudgeResult>>({ data: null, error: "", pending: false });
  const [timing, setTiming] = useState<Sector<TimingResult>>({ data: null, error: "", pending: false });
  const [annual, setAnnual] = useState<Sector<TajakaAnnual>>({ data: null, error: "", pending: false });
  const seq = useRef(0);
  const fullSeq = useRef(0);
  useEffect(() => {
    seq.current += 1;
    fullSeq.current += 1;
    setLoading(false);
    setResult(null);
    setError("");
    setSegment({ data: null, error: "", pending: false });
    setJudge({ data: null, error: "", pending: false });
    setTiming({ data: null, error: "", pending: false });
    setAnnual({ data: null, error: "", pending: false });
    return () => {
      seq.current += 1;
      fullSeq.current += 1;
    };
  }, [
    fields.date, fields.time, fields.latitude, fields.longitude, fields.indiaAyanamsa,
    fields.hsys, chartParams?.zone,
  ]);
  const validTime = !!normalizedQuestionTime(time);
  const validNumber = Number.isInteger(Number(number)) && Number(number) >= 1 && Number(number) <= 249;
  const validPrimary = primaryHouse.trim() === "" ||
    (Number.isInteger(Number(primaryHouse)) && Number(primaryHouse) >= 1 && Number(primaryHouse) <= 12);
  const ready = schools.length > 0 && validTime && validPrimary && (!schools.includes("kp") || validNumber);
  function invalidateQuestion() {
    fullSeq.current += 1;
    seq.current += 1;
    setLoading(false);
    setResult(null);
    setError("");
    setSegment({ data: null, error: "", pending: false });
    setJudge({ data: null, error: "", pending: false });
    setTiming({ data: null, error: "", pending: false });
  }
  function toggle(school: School, enabled: boolean) {
    setSchools(current => enabled
      ? (["kp", "parashari", "tajika"] as School[]).filter(s => s === school || current.includes(s))
      : current.filter(s => s !== school));
    invalidateQuestion();
  }
  /** 本命/问时共用参数包（原版 chart 字段口径：date/time/zone/lat/lon/indiaHsys）。 */
  function baseParams() {
    return {
      ...chartParams,
      ...fields,
      lat: fields.latitude ?? chartParams?.lat ?? chartParams?.latitude,
      lon: fields.longitude ?? chartParams?.lon ?? chartParams?.longitude,
      zone: chartParams?.zone ?? fields.zone ?? "+08:00",
      indiaHsys: chartParams?.indiaHsys ?? fields.hsys ?? 0,
    };
  }
  function failText(e: unknown) {
    return e instanceof Error ? e.message : String(e);
  }

  /**
   * 三段式原生接线（T10）：
   *   ① segment 只依赖问数；
   *   ② judge 依赖 full 的 kp 段（真实 CSL 分层指示宫 + 主判宫）；
   *   ③ timing 依赖 judge 的「事项宫组」+ kp 段的 Ruling Planets / 九曜宫位图 + 问时月亮黄经。
   * 任一输入缺 → 该块显式「未取数」并说明缺什么，绝不补算、不猜。
   */
  async function fetchSectors(full: Unified) {
    const run = ++seq.current;
    const alive = () => seq.current === run;
    setSegment({ data: null, error: "", pending: true });
    setJudge({ data: null, error: "", pending: true });
    setTiming({ data: null, error: "", pending: true });

    const segmentWork = (async () => {
      try {
        const n = Number(number);
        const env = await invokeUniversalBackendRpc<VedicRpcEnvelope<SegmentResult>>("india/prashna/segment", { number: n, prashnaNumber: n });
        if (!alive()) return;
        const data = env?.Result;
        if (env?.ResultCode !== 0 || !data || typeof data.available !== "boolean") {
          setSegment({ data: null, error: fetchFailed("问事分段计算未返回有效结果"), pending: false });
          return;
        }
        setSegment({ data, error: "", pending: false });
      } catch (e) {
        if (alive()) setSegment({ data: null, error: fetchFailed(e), pending: false });
      }
    })();

    const kp = asRecord(full.kp);
    const inputs = kpJudgeInputs(kp);
    if ("reason" in inputs) {
      setJudge({ data: null, error: notFetched(`${inputs.reason}，请先启用并完成 KP 问事推算`), pending: false });
      setTiming({ data: null, error: notFetched("应期打分需先完成判词事项宫组与 KP 当令星推算"), pending: false });
      await segmentWork;
      return;
    }
    let judgeData: JudgeResult | null = null;
    try {
      const env = await invokeUniversalBackendRpc<VedicRpcEnvelope<JudgeResult>>("india/prashna/judge", {
        matter,
        primaryCslHouses: inputs.cslHouses,
        primaryHouse: inputs.primaryHouse,
      });
      if (!alive()) return;
      const data = env?.Result;
      if (env?.ResultCode !== 0 || !data || typeof data.available !== "boolean") {
        setJudge({ data: null, error: fetchFailed("问事判词计算未返回有效结果"), pending: false });
      } else {
        judgeData = data;
        setJudge({ data: judgeData, error: "", pending: false });
      }
    } catch (e) {
      if (alive()) setJudge({ data: null, error: fetchFailed(e), pending: false });
    }
    await fetchTiming(full, kp, judgeData, alive);
    await segmentWork;
  }

  async function fetchTiming(
    full: Unified,
    kp: Record<string, unknown> | null,
    judgeData: JudgeResult | null,
    alive: () => boolean,
  ) {
    if (!judgeData) {
      setTiming({ data: null, error: notFetched("应期打分需先完成判词事项宫组推算"), pending: false });
      return;
    }
    const questionTime = typeof full.questionTime === "string" ? full.questionTime : "";
    if (!questionTime) {
      setTiming({ data: null, error: notFetched("缺少冻结问事时刻"), pending: false });
      return;
    }
    const dashaPath = asRecord(kp?.dashaPath);
    const moonNak = dashaPath?.moonNakshatra ?? full.parashari?.moon?.nakshatra;
    const moonLon = moonLonOf(moonNak);
    if (moonLon === null) {
      setTiming({ data: null, error: notFetched("缺少问时月亮月宿位置"), pending: false });
      return;
    }
    const housesByPlanet = kpHousesByPlanet(kp);
    const rulingPlanets = asRecord(kp?.rulingPlanets);
    const rp = Array.isArray(rulingPlanets?.set)
      ? rulingPlanets.set.filter((x: unknown): x is string => typeof x === "string")
      : null;
    if (!housesByPlanet || !rp) {
      setTiming({ data: null, error: notFetched("缺少 KP 宫位指示星或当令星数据"), pending: false });
      return;
    }
    const matterHouses = Array.isArray(judgeData.houses)
      ? judgeData.houses.filter((h: unknown): h is number => typeof h === "number" && Number.isInteger(h))
      : [];
    try {
      const env = await invokeUniversalBackendRpc<VedicRpcEnvelope<TimingResult>>("india/prashna/timing", {
        questionTime,
        moonLon,
        yearDays: 365.25,
        depth: 5,
        topK: 8,
        rulingPlanets: rp,
        matterHouses,
        housesByPlanet,
      });
      if (!alive()) return;
      const data = env?.Result;
      if (env?.ResultCode !== 0 || !data || typeof data !== "object") {
        setTiming({ data: null, error: fetchFailed("问事应期计算未返回有效结果"), pending: false });
        return;
      }
      setTiming({ data, error: "", pending: false });
    } catch (e) {
      if (alive()) setTiming({ data: null, error: fetchFailed(e), pending: false });
    }
  }

  async function calculate() {
    setError("");
    setResult(null);
    const run = ++fullSeq.current;
    seq.current += 1;
    setSegment({ data: null, error: "", pending: false });
    setJudge({ data: null, error: "", pending: false });
    setTiming({ data: null, error: "", pending: false });
    if (!ready) {
      setError("请冻结问时，选择至少一种流派，填写有效的主判宫，并为 KP 传入 1–249 问数。");
      return;
    }
    setLoading(true);
    try {
      const params: Record<string, unknown> = {
        ...baseParams(),
        prashnaTime: normalizedQuestionTime(time),
        prashnaNumber: Number(number),
        prashnaSchools: schools.join(","),
        prashnaMatter: matter,
        prashnaCuspMode: cuspMode,
        ...(!includeNatal ? { natal: null } : {}),
      };
      if (primaryHouse.trim()) params.prashnaPrimaryHouse = Number(primaryHouse);
      else delete params.prashnaPrimaryHouse;
      const envelope = await invokeUniversalBackendRpc<Envelope>("india/prashna/full", params);
      if (run !== fullSeq.current) return;
      const data = envelope?.Result;
      if (
        envelope?.ResultCode !== 0 || !envelope.completePrashnaAvailable ||
        !data || data.available !== true || !Array.isArray(data.schools) ||
        data.schools.join(",") !== schools.join(",") || !data.questionTime ||
        (schools.includes("kp") && (!data.kp || typeof data.kp.available !== "boolean")) ||
        (schools.includes("parashari") && (!data.parashari || !data.parashari.lagna || !data.parashari.moon?.tithi)) ||
        (schools.includes("tajika") && (!data.tajika || !data.tajika.lagnaLord || !data.tajika.karyaLord))
      ) {
        throw new Error("三流派问事推算结果不完整，请稍后重试。");
      }
      setResult(data);
      void fetchSectors(data);
    } catch (e) {
      if (run === fullSeq.current) setError(failText(e));
    } finally {
      if (run === fullSeq.current) setLoading(false);
    }
  }

  /** 年度卡：india/tajaka（Rust india_engine 年度 Tajaka 段，build_tajaka 规则移植）。 */
  async function fetchAnnual() {
    setAnnual({ data: null, error: "", pending: true });
    try {
      const envelope = await invokeUniversalBackendRpc<VedicRpcEnvelope<TajakaAnnual>>("india/tajaka", { ...baseParams() });
      const data = envelope?.Result;
      if (envelope?.ResultCode !== 0 || !data || typeof data !== "object") {
        setAnnual({ data: null, error: fetchFailed("年度年盘未返回有效结果"), pending: false });
        return;
      }
      setAnnual({ data, error: "", pending: false });
    } catch (e) {
      setAnnual({ data: null, error: fetchFailed(e), pending: false });
    }
  }

  const annualData = annual.data;

  return (
    <section
      aria-label="统一 Prashna 三流派排盘"
      className="xuanyu-india-data-list"
      style={{ padding: 12, borderTop: "1px solid var(--xy-border-strong)", display: "grid", gap: 10 }}
    >
      <h3 style={{ fontSize: 14, margin: 0 }}>Prashna · KP／Parāśarī／Tājika 联合问事</h3>
      <p style={{ fontSize: 11, margin: 0 }}>一次冻结问时，同时计算所选流派。KP 使用问数宫始，其余流派使用问时页面宫制与独立本命参照。</p>
      <label>冻结问事时刻
        <ShadcnInput unstyled aria-label="Prashna 冻结问事时刻" type="text" placeholder="YYYY-MM-DD HH:mm:ss"
          value={time} onChange={e => { setTime(e.target.value); invalidateQuestion(); }} />
      </label>
      <fieldset aria-label="Prashna 流派选择">
        <legend>参与的问事流派</legend>
        {(["kp", "parashari", "tajika"] as School[]).map(s => (
          <label key={s}>
            <Checkbox aria-label={labels[s]}
              checked={schools.includes(s)} onCheckedChange={checked => toggle(s, checked)} />
            {labels[s]}
          </label>
        ))}
      </fieldset>
      {schools.includes("kp") && (
        <label>KP 问数（1–249）
          <ShadcnInput unstyled aria-label="Prashna KP 问数" type="number" min={1} max={249}
            value={number} onChange={e => { setNumber(e.target.value); invalidateQuestion(); }} />
        </label>
      )}
      <label>问事主题
        <ShadcnNativeSelect unstyled aria-label="Prashna 事项" value={matter}
          onChange={e => { setMatter(e.target.value); invalidateQuestion(); }}>
          <option value="general">通用</option><option value="marriage">婚姻</option>
          <option value="wealth">财富</option><option value="children">子女</option>
          <option value="career">事业</option><option value="illness">健康</option>
          <option value="travel">出行</option>
        </ShadcnNativeSelect>
      </label>
      <label>宫始定法
        <ShadcnNativeSelect unstyled aria-label="Prashna 宫始定法" value={cuspMode}
          onChange={e => { setCuspMode(e.target.value); invalidateQuestion(); }}>
          <option value="asc_driven_placidus">上升反解 Placidus（默认）</option>
          <option value="time_placidus">问时 Placidus（字面口径）</option>
        </ShadcnNativeSelect>
      </label>
      <label>主判宫（留空使用事项默认宫）
        <ShadcnInput unstyled aria-label="Prashna 主判宫" type="number" min={1} max={12}
          value={primaryHouse} onChange={e => { setPrimaryHouse(e.target.value); invalidateQuestion(); }} />
      </label>
      {schools.includes("parashari") && (
        <label>
          <Checkbox aria-label="Prashna 使用真实本命盘"
            checked={includeNatal} onCheckedChange={checked => { setIncludeNatal(checked); invalidateQuestion(); }} />
          使用真实出生时间计算本命月亮（Tara／Chandra Bala）
        </label>
      )}
      <ShadcnButton unstyled type="button" disabled={!ready || loading}
        onClick={() => { void calculate(); }}>
        {loading ? "正在推演三派问事盘…" : "计算统一 Prashna"}
      </ShadcnButton>
      {error && <ResultFeedback error={<>{error}</>} />}
      {result && (
        <VedicUnifiedPrashnaSectors
          result={result}
          schools={schools}
          segment={segment}
          judge={judge}
          timing={timing}
        />
      )}

      <section aria-label="Tajaka 年度卡">
        <h4 style={{ fontSize: 13, margin: 0 }}>年度卡 · Tājika 年盘</h4>
        <p style={{ fontSize: 11, margin: 0 }}>
          依据本命出生时空与岁差设置排算年度年盘，自动确定返照年型。
        </p>
        <ShadcnButton unstyled type="button" aria-label="计算年度 Tajaka 年盘"
          disabled={annual.pending} onClick={() => { void fetchAnnual(); }}>
          {annual.pending ? "年盘推算中…" : "计算年度 Tajaka 年盘"}
        </ShadcnButton>
        {annual.error && <ResultFeedback error={<>{annual.error}</>} />}
        {annualData && (annualData.available === false ? (
          <ResultFeedback status={<>当前条件下年盘暂不可用。</>} />
        ) : (
          <dl aria-label="Tajaka 年度卡结果">
            <SharedKeyValueRow as="div" label={<>年主</>} value={<>{val(annualData.yearLord)}</>} />
            <SharedKeyValueRow as="div" label={<>年盘上升</>} value={<>{val(annualData.annualLagnaSign)}</>} />
            <SharedKeyValueRow as="div" label={<>Muntha</>} value={<>
              {annualData.muntha
                ? `${val(annualData.muntha.sign)} · 主 ${val(annualData.muntha.lord)} · 距本命上升第 ${val(annualData.muntha.houseFromNatalLagna)} 宫`
                : "暂无数据"}
            </>} />
            <SharedKeyValueRow as="div" label={<>年龄 / 昼生</>} value={<>{val(annualData.ageCompleted)} / {val(annualData.dayBirth)}</>} />
            <SharedKeyValueRow as="div" label={<>年型 / 年序</>} value={<>{val(annualData.annualType)} / {val(annualData.tajakaYear)}</>} />
            {annualData.anniversaryAdjusted ? <SharedKeyValueRow as="div" label={<>周年近似</>} value={<>{val(annualData.anniversaryAdjusted)}</>} /> : null}
            {annualData.praveshMoment ? <SharedKeyValueRow as="div" label={<>入年时刻</>} value={<>{val(annualData.praveshMoment)}</>} /> : null}
            <SharedKeyValueRow as="div" label={<>Harsha / 五格 Bala</>} value={<>{val(annualData.harshaBala)} / {val(annualData.panchaVargeeyaBala)}</>} />
            <SharedKeyValueRow as="div" label={<>Saham</>} value={<>
              {annualData.sahams && typeof annualData.sahams === "object"
                ? `共 ${Object.keys(annualData.sahams).length} 项` : "暂无数据"}
            </>} />
            <SharedKeyValueRow as="div" label={<>Yoga / Dasa / 相位段</>} value={<>
              {annualData.yogas && typeof annualData.yogas === "object"
                ? `格局 ${Object.keys(annualData.yogas).length} 段` : "暂无数据"}；
              {Array.isArray(annualData.dasas) ? `Dasa ${annualData.dasas.length} 条` : "Dasa 暂无数据"}；
              {annualData.aspects && typeof annualData.aspects === "object" ? "相位已生成" : "相位暂无数据"}
            </>} />
            <SharedKeyValueRow as="div" label={<>宿距三旗基宿</>} value={<>
              {annualData.tripatakiNak?.available ? val(annualData.tripatakiNak.baseNak) : "暂无数据"}
            </>} />
          </dl>
        ))}
      </section>
    </section>
  );
}

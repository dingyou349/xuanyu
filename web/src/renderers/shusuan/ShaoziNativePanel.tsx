import { useEffect, useMemo, useRef, useState } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { invokeChartRpc } from "../../platform/tauriBridge";
import { buildShaoziSnapshotText, saveShusuanSnapshot } from "../../ai/original/shusuan/index";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { registerShuSuanSchoolModel } from "./snapshotModels";
import { shaoziModelFromNative } from "../../ai/original/shusuan/adapters-b";
import {
  PILLAR_KEYS,
  PILLAR_NAMES,
  buildShaoziPrefill,
  checkedFoundations,
  checkedNatal,
  controlStyle,
  gridStyle,
  isGz,
  msg,
  noteStyle,
  obj,
  paneStyle,
  type FoundationsResult,
  type NatalOut,
  type ShaoziChartProps,
  type ShaoziInputs,
  type ShaoziPrefill,
} from "./shaoziNativeModel";
import { ShaoziContractPan, ShaoziNativeResultSections } from "./ShaoziNativeResults";

export { buildShaoziPrefill, checkedNatal };
export type { ShaoziPrefill };

export function ShaoziNativePanel({
  chart,
  dateStr,
  timeStr,
  gender,
  ke,
  useKey,
}: {
  chart: ShaoziChartProps;
  dateStr?: string;
  timeStr?: string;
  gender?: "male" | "female";
  ke?: string;
  useKey?: boolean;
}) {
  const chartKey = useMemo(() => {
    const p = obj(chart.params);
    return JSON.stringify([
      p.date ?? "", p.time ?? "", p.zone ?? "",
      p.lon ?? p.longitude ?? "", p.lat ?? p.latitude ?? "",
      p.gender ?? "", p.pillars ?? p.fourPillars ?? null,
      p.fatherAge ?? "", p.motherAge ?? "",
      p.lunarMonth ?? "", p.lunarDay ?? "",
      p.isLeapMonth ?? "", p.yuan ?? "",
      dateStr || "", timeStr || "", gender || "",
    ]);
  }, [chart.params, dateStr, timeStr, gender]);

  const prefill = useMemo(
    () => buildShaoziPrefill(chart.params, gender, dateStr, timeStr),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chartKey],
  );
  const [inputs, setInputsState] = useState<ShaoziInputs>(prefill.inputs);
  const requestEpoch = useRef(0);
  const [rawNative, setNative] = useState<NatalOut | null>(null);
  const [rawFoundations, setFoundations] = useState<FoundationsResult | null>(null);
  const [nativeKey, setNativeKey] = useState("");
  const currentKey = JSON.stringify([chartKey, inputs]);
  const currentKeyRef = useRef(currentKey);
  currentKeyRef.current = currentKey;
  const native = nativeKey === currentKey ? rawNative : null;
  const foundations = nativeKey === currentKey ? rawFoundations : null;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const setInputs = (next: ShaoziInputs) => {
    requestEpoch.current += 1;
    invalidateTechniqueSnapshot("shaozi");
    setBusy(false);
    setInputsState(next);
  };
  useEffect(() => () => { requestEpoch.current += 1; }, []);

  useEffect(() => {
    const model = shaoziModelFromNative(
      native as unknown as Record<string, unknown> | null,
      inputs as unknown as Record<string, unknown>,
    );
    registerShuSuanSchoolModel("shaozi", model);
    return () => registerShuSuanSchoolModel("shaozi", null);
  }, [native, inputs]);

  useEffect(() => { setInputs(prefill.inputs); }, [chartKey]);
  useEffect(() => {
    setNative(null);
    setFoundations(null);
    setError("");
  }, [inputs]);

  useEffect(() => {
    const p = obj(chart.params), r = obj(chart.result);
    const sameDate = !dateStr || String(p.date ?? r.dateStr ?? "").replaceAll("/", "-") === dateStr.replaceAll("/", "-");
    const sameTime = !timeStr || String(p.time ?? r.timeStr ?? "").slice(0, 5) === timeStr.slice(0, 5);
    const sameGender = !gender || !p.gender || String(p.gender).toLowerCase() === gender;
    const sameOptions = (ke === undefined || r.ke === ke) && (useKey === undefined || r.useKey === useKey);
    const contractText = sameDate && sameTime && sameGender && sameOptions && typeof r.snapshot === "string" ? r.snapshot : "";
    const natalText = native ? buildShaoziSnapshotText(native, foundations) : "";
    const content = [contractText && `【当前盘】\n${contractText}`, natalText && `【独立本命计算】\n${natalText}`].filter(Boolean).join("\n\n");
    if (content) saveShusuanSnapshot("shaozi", () => content);
    else invalidateTechniqueSnapshot("shaozi");
  }, [native, foundations, chart.params, chart.result, dateStr, timeStr, gender, ke, useKey]);

  const missing: string[] = [];
  const invalid: string[] = [];
  PILLAR_NAMES.forEach((name, i) => {
    if (!inputs.pillars[i]) missing.push(name);
    else if (!isGz(inputs.pillars[i])) invalid.push(name);
  });
  if (!inputs.gender) missing.push("性别");
  if (!inputs.fatherAge) missing.push("父龄");
  else if (Number(inputs.fatherAge) < 1 || Number(inputs.fatherAge) > 130) invalid.push("父龄");
  if (!inputs.motherAge) missing.push("母龄");
  else if (Number(inputs.motherAge) < 1 || Number(inputs.motherAge) > 130) invalid.push("母龄");
  if (!inputs.lunarMonth) missing.push("农历月");
  else if (Number(inputs.lunarMonth) < 1 || Number(inputs.lunarMonth) > 12) invalid.push("农历月");
  if (!inputs.lunarDay) missing.push("农历日");
  else if (Number(inputs.lunarDay) < 1 || Number(inputs.lunarDay) > 30) invalid.push("农历日");
  const ready = missing.length === 0 && invalid.length === 0;
  const calendarInputsReady = PILLAR_KEYS.every((_, i) => isGz(inputs.pillars[i]))
    && Boolean(inputs.lunarMonth) && Boolean(inputs.lunarDay) && Boolean(inputs.isLeapMonth);

  const setPillar = (i: number, value: string) => {
    const next = inputs.pillars.slice() as [string, string, string, string];
    next[i] = value.trim();
    setInputs({ ...inputs, pillars: next });
  };

  const run = async () => {
    const id = ++requestEpoch.current, sourceKey = currentKey;
    setNative(null);
    setFoundations(null);
    setNativeKey("");
    setError("");
    invalidateTechniqueSnapshot("shaozi");
    if (!ready) {
      setError(`暂无数据：请先补齐或修正 ${[...missing, ...invalid].join("、")}。`);
      return;
    }
    const params = {
      pillars: [...inputs.pillars],
      gender: inputs.gender,
      fatherAge: Number(inputs.fatherAge),
      motherAge: Number(inputs.motherAge),
      lunarMonth: Number(inputs.lunarMonth),
      lunarDay: Number(inputs.lunarDay),
      ...(inputs.isLeapMonth ? { isLeapMonth: inputs.isLeapMonth === "yes" } : {}),
      ...(inputs.yuan ? { yuan: inputs.yuan } : {}),
    };
    setBusy(true);
    try {
      const [natalRaw, foundationsRaw] = await Promise.all([
        invokeChartRpc<unknown>("shusuan/shaozi-natal", { params }),
        invokeChartRpc<unknown>("shusuan/shaozi-foundations", { params }),
      ]);
      const nextNative = checkedNatal(natalRaw);
      const nextFoundations = checkedFoundations(foundationsRaw);
      if (id !== requestEpoch.current || sourceKey !== currentKeyRef.current) return;
      setNative(nextNative);
      setFoundations(nextFoundations);
      setNativeKey(sourceKey);
    } catch (e) {
      if (id === requestEpoch.current && sourceKey === currentKeyRef.current) setError(msg(e));
    } finally {
      if (id === requestEpoch.current && sourceKey === currentKeyRef.current) setBusy(false);
    }
  };

  return (
    <main
      className="xuanyu-kinastro-board"
      aria-label="邵子神数原生计算面板"
      style={{ padding: 16, display: "grid", gap: 14, alignContent: "start" }}
    >
      <section style={paneStyle}>
        <h2 style={{ marginTop: 0 }}>神数正传 · 邵子神数本命</h2>
        <p style={{ fontSize: 12.5, lineHeight: 1.6 }}>
          按五步基础（先天/天命/地命/人命/后天）→ 六爻装卦 → 本命四类
          （性情、祖业、财运、职业）推算并附条文；暂无信息将留空显示。
        </p>
        {dateStr && <p style={noteStyle}>档案出生时刻：{dateStr} {timeStr || ""}（仅作记录；邵子神数按下方入参实算）。</p>}
        <div style={gridStyle}>
          {PILLAR_NAMES.map((label, i) => (
            <label key={label} style={controlStyle}>
              {label}
              <ShadcnInput
                unstyled
                aria-label={`邵子${label}`}
                maxLength={2}
                value={inputs.pillars[i]}
                placeholder="如 甲子"
                onChange={(e) => setPillar(i, e.target.value)}
              />
            </label>
          ))}
          <label style={controlStyle}>
            性别
            <ShadcnNativeSelect
              unstyled
              aria-label="邵子性别"
              value={inputs.gender}
              onChange={(e) => setInputs({ ...inputs, gender: e.target.value as ShaoziInputs["gender"] })}
            >
              <option value="">请选择</option>
              <option value="男">男</option>
              <option value="女">女</option>
            </ShadcnNativeSelect>
          </label>
          <label style={controlStyle}>
            父龄（1~130）
            <ShadcnInput
              unstyled
              aria-label="邵子父龄"
              type="number"
              min={1}
              max={130}
              value={inputs.fatherAge}
              placeholder="请输入"
              onChange={(e) => setInputs({ ...inputs, fatherAge: e.target.value })}
            />
          </label>
          <label style={controlStyle}>
            母龄（1~130）
            <ShadcnInput
              unstyled
              aria-label="邵子母龄"
              type="number"
              min={1}
              max={130}
              value={inputs.motherAge}
              placeholder="请输入"
              onChange={(e) => setInputs({ ...inputs, motherAge: e.target.value })}
            />
          </label>
          <label style={controlStyle}>
            农历月（1~12）
            <ShadcnInput
              unstyled
              aria-label="邵子农历月"
              type="number"
              min={1}
              max={12}
              value={inputs.lunarMonth}
              placeholder="请输入"
              onChange={(e) => setInputs({ ...inputs, lunarMonth: e.target.value })}
            />
          </label>
          <label style={controlStyle}>
            农历日（1~30）
            <ShadcnInput
              unstyled
              aria-label="邵子农历日"
              type="number"
              min={1}
              max={30}
              value={inputs.lunarDay}
              placeholder="请输入"
              onChange={(e) => setInputs({ ...inputs, lunarDay: e.target.value })}
            />
          </label>
          <label style={controlStyle}>
            闰月
            <ShadcnNativeSelect
              unstyled
              aria-label="邵子闰月"
              value={inputs.isLeapMonth}
              onChange={(e) => setInputs({ ...inputs, isLeapMonth: e.target.value as ShaoziInputs["isLeapMonth"] })}
            >
              <option value="">请选择</option>
              <option value="no">非闰月</option>
              <option value="yes">闰月</option>
            </ShadcnNativeSelect>
          </label>
          <label style={controlStyle}>
            元运
            <ShadcnNativeSelect
              unstyled
              aria-label="邵子元运"
              value={inputs.yuan}
              onChange={(e) => setInputs({ ...inputs, yuan: e.target.value as ShaoziInputs["yuan"] })}
            >
              <option value="">未提供（默认中元）</option>
              <option value="shang">上元</option>
              <option value="zhong">中元</option>
              <option value="xia">下元</option>
            </ShadcnNativeSelect>
          </label>
        </div>
        {!ready && (
          <p role="status" aria-label="邵子入参状态" style={noteStyle}>
            {missing.length > 0 && `待补全：${missing.join("、")}。`}
            {invalid.length > 0 && `不合法：${invalid.join("、")}（四柱为干支二字，父龄/母龄 1~130，农历月 1~12，农历日 1~30）。`}
            {calendarInputsReady
              ? "四柱与农历（年柱、月柱、日柱、时柱、农历月、农历日、闰月）已就绪：显式入参优先，空缺由本地八字历法预填；父龄、母龄无历法来源，需补录。"
              : `四柱/农历未就绪：${prefill.error || "仍需补录"}；父龄、母龄仍需手填。`}
            以上为必填计算参数，请先补全。
          </p>
        )}
        {(prefill.pillarsDerived || prefill.lunarDerived) && (
          <p style={noteStyle}>
            预填来源：本地八字历法
            {prefill.zoneDefaulted ? "；时区未提供，按默认 +08:00 换算" : ""}）。手动修改后本次不再被预填覆盖；换盘时随新盘重新预填。
          </p>
        )}
        {!inputs.isLeapMonth && <p style={noteStyle}>闰月未选择：默认按非闰月处理。</p>}
        {!inputs.yuan && <p style={noteStyle}>元运无历法推导来源（需手动选择），保持未选时默认按中元处理。</p>}
        <ShadcnButton
          unstyled
          type="button"
          disabled={busy || !ready}
          onClick={() => { void run(); }}
          style={{ marginTop: 10, justifySelf: "start" }}
        >
          {busy ? "计算中…" : "计算邵子神数"}
        </ShadcnButton>
      </section>
      {error && <p role="alert" style={{ color: "var(--xy-danger)" }}>{error}</p>}
      <ShaoziContractPan result={chart.result} />
      <ShaoziNativeResultSections
        inputs={inputs}
        foundations={foundations}
        reading={native?.reading}
        verses={native?.verses}
      />
      <p style={{ fontSize: 12, color: "var(--xy-text-secondary,rgba(100,100,110,.95))" }}>
        本面板呈现当前已排定的五步基础、装卦、本命四类与条文；
        寿元、岁运等其余分支暂未开放。
      </p>
    </main>
  );
}

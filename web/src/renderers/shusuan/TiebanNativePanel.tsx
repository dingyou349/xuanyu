import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ShuSuanInspector } from "./ShuSuanInspector";
import { TIEBAN_WITNESS_YEAR_ERROR, TIEBAN_WITNESS_YEAR_FIELDS, TIEBAN_WITNESS_YEAR_MAX } from "./TiebanOptions";
import React, { useEffect, useRef, useState } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";

type WitnessKey = typeof TIEBAN_WITNESS_YEAR_FIELDS[number][0];
type Witness = Record<WitnessKey, string>;
type Row = { label: string; value: string };
type Section = { title: string; rows: Row[] };
type Result = { sections: Section[]; snapshot?: string };
type State = { key: string; status: "loading" | "ready" | "error"; result?: Result; error?: string };
const EMPTY: Witness = { fatherBirthYear: "", fatherDeathYear: "", motherBirthYear: "", motherDeathYear: "" };
const TITLES = {
  core: ["命身刻分", "神数号码", "算盘定部", "计算摘要", "六亲佐证"],
  palaces: ["三宫", "十二宫", "十二宫条文", "紫微安星"],
} as const;

export function TiebanNativePanel({ chart, date, time, zone, gender, method, keSystem, overrides }: {
  chart: { id?: string; name?: string; kind: string; params?: any }; date: string; time: string; zone: string; gender: "male" | "female";
  method: string; keSystem: string; overrides: Record<string, string>;
}) {
  // A host render may recreate the same chart object. Reset private witness
  // drafts only when the underlying person's identity or birth data changes.
  const chartKey = JSON.stringify([chart.id ?? null, chart.kind, chart.name ?? null,
    chart.params?.date ?? null, chart.params?.time ?? null, chart.params?.zone ?? null, chart.params?.gender ?? null]);
  const [witness, setWitness] = useState<Witness>(EMPTY);
  const [tab, setTab] = useState<keyof typeof TITLES>("core");
  const [state, setState] = useState<State | null>(null);
  const sequence = useRef(0);
  useEffect(() => {
    sequence.current += 1;
    setWitness(EMPTY);
    setState(null);
    setTab("core");
  }, [chartKey]);
  useEffect(() => () => { sequence.current += 1; }, []);

  const fullTime = /^\d{2}:\d{2}$/.test(time) ? `${time}:00` : time;
  const inputKey = JSON.stringify({ chartKey, date, time: fullTime, zone, gender, method, keSystem, overrides, witness });
  const latestKey = useRef(inputKey);
  latestKey.current = inputKey;
  useEffect(() => { sequence.current += 1; }, [inputKey]);
  const current = state?.key === inputKey ? state : null;
  const snapshot = current?.status === "ready" && typeof current.result?.snapshot === "string"
    ? current.result.snapshot.trim() : "";
  useEffect(() => {
    if (!snapshot) return;
    return registerAiSnapshot("tieban.main", () => ({ id: "tieban.main", title: "铁板扣入法主盘", text: snapshot }));
  }, [snapshot]);

  const calculate = async () => {
    const thisSequence = ++sequence.current;
    if (!date || !fullTime || !zone || !gender) {
      setState({ key: inputKey, status: "error", error: "需要有效的出生日期、时间、时区和性别。" });
      return;
    }
    if (method !== "扣入法") {
      setState({ key: inputKey, status: "error", error: "主盘目前只提供扣入法，请先选择扣入法。" });
      return;
    }
    const values: Partial<Record<WitnessKey, number>> = {};
    for (const [key] of TIEBAN_WITNESS_YEAR_FIELDS) {
      const text = witness[key].trim();
      if (!text) continue;
      const year = Number(text);
      if (!/^\d+$/.test(text) || !Number.isInteger(year) || year < 1 || year > TIEBAN_WITNESS_YEAR_MAX) {
        setState({ key: inputKey, status: "error", error: TIEBAN_WITNESS_YEAR_ERROR });
        return;
      }
      values[key] = year;
    }
    setState({ key: inputKey, status: "loading" });
    try {
      const response: any = await invokeUniversalBackendRpc("mingother/tieban/main", {
        date, time: fullTime, zone, gender, ...overrides, ...values,
      });
      if (sequence.current !== thisSequence || latestKey.current !== inputKey) return;
      if (response?.ResultCode !== 0 || !Array.isArray(response?.Result?.sections)) throw new Error("主盘返回的数据不完整");
      setState({ key: inputKey, status: "ready", result: response.Result });
    } catch (reason) {
      if (sequence.current !== thisSequence || latestKey.current !== inputKey) return;
      setState({ key: inputKey, status: "error", error: reason instanceof Error ? reason.message : String(reason) });
    }
  };

  const titles: readonly string[] = TITLES[tab];
  const sections = current?.status === "ready" ? current.result!.sections.filter((section) =>
    (titles.includes(section?.title) || (tab === "palaces" && /[宫宮]$/.test(section?.title))) && Array.isArray(section.rows)) : [];
  return <ShuSuanInspector className="shusuan-inspector-container" aria-label="铁板主盘" style={{ minWidth: 0 }}>
    <div className="shusuan-inspector-header"><div className="shusuan-inspector-title">铁板主盘</div>
      <div className="shusuan-inspector-sub">扣入法 · 父母生年可用于考刻；卒年作为佐证回显。</div></div>
    <div style={{ padding: "8px 10px", display: "grid", gap: 6 }}>
      {TIEBAN_WITNESS_YEAR_FIELDS.map(([key, label]) => <label key={key} style={{ display: "grid", gridTemplateColumns: "6em minmax(0,1fr)", alignItems: "center", gap: 8, fontSize: 12 }}>
        <span>{label}</span><ShadcnInput unstyled type="number" min={1} max={TIEBAN_WITNESS_YEAR_MAX} step={1} value={witness[key]}
          onChange={(event) => { sequence.current += 1; setWitness((prev) => ({ ...prev, [key]: event.target.value })); }} />
      </label>)}
      <ShadcnButton unstyled type="button" onClick={calculate} disabled={current?.status === "loading"}>计算铁板主盘</ShadcnButton>
      <div style={{ fontSize: 12, color: "var(--horosa-muted)" }}>
        主盘使用清八刻；流派及其他刻制作用于框架层。
      </div>
      {current?.status === "loading" && <p role="status">正在计算铁板主盘…</p>}
      {current?.status === "error" && <p role="alert">{current.error}</p>}
      {!current && <p role="status">填写资料后计算；未填写的亲属年份按未知处理。</p>}
    </div>
    <Tabs unstyled value={tab} onValueChange={(value) => setTab(value as keyof typeof TITLES)}>
    <TabsList unstyled fill activateOnFocus className="shusuan-subtab-strip" aria-label="铁板主盘结果">
      {([ ["core", "核心"], ["palaces", "宫位"] ] as const).map(([key, label]) =>
        <TabsTrigger unstyled key={key} value={key} className={`shusuan-subtab-btn ${tab === key ? "is-active" : ""}`}>{label}</TabsTrigger>)}
    </TabsList>
    {(["core", "palaces"] as const).map((key) => <TabsContent unstyled keepMounted key={key} value={key}>
    {tab === key &&
    <div style={{ overflowY: "auto", padding: "8px 10px" }}>
      {current?.status === "ready" && !sections.length && <p>主盘未返回此页数据。</p>}
      {sections.map((section) => <section key={section.title} className="horosa-huangji-info-card">
        <h3 className="horosa-huangji-info-heading">{section.title}</h3>
        {section.rows.map((row, index) => <div key={`${row.label}-${index}`} className="horosa-huangji-info-row" style={{ alignItems: "start", overflowWrap: "anywhere" }}>
          <span>{row.label}</span><strong style={{ textAlign: "right" }}>{row.value}</strong>
        </div>)}
      </section>)}
    </div>}
    </TabsContent>)}
    </Tabs>
  </ShuSuanInspector>;
}

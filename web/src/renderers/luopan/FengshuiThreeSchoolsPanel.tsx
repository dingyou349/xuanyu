import { Button } from "@/components/ui/button";
import { useContext, useEffect, useRef, useState } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { isTauri, invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import { localServiceRequest } from "../../api";
import { FieldSelect } from "../../components/shared/FieldSelect";
import { TextInput } from "../../components/shared/FormInputs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";
import { useCompactViewport } from "../../hooks/useCompactViewport";

type School = "bazhai" | "daxuankong" | "shuifa";

interface BazhaiForm {
  zuoGua: string;
  mode: string;
  mingYear: number;
  male: boolean;
  doorGua: string;
  mainGua: string;
  stoveGua: string;
  zhaiType: string;
  faMai: string;
  yun: number;
  lunMing: boolean;
}

interface DaxuankongForm {
  zuoShan: string;
  yun: number;
  wuYunHalf: string;
  zhaiType: string;
  envs: Record<number, string>;
  year: number;
}

interface ShuifaForm {
  ju: string;
  shuiKou: string;
  waterFlow: string;
}

interface ThreeSchoolPalace {
  gong?: number;
  gua?: string;
  name?: string;
  desc?: string;
  star?: string | number;
  verdict?: string;
}

interface ShuifaRow {
  no?: string | number;
  name?: string;
  shuangshan?: string;
  text?: string;
}

interface ThreeSchoolResult {
  available?: boolean;
  palaces?: ThreeSchoolPalace[];
  zhaiGroup?: string;
  mingGroup?: string;
  match?: { text?: string };
  sanYao?: { verdict?: { text?: string } };
  sanyuan?: { verdict?: { text?: string } };
  doorMainStove?: { door?: string; main?: string; stove?: string };
  yuanLabel?: string;
  zuoShan?: string;
  center?: string | number;
  ju?: { text?: string };
  goodN?: number;
  badN?: number;
  table?: { head?: string; rows?: ShuifaRow[]; xiangFaNote?: string; deriveNote?: string };
  hit?: { name?: string; text?: string };
}

interface Resp {
  ResultCode: number;
  Result: ThreeSchoolResult | null;
  completeFengshuiModuleAvailable: false;
}

interface Form {
  school: School;
  bazhai: BazhaiForm;
  daxuankong: DaxuankongForm;
  shuifa: ShuifaForm;
  selection: number;
  results: Partial<Record<School, ThreeSchoolResult | null>>;
}

const KEY = "xuanyu.fengshui.three-schools.case.v1";
const GUAS = Array.from("坎坤震巽乾兑艮离");
const SHAN = Array.from("壬子癸丑艮寅甲卯乙辰巽巳丙午丁未坤申庚酉辛戌乾亥");
const PALS = [4, 9, 2, 3, 0, 7, 8, 1, 6];
const INITIAL: Form = {
  school: "bazhai",
  selection: 1,
  results: {},
  bazhai: {
    zuoGua: "坎", mode: "zhai", mingYear: 1990, male: true, doorGua: "离", mainGua: "震", stoveGua: "坤",
    zhaiType: "jing", faMai: "zuoshan", yun: 9, lunMing: true,
  },
  daxuankong: { zuoShan: "子", yun: 9, wuYunHalf: "first", zhaiType: "yang", envs: {}, year: 2026 },
  shuifa: { ju: "火局", shuiKou: "戌", waterFlow: "leftToRight" },
};

const restore = (): Form => {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || "{}") as Partial<Form>;
    return {
      ...INITIAL,
      ...p,
      bazhai: { ...INITIAL.bazhai, ...(p.bazhai || {}) },
      daxuankong: { ...INITIAL.daxuankong, ...(p.daxuankong || {}) },
      shuifa: { ...INITIAL.shuifa, ...(p.shuifa || {}) },
      results: p.results || {},
    };
  } catch {
    return INITIAL;
  }
};

async function backend(tech: School, method: string, args: unknown[]): Promise<ThreeSchoolResult | null> {
  // 原生端走 Tauri RPC；网页端走本地 Rust 服务的同源端点（同一 compute）。
  const r = isTauri()
    ? await invokeUniversalBackendRpc<Resp>("fengshui/three-original-native", { tech, method, args })
    : await localServiceRequest<Resp>("/fengshui/three-original-native", "POST", { tech, method, args });
  if (r?.ResultCode !== 0 || r.completeFengshuiModuleAvailable !== false) {
    throw Error("计算返回的数据不完整，请重试。");
  }
  return r.Result;
}

export interface FengshuiThreeSchoolsPanelProps {
  /** Keep the form mounted without publishing a hidden workspace's snapshot. */
  active?: boolean;
  /** 外部快捷入口请求切到某个完整技法；消费后回调清空。 */
  requestedSchool?: School | null;
  onRequestedSchoolDone?: () => void;
}

export function FengshuiThreeSchoolsPanel({
  active = true,
  requestedSchool = null,
  onRequestedSchoolDone,
}: FengshuiThreeSchoolsPanelProps = {}) {
  const [form, setForm] = useState<Form>(restore);
  const [status, setStatus] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const phone = useCompactViewport("(max-width: 767px)");
  const techniqueVisible = useContext(TechniqueVisibility);
  const { school, bazhai: b, daxuankong: d, shuifa: s } = form;
  const requestEpoch = useRef<Record<School, number>>({ bazhai: 0, daxuankong: 0, shuifa: 0 });
  const mounted = useRef(false);
  const currentSchool = useRef(school);
  currentSchool.current = school;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      for (const key of ["bazhai", "daxuankong", "shuifa"] as School[]) requestEpoch.current[key]++;
    };
  }, []);

  useEffect(() => {
    if (!requestedSchool) return;
    if (requestedSchool === "bazhai" || requestedSchool === "daxuankong" || requestedSchool === "shuifa") {
      setForm((f) => ({ ...f, school: requestedSchool }));
      setStatus("");
    }
    onRequestedSchoolDone?.();
  }, [requestedSchool, onRequestedSchoolDone]);

  const patchBazhai = <K extends keyof BazhaiForm>(key: K, val: BazhaiForm[K]) => {
    requestEpoch.current.bazhai++;
    setForm((f) => ({ ...f, bazhai: { ...f.bazhai, [key]: val }, results: { ...f.results, bazhai: null } }));
    setStatus("参数已改变，旧盘已撤销，请重新计算。");
  };
  const patchDaxuankong = <K extends keyof DaxuankongForm>(key: K, val: DaxuankongForm[K]) => {
    requestEpoch.current.daxuankong++;
    setForm((f) => ({ ...f, daxuankong: { ...f.daxuankong, [key]: val }, results: { ...f.results, daxuankong: null } }));
    setStatus("参数已改变，旧盘已撤销，请重新计算。");
  };
  const patchShuifa = <K extends keyof ShuifaForm>(key: K, val: ShuifaForm[K]) => {
    requestEpoch.current.shuifa++;
    setForm((f) => ({ ...f, shuifa: { ...f.shuifa, [key]: val }, results: { ...f.results, shuifa: null } }));
    setStatus("参数已改变，旧盘已撤销，请重新计算。");
  };

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(form));
    } catch {
      /* private mode */
    }
  }, [form]);

  // AI 快照：按流派序列化已由 Rust 原版真算出的盘面参数与结果；任何流派无结果时不注册。
  useEffect(() => {
    const schools: School[] = ["bazhai", "daxuankong", "shuifa"];
    if (!active || !schools.some((k) => k === school && form.results[k])) return;
    const txt = (v: unknown) => (v === null || v === undefined || v === "" ? "暂无数据" : `${v}`);
    const FA_MAI: Record<string, string> = { zuoshan: "坐山伏位", menshang: "门上伏位", sanyuan: "三元阳宅" };
    const ZHAI_TYPE: Record<string, string> = { jing: "静宅", dong: "动宅", bian: "变宅", hua: "化宅" };
    const FLOW: Record<string, string> = { leftToRight: "左来右去", rightToLeft: "右来左去", "": "不限定" };
    const lines: string[] = [
      "来源：风水排盘（八宅 / 大玄空 / 三合十三水法）",
      "说明：三派各自独立起盘；本快照列示当前流派的排盘结果。",
    ];
    const bz = school === "bazhai" ? form.results.bazhai : null;
    if (bz) {
      const f = form.bazhai;
      lines.push(`◆ 八宅派：坐卦 ${txt(f.zuoGua)}；法脉 ${txt(FA_MAI[f.faMai] || f.faMai)}；盘别 ${f.mode === "ming" ? "命盘" : "宅盘"}；静动变化 ${txt(ZHAI_TYPE[f.zhaiType] || f.zhaiType)}；门卦 ${txt(f.doorGua)}；主卧卦 ${txt(f.mainGua)}；灶卦 ${txt(f.stoveGua)}；出生 ${txt(f.mingYear)}年 ${f.male ? "男" : "女"}；论命 ${f.lunMing ? "论" : "不论"}；运 ${txt(f.yun)}`);
      lines.push(`  结果：宅组 ${txt(bz.zhaiGroup)}；命组 ${txt(bz.mingGroup)}；配对 ${txt(bz.match?.text)}；三要 ${txt(bz.sanYao?.verdict?.text)}；三元 ${txt(bz.sanyuan?.verdict?.text)}；门/主/灶 ${txt(bz.doorMainStove?.door)} ${txt(bz.doorMainStove?.main)} ${txt(bz.doorMainStove?.stove)}`);
      lines.push(...(Array.isArray(bz.palaces) ? bz.palaces.map((p) => `  · ${txt(p.gong)}宫·${txt(p.gua)}：${txt(p.name)}${p.desc ? `（${p.desc}）` : ""}`) : []));
    }
    const dx = school === "daxuankong" ? form.results.daxuankong : null;
    if (dx) {
      const f = form.daxuankong;
      lines.push(`◆ 大玄空挨星：坐山 ${txt(f.zuoShan)}；运 ${txt(f.yun)}；五运前后 ${txt(f.wuYunHalf)}；宅型 ${f.zhaiType === "yin" ? "阴宅" : "阳宅"}；参照年 ${txt(f.year)}；八宫形势 ${JSON.stringify(f.envs || {})}`);
      lines.push(`  结果：${txt(dx.yuanLabel)}；坐山 ${txt(dx.zuoShan)}；入中 ${txt(dx.center)}；局 ${txt(dx.ju?.text)}；合 ${txt(dx.goodN)}；反 ${txt(dx.badN)}`);
      lines.push(...(Array.isArray(dx.palaces) ? dx.palaces.map((p) => `  · ${txt(p.gong)}宫·${txt(p.gua)}：星 ${txt(p.star)}${p.verdict ? `；判读 ${p.verdict}` : ""}`) : []));
    }
    const sf = school === "shuifa" ? form.results.shuifa : null;
    if (sf) {
      const f = form.shuifa;
      lines.push(`◆ 三合十三水法：三合局 ${txt(f.ju)}；去水口 ${txt(f.shuiKou)}；流向 ${txt(FLOW[f.waterFlow] ?? f.waterFlow)}`);
      lines.push(`  结果：${txt(sf.table?.head)}；命中 ${txt(sf.hit?.name)}——${txt(sf.hit?.text)}`);
      lines.push(...(Array.isArray(sf.table?.rows) ? sf.table.rows.map((r) => `  · ${txt(r.no)}·${txt(r.name)}（${txt(r.shuangshan)}）：${txt(r.text)}`) : []));
      lines.push(`  断语注：${txt(sf.table?.xiangFaNote)} ${txt(sf.table?.deriveNote)}`);
    }
    return registerAiSnapshot("fengshui.three-schools", () => ({
      id: "fengshui.three-schools",
      title: "风水三派（八宅 / 大玄空 / 三合十三水法）",
      text: lines.join(String.fromCharCode(10)),
    }));
  }, [active, form, school]);

  const run = async () => {
    const requestSchool = school;
    const epoch = ++requestEpoch.current[requestSchool];
    const isCurrent = () => mounted.current && requestEpoch.current[requestSchool] === epoch;
    setStatus("");
    try {
      let result: ThreeSchoolResult | null;
      if (school === "bazhai") {
        if (!Number.isInteger(b.mingYear) || b.mingYear < 1 || b.mingYear > 9999) throw Error("出生年无效");
        const { mingYear, male, ...rest } = b;
        result = await backend(school, "bazhai", [{ ...rest, ming: { year: mingYear, isMale: male } }]);
      } else if (school === "daxuankong") {
        result = await backend(school, "daxuankong", [d]);
      } else {
        const table = await backend(school, "shuifa13ForJu", [s.ju]);
        const hit = await backend(school, "shuifa13Hit", [table, s.shuiKou, s.waterFlow]);
        result = {
          table: table as ThreeSchoolResult["table"],
          hit: hit as ThreeSchoolResult["hit"],
        };
      }
      if (!result || result.available === false) throw Error("输入不满足本技法排盘条件");
      if (!isCurrent()) return;
      setForm((f) => ({ ...f, results: { ...f.results, [requestSchool]: result } }));
      if (currentSchool.current === requestSchool) {
        setStatus("计算完成，当前流派的参数和结果已保存。");
        if (phone) setSettingsOpen(false);
      }
    } catch (e) {
      if (isCurrent() && currentSchool.current === requestSchool) {
        setStatus(e instanceof Error ? e.message : String(e));
      }
    }
  };

  const choice = (label: string, val: string, options: readonly (readonly [string, string])[], change: (v: string) => void) => (
    <div key={label} style={{ width: 172, maxWidth: "100%" }}>
      <span>{label}</span>
      <FieldSelect
        ariaLabel={"三技法" + label}
        value={val}
        options={options.map(([value, text]) => ({ value, label: text }))}
        onChange={change}
      />
    </div>
  );
  const input = (label: string, val: string | number, change: (v: string) => void, type: "number" | "text" = "text") => (
    <label key={label}>
      {label}
      <TextInput
        aria-label={"三技法" + label}
        value={val}
        type={type}
        onChange={(e) => change(e.target.value)}
        style={{ width: 140, maxWidth: "100%" }}
      />
    </label>
  );
  const guas = GUAS.map((g) => [g, g] as const);
  const result = form.results[school];
  const selection = result?.palaces?.find((v) => v.gong === form.selection);

  const settings = (
    <div data-workbench-settings="" className="fengshui-three-settings">
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end", marginBlock: 12 }}>
        {school === "bazhai" && (
          <>
            {choice("八宅坐卦", b.zuoGua, guas, (v) => patchBazhai("zuoGua", v))}
            {choice("八宅法脉", b.faMai, [["zuoshan", "坐山伏位"], ["menshang", "门上伏位"], ["sanyuan", "三元阳宅"]], (v) => patchBazhai("faMai", v))}
            {choice("宅盘命盘", b.mode, [["zhai", "宅盘"], ["ming", "命盘"]], (v) => patchBazhai("mode", v))}
            {choice("门卦", b.doorGua, guas, (v) => patchBazhai("doorGua", v))}
            {choice("主卧卦", b.mainGua, guas, (v) => patchBazhai("mainGua", v))}
            {choice("灶卦", b.stoveGua, guas, (v) => patchBazhai("stoveGua", v))}
            {choice("静动变化宅", b.zhaiType, [["jing", "静宅"], ["dong", "动宅"], ["bian", "变宅"], ["hua", "化宅"]], (v) => patchBazhai("zhaiType", v))}
            {input("出生年", b.mingYear, (v) => patchBazhai("mingYear", Number(v)), "number")}
            {choice("性别", b.male ? "male" : "female", [["male", "男"], ["female", "女"]], (v) => patchBazhai("male", v === "male"))}
            {choice("论命", b.lunMing ? "yes" : "no", [["yes", "论"], ["no", "不论"]], (v) => patchBazhai("lunMing", v === "yes"))}
            {choice("八宅运数", String(b.yun), Array.from({ length: 9 }, (_, i) => [String(i + 1), String(i + 1) + "运"] as const), (v) => patchBazhai("yun", Number(v)))}
          </>
        )}
        {school === "daxuankong" && (
          <>
            {choice("大玄空坐山", d.zuoShan, SHAN.map((x) => [x, x] as const), (v) => patchDaxuankong("zuoShan", v))}
            {choice("大玄空运数", String(d.yun), Array.from({ length: 9 }, (_, i) => [String(i + 1), String(i + 1) + "运"] as const), (v) => patchDaxuankong("yun", Number(v)))}
            {choice("五运前后", d.wuYunHalf, [["first", "前十年上元"], ["second", "后十年下元"]], (v) => patchDaxuankong("wuYunHalf", v))}
            {choice("阳宅阴宅", d.zhaiType, [["yang", "阳宅"], ["yin", "阴宅"]], (v) => patchDaxuankong("zhaiType", v))}
            {input("参照年份", d.year, (v) => patchDaxuankong("year", Number(v)), "number")}
            {[1, 2, 3, 4, 6, 7, 8, 9].map((g) => choice(g + "宫形势", d.envs[g] || "", [["", "未录"], ["man", "满实"], ["kong", "空虚"], ["lai", "来水"], ["qu", "去水"]], (v) => patchDaxuankong("envs", { ...d.envs, [g]: v })))}
          </>
        )}
        {school === "shuifa" && (
          <>
            {choice("三合局", s.ju, [["火局", "火局"], ["金局", "金局"], ["水局", "水局"], ["木局", "木局"]], (v) => patchShuifa("ju", v))}
            {input("去水口", s.shuiKou, (v) => patchShuifa("shuiKou", v))}
            {choice("水流向", s.waterFlow, [["leftToRight", "左来右去"], ["rightToLeft", "右来左去"], ["", "不限定"]], (v) => patchShuifa("waterFlow", v))}
          </>
        )}
        <Button variant="default" onClick={() => void run()} type="button">开始计算</Button>
      </div>
      {status && <p role="status">{status}</p>}
    </div>
  );

  const stage = result ? (
    <div aria-label={"三技法" + school + "实际结果"} className="fengshui-three-stage">
      {school !== "shuifa" ? (
        <div aria-label="三个技法九宫结果" className="fengshui-three-grid">
          {PALS.map((g) => g === 0 ? (
            <div key="中" className="fengshui-three-center">中宫五</div>
          ) : (
            <Button
              variant="ghost"
              key={g}
              aria-label={"三技法" + g + "宫"}
              aria-pressed={form.selection === g}
              onClick={() => setForm((f) => ({ ...f, selection: g }))}
              className="fengshui-three-palace"
              type="button"
            >
              <strong>{g}宫·{result.palaces?.find((v) => v.gong === g)?.gua || "—"}</strong>
              <span>{school === "bazhai" ? result.palaces?.find((v) => v.gong === g)?.name : result.palaces?.find((v) => v.gong === g)?.star}</span>
            </Button>
          ))}
        </div>
      ) : (
        <>
          <h4>三合十三水法 · {s.ju}</h4>
          <p>{result.table?.head}</p>
          <p>去水口 {s.shuiKou}：{result.hit?.name || "无匹配断语"}；{result.hit?.text || "请核对双山及流向"}</p>
        </>
      )}
    </div>
  ) : (
    <div className="fengshui-three-empty">
      <strong>尚未起盘</strong>
      <p>设置当前流派的参数后开始计算。</p>
      <Button variant="default" onClick={() => setSettingsOpen(true)} type="button">设置参数开始计算</Button>
    </div>
  );

  const details = result ? (
    <div className="fengshui-three-details">
      {school !== "shuifa" ? (
        <div aria-label="三流派选宫判读">
          <h4>{form.selection}宫 · {selection?.gua || "未选宫"}</h4>
          <p>{school === "bazhai" ? selection?.desc : selection?.verdict || "此宫形势未录"}</p>
          {school === "bazhai" ? (
            <>
              <p>{result.zhaiGroup} · {result.mingGroup} · {result.match?.text}</p>
              <p>{result.sanYao?.verdict?.text} {result.sanyuan?.verdict?.text}</p>
              <p>{result.doorMainStove?.door}；{result.doorMainStove?.main}；{result.doorMainStove?.stove}</p>
            </>
          ) : (
            <>
              <p>{result.yuanLabel}；坐山 {result.zuoShan}，入中 {result.center} 星</p>
              <p>{result.ju?.text}；合 {result.goodN}，反 {result.badN}</p>
            </>
          )}
        </div>
      ) : (
        <>
          <ol>{(result.table?.rows || []).map((r) => <li key={r.no}><strong>{r.no}·{r.name}（{r.shuangshan}）</strong>：{r.text}</li>)}</ol>
          <p>{result.table?.xiangFaNote} {result.table?.deriveNote}</p>
        </>
      )}
    </div>
  ) : null;

  return (
    <section className="fengshui-three-workspace" aria-label="风水三完整技法工作台">
      <h3>风水 · 八宅、大玄空、三合十三水法</h3>
      <p>各流派分别起盘，切换后保留参数和结果。</p>
      <Tabs
        unstyled
        value={school}
        onValueChange={(value) => {
          if (value === "bazhai" || value === "daxuankong" || value === "shuifa") {
            setForm((f) => ({ ...f, school: value }));
            setStatus("");
          }
        }}
      >
        <TabsList variant="segmented" shape="rounded" fill activateOnFocus className="fengshui-three-tabs" aria-label="三个风水完整技法">
          {([["bazhai", "八宅派"], ["daxuankong", "大玄空挨星"], ["shuifa", "三合十三水法"]] as const).map(([id, title]) => (
            <TabsTrigger key={id} value={id}>{title}</TabsTrigger>
          ))}
        </TabsList>
        <TabsContent unstyled value={school}>
          <TechniqueVisibility.Provider value={techniqueVisible && active}>
            <ResponsiveWorkbench
              title="三派"
              className="fengshui-three-workbench"
              settings={settings}
              stage={stage}
              details={details}
              showDetails={Boolean(result)}
              settingsOpen={settingsOpen}
              onSettingsOpenChange={setSettingsOpen}
              desktopContent={<>{settings}{result && <div className="fengshui-three-result" data-school={school}>{stage}{details}</div>}</>}
            />
          </TechniqueVisibility.Provider>
        </TabsContent>
      </Tabs>
    </section>
  );
}

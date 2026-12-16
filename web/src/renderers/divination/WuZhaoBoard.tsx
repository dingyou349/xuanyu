import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { Button } from "@/components/ui/button";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import { useEffect, useRef, useState } from "react";
import type { Chart } from "../../types";
import { getSession, getSessionGeneration } from "../../api";
import { canonicalSourceValue } from "../../ai/sourceIdentity";
import { TextInput, FieldSelect, SidebarSection } from "../../components/shared/index";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { WorkbenchInfoTabs } from "../../components/workbench/WorkbenchInfoTabs";
import { CnyibuDualPersonaWrapper } from "./CnyibuDualPersonaWrapper";
import { ManticReadingSections } from "./ManticReadingSections";
import { asRecordList, type ChartWithAiSource } from "./divinationTypes";
import { ManticResultSnapshotSink } from "../../components/result/ManticResultSnapshotSink";
import { object } from "../../utils/resultValue";
import { TimePlaceControls, parseCoordinateDegrees, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import { ResultShell } from "../result-shell/ResultShell";
import { newEntropySeed, parseCastSeed, randomBit, WUZHAO_ENTROPY_BYTES } from "../../platform/castRandom";
import { usesRandomWuzhaoCast } from "../../platform/manticCastOptions";
import "./wang-ji-board.css";
import "./wu-zhao-board.css";

type Mode = "ganzhi" | "day" | "hour" | "minute" | "tang" | "dunhuang" | "qian" | "zhushu";
type Tab = "overview" | "positions" | "duanci" | "junzi" | "najia" | "shensha" | "leizhan";
type BeastView = "both" | "yougong" | "xingshen";
type View = "board" | "card";
type Options = { mode: Mode; number: number; manual: boolean; manualSplits: number[]; shifaVariant: "guayi" | "jiaolu";
  qianThrows: number[]; qianAuto: boolean; zhaoNums: number[]; xingshenMonth: "lunar" | "jieqi"; mingZhi: string; gender: string };
type Draft = { moment: TimePlaceValue; options: Options; beastView: BeastView; view: View; category: string; tab: Tab; wide: boolean; seed: number | string | null };
const modes: {value: Mode; label: string}[] = [
  {value:"ganzhi",label:"干支起盘"}, {value:"day",label:"日干起盘"}, {value:"hour",label:"时干起盘"},
  {value:"minute",label:"分干起盘"}, {value:"tang",label:"唐代正法揲筮"}, {value:"dunhuang",label:"敦煌校录揲筮"},
  {value:"qian",label:"以钱代筮"}, {value:"zhushu",label:"直输五兆数"},
];
const tabs: {value: Tab; label: string}[] = [
  {value:"overview",label:"概览"}, {value:"positions",label:"六位"}, {value:"duanci",label:"断辞"},
  {value:"junzi",label:"君子小人"}, {value:"najia",label:"纳甲"}, {value:"shensha",label:"神煞行神"}, {value:"leizhan",label:"类占"},
];
const names = ["兆", "木乡", "火乡", "土乡", "金乡", "水乡"];
const categories = ["卜病", "卜官事", "卜财", "卜行人", "卜六亲", "卜宅田丘墓", "卜数射覆", "卜怪异", "杂卜"];
const branches = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const chars: Record<string,string> = {廢:"废",關:"关",鄉:"乡",離:"离",陳:"陈",孫:"孙",虛:"虚",兌:"兑",沒:"没",龍:"龙",樑:"梁",弔:"吊",電:"电",財:"财",將:"将",軍:"军",獸:"兽",親:"亲",數:"数",宮:"宫",農:"农",曆:"历"};
const list = (v: unknown): Record<string, unknown>[] => asRecordList(v);
const rawList = (v: unknown): unknown[] => Array.isArray(v) ? v : [];
function fmt(v: unknown): string {
  if (v == null || v === "") return "—";
  if (Array.isArray(v)) return v.length ? v.map(fmt).join("、") : "—";
  if (typeof v === "boolean") return v ? "是" : "否";
  if (typeof v === "object") return Object.entries(v as Record<string,unknown>).map(([k,x]) => `${fmt(k)}：${fmt(x)}`).join("；") || "—";
  return String(v).replace(/[廢關鄉離陳孫虛兌沒龍樑弔電財將軍獸親數宮農曆]/g, c => chars[c] || c);
}
const textOptions = (items: string[]) => items.map(value => ({value,label:value}));
const manualMode = (mode: Mode) => ["day", "hour", "minute", "tang"].includes(mode);
function six(value: unknown, fallback: number[], min: number, max: number) {
  return Array.isArray(value) && value.length === 6 && value.every(n => Number.isInteger(Number(n)) && Number(n) >= min && Number(n) <= max)
    ? value.map(Number) : [...fallback];
}
function momentFrom(chart: Chart): TimePlaceValue {
  const p = object(chart.params);
  return {date:String(p.date || ""),time:String(p.time || ""),zone:String(p.zone || ""),
    latitude:parseCoordinateDegrees(p.latitude ?? p.lat,"latitude"),longitude:parseCoordinateDegrees(p.longitude ?? p.lon,"longitude"),cityName:String(p.cityName || p.place || "")};
}
function optionsFrom(chart: Chart, result: Record<string,unknown>): Options {
  const p = object(chart.params.options);
  const mode = modes.find(item => item.value === (p.mode ?? result.mode))?.value || "ganzhi";
  const n = Number(p.number ?? result.number ?? 0);
  return { mode, number:Number.isInteger(n) && n >= 0 && n <= 9 ? n : 0,
    manual:typeof p.manual === "boolean" ? p.manual : Boolean(result.manual),
    manualSplits:six(p.manualSplits ?? result.manualSplits,[18,8,5,2,1,1],1,35),
    shifaVariant:(p.shifaVariant ?? result.shifaVariant) === "jiaolu" ? "jiaolu" : "guayi",
    qianThrows:six(p.qianThrows ?? result.qianThrows,[2,2,2,2,2,2],0,4),
    qianAuto:typeof p.qianAuto === "boolean" ? p.qianAuto : typeof result.qianAuto === "boolean" && result.mode === "qian" ? result.qianAuto : true,
    zhaoNums:six(p.zhaoNums ?? result.zhaoNums,[3,3,3,3,3,3],1,5),
    xingshenMonth:(p.xingshenMonth ?? result.xingshenMonth) === "jieqi" ? "jieqi" : "lunar",
    mingZhi:branches.includes(String(p.mingZhi ?? result.mingZhi ?? "")) ? String(p.mingZhi ?? result.mingZhi) : "",
    gender:["male","female"].includes(String(p.gender ?? result.gender ?? "")) ? String(p.gender ?? result.gender) : "" };
}
const drafts = new Map<string,Draft>();
function draftKey(chart: Chart, replaySeed: Draft["seed"]) {
  return canonicalSourceValue({account:getSession()?.user?.id || "",generation:getSessionGeneration(),name:chart.name,params:chart.params,calculatedAt:chart.calculatedAt,id:chart.id,replaySeed});
}
function remember(key: string, draft: Draft) {
  drafts.delete(key); drafts.set(key,draft);
  while (drafts.size > 4) drafts.delete(drafts.keys().next().value!);
}
function Rules({items}: {items: Record<string, unknown>[]}) {
  return <>{items.map((item,i) => <div className="wuzhao-rule" key={i}><strong>{fmt(item.title || item.kind || item.name)}</strong>
    {Boolean(item.text) && <p>{fmt(item.text)}</p>}{Boolean(item.source) && <small>{fmt(item.source)}</small>}{Boolean(item.suspect) && <small>原卷存疑：{fmt(item.suspect)}</small>}</div>)}</>;
}
const ring = [
  ["辰",2,1], ["巳",1,2], ["午",1,3], ["未",1,4], ["申",2,5], ["酉",3,5],
  ["戌",4,5], ["亥",5,4], ["子",5,3], ["丑",5,2], ["寅",4,1], ["卯",3,1],
] as const;
const cells = [[0,2,2,"巽"],[1,3,2,"震"],[2,2,3,"离"],[3,3,3,"中"],[4,3,4,"兑"],[5,4,3,"坎"]] as const;
function Diagram({positions,classic,beastView}: {positions:Record<string,unknown>[];classic:Record<string,unknown>;beastView:BeastView}) {
  const nj = object(classic.najia), kong = rawList(object(nj.kongwang).branches).map(String), stars = list(object(classic.shensha).items), moving = list(object(classic.xingshen).rows);
  const cp = list(classic.positions);
  const hits = (branch:string) => {
    const out: {label:string;detail:string}[] = [];
    stars.forEach(s => { if (s.branch === branch) out.push({label:fmt(s.name),detail:fmt(s.text)});
      Object.entries(object(s.branches)).forEach(([k,v]) => {if (v === branch) out.push({label:`${fmt(k)}${fmt(s.name)}`,detail:fmt(s.text)});}); });
    if (beastView !== "yougong") moving.forEach(s => {if (s.branch === branch) out.push({label:`行${fmt(s.beast)}${rawList(s.flags).length ? `·${fmt(s.flags)}` : ""}`,detail:fmt(s.sanchen)});});
    if (kong.includes(branch)) out.push({label:"空亡",detail:fmt(object(nj.kongwang).text)});
    return out;
  };
  const table = object(nj.xunTable), used: Record<string,string[]> = {};
  cp.forEach((p,i) => { const add = (v:Record<string,unknown>[],label:string) => v.forEach(n => {if(n.gz) (used[String(n.gz)] ||= []).push(label);});
    if(i) add(list(p.xiangNajia),fmt(p.label)); add(list(p.najia),`${fmt(p.label)}${i ? "支" : ""}`); });
  return <><div className="wuzhao-diagram-scroll" role="region" aria-label="五兆兆图区域" tabIndex={0}><div className="wuzhao-diagram" aria-label="五兆兆图">
    {ring.map(([branch,row,col]) => {
      const branchHits = hits(branch);
      return <div className="wuzhao-ring" key={branch} style={{gridRow:row,gridColumn:col}} title={branchHits.map(hit => `${hit.label}：${hit.detail}`).join("\n")}>
        <strong>{branch}</strong>
        <div className="wuzhao-ring-tags">{branchHits.slice(0,4).map((hit,index) => <em key={index}>{hit.label}</em>)}{branchHits.length > 4 && <em>+{branchHits.length - 4}</em>}</div>
        {branchHits.length > 0 && <small className="wuzhao-ring-count" aria-label={`${branchHits.length} 项标记`}>{branchHits.length}</small>}
      </div>;
    })}
    {cells.map(([i,row,col,palace]) => {const p=object(positions[i]), c=object(cp[i]), x13=object(c.xiang13);
      const stem = (arr:unknown) => list(arr).map(a => fmt(a.stem)).join("");
      return <div className={`wuzhao-cell${i === 0 ? " is-zhao" : ""}`} key={i} style={{gridRow:row,gridColumn:col}}>
        <div className="wuzhao-cell-head"><span>{palace}宫</span><b>{fmt(p.label || c.label)}</b></div>
        <div className="wuzhao-cell-body"><div><small>{stem(c.xiangNajia || c.najia)}</small><strong className={`elem-${fmt(c.xiangElem)}`}>{fmt(c.xiangElem)}</strong><span>{i === 0 ? "本兆" : fmt(c.xiangRole)}</span>{beastView !== "xingshen" && Boolean(c.beast) && <span>{fmt(c.beast)}</span>}</div>
          {i !== 0 && <div><small>{stem(c.najia)}</small><strong className={`elem-${fmt(c.elem || p.element)}`}>{fmt(c.elem || p.element)}</strong><span>{fmt(c.role || p.relation)}</span><span>{fmt(p.number)}</span></div>}</div>
        <div className="wuzhao-tags">{[x13.name,c.fuyi,c.wangshuai,...rawList(p.flags),...(rawList(c.kongwang).length ? ["空亡"] : []),...(beastView !== "yougong" ? list(c.xingshen).map(x => `行${fmt(x.beast)}${rawList(x.flags).length ? `·${fmt(x.flags)}` : ""}`) : [])].filter(Boolean).map((tag,j) => <em key={j}>{fmt(tag)}</em>)}</div>
      </div>; })}
  </div></div><p className="wuzhao-compact-hint">神煞详见判读。</p>{Object.keys(table).length > 0 && <div className="wuzhao-najia"><strong>{fmt(nj.xun)}</strong><div>{Object.entries(table).map(([stem,branch]) => {const gz=`${stem}${branch}`;return <div key={gz}><b>{fmt(gz)}</b>{used[gz]?.length > 0 && <small>{fmt([...new Set(used[gz])])}</small>}</div>;})}{kong.map(b => <div key={b}><b>{fmt(b)}</b><small>空亡</small></div>)}</div></div>}</>;
}

export function WuZhaoBoard({chart,result,onRecalculate,calculating=false,onWorkspaceOptionsChange}: {
  chart:Chart; result:Record<string,unknown>; onRecalculate?: (params:Record<string,unknown>) => void; calculating?:boolean;
  onWorkspaceOptionsChange?: (options:Record<string,string | number | boolean>) => void;
}) {
  const p = object(chart.params.options);
  const replaySeed = parseCastSeed(result.castSeed ?? p.castSeed, 2147483647);
  const key = draftKey(chart, replaySeed), saved = drafts.get(key);
  const [moment,setMoment] = useState(() => saved?.moment || momentFrom(chart));
  const [options,setOptions] = useState(() => saved?.options || optionsFrom(chart,result));
  const [beastView,setBeastView] = useState<BeastView>(() => saved?.beastView || (["both","yougong","xingshen"].includes(String(p.beastView)) ? p.beastView as BeastView : "both"));
  const [view,setView] = useState<View>(() => saved?.view || (p.centerView === "card" ? "card" : "board"));
  const [category,setCategory] = useState(() => saved?.category || (categories.includes(String(p.leizhanTab)) ? String(p.leizhanTab) : categories[0]));
  const [tab,setTab] = useState<Tab>(() => saved?.tab || (tabs.some(t => t.value === p.rightPanelTab) ? p.rightPanelTab as Tab : "overview"));
  const [wide,setWide] = useState(() => saved?.wide ?? Boolean(p.panelWide));
  const [error,setError] = useState("");
  const seed = useRef(saved?.seed ?? replaySeed);
  const live = useRef<Draft>({moment,options,beastView,view,category,tab,wide,seed:seed.current});
  live.current = {moment,options,beastView,view,category,tab,wide,seed:seed.current};
  useEffect(() => () => remember(key,live.current),[key]);
  const source = JSON.stringify([chart.id,chart.name,chart.params.date,chart.params.time,chart.params.zone,chart.params.latitude,chart.params.longitude,replaySeed]);
  const applied = useRef(source);
  useEffect(() => {
    if (applied.current === source) return;
    applied.current = source;
    seed.current = replaySeed;
    setMoment(momentFrom(chart));
    setOptions(optionsFrom(chart,result));
    setError("");
  }, [source]);
  const persistView = (patch: Partial<Pick<Draft,"beastView"|"view"|"category"|"tab"|"wide">>) => {
    const next = {...live.current,...patch};
    onWorkspaceOptionsChange?.({beastView:next.beastView,centerView:next.view,leizhanTab:next.category,rightPanelTab:next.tab,panelWide:next.wide});
  };
  const request = (next: Options, at = moment, reseed = false) => {
    const latitude=parseCoordinateDegrees(at.latitude,"latitude"), longitude=parseCoordinateDegrees(at.longitude,"longitude");
    if (!at.date || !at.time || !at.zone || latitude === undefined || longitude === undefined) {setError("请先填写完整的起盘时间、时区和地点。");return;}
    if (!Number.isInteger(next.number) || next.number < 0 || next.number > 9 ||
      !next.manualSplits.every(n => Number.isInteger(n) && n >= 1 && n <= 35) ||
      !next.qianThrows.every(n => Number.isInteger(n) && n >= 0 && n <= 4) ||
      !next.zhaoNums.every(n => Number.isInteger(n) && n >= 1 && n <= 5)) {setError("请检查报数和六位输入范围。");return;}
    const usesRandomness = usesRandomWuzhaoCast(next.mode, next.manual, next.qianAuto);
    if (usesRandomness && (reseed || seed.current === null)) {
      try { seed.current = newEntropySeed(WUZHAO_ENTROPY_BYTES); }
      catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); return; }
    }
    setError("");
    onRecalculate?.({...object(chart.params),technique:"wuzhao",...at,latitude,longitude,options:{...object(chart.params.options),
      // Null clears a previous optional value in the workbench snapshot; the
      // contract sanitizer removes it before sending the request.
      ...next,mingZhi:next.mingZhi || null,gender:next.gender || null,castSeed:seed.current,
      beastView,centerView:view,leizhanTab:category,rightPanelTab:tab,panelWide:wide}});
  };
  const changeTimePlace = (at: TimePlaceValue) => {
    setMoment(at);
    const frozen = chart.recordType === "case" && (chart as ChartWithAiSource).aiSource?.namespace !== "quick" &&
      (chart.kind === "wuzhao" || chart.settings?.module === "wuzhao");
    if (!frozen) request(options, at, true);
  };
  const change = <K extends keyof Options>(field:K,value:Options[K], calculate=true) => {
    const next={...options,[field]:value}; setOptions(next); if(calculate) request(next);
  };
  const changeSix = (field:"manualSplits"|"qianThrows"|"zhaoNums",index:number,value:number,calculate=true) => {
    const next={...options,[field]:options[field].map((n,i) => i===index ? value : n),...(field === "qianThrows" ? {qianAuto:false} : {})};
    setOptions(next); if(calculate) request(next);
  };
  const positions=list(result.positions), classic=object(result.classic), gz=object(result.ganzhi), qi=object(classic.qi), sections=list(result.sections);
  const byKey = (keys:string[]) => { const old=["qipan","shishi","zhao","muxiang","huoxiang","tuxiang","jinxiang","shuixiang","flags"];
    return sections.filter((s,i) => keys.includes(String(s.key || old[i] || ""))); };
  const flags=positions.filter(x => rawList(x.flags).length).map(x => ({label:x.label,value:rawList(x.flags).join("、")}));
  const match = object(object(classic.leizhan)[category]), duanci=object(classic.duanciZhaozhi), sishi=object(classic.duanciSishi);
  const junzi=object(classic.junzi), boluo=object(junzi.boluo), shenming=object(classic.shenming);
  const changed = JSON.stringify(moment) !== JSON.stringify(momentFrom(chart)) || JSON.stringify(options) !== JSON.stringify(optionsFrom(chart,result));
  const hasResult=positions.length > 0;
  const settings = <aside data-workbench-settings="" className="wangji-settings" aria-label="五兆设置">
      <div className="wuzhao-side-heading"><h3>五兆设置</h3><Button size="sm" onClick={() => {setWide(!wide);persistView({wide:!wide});}} variant="outline" type="button">{wide ? "回三栏" : "全宽"}</Button></div>
      <SidebarSection title="时间与地点" storageKey="wuzhao.moment">
        <TimePlaceControls label="五兆" value={moment} onChange={changeTimePlace} heading={null} className="" onApply={changeTimePlace} />
      </SidebarSection>
      <SidebarSection title="五兆选项" storageKey="wuzhao.opts"><div className="wangji-form-grid">
        <FieldSelect className="wangji-wide" label="起盘方式" value={options.mode} options={modes} onChange={mode => {const next={...options,mode,manual:manualMode(mode) && options.manual};setOptions(next);request(next);}} />
        <label className="wangji-field"><span>报数</span><TextInput type="number" aria-label="报数" min={0} max={9} value={options.number} disabled={options.mode !== "ganzhi"}
          onChange={e => change("number",e.currentTarget.value === "" ? -1 : Number(e.currentTarget.value),false)} onBlur={() => request(options)} /></label>
        {manualMode(options.mode) && <FieldSelect className="wangji-wide" label="揲筮模式" value={options.manual ? "manual" : "auto"}
          options={[{value:"auto",label:"自动随机"},{value:"manual",label:"手动复现"}]} onChange={v => change("manual",v === "manual")} />}
        {options.mode === "dunhuang" && <FieldSelect className="wangji-wide" label="筮法口径" value={options.shifaVariant}
          options={[{value:"guayi",label:"挂一回加（0策水·5火·10木·15金·20土）"},{value:"jiaolu",label:"校录原案（0策土·5水·10火·15木·20金）"}]} onChange={v => change("shifaVariant",v)} />}
      </div><p className="wuzhao-note">{options.mode === "ganzhi" ? "报数取五为模：相差 5 的报数得同一盘（0≡5、1≡6、2≡7、3≡8、4≡9），十个取值实出五盘。" : "本起盘方式不吃报数（仅干支起盘参算），故报数框置灰。"}</p></SidebarSection>
      {manualMode(options.mode) && <SidebarSection title="手动六数" storageKey="wuzhao.manual"><div className="wangji-form-grid">{names.map((name,i) => <label className="wangji-field" key={name}><span>{name}</span><TextInput type="number" aria-label={`手动六数${name}`} min={1} max={35} disabled={!options.manual} value={options.manualSplits[i]}
        onChange={e => changeSix("manualSplits",i,e.currentTarget.value === "" ? 0 : Number(e.currentTarget.value),false)} onBlur={() => {if(options.manual) request(options);}} /></label>)}</div><p className="wuzhao-note">手动复现只在选择“手动复现”后参与日干、时干、分干与唐代正法计算。</p></SidebarSection>}
      {options.mode === "qian" && <SidebarSection title="掷钱六次" storageKey="wuzhao.qian"><div className="wangji-form-grid">{names.map((name,i) => <FieldSelect key={name} label={name} value={options.qianThrows[i]} onChange={v => changeSix("qianThrows",i,v)}
        options={[{value:4,label:"四阳（撒币火→水）"},{value:3,label:"三阳一阴（金→火）"},{value:2,label:"二阳二阴（土→木）"},{value:1,label:"一阳三阴（木→金）"},{value:0,label:"四阴（水→土）"}]} />)}</div>
        <div className="wuzhao-action-row"><Button onClick={() => {
          try {
            const throws = names.map(() => randomBit() + randomBit() + randomBit() + randomBit());
            const next = { ...options, qianThrows: throws, qianAuto: false };
            setOptions(next); request(next);
          } catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
        }} variant="outline" type="button">自动掷钱</Button>
        <Button onClick={() => change("qianAuto",!options.qianAuto)} variant="outline" type="button">{options.qianAuto ? "每次起盘重掷" : "用上列定数"}</Button></div><p className="wuzhao-note">四钱一掷记阳面数，阳面多寡定撒币五行，取克之者为成卦五行。</p></SidebarSection>}
      {options.mode === "zhushu" && <SidebarSection title="五兆卜数" storageKey="wuzhao.zhushu"><div className="wangji-form-grid">{names.map((name,i) => <FieldSelect key={name} label={name} value={options.zhaoNums[i]} onChange={v => changeSix("zhaoNums",i,v)}
        options={[{value:1,label:"一·水"},{value:2,label:"二·火"},{value:3,label:"三·木"},{value:4,label:"四·金"},{value:5,label:"五·土"}]} />)}</div><p className="wuzhao-note">线下实占所得六数直录：一水、二火、三木、四金、五土。</p></SidebarSection>}
      <SidebarSection title="断法与类占" storageKey="wuzhao.duanfa"><div className="wangji-form-grid">
        <FieldSelect label="六神显示" value={beastView} onChange={v => {setBeastView(v);persistView({beastView:v});}} options={[{value:"yougong",label:"游宫六神（日干）",shortLabel:"游宫"},{value:"xingshen",label:"行神六神（月家）",shortLabel:"行神"},{value:"both",label:"双显"}]} />
        <FieldSelect label="行神月制" value={options.xingshenMonth} onChange={v => change("xingshenMonth",v)} options={[{value:"lunar",label:"农历月（《要诀略》本法）",shortLabel:"农历月"},{value:"jieqi",label:"节气月（月建）",shortLabel:"节气月"}]} />
        <FieldSelect label="类占门类" value={category} onChange={v => {setCategory(v);persistView({category:v});}} options={textOptions(categories)} />
        <FieldSelect label="年命支" value={options.mingZhi} onChange={v => change("mingZhi",v)} options={[{value:"",label:"未指定"},...textOptions(branches)]} />
        <FieldSelect label="性别" value={options.gender} onChange={v => change("gender",v)} options={[{value:"",label:"未指定"},{value:"male",label:"男"},{value:"female",label:"女"}]} />
      </div><p className="wuzhao-note">类占门类只改右栏所示之门；年命支与性别用于行年、年立与官禄位诸法，未填则对应条目留空。</p></SidebarSection>
      <Button className="wuzhao-cast" variant="default" disabled={!onRecalculate || calculating} onClick={() => request(options,moment,true)} type="button">起盘</Button>
      {error && <p role="alert" className="wangji-error">{error}</p>}{calculating && <p role="status">正在起盘，当前显示上一次结果。</p>}
      {!calculating && changed && <p role="status">时间、地点或选项已修改，请起盘更新结果。</p>}
    </aside>;
  const stage = <main className="wangji-center" aria-label="五兆盘面">{!hasResult ? <p role="status">当前没有五兆结果，请起盘。</p> : <article className="wangji-board wuzhao-board">
      <header className="classical-mantic-header"><h2>五兆</h2><span>{fmt(result.dateStr)} {fmt(result.timeStr)}</span>
        <div className="wuzhao-action-row" role="group" aria-label="五兆盘面视图">
          <Button size="sm" variant={view === "board" ? "default" : "outline"} aria-pressed={view === "board"} onClick={() => {setView("board");persistView({view:"board"});}} type="button">兆图</Button>
          <Button size="sm" variant={view === "card" ? "default" : "outline"} aria-pressed={view === "card"} onClick={() => {setView("card");persistView({view:"card"});}} type="button">卡片</Button>
        </div>
      </header>
      {view === "board" ? <Diagram positions={positions} classic={classic} beastView={beastView} /> : <div className="wuzhao-cards">{positions.map((item,i) => <section className="wuzhao-card" key={String(item.key || i)}><header><strong>{fmt(item.label)}</strong><span>{fmt(item.palace)}宫</span></header><b>{fmt(item.number)}</b><div>{fmt(item.element)}　{fmt(item.relation)}　{fmt(item.beast)}</div><small>旺相 {fmt(item.prosperity)}　{rawList(item.flags).length ? fmt(item.flags) : "无特殊标记"}</small></section>)}</div>}
      <div className="wangji-meta-grid wuzhao-meta classical-mantic-meta" aria-label="历法与起盘资料"><div><span>起盘方式</span><strong>{fmt(result.modeLabel)}</strong></div><div><span>节气</span><strong>{fmt(result.solarTerm)}</strong></div><div><span>农历</span><strong>{fmt(object(result.lunarDate).text)}</strong></div><div><span>上/下柱</span><strong>{fmt(result.upperGanzhi)} / {fmt(result.lowerGanzhi)}</strong></div>
        <div><span>本兆·身宫支</span><strong>{fmt(classic.zhaoElem)}兆{fmt(classic.zhiElem)}支</strong></div><div><span>旬·休王</span><strong>{fmt(classic.xun)} {fmt(qi.zhaoWangshuai)}（{fmt(qi.zhaoQi)}）</strong></div>
        <div className="wangji-ganzhi"><span>干支</span><div>{[["年柱",gz.year],["月柱",gz.month],["日柱",gz.day],["时柱",gz.hour],["分柱",gz.minute]].map(([label,value]) => <div key={String(label)}><small>{fmt(label)}</small><strong>{fmt(value)}</strong></div>)}</div></div></div>
    </article>}</main>;
  const details = <aside className="wangji-information" data-workbench-inspector="pane" aria-label="五兆信息"><h3>五兆信息</h3><WorkbenchInfoTabs label="五兆信息" value={tab} items={tabs} onChange={v => {setTab(v);persistView({tab:v});}} panelClassName="classical-mantic-reading">
        {tab === "overview" && <ManticReadingSections format={fmt} sections={[...byKey(["qipan","shishi"]),{title:"孤虚关籥将军",rows:flags.length ? flags : [{label:"标记",value:"无"}]}]} />}
        {tab === "positions" && <ManticReadingSections format={fmt} sections={byKey(["zhao","muxiang","huoxiang","tuxiang","jinxiang","shuixiang"])} />}
        {tab === "duanci" && <div className="wangji-info-cards"><SharedCard size="sm" className={`${INFO_CARD} wangji-info-card`}><SectionHeader title={<>兆局</>} titleAs="h4" />{[object(classic.zhaoJu).head,object(classic.zhaoJu).zongxiang,object(classic.changsheng).text].filter(Boolean).map((x,i)=><p key={i}>{fmt(x)}</p>)}</SharedCard>
          <SharedCard size="sm" className={`${INFO_CARD} wangji-info-card`}><SectionHeader title={<>廿五式·本盘所见</>} titleAs="h4" /><Rules items={list(classic.duanci25).map(x => ({...x,title:`${fmt(x.xiang)}（${fmt(x.xiangRole)}）见${fmt(x.zhiElem)}支`}))} /></SharedCard>
          {Boolean(duanci.text) && <SharedCard size="sm" className={`${INFO_CARD} wangji-info-card`}><SectionHeader title={<>{fmt(duanci.title)}·总断</>} titleAs="h4" /><p>{fmt(duanci.text)}</p></SharedCard>}
          {Boolean(sishi.text || sishi.missing) && <SharedCard size="sm" className={`${INFO_CARD} wangji-info-card`}><SectionHeader title={<>候四时准则</>} titleAs="h4" /><p>{fmt(sishi.text || sishi.missing)}</p></SharedCard>}
          <SharedCard size="sm" className={`${INFO_CARD} wangji-info-card`}><SectionHeader title={<>乡支名词</>} titleAs="h4" /><Rules items={list(classic.positions).slice(1).filter(x => Boolean(object(x.xiang13).name)).map(x => ({...object(x.xiang13),title:`${fmt(x.label)}·${fmt(object(x.xiang13).name)}`}))} /></SharedCard>
          <ManticReadingSections format={fmt} sections={byKey(["duanci"])} /></div>}
        {tab === "junzi" && <div className="wangji-info-cards"><SharedCard size="sm" className={`${INFO_CARD} wangji-info-card`}><SectionHeader title={<>君子小人</>} titleAs="h4" /><p>{fmt(junzi.head)}</p><KeyValueRow className="wangji-info-row"  label={<>本盘</>} value={<>{fmt(junzi.role || "不成君子小人之别")}</>} /><KeyValueRow className="wangji-info-row"  label={<>判据</>} value={<>{fmt(junzi.reason)}</>} />{rawList(junzi.texts).map((t,i)=><p key={i}>{fmt(t)}</p>)}<p>{fmt(junzi.yinyangRule)}</p></SharedCard>
          <SharedCard size="sm" className={`${INFO_CARD} wangji-info-card`}><SectionHeader title={<>剥落卦</>} titleAs="h4" /><p>{fmt(boluo.hit ? boluo.text : "非剥落之局")}</p><p>{fmt(boluo.rule)}</p></SharedCard><SharedCard size="sm" className={`${INFO_CARD} wangji-info-card`}><SectionHeader title={<>身命</>} titleAs="h4" /><p>{fmt(shenming.head)}</p><p>{fmt(shenming.detail)}</p></SharedCard><ManticReadingSections format={fmt} sections={byKey(["junzi"])} /></div>}
        {tab === "najia" && <><ManticReadingSections format={fmt} sections={byKey(["najia"])} /><SharedCard size="sm" className={`${INFO_CARD} wangji-info-card`}><SectionHeader title={<>细分六亲</>} titleAs="h4" />{[object(object(classic.najia).liuqinYinYang),object(object(classic.najia).liuqinGanHe)].map((x,i)=><p key={i}>{fmt(x)}</p>)}</SharedCard></>}
        {tab === "shensha" && <><ManticReadingSections format={fmt} sections={byKey(["shensha","xingshen"])} /><SharedCard size="sm" className={`${INFO_CARD} wangji-info-card`}><SectionHeader title={<>未解之谜（原卷存疑，不参与断卦）</>} titleAs="h4" /><Rules items={list(classic.weijie)} /></SharedCard></>}
        {tab === "leizhan" && <div className="wangji-info-cards"><p className="wuzhao-note">当前门类：<strong>{category}</strong>（在左栏切换）</p><SharedCard size="sm" className={`${INFO_CARD} wangji-info-card`}><SectionHeader title={<>{category}·本盘命中</>} titleAs="h4" />{list(match.rules).length ? <Rules items={list(match.rules)} /> : <p>无</p>}</SharedCard><SharedCard size="sm" className={`${INFO_CARD} wangji-info-card`}><SectionHeader title={<>{category}·通则条文</>} titleAs="h4" /><Rules items={rawList(match.texts).map(pair => { const pArr = Array.isArray(pair) ? pair : []; return {title:pArr[0],text:pArr[1]}; })} /></SharedCard></div>}
      </WorkbenchInfoTabs></aside>;
  return <CnyibuDualPersonaWrapper kind="wuzhao" title="五兆占法" chart={chart} result={hasResult ? result : undefined}>
  <ResultShell kind="wuzhao" rootClassName="wuzhao-shell xy-workbench-frame" ariaLabel="五兆结果">
    <TechniqueQuickFunctions kind="wuzhao" label="五兆" save hasResult={hasResult && !changed && !calculating}
      actions={[{ label: "起盘", desktopOnly: true, onClick: () => request(options, moment, true), disabled: !onRecalculate || calculating }]} />
    <ManticResultSnapshotSink kind="wuzhao" result={result} />
    <ResponsiveWorkbench desktopColumns={wide ? undefined : "standard"} desktopFill title="五兆" className={`wangji-workspace wuzhao-workspace mundane-mobile-workbench classical-mantic${wide ? " is-wide" : ""}`}
      overlayClassName="mundane-mobile-overlay classical-mantic-overlay" settings={settings} details={details}
      desktopContent={<>{settings}{!wide && <>{stage}{details}</>}</>}
      stage={<div className="mundane-mobile-stage">
        <div className="mundane-mobile-actions"><Button variant="default" disabled={!onRecalculate || calculating} onClick={() => request(options,moment,true)} type="button">起盘</Button></div>
        {error ? <p role="alert" className="wangji-error">{error}</p> : calculating ? <p role="status">正在起盘，当前显示上一次结果。</p> : changed && <p role="status">时间、地点或选项已修改，请起盘更新结果。</p>}
        {stage}
      </div>} />
  </ResultShell>
  </CnyibuDualPersonaWrapper>;
}

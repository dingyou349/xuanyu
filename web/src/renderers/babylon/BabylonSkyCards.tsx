import { Card as SharedCard } from "@/components/ui/card";
import { ResultFeedback } from "@/components/ui/feedback";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { INFO_CARD } from "@/components/shared/surfaces";
import {useEffect,type ReactNode} from 'react';
import {Button} from '../../components/ui/button';
import {ResultTable,type ResultColumn} from '../../components/ui/table';
import {useNativeTable} from '../shared/useNativeTable';
import {babylonSkyRequestKey,buildBabylonSkyRequest,type BabylonSkyRequest,type BabylonSkyResult} from '../../platform/babylon/babylonSkyData';
import {loadBabylonSky} from '../../platform/babylon/babylonSkyStore';
import {BABYLON_PHENOMENON_CN as PH,BABYLON_SKY_PATH_CN as PATH,BABYLON_SKY_PLANET_CN as PLANET,babylonSkyDegree,beruText,babylonMonthDayMinute,babylonStampMinute,babylonVisibilityNote} from '../../platform/babylon/babylonSkyText';
const str = (v: unknown) => (v == null ? "" : String(v));
const planet = (v: unknown) => {
  const key = str(v);
  return (PLANET as Record<string, string>)[key] || key;
};
const fixed = (places: number, suffix = "") => (v: unknown) => `${Number(v).toFixed(places)}${suffix}`;
const paths: ResultColumn[] = [
  { key: "id", title: "曜", render: planet },
  { key: "decl", title: "赤纬", numeric: true, render: babylonSkyDegree },
  { key: "path", title: "道", render: (v) => (PATH as Record<string, string>)[str(v)] || str(v) },
  { key: "margin", title: "距道界", numeric: true, render: fixed(2, "°") },
];
const ziqpu: ResultColumn[] = [
  {
    key: "name",
    title: "星",
    render: (v, r) => (
      <div>
        {str(r.no)}. {str(v)}
        <div className="native-sky-star">
          {str(r.star)}
          {r.state === "now" ? " · 刚过中天" : r.state === "next" ? " · 将过中天" : ""}
        </div>
      </div>
    ),
  },
  { key: "ha", title: "时角", numeric: true, render: fixed(1, "°") },
  { key: "in", title: "距下次中天", render: beruText },
  { key: "next", title: "下次过中天", render: babylonMonthDayMinute },
  {
    key: "iv",
    title: "距上一星 古/今",
    note: "两个数都是本星与上一颗星之间的间隔：古文所载 UŠ / 本时刻实算赤经差(度)",
    numeric: true,
    render: (v, r) => `${str(v)}/${Number(r.civ).toFixed(1)}`,
  },
];
const goal: ResultColumn[] = [
  { key: "id", title: "曜", render: planet },
  { key: "years", title: "回推", numeric: true, render: (v) => (v ? `${str(v)} 年` : "223 月") },
  { key: "date", title: "回推时刻" },
  { key: "dl", title: "黄经差", numeric: true, render: fixed(2, "°") },
  { key: "el0", title: "距日 回推 / 本时", numeric: true, render: (v, r) => `${Number(v).toFixed(1)}° / ${Number(r.el).toFixed(1)}°` },
  { key: "syn", title: "会合周期数", numeric: true, render: fixed(3) },
  { key: "sid", title: "恒星周期数", numeric: true, render: fixed(3) },
];
const phenomena: ResultColumn[] = [
  { key: "sym", title: "符", render: (v) => str(v) },
  {
    key: "kind",
    title: "现象",
    render: (v, r) =>
      `${(PH as Record<string, string>)[str(v)] || str(v)}${r.delayed ? " · 高纬推迟" : ""}${r.state === "last" ? " · 出生前最近" : r.state === "next" ? " · 出生后最近" : ""}`,
  },
  { key: "akk", title: "术语", render: (v) => str(v) },
  { key: "date", title: "时刻", render: babylonStampMinute },
  { key: "days", title: "距出生", numeric: true, render: fixed(0, " 日") },
];
function Card({title,children,note}:{title:string;children:ReactNode;note?:string}){return <SharedCard as="section" size="sm" className={`${INFO_CARD} native-table-card`}><SectionHeader title={title} titleAs="h3" />{children}{note&&<p className="native-table-note">{note}</p>}</SharedCard>;}
export function BabylonSkyView({sky,section}:{sky:BabylonSkyResult;section:'mulapin'|'almanac'}){
  if(section==='mulapin')return <>
    <Card title="本盘七曜所行之道(实算赤纬)" note="赤纬在 ±17° 之内属 Anu 道，以北 Enlil 道，以南 Ea 道。"><ResultTable title="本盘七曜所行之道(实算赤纬)" rows={sky.paths} columns={paths}/></Card>
    <Card title="本盘 ziqpu 星钟(26 星,出生时刻)" note="时角 = 出生地天顶赤经 − 星的赤经；1 UŠ = 1° = 4 分钟，1 bēru = 30 UŠ = 2 小时。「距上一星」为本星与表中上一颗星的间隔：古文 UŠ / 实算赤经差，第 1 颗接第 26 颗。">{sky.ziqpu?<ResultTable title="本盘 ziqpu 星钟(26 星,出生时刻)" rows={sky.ziqpu.rows} columns={ziqpu}/>:<p className="native-table-note">ziqpu 星钟暂未取到</p>}</Card>
  </>;
  return <>
    <Card title="本盘目标年实算(回推时刻与本时刻对比)" note="月亮回推 223 个平均朔望月；其余各曜取同一民用日期往前数周期年。黄经差越小，这个周期在本盘越准。">{sky.goalYear?<ResultTable title="本盘目标年实算(回推时刻与本时刻对比)" rows={sky.goalYear} columns={goal}/>:<p className="native-table-note">目标年取数暂未取到</p>}</Card>
    <Card title="本盘周期现象(出生前后各一个会合周期)" note="合、冲、留按星历求根；晨始见 Γ、晨末见 Σ、夕始见 Ξ、夕末见 Ω 按出生地可见度模型计算（1013.25 mbar、15 °C、湿度 40%、年龄 26、双目视力 1）。与古代观测相差一两天是常事。纬度超过 65° 只列合、冲、留；高纬夏夜始见、末见若推迟到离日 40° 以外，照列并标「高纬推迟」。">{sky.phenomena?sky.phenomena.map(p=><section className="native-sky-phenomenon" key={p.id}><h4>{planet(p.id)}</h4><p className="native-table-note">{babylonVisibilityNote(p)}</p><ResultTable title={`${planet(p.id)}周期现象`} rows={p.events} columns={phenomena}/></section>):<p className="native-table-note">周期现象暂未取到</p>}</Card>
  </>;
}
export type BabylonSkyEntry={request:BabylonSkyRequest;result:BabylonSkyResult};
export function BabylonSkyCards({params,active,section,onReady}:{params:Record<string,unknown>;active:boolean;section:'mulapin'|'almanac';onReady?:(entry:BabylonSkyEntry|null)=>void}){
  let request:BabylonSkyRequest|null=null,problem='';try{request=buildBabylonSkyRequest(params);}catch(e){problem=e instanceof Error?e.message:String(e);}
  const key=request?babylonSkyRequestKey(request):'',remote=useNativeTable(key,active,force=>loadBabylonSky(request!,force));
  useEffect(()=>{onReady?.(remote.result||null);},[key,remote.result,remote.visible,onReady]);
  if(!active)return null;
  return <div className="native-table-panel" aria-label="巴比伦天象实算">{problem&&<p className="native-table-note">{problem}</p>}
    <ResultFeedback loading={remote.loading} loadingText="正在计算天象表…" error={remote.error} action={<Button variant="outline" onClick={remote.retry}>重试天象表</Button>}/>
    {remote.result&&<BabylonSkyView sky={remote.result.result} section={section}/>}</div>;
}

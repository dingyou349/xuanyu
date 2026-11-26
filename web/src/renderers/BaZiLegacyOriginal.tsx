import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import React, { useEffect, useState } from "react";
import { registerAiSnapshot } from "../ai/snapshotRegistry";
import { collectBaZiPillarGods } from "./baziPillarGodsSource";
import { filterBaziShenShaByGroups } from "./baziShenShaGroupsSource";
import { baziGenderLabel } from "./baziOriginalContext";
import type { BaZiOpt } from "./baziSettings/baziSettingsConstants";
import {BaZiLegacyGuaPanel, BaZiLegacyZhangShengPanel, BaZiLegacyGodsPanel} from "./BaZiLegacyInteractivePanels";
import {BaZiLegacyRelationsPanel} from "./BaZiLegacyRelationsOriginal";
import {BaZiLegacyOverviewPanel,BaZiLegacyMainLuckPanel,BaZiLegacySmallLuckPanel} from "./BaZiLegacyLuckPanels";
import {addLegacyDisplayYears,legacyAgeText} from "./baziLegacyLuckOriginalSource";
import "./BaZiLegacyOriginal.css";

/** Render the *existing* Windows source chart object, without recomputing birth data. */
export function legacyGanzi(p: any): string {
  if (typeof p === "string") return p;
  return p?.ganzi || p?.ganZhi || [p?.stem?.cell, p?.branch?.cell].filter(Boolean).join("") || "";
}
export const LEGACY_NATAL_KEYS = [
  ["year", "年柱"], ["month", "月柱"], ["day", "日柱"], ["time", "时柱"],
] as const;
export const LEGACY_AUX_KEYS = [
  ["tai", "胎元"], ["ming", "命宫"], ["shen", "身宫"], ["ming12", "命宫"],
] as const;
const elementColors: Record<string, string> = {
  Wood: "var(--horosa-bazi-wood)", Fire: "var(--horosa-bazi-fire)",
  Earth: "var(--horosa-bazi-earth)", Metal: "var(--horosa-bazi-metal)",
  Water: "var(--horosa-bazi-water)",
};
const elementNames: Record<string, string> = {
  Wood: "木", Fire: "火", Earth: "土", Metal: "金", Water: "水",
  Positive: "阳", Negative: "阴",
};
function safeArray(v: any): any[] { return Array.isArray(v) ? v : []; }
function relationText(v: any) {
  if (!v || typeof v !== "object") return "";
  const a = elementNames[v.polar] || "";
  const b = elementNames[v.element] || "";
  return a + (v.cell || "") + b + (v.relative ? "·" + v.relative : "");
}
function hiddenText(p: any) {
  return safeArray(p?.stemInBranch).map(s =>
    (s.cell || "") + (elementNames[s.element] || "") + (s.relative ? "·" + s.relative : "")
  ).filter(Boolean).join("　");
}
/** Windows BaZiLegacyView.js collectGods also appends branch.taisuiGods. */
export function legacyGods(p: any, opt?: BaZiOpt): string[] {
  const names = [...collectBaZiPillarGods(p), ...safeArray(p?.branch?.taisuiGods)];
  return opt?.showShenSha === false ? [] :
    filterBaziShenShaByGroups(Array.from(new Set(names.filter(Boolean))), opt?.shenshaGroups);
}
function field(label: string, val: any) {
  if (val === undefined || val === null || val === "") return null;
  return <div key={label} className="horosa-bazi-legacy-line">
    <span>{label}</span><strong>{String(val)}</strong>
  </div>;
}
function Pillar({p, title, opt, compact = false}: {p:any;title:string;opt?:BaZiOpt;compact?:boolean}) {
  const stem = p?.stem || {}, branch = p?.branch || {};
  const gods = legacyGods(p,opt).slice(0, 4);
  const meta = [p?.naying,p?.nayingPhase].filter(Boolean).join("·");
  return <section className={"horosa-bazi-legacy-pillar" + (compact ? " horosa-bazi-legacy-pillar-aux" : "")}>
    <h3>{title}</h3>
    <div className="horosa-bazi-legacy-pillar-meta">{meta || " "}</div>
    <div className="horosa-bazi-legacy-pillar-meta">{relationText(stem) || " "}</div>
    <div className="horosa-bazi-legacy-glyphs">
      <span style={{color:elementColors[stem.element]}}>{stem.cell || ""}</span>
      <span style={{color:elementColors[branch.element]}}>{branch.cell || ""}</span>
    </div>
    <div className="horosa-bazi-legacy-pillar-body">
      {opt?.onlyZiGanShen ? null : field("地支",relationText(branch))}
      {field("藏干",hiddenText(p))}
      {field("空亡",p?.xunEmpty)}
      {field("干支",p?.ganziPhase)}
      {field("纳音",p?.naying)}
      {gods.length ? field("神煞",gods.join("、")) : null}
    </div>
  </section>;
}
function DirYears({dir,opt}: {dir:any;opt?:BaZiOpt}) {
  return <div className="horosa-bazi-legacy-sub-grid">{[0,5].map(offset =>
    <div key={offset}>{safeArray(dir?.subDirect).slice(offset,offset+5).map((y,i) =>
      <div className="horosa-bazi-legacy-sub-row" key={offset+i}>
        <span>{legacyGanzi(y) || "—"}</span>
        <span>{y?.naying || "—"}</span>
        <span>{addLegacyDisplayYears(dir?.startYear,offset+i)}　
          {legacyAgeText(Number(dir?.age)+offset+i,opt?.ageStyle)}</span>
      </div>
    )}</div>
  )}</div>;
}
export function BaZiLegacyBoard({bazi, name, params, opt}: {
  bazi:any; name?:string; params?:any;opt?:BaZiOpt;
}) {
  const four=bazi?.fourColumns || {}, nongli=bazi?.nongli || {};
  const extra=[nongli.jiedelta,nongli.chef].filter(Boolean).join("，");
  const timeAlgNames:Record<number,string>={0:"真太阳时",1:"直接时间",2:"春分定卯时",3:"平太阳时"};
  const aux = LEGACY_AUX_KEYS.map(([key,label]) => {
    const p=key==="ming12" && four.ming12?.zhi
      ? {branch:{cell:four.ming12.zhi},naying:"十二串宫"} : four[key];
    return [key,label,p] as const;
  });

  // AI 快照：仅在拿到真实原版四柱（至少一柱干支）时注册；缺字段写「未取数」，空源不注册。
  useEffect(() => {
    const realPillars = LEGACY_NATAL_KEYS
      .map(([key]) => four[key])
      .filter((p: any) => p && (p.stem || p.branch));
    if (!realPillars.length) return;
    const txt = (v: any): string => (v === null || v === undefined || v === "" ? "未取数" : `${v}`);
    const pillarLine = (title: string, p: any) => {
      const shiShen = [
        p?.stem?.relative ? `天干${p.stem.relative}` : "",
        p?.branch?.relative ? `地支${p.branch.relative}` : "",
      ].filter(Boolean).join(" ");
      const gods = legacyGods(p, opt).slice(0, 6);
      return `· ${title} ${legacyGanzi(p) || "未取数"}${shiShen ? `（${shiShen}）` : ""}：藏干 ${hiddenText(p) || "未取数"}；空亡 ${txt(p?.xunEmpty)}；纳音 ${txt(p?.naying)}${p?.ganziPhase ? `；长生 ${p.ganziPhase}` : ""}${gods.length ? `；神煞 ${gods.join("、")}` : ""}`;
    };
    const directions = safeArray(bazi?.direction);
    const auxRows = LEGACY_AUX_KEYS.map(([key, label]) => {
      const p = key === "ming12" && four.ming12?.zhi
        ? { branch: { cell: four.ming12.zhi }, naying: "十二串宫" } : four[key];
      return [label, p] as const;
    }).filter(([, p]) => !!p);
    const lines = [
      `命主：${name || "命主"}；${baziGenderLabel(bazi?.gender ?? params?.gender)}；时间：${[params?.date, params?.time].filter(Boolean).join(" ") || nongli.birth || "未取数"}；真太阳：${txt(nongli.solarTime)}`,
      "四柱：",
      ...LEGACY_NATAL_KEYS.map(([key, label]) => pillarLine(label, four[key])),
      ...(auxRows.some(([, p]) => p) ? ["辅柱：", ...auxRows.map(([label, p]) => pillarLine(label, p))] : []),
      ...(directions.length
        ? [
            "大运：",
            ...directions.slice(0, 8).map((dir: any) =>
              `· ${txt(dir?.startYear)}年 ${dir?.age !== undefined && dir?.age !== null ? `${dir.age}岁` : ""} ${legacyGanzi(dir?.mainDirect) || "未取数"}（纳音 ${txt(dir?.mainDirect?.naying)}）；首步小运 ${legacyGanzi(safeArray(dir?.subDirect)[0]) || "未取数"}`),
            ...(directions.length > 8 ? [`· …其余 ${directions.length - 8} 步大运略`] : []),
          ]
        : ["大运：未取数"]),
    ];
    return registerAiSnapshot("bazi.legacy", () => ({
      id: "bazi.legacy",
      title: "八字盘（四柱 / 十神 / 藏干 / 神煞 / 大运）",
      text: lines.join(String.fromCharCode(10)),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bazi, name, params, opt]);

  return <div className="horosa-bazi-legacy-main" aria-label="八字旧盘主盘">
    <header className="horosa-bazi-legacy-header">
      <strong>{baziGenderLabel(bazi?.gender ?? params?.gender)}</strong>
      <span>{name || "命主"}</span>
      {nongli.year && <span>农历:{nongli.year}年{nongli.leap ? "闰" : ""}{nongli.month || ""}{nongli.day || ""}</span>}
      <span>直接时间:{nongli.clockTime || nongli.birth || ""}</span>
      <span>真太阳时:{nongli.solarTime || nongli.birth || ""}</span>
      <span>计算基准:{timeAlgNames[Number(params?.timeAlg ?? opt?.timeAlg ?? 0)] || "真太阳时"}</span>
      {extra && <p>{extra}</p>}
    </header>
    <div className="horosa-bazi-legacy-pillar-grid">
      {LEGACY_NATAL_KEYS.map(([key,label])=><Pillar key={key} p={four[key]} title={label} opt={opt}/>)}
    </div>
    <div className="horosa-bazi-legacy-divider"/>
    <div className="horosa-bazi-legacy-pillar-grid horosa-bazi-legacy-aux-grid">
      {aux.map(([key,label,p])=>p ? <Pillar key={key} p={p} title={label} compact opt={opt}/> : null)}
    </div>
    <div className="horosa-bazi-legacy-divider"/>
    <div className="horosa-bazi-legacy-direction-sections" aria-label="旧版大运行运年表">
      {safeArray(bazi?.direction).length ? safeArray(bazi.direction).map((dir,i)=>
        <section key={dir.startYear ?? i}>
          <div className="horosa-bazi-legacy-direction-title">
            <strong>{dir.startYear ?? "—"}　{legacyGanzi(dir.mainDirect)}　{dir.mainDirect?.naying || ""}</strong>
          </div>
          <DirYears dir={dir} opt={opt}/>
        </section>
      ):<div className="horosa-bazi-legacy-empty">原生结果暂无大运资料</div>}
    </div>
  </div>;
}
type TabKey="overview"|"gua"|"zhangsheng"|"gods"|"main"|"small"|"gan"|"zhi";
const TABS: [TabKey,string][] = [
  ["overview","行运概略"],["gua","卦释"],["zhangsheng","十二长生"],
  ["gods","神煞"],["main","大运"],["small","小运"],["gan","天干"],["zhi","地支"],
];
const REL_GROUPS:Record<"gan"|"zhi",[string,string][]> = {
  gan:[["ganHe","天干合"],["ganCong","天干冲"]],
  zhi:[["ziHe6","六合"],["ziHe3","三合"],["ziHui","三会"],
    ["ziXing","相刑"],["ziCong","六冲"],["ziCuan","六害"],["ziPo","相破"]],
};
export function legacyRelationRows(four:any,dimension:"gan"|"zhi"){
  return REL_GROUPS[dimension].flatMap(([key,title])=>{
    const val=four?.[key];
    if (!val || typeof val!=="object") return [];
    const rows=Object.entries(val).map(([k,list]) =>
      k+"："+(Array.isArray(list)
        ? list.map((item:any)=>item?.cell ? item.cell+(item.zhu?"("+item.zhu+")":"") : String(item)).join("、")
        : String(list))).filter(Boolean);
    return rows.length ? [{title,rows}] : [];
  });
}
function Cards({children}: {children:React.ReactNode}) {
  return <div className="horosa-bazi-legacy-card-list">{children}</div>;
}
export function BaZiLegacyInfoPanel({bazi,opt}: {bazi:any;opt?:BaZiOpt}) {
  const [tab,setTab]=useState<TabKey>("overview");
  const four=bazi?.fourColumns || {};
  return <section className="horosa-bazi-legacy-info" aria-label="八字旧盘八信息页签">
    <Tabs unstyled value={tab} onValueChange={(value)=>setTab(value as TabKey)}>
      <TabsList unstyled activateOnFocus className="horosa-bazi-legacy-tabs" aria-label="八字右栏信息">
        {TABS.map(([key,label])=><TabsTrigger unstyled key={key} value={key}
          className={tab===key?"is-active":""}>{label}</TabsTrigger>)}
      </TabsList>
      {TABS.map(([key])=><TabsContent unstyled keepMounted key={key} value={key} className="horosa-bazi-legacy-tab-content">
        {key===tab && <>
          {tab==="overview" && <BaZiLegacyOverviewPanel bazi={bazi} opt={opt}/>}
          {tab==="gua" && <BaZiLegacyGuaPanel four={four}/>}
          {tab==="zhangsheng" && <BaZiLegacyZhangShengPanel/>}
          {tab==="gods" && <BaZiLegacyGodsPanel four={four} opt={opt}/>}
          {tab==="main" && <BaZiLegacyMainLuckPanel bazi={bazi} opt={opt}/>}
          {tab==="small" && <BaZiLegacySmallLuckPanel bazi={bazi} opt={opt}/>}
          {(tab==="gan"||tab==="zhi") && <BaZiLegacyRelationsPanel four={four} dimension={tab}/>}
        </>}
      </TabsContent>)}
    </Tabs>
  </section>;
}

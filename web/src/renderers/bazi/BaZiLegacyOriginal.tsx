import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTabScrollFades } from "@/components/ui/useTabScrollFades";
import React, { useEffect, useRef, useState } from "react";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { collectBaZiPillarGods } from "./baziPillarGodsSource";
import { filterBaziShenShaByGroups } from "./baziShenShaGroupsSource";
import { baziGenderLabel } from "./baziOriginalContext";
import type { BaZiOpt } from "./settings/baziSettingsConstants";
import {BaZiLegacyGuaPanel, BaZiLegacyZhangShengPanel, BaZiLegacyGodsPanel} from "./BaZiLegacyInteractivePanels";
import {BaZiLegacyRelationsPanel} from "./BaZiLegacyRelationsOriginal";
import {BaZiLegacyOverviewPanel,BaZiLegacyMainLuckPanel,BaZiLegacySmallLuckPanel} from "./BaZiLegacyLuckPanels";
import {addLegacyDisplayYears,legacyAgeText} from "./baziLegacyLuckOriginalSource";
import {
  asBaZiParams,
  asBaZiResult,
  asStringArray,
  getBranchNode,
  getPillarGanziText,
  getStemNode,
  isRecord,
  type BaZiDirectionEntry,
  type BaZiFourColumns,
  type BaZiParamsInput,
  type BaZiPillarNode,
  type BaZiRelationItemNode,
  type BaZiResultInput,
  type BaZiStemBranchNode,
} from "./baziTypes";
import "../../styles/modules/bazi/bazi-legacy-original.css";

/** Render the *existing* Windows source chart object, without recomputing birth data. */
export function legacyGanzi(p: unknown): string {
  return getPillarGanziText(p);
}
const LEGACY_NATAL_KEYS = [
  ["year", "年柱"], ["month", "月柱"], ["day", "日柱"], ["time", "时柱"],
] as const;
const LEGACY_AUX_KEYS = [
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
function safeArray<T>(v: T[] | null | undefined): T[] { return Array.isArray(v) ? v : []; }
function relationText(v: BaZiStemBranchNode | string | null | undefined) {
  if (!v || typeof v !== "object") return "";
  const a = v.polar ? elementNames[v.polar] || "" : "";
  const b = v.element ? elementNames[v.element] || "" : "";
  return a + (v.cell || "") + b + (v.relative ? "·" + v.relative : "");
}
function hiddenText(p: BaZiPillarNode | null | undefined) {
  return safeArray(p?.stemInBranch).map(s =>
    (s.cell || "") + (s.element ? elementNames[s.element] || "" : "") + (s.relative ? "·" + s.relative : "")
  ).filter(Boolean).join("　");
}
/** Windows BaZiLegacyView.js collectGods also appends branch.taisuiGods. */
export function legacyGods(p: unknown, opt?: BaZiOpt): string[] {
  const pillar = isRecord(p) ? (p as BaZiPillarNode) : undefined;
  const names = [...collectBaZiPillarGods(p), ...asStringArray(getBranchNode(pillar)?.taisuiGods)];
  return opt?.showShenSha === false ? [] :
    filterBaziShenShaByGroups(Array.from(new Set(names.filter(Boolean))), opt?.shenshaGroups);
}
function field(label: string, val: unknown) {
  if (val === undefined || val === null || val === "") return null;
  return <div key={label} className="xuanyu-bazi-legacy-line">
    <span>{label}</span><strong>{String(val)}</strong>
  </div>;
}
function Pillar({p, title, opt, compact = false}: {p:BaZiPillarNode|undefined;title:string;opt?:BaZiOpt;compact?:boolean}) {
  const stem = getStemNode(p) || {}, branch = getBranchNode(p) || {};
  const gods = legacyGods(p,opt).slice(0, 4);
  const meta = [p?.naying,p?.nayingPhase].filter(Boolean).join("·");
  return <section className={"xuanyu-bazi-legacy-pillar" + (compact ? " xuanyu-bazi-legacy-pillar-aux" : "")}>
    <h3>{title}</h3>
    <div className="xuanyu-bazi-legacy-pillar-meta">{meta || " "}</div>
    <div className="xuanyu-bazi-legacy-pillar-meta">{relationText(stem) || " "}</div>
    <div className="xuanyu-bazi-legacy-glyphs">
      <span style={{color:stem.element ? elementColors[stem.element] : undefined}}>{stem.cell || ""}</span>
      <span style={{color:branch.element ? elementColors[branch.element] : undefined}}>{branch.cell || ""}</span>
    </div>
    <div className="xuanyu-bazi-legacy-pillar-body">
      {opt?.onlyZiGanShen ? null : field("地支",relationText(branch))}
      {field("藏干",hiddenText(p))}
      {field("空亡",p?.xunEmpty)}
      {field("干支",p?.ganziPhase)}
      {field("纳音",p?.naying)}
      {gods.length ? field("神煞",gods.join("、")) : null}
    </div>
  </section>;
}
function DirYears({dir,opt}: {dir:BaZiDirectionEntry;opt?:BaZiOpt}) {
  return <div className="xuanyu-bazi-legacy-sub-grid">{[0,5].map(offset =>
    <div key={offset}>{safeArray(dir?.subDirect).slice(offset,offset+5).map((y,i) =>
      <div className="xuanyu-bazi-legacy-sub-row" key={offset+i}>
        <span>{legacyGanzi(y) || "—"}</span>
        <span>{y?.naying || "—"}</span>
        <span>{addLegacyDisplayYears(dir?.startYear,offset+i)}　
          {legacyAgeText(Number(dir?.age)+offset+i,opt?.ageStyle)}</span>
      </div>
    )}</div>
  )}</div>;
}
export function BaZiLegacyBoard({bazi, name, params, opt}: {
  bazi:BaZiResultInput; name?:string; params?:BaZiParamsInput;opt?:BaZiOpt;
}) {
  const baziData = asBaZiResult(bazi);
  const paramsData = asBaZiParams(params);
  const four: BaZiFourColumns = baziData.fourColumns || {};
  const nongli = baziData.nongli || {};
  const extra=[nongli.jiedelta,nongli.chef].filter(Boolean).join("，");
  const timeAlgNames:Record<number,string>={0:"真太阳时",1:"直接时间",2:"春分定卯时",3:"平太阳时"};
  const aux = LEGACY_AUX_KEYS.map(([key,label]) => {
    const p: BaZiPillarNode | undefined = key==="ming12"
      ? (four.ming12?.zhi ? {branch:{cell:four.ming12.zhi},naying:"十二串宫"} : undefined)
      : four[key];
    return [key,label,p] as const;
  });

  // AI 快照：仅在拿到真实原版四柱（至少一柱干支）时注册；缺字段写暂无数据，空源不注册。
  useEffect(() => {
    const realPillars = LEGACY_NATAL_KEYS
      .map(([key]) => four[key])
      .filter((p): p is BaZiPillarNode => Boolean(p && (p.stem || p.branch)));
    if (!realPillars.length) return;
    const txt = (v: unknown): string => (v === null || v === undefined || v === "" ? "暂无数据" : `${v}`);
    const pillarLine = (title: string, p: BaZiPillarNode | undefined) => {
      const stemRel = getStemNode(p)?.relative;
      const branchRel = getBranchNode(p)?.relative;
      const shiShen = [
        stemRel ? `天干${stemRel}` : "",
        branchRel ? `地支${branchRel}` : "",
      ].filter(Boolean).join(" ");
      const gods = legacyGods(p, opt).slice(0, 6);
      return `· ${title} ${legacyGanzi(p) || "暂无数据"}${shiShen ? `（${shiShen}）` : ""}：藏干 ${hiddenText(p) || "暂无数据"}；空亡 ${txt(p?.xunEmpty)}；纳音 ${txt(p?.naying)}${p?.ganziPhase ? `；长生 ${p.ganziPhase}` : ""}${gods.length ? `；神煞 ${gods.join("、")}` : ""}`;
    };
    const directions = safeArray(baziData.direction);
    const auxRows = LEGACY_AUX_KEYS.map(([key, label]) => {
      const p: BaZiPillarNode | undefined = key === "ming12"
        ? (four.ming12?.zhi ? { branch: { cell: four.ming12.zhi }, naying: "十二串宫" } : undefined)
        : four[key];
      return [label, p] as const;
    }).filter(([, p]) => !!p);
    const lines = [
      `命主：${name || "命主"}；${baziGenderLabel(baziData.gender ?? paramsData.gender)}；时间：${[paramsData.date, paramsData.time].filter(Boolean).join(" ") || nongli.birth || "暂无数据"}；真太阳：${txt(nongli.solarTime)}`,
      "四柱：",
      ...LEGACY_NATAL_KEYS.map(([key, label]) => pillarLine(label, four[key])),
      ...(auxRows.some(([, p]) => p) ? ["辅柱：", ...auxRows.map(([label, p]) => pillarLine(label, p))] : []),
      ...(directions.length
        ? [
            "大运：",
            ...directions.slice(0, 8).map((dir: BaZiDirectionEntry) =>
              `· ${txt(dir?.startYear)}年 ${dir?.age !== undefined && dir?.age !== null ? `${dir.age}岁` : ""} ${legacyGanzi(dir?.mainDirect) || "暂无数据"}（纳音 ${txt(dir?.mainDirect?.naying)}）；首步小运 ${legacyGanzi(safeArray(dir?.subDirect)[0]) || "暂无数据"}`),
            ...(directions.length > 8 ? [`· …其余 ${directions.length - 8} 步大运略`] : []),
          ]
        : ["大运：暂无数据"]),
    ];
    return registerAiSnapshot("bazi.legacy", () => ({
      id: "bazi.legacy",
      title: "八字盘（四柱 / 十神 / 藏干 / 神煞 / 大运）",
      text: lines.join(String.fromCharCode(10)),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bazi, name, params, opt]);

  return <div className="xuanyu-bazi-legacy-main" aria-label="八字旧盘主盘">
    <header className="xuanyu-bazi-legacy-header">
      <strong>{baziGenderLabel(baziData.gender ?? paramsData.gender)}</strong>
      <span>{name || "命主"}</span>
      {nongli.year && <span>农历:{nongli.year}年{nongli.leap ? "闰" : ""}{nongli.month || ""}{nongli.day || ""}</span>}
      <span>直接时间:{nongli.clockTime || nongli.birth || ""}</span>
      <span>真太阳时:{nongli.solarTime || nongli.birth || ""}</span>
      <span>计算基准:{timeAlgNames[Number(paramsData.timeAlg ?? opt?.timeAlg ?? 0)] || "真太阳时"}</span>
      {extra && <p>{extra}</p>}
    </header>
    <div className="xuanyu-bazi-legacy-pillar-grid">
      {LEGACY_NATAL_KEYS.map(([key,label])=><Pillar key={key} p={four[key]} title={label} opt={opt}/>)}
    </div>
    <div className="xuanyu-bazi-legacy-divider"/>
    <div className="xuanyu-bazi-legacy-pillar-grid xuanyu-bazi-legacy-aux-grid">
      {aux.map(([key,label,p])=>p ? <Pillar key={key} p={p} title={label} compact opt={opt}/> : null)}
    </div>
    <div className="xuanyu-bazi-legacy-divider"/>
    <div className="xuanyu-bazi-legacy-direction-sections" aria-label="旧版大运行运年表">
      {safeArray(baziData.direction).length ? safeArray(baziData.direction).map((dir,i)=>
        <section key={dir.startYear ?? i}>
          <div className="xuanyu-bazi-legacy-direction-title">
            <strong>{dir.startYear ?? "—"}　{legacyGanzi(dir.mainDirect)}　{dir.mainDirect?.naying || ""}</strong>
          </div>
          <DirYears dir={dir} opt={opt}/>
        </section>
      ):<div className="xuanyu-bazi-legacy-empty">暂无大运资料</div>}
    </div>
  </div>;
}
type TabKey="overview"|"gua"|"zhangsheng"|"gods"|"main"|"small"|"gan"|"zhi";
const TABS: [TabKey,string][] = [
  ["overview","行运概略"],["gua","卦释"],["zhangsheng","十二长生"],
  ["gods","神煞"],["main","大运"],["small","小运"],["gan","天干"],["zhi","地支"],
];
const REL_GROUPS:Record<"gan"|"zhi",readonly [keyof Pick<BaZiFourColumns,"ganHe"|"ganCong"|"ziHe6"|"ziHe3"|"ziHui"|"ziXing"|"ziCong"|"ziCuan"|"ziPo">,string][]> = {
  gan:[["ganHe","天干合"],["ganCong","天干冲"]],
  zhi:[["ziHe6","六合"],["ziHe3","三合"],["ziHui","三会"],
    ["ziXing","相刑"],["ziCong","六冲"],["ziCuan","六害"],["ziPo","相破"]],
};
export function legacyRelationRows(four:BaZiFourColumns|null|undefined,dimension:"gan"|"zhi"){
  return REL_GROUPS[dimension].flatMap(([key,title])=>{
    const val=four?.[key];
    if (!isRecord(val)) return [];
    const rows=Object.entries(val).map(([k,list]) =>
      k+"："+(Array.isArray(list)
        ? list.map((item:unknown)=>{
            if (isRecord(item)) {
              const node = item as BaZiRelationItemNode;
              if (node.cell) return node.cell+(node.zhu?"("+node.zhu+")":"");
            }
            return String(item);
          }).join("、")
        : String(list))).filter(Boolean);
    return rows.length ? [{title,rows}] : [];
  });
}
export function BaZiLegacyInfoPanel({bazi,opt}: {bazi:BaZiResultInput;opt?:BaZiOpt}) {
  const [tab,setTab]=useState<TabKey>("overview");
  const tabsListRef = useRef<HTMLDivElement>(null);
  const { fadeStart, fadeEnd } = useTabScrollFades({ listRef: tabsListRef, activeKey: tab });
  const baziData = asBaZiResult(bazi);
  const four=baziData.fourColumns || {};
  return <section className="xuanyu-bazi-legacy-info" aria-label="八字旧盘八信息页签">
    <Tabs unstyled value={tab} onValueChange={(value)=>setTab(value as TabKey)}>
      <TabsList ref={tabsListRef} unstyled fill variant="line" fadeStart={fadeStart} fadeEnd={fadeEnd} activateOnFocus className="xuanyu-bazi-legacy-tabs" aria-label="八字右栏信息">
        {TABS.map(([key,label])=><TabsTrigger unstyled key={key} value={key}
          className={tab===key?"is-active":""}>{label}</TabsTrigger>)}
      </TabsList>
      {TABS.map(([key])=><TabsContent unstyled keepMounted key={key} value={key} className="xuanyu-bazi-legacy-tab-content">
        {key===tab && <>
          {tab==="overview" && <BaZiLegacyOverviewPanel bazi={baziData} opt={opt}/>}
          {tab==="gua" && <BaZiLegacyGuaPanel four={four}/>}
          {tab==="zhangsheng" && <BaZiLegacyZhangShengPanel/>}
          {tab==="gods" && <BaZiLegacyGodsPanel four={four} opt={opt}/>}
          {tab==="main" && <BaZiLegacyMainLuckPanel bazi={baziData} opt={opt}/>}
          {tab==="small" && <BaZiLegacySmallLuckPanel bazi={baziData} opt={opt}/>}
          {(tab==="gan"||tab==="zhi") && <BaZiLegacyRelationsPanel four={four} dimension={tab}/>}
        </>}
      </TabsContent>)}
    </Tabs>
  </section>;
}

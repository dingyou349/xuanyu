import { Button as ShadcnButton } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import React, {useMemo, useState} from "react";
import type {BaZiOpt} from "./baziSettings/baziSettingsConstants";
import {filterBaziShenShaByGroups} from "./baziShenShaGroupsSource";
import {
  addLegacyDisplayYears,legacyAgeText,legacyBirthMonthDay,legacyStemBranchText,
  legacyStarCharger,legacyGong12GodRows,
} from "./baziLegacyLuckOriginalSource";

function items(v:any):any[] {return Array.isArray(v)?v:[];}
function ganzi(v:any):string {
  return typeof v==="string"?v:(v?.ganzi || v?.ganZhi || ((v?.stem?.cell||"")+(v?.branch?.cell||"")));
}
function godItems(node:any,opt?:BaZiOpt):string[] {
  if(opt?.showShenSha===false)return [];
  const names=["goodGods","neutralGods","badGods"].flatMap(key=>items(node?.[key]));
  return filterBaziShenShaByGroups(names.filter((x:any)=>typeof x==="string"),opt?.shenshaGroups);
}
function GodSources({pillar,opt}: {pillar:any;opt?:BaZiOpt}) {
  const rows:[string,any][]=[
    ["柱",pillar],["干",pillar?.stem],["支",pillar?.branch],
  ];
  const taisui=opt?.showShenSha===false?[]:filterBaziShenShaByGroups(
    items(pillar?.branch?.taisuiGods),opt?.shenshaGroups
  );
  return <div className="horosa-bazi-legacy-luck-gods">
    {rows.map(([label,source])=>{
      const names=godItems(source,opt);
      return names.length ? <p key={label}>{label}：{names.join("，")}</p> : null;
    })}
    {taisui.length>0 && <p>岁：{taisui.join("，")}</p>}
  </div>;
}
function PillarSourceDetail({pillar,opt,starYear,birthMonth,birthDay,gong12}:{
  pillar:any;opt?:BaZiOpt;starYear?:number;birthMonth?:number;birthDay?:number;gong12?:any;
}) {
  const star=starYear===undefined?null:legacyStarCharger(pillar?.starCharger,starYear,birthMonth,birthDay);
  const gongRows=legacyGong12GodRows(gong12);
  return <div className="horosa-bazi-legacy-luck-detail">
    {pillar ? <>
      {ganzi(pillar) && <strong>{ganzi(pillar)}{pillar.ganziPhase ? "－"+pillar.ganziPhase : ""}</strong>}
      {pillar.naying && <div>{pillar.naying}{pillar.nayingPhase ? "－"+pillar.nayingPhase : ""}</div>}
      {pillar.stem && <div>干：{legacyStemBranchText(pillar.stem)}</div>}
      {pillar.branch && <div>支：{legacyStemBranchText(pillar.branch)}</div>}
      <GodSources pillar={pillar} opt={opt}/>
    </> : null}
    {star && <div className="horosa-bazi-legacy-star">
      <strong>值年星宿：{star.name || "暂无"}</strong>
      {star.event && <div>{star.event}</div>}
    </div>}
    {gongRows.length>0 && <div className="horosa-bazi-legacy-gong12">
      {gongRows.map(t=><div key={t}>{t}</div>)}
    </div>}
  </div>;
}
/**
 * Collapsible content is only mounted while expanded: starCharger is truly lazy,
 * mirroring PC starChargerLazy.js instead of calculating 80-100 years at once.
 */
function SourceDisclosure({summary,ariaLabel,children,className}: {
  summary:React.ReactNode;ariaLabel:string;children:React.ReactNode;className?:string;
}) {
  const [expanded,setExpanded]=useState(false);
  return <div className={className || "horosa-bazi-legacy-disclosure"}>
    <ShadcnButton unstyled type="button" className="horosa-bazi-legacy-disclosure-trigger"
      aria-label={ariaLabel} aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>
      {summary}
    </ShadcnButton>
    {expanded && <div className="horosa-bazi-legacy-disclosure-content">{children}</div>}
  </div>;
}
function NatalYearCard({sub,year,age,birthMonth,birthDay,opt,gong12}: {
  sub:any;year:number;age:unknown;birthMonth?:number;birthDay?:number;opt?:BaZiOpt;gong12?:any;
}) {
  const ageText=legacyAgeText(age,opt?.ageStyle);
  return <SourceDisclosure className="horosa-bazi-legacy-year-source"
      ariaLabel={`查看流年 ${ganzi(sub)} ${year}年详情`}
      summary={<><strong>{ganzi(sub)||"—"}</strong><small>{year}　{ageText}</small></>}>
      <PillarSourceDetail pillar={sub} starYear={year}
        birthMonth={birthMonth} birthDay={birthDay} gong12={gong12} opt={opt}/>
    </SourceDisclosure>;
}
/** PC MainDirectionSimple.js -> MDSDirect/MDSYear: all directions in 8-column groups. */
export function BaZiLegacyOverviewPanel({bazi,opt}: {bazi:any;opt?:BaZiOpt}) {
  const dirs=items(bazi?.direction);
  const birth=useMemo(()=>legacyBirthMonthDay(bazi),[bazi?.nongli?.birth]);
  if(!dirs.length)return <p className="horosa-bazi-legacy-empty">源结果未提供此项数据</p>;
  return <div className="horosa-bazi-legacy-luck-overview" aria-label="行运概略">
    {dirs.map((dir,i)=><section key={i} className="horosa-bazi-legacy-luck-col"
      data-period={dir.startYear}>
      <SourceDisclosure className="horosa-bazi-legacy-luck-direct"
        ariaLabel={`查看大运 ${ganzi(dir.mainDirect)} ${dir.startYear}年宫神详情`}
        summary={<><span>{legacyAgeText(dir.age,opt?.ageStyle)||"—"}</span>
          <span>{dir.startYear??"—"}</span><strong>{ganzi(dir.mainDirect)}</strong></>}>
        <PillarSourceDetail pillar={dir.mainDirect} gong12={dir.gong12GodDirect} opt={opt}/>
      </SourceDisclosure>
      {items(dir.subDirect).map((sub,j)=>{
        const year=addLegacyDisplayYears(dir.startYear,j);
        return <NatalYearCard key={j} sub={sub} year={year}
          age={Number(dir.age)+j} birthMonth={birth.month} birthDay={birth.day}
          gong12={items(dir.gong12God)[j]} opt={opt}/>;
      })}
    </section>)}
  </div>;
}
/** PC MainDirection.js: 8 selectable decade tabs, source full term+year detail. */
export function BaZiLegacyMainLuckPanel({bazi,opt}: {bazi:any;opt?:BaZiOpt}) {
  const dirs=items(bazi?.direction);
  const [selected,setSelected]=useState(0);
  const idx=Math.min(selected,Math.max(0,Math.min(dirs.length,8)-1));
  const dir=dirs[idx];
  const birth=useMemo(()=>legacyBirthMonthDay(bazi),[bazi?.nongli?.birth]);
  const directYear=typeof bazi?.directTime==="string"
    ? bazi.directTime.match(/^\s*([-+]?\d+)-\d{1,2}-\d{1,2}/)?.[1]:"";
  if(!dirs.length)return <p className="horosa-bazi-legacy-empty">源结果未提供此项数据</p>;
  return <section className="horosa-bazi-legacy-main-luck" aria-label="大运逐年详情">
    <h3 className="horosa-bazi-legacy-start-time">上运时间：
      {legacyAgeText(dirs[0]?.age,opt?.ageStyle)}　{directYear || dirs[0]?.startYear || ""}
    </h3>
    <Tabs unstyled value={String(idx)} onValueChange={(value)=>setSelected(Number(value))}>
      <TabsList unstyled activateOnFocus className="horosa-bazi-legacy-luck-periods" aria-label="大运选择">
        {dirs.slice(0,8).map((d,i)=><TabsTrigger unstyled key={i} value={String(i)}
          className={idx===i?"is-active":""}>{d.startYear} {ganzi(d.mainDirect)}</TabsTrigger>)}
      </TabsList>
      {dirs.slice(0,8).map((_,i)=><TabsContent unstyled keepMounted key={i} value={String(i)}
        className="horosa-bazi-legacy-main-luck-content">
      {idx===i && <>
      <div className="horosa-bazi-legacy-luck-direct-summary">
        <h4>{ganzi(dir.mainDirect)}{dir.mainDirect?.ganziPhase?"－"+dir.mainDirect.ganziPhase:""}</h4>
        <div>{dir.mainDirect?.naying || ""}{dir.mainDirect?.nayingPhase?"－"+dir.mainDirect.nayingPhase:""}</div>
        <PillarSourceDetail pillar={dir.mainDirect} opt={opt}/>
        <p>开始时间：{dir.startYear}</p>
      </div>
      <div className="horosa-bazi-legacy-main-years">
        {items(dir.subDirect).map((sub,j)=>{
          const year=addLegacyDisplayYears(dir.startYear,j);
          const age=Number(dir.age)+j;
          return <NatalYearCard key={j} sub={sub} year={year} age={age}
            birthMonth={birth.month} birthDay={birth.day} opt={opt}/>;
        })}
      </div>
      </>}
      </TabsContent>)}
    </Tabs>
  </section>;
}
/** PC SmallDirection.js: independent expandable details for 小运 vs 流年. */
export function BaZiLegacySmallLuckPanel({bazi,opt}: {bazi:any;opt?:BaZiOpt}) {
  const small=items(bazi?.smallDirection);
  const birth=useMemo(()=>legacyBirthMonthDay(bazi),[bazi?.nongli?.birth]);
  if(!small.length)return <p className="horosa-bazi-legacy-empty">源结果未提供此项数据</p>;
  return <div className="horosa-bazi-legacy-small-luck" aria-label="小运流年双柱">
    {small.map((s,i)=><section key={i} className="horosa-bazi-legacy-small-luck-row">
      <div className="horosa-bazi-legacy-small-luck-cards">
        <SourceDisclosure ariaLabel={`查看${s.year}小运${ganzi(s.direct)}`}
          summary={<><small>小运</small><strong>{ganzi(s.direct)||"—"}</strong><small>{s.direct?.naying||""}</small></>}>
          <PillarSourceDetail pillar={s.direct} opt={opt}/>
        </SourceDisclosure>
        <SourceDisclosure ariaLabel={`查看${s.year}流年${ganzi(s.yearGanzi)}`}
          summary={<><small>流年</small><strong>{ganzi(s.yearGanzi)||"—"}</strong><small>{s.yearGanzi?.naying||""}</small></>}>
          <PillarSourceDetail pillar={s.yearGanzi} opt={opt}
            starYear={Number(s.year)} birthMonth={birth.month} birthDay={birth.day}/>
        </SourceDisclosure>
      </div>
      <div className="horosa-bazi-legacy-small-luck-age">
        <span>{s.year}</span><strong>{legacyAgeText(s.age,opt?.ageStyle)}</strong>
      </div>
    </section>)}
  </div>;
}

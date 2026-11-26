import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import {Tabs,TabsList,TabsTrigger} from "@/components/ui/tabs";
import {useEffect,useId,useState} from "react";
import {buildDunJiaSnapshotText} from "../../platform/qimen/DunJiaCalc";
import {registerAiSnapshot} from "../../ai/snapshotRegistry";
import {QiMenSettingsSidebar} from "./QiMenSettingsSidebar";
import {useQiMenQuickFunctions} from "./QiMenQuickFunctions";
import {QiMenHeroStrip} from "./QiMenHeroStrip";
import {QiMenLensSidebar} from "./QiMenLensSidebar";
import {evaluateGlobalPatterns,evaluatePalaces} from "./qimenEvaluator";
import {PALACES_LUOSHU} from "./qimenConstants";
import {TechniqueGlassDialog} from "../../components/TechniqueGlassDialog";
import {XQSelect} from "../../components/xq-ui/XQSelect";
import {XQToastNotice} from "../../components/xq-ui/XQToast";
import {ResultShell} from "../result-shell/ResultShell";
import type {QiMenNinePalaceBoardProps} from "../QiMenNinePalaceBoard";
import {buildCoreJinhanSnapshotText,isQimenCoreResult,normalizeQimenCoreResult} from "../../platform/qimen/corePan";
import {ResponsiveWorkbench} from "../../components/workbench/ResponsiveWorkbench";
import {useCompactViewport} from "../../pages/home/useCompactViewport";
import {JianChuFrame} from "./QiMenMatrixView";
import {QiMenJianChuCard} from "./QiMenJianChu";
import {formatJianChuLines} from "../../platform/calendar/jianChu";
type Cell={palaceNum:number;palaceName:string;isCenter:boolean;door:string;tianXing:string;
 tianGan?:string;diGan?:string;god?:string;
 jinhanDoorJi:string;jinhanStarJi:string;jinhanDir?:string;isXiShen?:boolean;isDaJi?:boolean};

const palaceKey=(name:string)=>String(name||"").replace(/宫$/,"").replace("离","離").replace("兑","兌");

type CaseRecord={id:string;name:string;savedAt:string;params:Record<string,unknown>;sourceFingerprint:{dayGz:string;pantype:string;menPai:string};snapshot:string;fullPan:unknown};
const CASE_KEY="horosa.qimen.jinhan.saved-cases.v1";
function readCases():CaseRecord[]{
 try{
  const parsed=JSON.parse(localStorage.getItem(CASE_KEY)||"[]");
  return Array.isArray(parsed)?parsed.filter((c:CaseRecord)=>c?.id&&c?.name&&c?.params&&c?.sourceFingerprint):[];
 }catch{return []}
}
function persistCases(cases:CaseRecord[]){localStorage.setItem(CASE_KEY,JSON.stringify(cases))}
export function QiMenJinhanNativeBoard({chart,onRecalculate,onSave,calculating,sidebarExtra,showMobileDrawer:propShowDrawer,setShowMobileDrawer:propSetShowDrawer}:QiMenNinePalaceBoardProps){
 const quick=useQiMenQuickFunctions({hasResult:Boolean(chart.result&&onSave),canPlot:Boolean(onRecalculate),calculating});
 const result=(chart.result||{}) as Record<string,any>;
 const pan=result.pan as {cells:Cell[];jinhan:Record<string,any>;options:Record<string,any>;
  algorithmProvenance?:string;sourceCalendar?:Record<string,any>;ganzhi?:Record<string,string>};
 // [task-27] 固定核心的 golden（金函）结果没有本地 pan → 用 platform/qimen/corePan 的纯字段归一结果。
 const corePan=isQimenCoreResult(result)?normalizeQimenCoreResult(result,{params:chart.params as any}):null;
 const effectivePan=(pan ?? corePan) as any;
 const jinhan=(effectivePan?.jinhan||{}) as Record<string,any>;
 const [selected,setSelected]=useState("坎");
 const [mobilePane,setMobilePane]=useState<"all"|"board"|"lens">("all");
 const [internalDrawer,setInternalDrawer]=useState(false);
 const showDrawer=propShowDrawer??internalDrawer;
 const setShowDrawer=propSetShowDrawer??setInternalDrawer;
 const phone=useCompactViewport("(max-width: 767px)");
 const medium=useCompactViewport("(max-width: 1280px)")&&!phone;
 const viewTabsId=useId();
 const [zoomed,setZoomed]=useState(false);
 const cells=(effectivePan?.cells||[]) as Cell[];
 const detail=cells.find(c=>palaceKey(c.palaceName)===selected);
 // 来源标识：Rust 原版全文 / 固定核心（engine-mode）/ JS 格式化——**核心盘绝不标成 Rust 原版**。
 const provenance=result.snapshotEngine==="rust-original-windows-jinhan"
  ?"Rust 金函全文"
  :(corePan?corePan.provenance:(pan?.algorithmProvenance||"JS 格式化"));
 const hasJinhanPan=Boolean(effectivePan?.jinhan&&cells.length===9&&provenance);
 // AI 快照：金函盘完整（jinhan + 九宫 + 明确 provenance）即注册；核心缺的字段写「未取数」。
 useEffect(()=>{
  if(!hasJinhanPan)return;
  const txt=(v:unknown)=>v===null||v===undefined||v===""?"未取数":`${v}`;
  const params=(chart.params||{}) as Record<string,any>;
  const timeText=params.date?`${params.date} ${params.time||""}`.trim():"未取数";
  const menPaiLabel=effectivePan?.options?.jinhanMenPaiLabel||jinhan.menPai;
  const lines=[
   `起局时间：${timeText}；算法来源：${provenance}`,
   `六十甲子：${txt(jinhan.dayGz)}日；${txt(jinhan.pantype)}盘；中宫：${txt(jinhan.center)}；门派：${txt(menPaiLabel)}`,
   `喜神方：${txt(jinhan.xiShen)}；大吉方：${txt(jinhan.daJiFang)}；吉时：${txt(jinhan.jiShi)}`,
   "九宫（门/星吉凶与方位）：",
   ...cells.slice().sort((a,b)=>a.palaceNum-b.palaceNum).map((c)=>
    `· ${c.palaceNum}宫·${txt(c.palaceName)}：${c.isCenter
      ?`中宫星 ${txt(c.tianXing)}（${txt(c.jinhanStarJi)}）`
      :`门 ${txt(c.door)}（${txt(c.jinhanDoorJi)}）；星 ${txt(c.tianXing)}（${txt(c.jinhanStarJi)}）`}${c.jinhanDir?`；方位 ${c.jinhanDir}`:""}${c.isXiShen?"；喜神方":""}${c.isDaJi?"；大吉方":""}`),
   `传本文字：${txt(jinhan.shiText)}`,
   ...formatJianChuLines(effectivePan?.jianChu),
  ];
  return registerAiSnapshot("qimen.jinhan",()=>({
   id:"qimen.jinhan",
   title:"奇门金函日家（六十甲子原版实算）",
   text:lines.join(String.fromCharCode(10)),
  }));
 },[result,cells,chart.params,hasJinhanPan,provenance]);
 const [caseName,setCaseName]=useState("金函日家案例");
 const [savedCases,setSavedCases]=useState<CaseRecord[]>(readCases);
 const [caseId,setCaseId]=useState("");
 const [notice,setNotice]=useState("");
 const [showSnapshot,setShowSnapshot]=useState(false);
 if(!hasJinhanPan)
  return <p role="alert">金函盘未完整返回（需 金函数据 + 九宫 + 明确来源）；拒绝使用模拟九宫。</p>;
 // Production Rust returns a source-verbatim Jinhan snapshot; use that
 // directly for display/export/archive. Retain JS formatting only for legacy
 // browser/offline results that have no certified native Rust text yet.
 const snapshot=typeof result.snapshotText==="string"&&result.snapshotEngine==="rust-original-windows-jinhan"
  ?result.snapshotText:(pan?.jinhan?buildDunJiaSnapshotText(pan):buildCoreJinhanSnapshotText(corePan));
 const selectedCase=savedCases.find(c=>c.id===caseId);
 const menPai=String(effectivePan?.options?.jinhanMenPai||jinhan.menPai||(corePan?"":"book"));
 const changeMenPai=(value:string)=>{
  if(!onRecalculate){setNotice("未连接起盘处理器，不能切换后伪造盘面。");return}
  if(value!=="book"&&value!=="shun")return;
  setNotice("按当前原始日期和时间重新排金函盘。");
  onRecalculate({...chart.params,
   options:{...((chart.params as any)?.options||{}),paiPanType:6,jinhanMenPai:value},
   paiPanType:6} as any);
 };
 const saveCase=()=>{
  if(!(chart.params as any)?.date||!(chart.params as any)?.time){setNotice("缺少原始公历日期和时间，不能形成可恢复案例。");return}
  const record:CaseRecord={
   id:String(Date.now())+"-"+String(savedCases.length),name:caseName.trim()||"金函日家案例",
   savedAt:new Date().toISOString(),params:JSON.parse(JSON.stringify(chart.params)),
   sourceFingerprint:{dayGz:String(jinhan?.dayGz||""),pantype:String(jinhan?.pantype||""),menPai},
   snapshot,fullPan:effectivePan
  };
  try{const next=[record,...savedCases].slice(0,100);persistCases(next);setSavedCases(next);setCaseId(record.id);setNotice("已保存完整盘、源文本及计算参数，可重算恢复。");onSave?.();}
  catch{setNotice("本机案例存储失败，未声明保存成功。")}
 };
 const restoreCase=()=>{
  if(!selectedCase){setNotice("没有选中的有效金函案例。");return}
  if(!onRecalculate){setNotice("当前无原生重新排盘回调，不能回放过期盘结果。");return}
  const opts=(selectedCase.params.options||{}) as Record<string,unknown>;
  if(Number(opts.paiPanType??selectedCase.params.paiPanType)!==6){setNotice("保存的不是金函日家盘，拒绝恢复。");return}
  setNotice("已读取案例，正在按保存的时空参数重新计算；不直接回放缓存盘面。");
  onRecalculate(JSON.parse(JSON.stringify(selectedCase.params)) as any);
 };
 const deleteCase=()=>{
  if(!selectedCase)return;
  try{const next=savedCases.filter(x=>x.id!==selectedCase.id);persistCases(next);setSavedCases(next);setCaseId("");setNotice("已删除选中案例。");}
  catch{setNotice("删除失败，本机存储未改变。")}
 };
 const exportSnapshot=()=>{
  const blob=new Blob([snapshot],{type:"text/plain;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  try{const a=document.createElement("a");a.href=url;a.download="金函日家-"+String(jinhan?.dayGz||"未取数")+"-"+menPai+".txt";document.body.appendChild(a);a.click();a.remove();setNotice("已生成金函完整盘文字文件。");}
  finally{URL.revokeObjectURL(url)}
 };

 const maps={tian:{} as Record<string,string>,di:{} as Record<string,string>,men:{} as Record<string,string>,xing:{} as Record<string,string>,shen:{} as Record<string,string>};
 for(const cell of cells){
  const key=palaceKey(cell.palaceName);
  maps.tian[key]=cell.tianGan||""; maps.di[key]=cell.diGan||"";
  maps.men[key]=cell.door?`${cell.door.replace(/门$/,"")}门`:"";
  maps.xing[key]=cell.tianXing||""; maps.shen[key]=cell.god||"";
 }
 const evaluations=evaluatePalaces({tianMap:maps.tian,diMap:maps.di,menMap:maps.men,xingMap:maps.xing,shenMap:maps.shen,
  zhiFuPalace:"",zhiShiPalace:"",xunKong:{},maXing:{}});
 const activeEvaluation=evaluations.find(e=>e.pKey===selected)||evaluations[0];
 const selectedFields=result.selected&&typeof result.selected==="object"?result.selected:{};
 const overview=<div aria-label="金函日家奇门判读" className="dunjia-card jinhan-overview">
  <h4>{PALACES_LUOSHU.find(item=>item.key===selected)?.name||"—"} · {detail?.jinhanDir||(detail?.isCenter?"中宫":"方位未取数")}</h4>
  <p>门：{detail?.isCenter?"中宫无门":detail?.door||"未取数"}{detail?.jinhanDoorJi?` · ${detail.jinhanDoorJi}`:""}</p>
  <p>星：{detail?.tianXing||"未取数"}{detail?.jinhanStarJi?` · ${detail.jinhanStarJi}`:""}</p>
  <p>起盘方式：日家·古籍金函系</p>
  <p>日干支：{jinhan.dayGz||"未取数"}（{jinhan.pantype||"未取数"}盘）</p>
  <p>八门排法：{effectivePan?.options?.jinhanMenPaiLabel||jinhan.menPai||"未取数"}</p>
  <p>中宫星：{jinhan.center||"未取数"}</p>
  <p>喜神方：{jinhan.xiShen||"未取数"}</p>
  <p>大吉方：{jinhan.daJiFang||"未取数"}</p>
  <p>吉时：{jinhan.jiShi||"未取数"}</p>
  {effectivePan?.lunarText&&<p>农历：{effectivePan.lunarText}</p>}
  <h4>十二时辰黄黑道</h4><p>{jinhan.shiText||"未取数"}</p>
  <QiMenJianChuCard value={effectivePan?.jianChu} />
 </div>;
 const palaceDetail=<div aria-label="金函八宫详情" className="dunjia-card jinhan-overview">
  <h4>{activeEvaluation.pm.name} · {detail?.jinhanDir||(detail?.isCenter?"中宫":activeEvaluation.pm.direction)}</h4>
  <p>门：{detail?.isCenter?"中宫无门":detail?.door||"未取数"}{detail?.jinhanDoorJi?` · ${detail.jinhanDoorJi}`:""}</p>
  <p>星：{detail?.tianXing||"未取数"}{detail?.jinhanStarJi?` · ${detail.jinhanStarJi}`:""}</p>
  {detail?.isXiShen&&<p>喜神方</p>}
  {detail?.isDaJi&&<p>大吉方</p>}
 </div>;
 const resolution=<div className="dunjia-card dunjia-card-body" role="status">
  金函盘未提供判断六害所需的完整天地奇仪和空亡数据，无法完整判断六害。
 </div>;
 const casePanel=<details className="dunjia-card jinhan-case-panel">
  <summary>案例与盘面文本</summary>
  <section aria-label="金函日家完整技法操作台" className="jinhan-case-controls">
   <p>数据来源：{provenance}</p>
   <XQSelect ariaLabel="金函日家门派" value={menPai} onChange={changeMenPai}
    options={[{value:"book",label:"书表直录（默认）"},{value:"shun",label:"全顺变体（休门北起顺布）"}]}/>
   <label>案例名称 <ShadcnInput unstyled aria-label="金函案例名称" value={caseName} onChange={e=>setCaseName(e.target.value)}/></label>
   <ShadcnButton unstyled type="button" onClick={saveCase}>保存完整金函案例</ShadcnButton>
   <XQSelect ariaLabel="已存金函案例" value={caseId} onChange={setCaseId} options={[
    {value:"",label:"选择已有案例"},...savedCases.map(c=>({value:c.id,label:`${c.name} · ${c.sourceFingerprint.dayGz} · ${c.sourceFingerprint.pantype}盘`}))]}/>
   <ShadcnButton unstyled type="button" onClick={restoreCase} disabled={!selectedCase}>原始时空重算恢复</ShadcnButton>
   <ShadcnButton unstyled type="button" onClick={deleteCase} disabled={!selectedCase}>删除案例</ShadcnButton>
   <ShadcnButton unstyled type="button" onClick={()=>setShowSnapshot(x=>!x)}>完整盘文本</ShadcnButton>
   <ShadcnButton unstyled type="button" onClick={exportSnapshot}>导出完整盘文本</ShadcnButton>
   <XQToastNotice message={notice} onConsumed={()=>setNotice("")} />
   {showSnapshot&&<ShadcnTextarea unstyled aria-label="金函日家完整盘文本" rows={12} readOnly value={snapshot}/>}
  </section>
 </details>;
 return <ResultShell kind="qimen" as="main" title={false} tools={false}
  rootClassName="qimen-nine-palace-suite horosa-dunjia-page jinhan-workbench" ariaLabel="金函日家奇门完整原生盘">
  {quick.quickFunctions}
  <Tabs unstyled value={mobilePane} onValueChange={value=>{if(value==="all"||value==="board"||value==="lens")setMobilePane(value)}} style={{display:"contents"}}>
  {!phone&&<div className="horosa-mobile-workbench-tabs">
   <TabsList unstyled activateOnFocus aria-label="奇门移动端视图切换" style={{display:"grid",gridColumn:"span 3",gridTemplateColumns:"repeat(3, minmax(0, 1fr))",gap:6}}>
   {([ ["all","✦ 全景视图"], ["board","☯ 九宫盘面"], ["lens","断语与克应"] ] as const).map(([key,label])=>
    <TabsTrigger unstyled key={key} value={key} id={`${viewTabsId}-tab-${key}`} aria-controls={`${viewTabsId}-panel`}
     className={`horosa-mobile-seg-btn ${mobilePane===key?"is-active":""}`}>{label}</TabsTrigger>)}
   </TabsList>
   <ShadcnButton unstyled type="button" className="horosa-mobile-seg-btn" onClick={()=>setShowDrawer(true)}>起局设置</ShadcnButton>
  </div>}
  <div style={medium?{minWidth:0}:{display:"contents"}} role={medium?"tabpanel":undefined} id={medium?`${viewTabsId}-panel`:undefined} aria-labelledby={medium?`${viewTabsId}-tab-${mobilePane}`:undefined}>
  <ResponsiveWorkbench desktopColumns="standard" title="遁甲" className="qimen-triple-layout horosa-dunjia-triple-layout horosa-dunjia-dual-layout pc-dunjia-workspace-grid"
   overlayClassName="qimen-nine-palace-suite qimen-mobile-overlay jinhan-workbench"
   settingsOpen={phone?showDrawer:undefined} onSettingsOpenChange={phone?setShowDrawer:undefined}
   settings={<aside data-workbench-settings="" className="pc-dunjia-settings-stage horosa-dunjia-settings-stage horosa-dunjia-input-panel">
    <QiMenSettingsSidebar ref={quick.settingsRef} onSavePendingChange={quick.setSavePending} chartParams={chart.params as any} chartResult={result} onRecalculate={onRecalculate} onSave={onSave} extra={sidebarExtra}/>
   </aside>}
   stage={<div className={`pc-dunjia-center-stage horosa-dunjia-center-stage horosa-dunjia-chart-panel qimen-board-wrapper horosa-dunjia-board-host ${!phone&&mobilePane==="lens"?"horosa-mobile-pane-hidden":""}`}>
    {phone&&<div className="qimen-mobile-chart-actions">{zoomed&&<span>左右滑动查看</span>}<ShadcnButton unstyled type="button" onClick={()=>setZoomed(value=>!value)}>{zoomed?"适合屏幕":"放大盘面"}</ShadcnButton></div>}
    <QiMenHeroStrip selected={selectedFields} zhiFuStarGong={[]} zhiShiMenGong={[]} zhiFuPalace="" zhiShiPalace=""
     xunKong={{}} maXing={{}} chartParams={chart.params as any}
     chartResult={{...result,pan:effectivePan,modeLabel:"日家·古籍金函系"}}/>
    <div className={`qimen-chart-viewport ${phone&&zoomed?"is-zoomed":""}`}><JianChuFrame ring={effectivePan?.jianChu}><div aria-label="金函日家奇门九宫" className="jinhan-palace-grid">
     {PALACES_LUOSHU.map(meta=>{
      const c=cells.find(cell=>palaceKey(cell.palaceName)===meta.key);
      return <ShadcnButton unstyled key={meta.key} type="button" aria-label={`金函${meta.name}`}
       aria-pressed={selected===meta.key} onClick={()=>setSelected(meta.key)} className="jinhan-palace-cell">
       <span className="jinhan-palace-direction">{c?.jinhanDir||(c?.isCenter?"中宫":meta.direction.split(" · ")[0])}</span>
       <span className="jinhan-palace-badges">{c?.isXiShen&&<span>喜神</span>}{c?.isDaJi&&<span>大吉</span>}</span>
       <span className="jinhan-palace-content">
        {!c?.isCenter&&<strong className={c?.jinhanDoorJi==="吉"?"is-auspicious":""}>{c?.door?`${c.door.replace(/门$/,"")}门`:"—"}</strong>}
        <strong className={c?.jinhanStarJi==="吉"?"is-auspicious":""}>{c?.tianXing||"—"}</strong>
       </span>
       <span className="jinhan-palace-name">{meta.name.replace(/宫$/,"")}{"一二三四五六七八九"[meta.number-1]}</span>
      </ShadcnButton>;
     })}
    </div></JianChuFrame></div>
    {onRecalculate && <div className="horosa-dunjia-board-tags">
      <ShadcnButton size="xs" variant="outline" type="button" aria-pressed={Boolean(effectivePan?.jianChu)}
        disabled={calculating} onClick={() => (quick.drawerSettingsRef.current ?? quick.settingsRef.current)?.setJianChu(!effectivePan?.jianChu)}>
        十二建星
      </ShadcnButton>
    </div>}
   </div>}
   details={<aside className={`pc-dunjia-info-stage horosa-dunjia-info-stage horosa-dunjia-info-panel ${!phone&&mobilePane==="board"?"horosa-mobile-pane-hidden":""}`}>
    <QiMenLensSidebar globalPatterns={evaluateGlobalPatterns(evaluations)} activeEvaluation={activeEvaluation}
     palaceEvaluations={evaluations} setSelectedPalace={setSelected} chartParams={chart.params as any}
     chartResult={{...result,pan:effectivePan}} selected={selectedFields} overviewContent={overview}
     palaceDetailContent={palaceDetail} resolutionContent={resolution} hideExtensions>
     {casePanel}
    </QiMenLensSidebar>
   </aside>}
  />
  </div>
  </Tabs>
  {!phone&&typeof document!=="undefined"&&<TechniqueGlassDialog open={showDrawer} label="遁甲设置抽屉" className="qimen-drawer-panel xy-workbench-side"
   backdropClassName="qimen-drawer-backdrop" onClose={()=>setShowDrawer(false)}>
   <QiMenSettingsSidebar ref={quick.drawerSettingsRef} onSavePendingChange={quick.setSavePending} chartParams={chart.params as any} chartResult={result} onRecalculate={onRecalculate} onSave={onSave}
    extra={sidebarExtra} isDrawerMode onCloseDrawer={()=>setShowDrawer(false)}/>
  </TechniqueGlassDialog>}
 </ResultShell>;
}

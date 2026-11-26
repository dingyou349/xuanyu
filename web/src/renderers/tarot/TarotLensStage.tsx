import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { revealWorkbenchTab } from "@/components/workbench/revealWorkbenchTab";
import React from "react";
import { Copy, Download } from "lucide-react";
import { SpreadPosition, TarotStats } from "./tarotTypes";
import { getCardSchoolVariant, getCardArtUrl } from "../tarotData";
import { XQSelect } from "../../components/xq-ui";
import { SOURCE_TABS, sourceTabsFor, sourceDeck, isReadingOnlyDeck,
  READING_ONLY_TEXT, type NativeStarqueTab, type NativeStarqueResult,
  type StarqueSettings } from "./starqueNativeContract";
import { StarqueSynthesis, StarqueMeanings, StarquePairs, StarqueLenormand,
  StarqueOpening, StarqueSpecialDraws,
  StarqueVerdict, StarqueBirthCards,
  StarqueVerdictProbe, StarqueTimingProbe, YESNO_MODE_LABEL } from "./StarqueNativeInsights";
import { drawOrientation, nativeCardKeywords, nativeCardName } from "./tarotCardFields";
import { TarotDailyCard } from "./TarotDailyCard";
import {
  supportsCore78FineGrained,
  supportsOpeningOfKeyFineGrained,
  supportsTimingFineGrained,
} from "../../platform/tarot/nativeFineGrained";

export interface TarotLensStageProps {
  activeTab: "overview" | "positions" | "meanings" | "synthesis" | "contrast" | "oracle";
  setActiveTab: (tab: "overview" | "positions" | "meanings" | "synthesis" | "contrast" | "oracle") => void;
  stats: TarotStats;
  activeCardPos: SpreadPosition;
  activeSchoolVariant: any;
  school: string;
  spread: SpreadPosition[];
  /** 日课(本机确定性今日牌)的牌组与生辰种子;缺省 rws/anon(原版 TarotMain.renderDaily 口径) */
  dailyDeckId?: string;
  dailySeed?: string;
  /** Current useReversals, passed through to the deterministic daily drawing. */
  dailyReversals?: boolean;
  native?:{result:NativeStarqueResult|null;previousResult?:NativeStarqueResult;selectedIdx:number;
    spreadId?:string;
    setSelectedIdx?:(idx:number)=>void;
    tab:NativeStarqueTab;setTab:(v:NativeStarqueTab)=>void;
    settings:StarqueSettings;
    changeSetting:<K extends keyof StarqueSettings>(key:K,value:StarqueSettings[K])=>void;
    clarifier:boolean;setClarifier:(v:boolean)=>void;
    busy?:boolean;
    exportTxt:()=>void;copyReport:()=>void;
    onOpenCardDetail?:(card:any)=>void};
}

function parseReportSections(report: string | undefined | null) {
  if (!report) return { sections: {} as Record<string, string>, tail: "" };
  const sections: Record<string, string> = {};
  const regex = /\[([^\]]+)\]\n?([\s\S]*?)(?=(?:\n\[[^\]]+\])|$)/g;
  let match;
  let lastIndex = 0;
  while ((match = regex.exec(report)) !== null) {
    const key = match[1].trim();
    const content = match[2].trim();
    sections[key] = content;
    lastIndex = regex.lastIndex;
  }
  let tail = "";
  if (lastIndex < report.length) {
    tail = report.slice(lastIndex).trim();
  }
  return { sections, tail };
}

function renderMarkdownTable(tableText: string) {
  const lines = tableText.split("\n").map(l => l.trim()).filter(Boolean);
  const tableLines = lines.filter(l => l.startsWith("|") && l.endsWith("|"));
  if (tableLines.length >= 2) {
    const parseCells = (line: string) =>
      line.split("|").slice(1, -1).map(c => c.trim());
    const headers = parseCells(tableLines[0]);
    const isDivider = (line: string) => /^\|(\s*:?-+:?\s*\|)+$/.test(line);
    const rows = tableLines.slice(1).filter(l => !isDivider(l)).map(parseCells);
    return (
      
        <SharedTable density="compact" containerProps={{"className":"tarot-integrated-table-wrapper"}} className="tarot-integrated-table">
          <thead>
            <tr>
              {headers.map((h, i) => (
                <th key={i}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr key={rIdx}>
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className={cell.includes("逆位") ? "tarot-cell-reversed" : ""}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </SharedTable>
      
    );
  }
  return (
    <div className="tarot-integrated-box">
      {lines.map((line, idx) => (
        <p key={idx} className="tarot-integrated-line">{line}</p>
      ))}
    </div>
  );
}

export function TarotLensStage({
  activeTab,
  setActiveTab,
  stats,
  activeCardPos,
  activeSchoolVariant,
  school,
  spread,
  dailyDeckId,
  dailySeed,
  dailyReversals,
  native,
}: TarotLensStageProps) {
  const tabsListRef = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const list = tabsListRef.current;
    const active = list?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (active && list) revealWorkbenchTab(active, list);
  }, [native?.tab, native?.spreadId, school]);
  if(native){
    // Keep the prior same-spread view mounted during a recalculation so that
    // editable fields retain focus and the scroll container retains its size.
    const pendingResult = native.result ? undefined : native.previousResult;
    const viewResult = native.result || pendingResult;
    const reading=viewResult?.reading;
    const draws=reading?.draws||[];
    const selected=draws[native.selectedIdx]||draws[0];
    const sourceReport=viewResult?.reportPreview;
    const { sections, tail } = parseReportSections(sourceReport);
    const nativeSection=(name:string)=>{
      const i=sourceReport?.indexOf("["+name+"]")??-1;
      if(i<0||!sourceReport)return null;
      const next=sourceReport.indexOf("\n[",i+1);
      return sourceReport.slice(i,next<0?undefined:next);
    };
    let tabDeck = null;
    try { tabDeck = sourceDeck(reading?.deckId || school); } catch { tabDeck = null; }
    const currentReading = reading && reading.deckId === tabDeck?.id ? reading : null;
    const visibleTabs = tabDeck
      ? sourceTabsFor(tabDeck, currentReading, native.spreadId)
      : SOURCE_TABS;
    const tab: NativeStarqueTab = visibleTabs.some(item => item.key === native.tab)
      ? native.tab : "overview";
    const readingOnly = tabDeck ? isReadingOnlyDeck(tabDeck.id) : false;
    const isTarot = tabDeck?.caps.readingMethod === "tarot";
    // Structured fields are native Rust output. Full-report endpoints carry
    // them on the wrapper; reading-only endpoints carry them on the reading.
    const structured = viewResult?.structured || null;
    const structuredSummary = reading?.summary || structured?.summary || null;
    const structuredVerdict = reading?.verdict || structured?.verdict || null;
    const structuredBirth = reading?.birthCards || structured?.birthCards || null;
    const verdictLines = (sections["定局"] || nativeSection("定局"))?.split("\n") ?? [];
    const clarifierText = verdictLines.find(line => /^澄清牌[:：]/.test(line))?.replace(/^澄清牌[:：]\s*/, "");
    const timingLine = verdictLines.find(line => /^计时(?:\(|[:：])/.test(line));
    const clarifier = structured?.clarifier;
    const canExport = Boolean(native.result?.reportPreview) && !native.busy;
    const verdictBundle = structuredVerdict ? {
      verdict: structuredVerdict,
      quint: reading?.quint || structured?.quint || structuredVerdict.quint || null,
      timing: reading?.timing || structured?.timing || null,
      comboHints: reading?.comboHints || structured?.comboHints || null,
    } : null;
    const timing = reading?.timing || structured?.timing;
    const timingEntries: string[] = Array.isArray(timing?.lines) && timing.lines.length
      ? timing.lines : timingLine?.replace(/^计时(?:\([^)]*\))?[:：]\s*/, "").split(" ｜ ") ?? [];
    const showReversals = tabDeck ? tabDeck.caps.reversals !== false : true;
    const showDignities = tabDeck?.caps.dignities === true;
    const summaryOverview = (summary: any) => {
      if (!summary) return "未取数";
      const parts: string[] = [];
      if (typeof summary.total === "number") parts.push(`共 ${summary.total} 张`);
      if (typeof summary.majors === "number") parts.push(`大牌 ${summary.majors}`);
      if (typeof summary.courts === "number") parts.push(`宫廷 ${summary.courts}`);
      if (typeof summary.reversed === "number") parts.push(`逆位 ${summary.reversed}`);
      if (summary.domElementCn || summary.domElement) {
        parts.push(`主导 ${summary.domElementCn || summary.domElement}`);
      }
      if (typeof summary.total === "number" && summary.total > 0 &&
        typeof summary.majors === "number") {
        parts.push(`大牌占比 ${Math.round(100 * summary.majors / summary.total)}%`);
      }
      return parts.join(" · ") || "未取数";
    };
    return <Tabs unstyled render={<aside />} className={"tarot-lens-stage tarot-native-lens" + (native.busy ? " is-calculating" : "")} data-workbench-inspector="pane" aria-label="牌阵研算透镜" value={tab} onValueChange={value => native.setTab(value as NativeStarqueTab)}>
      <div className="tarot-lens-top-bar">
        <div className="tarot-reader-toolbar flex flex-wrap items-center justify-between gap-1">
          <h3 className="tarot-reader-title">牌阵判读</h3>
          <div className="tarot-lens-actions-bar">
            <ShadcnButton variant="ghost" size="xs" type="button" disabled={!canExport} onClick={native.copyReport}>
              <Copy aria-hidden="true" data-icon="inline-start" />复制报告
            </ShadcnButton>
            <ShadcnButton variant="ghost" size="xs" type="button" disabled={!canExport} onClick={native.exportTxt}>
              <Download aria-hidden="true" data-icon="inline-start" />导出 TXT
            </ShadcnButton>
          </div>
        </div>
        <TabsList ref={tabsListRef} unstyled activateOnFocus className="tarot-lens-tabs" aria-label="透镜视角切换">
          {visibleTabs.map(item=><TabsTrigger unstyled key={item.key} value={item.key}
            className={"lens-tab-btn"+(tab===item.key?" active":"")}>{item.label}</TabsTrigger>)}
        </TabsList>
      </div>
      {pendingResult && <p role="status" className="tarot-native-empty">
        {native.busy ? "正在更新，当前显示上次结果。" : "更新未完成，当前显示上次结果。"}
      </p>}

      {draws.length > 1 && (tab === "overview" || tab === "positions" || tab === "meanings") && (
        <RadioGroup<number> className="tarot-lens-draws-strip flex" aria-label="已抽牌位快速切换"
          value={native.selectedIdx} onValueChange={value => native.setSelectedIdx?.(value)}>
          {draws.map((d: any, i: number) => {
            const isSel = native.selectedIdx === i;
            const pLabel = d.position?.label || `牌位${i + 1}`;
            const cName = d.card?.name_cn || d.card?.name_en || "";
            const orientMark = d.crossed ? "×" : d.isReversed ? "↓" : "↑";
            return (
              <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
                key={`lens-draw-${i}`}
                value={i}
                aria-label={`${i + 1} ${pLabel}，${cName}（${drawOrientation(d)}）`}
                className={`lens-draw-chip ${isSel ? "is-active" : ""}`}
              >
                {`${i + 1} ${pLabel} ${orientMark}`}
              </RadioGroupItem>
            );
          })}
        </RadioGroup>
      )}

      {visibleTabs.map(item => (
      <TabsContent unstyled key={item.key} value={item.key} keepMounted className="tarot-lens-content">
      {item.key === tab && <>
        {/* 日课是纯本机技法（原版 renderDaily），不依赖 Rust 排盘：即便未抽牌也必须可看今日牌 */}
        {tab==="daily"&&<div className="lens-pane horosa-tab-pane-transition">
          <TarotDailyCard deckId={dailyDeckId||"rws"} baseSeed={dailySeed}
            reversals={dailyReversals} reversalMode={native.settings.reversalMode} />
          {/* Rust 报告的「日课」段落若存在则并列展示，不丢原生日课数据 */}
          {(sections["日课"]||nativeSection("日课"))&&<div className="tarot-integrated-report-card">
            <div className="tarot-integrated-header">✦ 原生日课段落（Rust 报告）</div>
            <div className="tarot-integrated-body">
              {String(sections["日课"] || nativeSection("日课"))
                .split("\n").map((line, idx) => (
                  <p key={idx} className="tarot-integrated-line">{line}</p>
                ))}
            </div>
          </div>}
        </div>}
        {tab!=="daily"&&(!reading?<p className="tarot-native-empty">正在等待 Rust 排盘与判读。</p>:<div
          className="lens-pane tarot-native-reading horosa-tab-pane-transition"
          key={tab}>
          {tab==="overview"&&<>
            <h5 className="lens-sub-title">牌阵直断 · {draws.length} 张</h5>
            {reading.settings?.question && <p>所问：{reading.settings.question}</p>}
            {draws.length ? (
              <div className="starque-overview-draws">
                {draws.map((draw:any,index:number)=>{
                  const row=viewResult?.displayRows?.[index];
                  const keywords=(row && row.cardId===draw.cardId ? row.meaning.split("、")
                    : nativeCardKeywords(draw.card,draw.isReversed===true)).slice(0,4).join("、");
                  return <p key={`overview-draw-${index}`}>
                    <b>{draw.position?.label||index+1}</b>：
                    <ShadcnButton unstyled type="button" className="tarot-card-name-link"
                      onClick={()=>native.onOpenCardDetail?.(draw.card)}>
                      {row && row.cardId===draw.cardId ? row.nameCn : nativeCardName(draw.card)}
                    </ShadcnButton>
                    （{drawOrientation(draw)}）{keywords?`— ${keywords}`:""}
                  </p>;
                })}
              </div>
            ) : <p className="tarot-native-empty">尚未抽牌</p>}
            <StarqueSpecialDraws reading={reading}/>
            <section className="starque-overview-summary" aria-label="综合断语">
              <h5 className="lens-sub-title">综合断语</h5>
              {sections["综合断语"]
                ? <ul>{sections["综合断语"].split(/[；\n]/).filter(Boolean).map((line, idx) => <li key={idx}>{line}</li>)}</ul>
                : <p>{summaryOverview(structuredSummary)}</p>}
            </section>
            {sections["牌阵综览"] && (
              <div className="tarot-integrated-report-card">
                <div className="tarot-integrated-header">✦ 牌阵综览</div>
                <div className="tarot-integrated-body">
                  {sections["牌阵综览"].split("\n").map((line, idx) => (
                    <p key={idx} className="tarot-integrated-line">{line}</p>
                  ))}
                </div>
              </div>
            )}
            {tail && <div className="tarot-integrated-tail-note">{tail}</div>}
          </>}
          {tab==="positions"&&<div>
            <h5 className="lens-sub-title">牌位象征与时空流转</h5>
            
              <SharedTable density="compact" containerProps={{"className":"starque-positions-table-wrap"}} className="starque-positions-table">
                <thead><tr><th>位置</th><th>牌</th><th>正逆</th><th>含义</th></tr></thead>
                <tbody>
                  {draws.map((draw:any,index:number)=><tr key={`position-${index}`}>
                    <td>{draw.position?.i??index+1}. {draw.position?.label||`牌位${index+1}`}</td>
                    <td>
                      <ShadcnButton unstyled type="button" className="tarot-card-name-link"
                        onClick={()=>native.onOpenCardDetail?.(draw.card)}>
                        {nativeCardName(draw.card)}{draw.card?.symbol?` ${draw.card.symbol}`:""}
                      </ShadcnButton>
                      {draw.overlay?.card ? <div className="starque-overlay-row">
                        盖：{nativeCardName(draw.overlay.card)}（{drawOrientation(draw.overlay)}）
                      </div> : null}
                    </td>
                    <td className={draw.isReversed?"is-reversed":""}>{drawOrientation(draw)}</td>
                    <td>{draw.position?.meaning||"—"}</td>
                  </tr>)}
                </tbody>
              </SharedTable>
            
            <StarqueSpecialDraws reading={reading}/>
            {sections["逐牌详解"] && (
              <div className="tarot-integrated-report-card">
                <div className="tarot-integrated-header">✦ 逐牌详解</div>
                {renderMarkdownTable(sections["逐牌详解"])}
              </div>
            )}
          </div>}
          {tab==="meanings"&&<>
            {selected?.card && native.onOpenCardDetail && <ShadcnButton variant="outline" size="sm" type="button"
              onClick={()=>native.onOpenCardDetail?.(selected.card)}>单卡百科</ShadcnButton>}
            <StarqueMeanings
            key={`meanings-${reading.seed}-${reading.spreadType}`}
            draws={draws} deckId={reading.deckId}
            displayRows={viewResult?.displayRows}
            showReversals={showReversals} showCorrespondence={isTarot}
            showDignities={showDignities} onOpenDetail={native.onOpenCardDetail}
            nativeMeaning={supportsCore78FineGrained(reading.deckId)
              ? { settings: reading.settings || native.settings } : null}/>
          </>}
          {tab==="synthesis"&&<>
            <StarqueSynthesis summary={structuredSummary} readingOnly={readingOnly}
              deckTitle={reading.deckTitle}/>
            {sections["综合断语"] && (
              <div className="tarot-integrated-report-card">
                <div className="tarot-integrated-header">✦ 综合断语分析</div>
                <div className="tarot-integrated-body">
                  {sections["综合断语"].split("\n").map((line, idx) => (
                    <p key={idx} className="tarot-integrated-line">{line}</p>
                  ))}
                </div>
              </div>
            )}
          </>}
          {tab==="pairs"&&<>
            <StarquePairs pairs={reading.pairs}/>
            {sections["对读"] && (
              <div className="tarot-integrated-report-card">
                <div className="tarot-integrated-header">✦ 对读原生断语</div>
                <div className="tarot-integrated-body">
                  {sections["对读"].split("\n").map((line, idx) => (
                    <p key={idx} className="tarot-integrated-line">{line}</p>
                  ))}
                </div>
              </div>
            )}
          </>}
          {tab==="lenormand"&&<StarqueLenormand value={reading.lenormand}/>}
          {tab==="ook"&&<>
            <StarqueOpening key={`ook-${reading.seed}-${reading.spreadType}`} deckId={reading.deckId}
              value={reading.ook} nativeContext={
              supportsOpeningOfKeyFineGrained(reading.deckId)
                && (reading.spreadType || native.spreadId) === "opening_of_key"
                ? {
                  deckId: reading.deckId,
                  seed: typeof reading.seed === "string" ? reading.seed : "",
                  sigId: typeof reading.significator?.cardId === "number"
                    ? reading.significator.cardId : null,
                  table: (reading.settings || native.settings)?.ookTable === "sephira"
                    ? "sephira" : "standard",
                  includeBlank: (reading.settings || native.settings)?.includeBlank === true,
                }
                : undefined
            }/>
            {sections["开钥"] && (
              <div className="tarot-integrated-report-card">
                <div className="tarot-integrated-header">✦ 开钥原生推演报告</div>
                <div className="tarot-integrated-body">
                  {sections["开钥"].split("\n").map((line, idx) => (
                    <p key={idx} className="tarot-integrated-line">{line}</p>
                  ))}
                </div>
              </div>
            )}
          </>}
          {tab==="birthcards"&&<div className="tarot-native-fields">
            <div className="tarot-report-settings grid grid-cols-2 gap-2">
              {(["year","month","day","refYear"] as const).map(key=><label
                className="setting-field" key={key}>
                <span>{({year:"出生年",month:"出生月",day:"出生日",refYear:"参考流年"})[key]}</span>
                <ShadcnInput unstyled type="number" className="tarot-input-text"
                  value={native.settings.birth[key]}
                  min={1} max={key==="month"?12:key==="day"?31:9999}
                  onChange={e=>native.changeSetting("birth",{
                    ...native.settings.birth,[key]:e.target.value,
                  })}/>
              </label>)}
            </div>
            {sections["生命牌"] || nativeSection("生命牌") ? (
              <div className="tarot-integrated-report-card">
                <h4 className="tarot-integrated-header">生命牌结果</h4>
                <div className="tarot-integrated-body">
                  {String(sections["生命牌"] || nativeSection("生命牌"))
                    .split("\n").map((line, idx) => (
                      <p key={idx} className="tarot-integrated-line">{line}</p>
                    ))}
                </div>
              </div>
            ) : <StarqueBirthCards value={structuredBirth}/>}
          </div>}
          {tab==="verdict"&&<div className="tarot-native-fields tarot-verdict-fields">
            <div className="tarot-report-settings grid grid-cols-2 gap-2">
              <XQSelect label="定局法" value={native.settings.verdictMode}
                onChange={v=>native.changeSetting("verdictMode",v)}
                groups={[
                  { header: "通行五法", options: ["majority","orientation","single","numeric","polarity"].map(value=>({value,label:YESNO_MODE_LABEL[value]})) },
                  { header: "进阶三法", options: ["weighted_center","anchor","single3"].map(value=>({value,label:YESNO_MODE_LABEL[value]})) },
                ]}/>
              <XQSelect label="精华牌口径" value={native.settings.quintMode}
                onChange={v=>native.changeSetting("quintMode",v)}
                options={[{value:"standard",label:"通行"},{value:"fool22",label:"愚人二十二"}]}/>
              <XQSelect label="计时法" value={native.settings.timingMethod}
                onChange={v=>native.changeSetting("timingMethod",v)}
                options={[{value:"suit_unit",label:"花色单位"},
                  {value:"major_number",label:"大牌数字"},
                  {value:"major_zodiac",label:"大牌星座"},
                  {value:"decan_full",label:"旬星全谱"},
                  {value:"ace_hunt",label:"翻至王牌"}]}/>
              {native.settings.timingMethod==="major_number"&&<XQSelect
                label="计时单位" value={native.settings.timingUnit}
                onChange={v=>native.changeSetting("timingUnit",v)}
                options={["天","周","月"].map(v=>({value:v,label:v}))}/>}
            </div>
            <div className="tarot-integrated-report-card tarot-verdict-result">
              <div className="tarot-integrated-header">定局推演</div>
              <div className="tarot-integrated-body">
                {verdictLines.length ? <>
                  {verdictLines.filter(line=>!/^澄清牌[:：]/.test(line) && line!==timingLine).map((line, idx) => (
                    <React.Fragment key={idx}>
                      <p className="tarot-integrated-line">{line}</p>
                      {idx===0 && structuredVerdict?.note && <p className="tarot-integrated-line">{structuredVerdict.note}</p>}
                    </React.Fragment>
                  ))}
                </> : verdictBundle ? <StarqueVerdict structured={verdictBundle}/> : (
                  <p className="tarot-integrated-line">
                    {readingOnly
                      ? `${READING_ONLY_TEXT}；定局未取数。`
                      : "原生报告未提供 [定局] 段落，未取数。"}
                  </p>
                )}
              </div>
            </div>
            {verdictLines.length > 0 && timingEntries.length > 0 && <section className="tarot-integrated-report-card" aria-label="计时结果">
              <h4 className="tarot-integrated-header">计时结果{timing?.label ? ` · ${timing.label}` : ""}</h4>
              <div className="tarot-integrated-body">
                {timingEntries.map((line, idx)=><p className="tarot-integrated-line" key={idx}>{line}</p>)}
              </div>
              <small>传统计时法以一年内的问题为限。</small>
            </section>}
            <section className="tarot-clarifier tarot-integrated-report-card" aria-label="澄清牌">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="tarot-integrated-header">澄清牌</h4>
                <ShadcnButton variant="outline" size="sm" type="button" aria-expanded={native.clarifier}
                  disabled={native.busy || draws.length === 0} onClick={()=>native.setClarifier(!native.clarifier)}>
                  {native.clarifier ? "收起澄清牌" : "抽一张澄清牌"}
                </ShadcnButton>
              </div>
              {native.clarifier && <div className="tarot-integrated-body" aria-live="polite">
                {clarifier ? <>
                  <strong>{clarifier.name}</strong>
                  <p className="tarot-integrated-line">{clarifier.meaning}</p>
                </> : <p className="tarot-integrated-line">
                  {clarifierText || (native.busy ? "正在补抽…" : "当前牌阵暂无澄清牌。")}
                </p>}
              </div>}
            </section>
            {supportsCore78FineGrained(reading.deckId) && <StarqueVerdictProbe
              key={`verdict-${reading.seed}-${reading.spreadType}`}
              draws={draws} settings={reading.settings || native.settings}/>}
            {supportsTimingFineGrained(reading.deckId) && typeof reading.seed === "string"
              && <StarqueTimingProbe
                key={`timing-${reading.seed}-${reading.spreadType}`}
                seed={reading.seed} deckId={reading.deckId}
                spreadType={reading.spreadType || native.spreadId || "three"}
                settings={reading.settings || native.settings}/>}
          </div>}
        </div>)}
        {sourceReport && !pendingResult ? (
          <details className="tarot-raw-report-drawer">
            <summary className="tarot-raw-report-summary">
              <span>查看完整报告文本</span>
            </summary>
            <div className="tarot-raw-report-body">
              <ShadcnTextarea unstyled
                readOnly
                aria-label="完整报告"
                rows={4}
                value={sourceReport}
              />
            </div>
          </details>
        ) : native.result ? (
          <p className="tarot-native-empty">此牌阵没有完整报告。</p>
        ) : null}
      </>}
      </TabsContent>
      ))}
    </Tabs>;
  }
  const legacyTabs = [['overview', '总览'], ['positions', '牌位'], ['meanings', '牌义'], ['synthesis', '综合'], ['contrast', '对读'], ['oracle', '定局']] as const;
  return (
    <Tabs unstyled render={<aside />} className="tarot-lens-stage" data-workbench-inspector="pane" aria-label="牌阵研算透镜" value={activeTab} onValueChange={value => setActiveTab(value as TarotLensStageProps["activeTab"])}>
      <TabsList unstyled activateOnFocus className="tarot-lens-tabs" aria-label="透镜视角切换">
        {legacyTabs.map(([value, label]) =>
          <TabsTrigger unstyled key={value} value={value} className={`lens-tab-btn ${activeTab === value ? "active" : ""}`}>{label}</TabsTrigger>)}
      </TabsList>

      {legacyTabs.map(([value]) => (
      <TabsContent unstyled key={value} value={value} keepMounted className="tarot-lens-content">
      {value === activeTab && <>
        {/* Tab 1: 总览 (严格对齐 PC 端 牌阵直断 & 综合量化统计) */}
        {activeTab === "overview" && (
          <div
            className="lens-pane overview-pane"
          >
            <div className="overview-hero-card">
              <div className="hero-eyebrow">✦ 牌阵直断核心势能</div>
              <h4 className="hero-title">
                主导元素:{stats.dominantElement} · {stats.majorPercent}% 大阿尔卡纳主线
              </h4>
              <p className="hero-desc">
                以理智清晰的思维界限开启，当下虽陷入暂时性抉择僵局，但终将迎来重大觉醒与神圣清算。
              </p>
            </div>

            <div className="overview-stats-grid">
              <div className="stat-card">
                <span className="stat-label">大阿尔卡纳</span>
                <strong className="stat-val">{stats.major} 张 ({stats.majorPercent}%)</strong>
              </div>
              <div className="stat-card">
                <span className="stat-label">宫廷牌</span>
                <strong className="stat-val">{stats.court} 张</strong>
              </div>
              <div className="stat-card">
                <span className="stat-label">正位 / 逆位</span>
                <strong className="stat-val">{stats.upright} 正 / {stats.reversed} 逆</strong>
              </div>
              <div className="stat-card">
                <span className="stat-label">阴阳极性</span>
                <strong className="stat-val">阳 {stats.yang} / 阴 {stats.yin}</strong>
              </div>
            </div>

            <div className="overview-elements-bar">
              <div className="elem-chip fire">火 {stats.fire} (权杖)</div>
              <div className="elem-chip water">水 {stats.water} (圣杯)</div>
              <div className="elem-chip air">风 {stats.air} (宝剑)</div>
              <div className="elem-chip earth">土 {stats.earth} (星币)</div>
            </div>
            <div className="elem-summary-note">
              主导：{stats.dominantElement} · 警示：{stats.lackingText}
            </div>
          </div>
        )}

        {/* Tab 2: 牌位 */}
        {activeTab === "positions" && (
          <div
            className="lens-pane positions-pane"
          >
            <h5 className="lens-sub-title">牌位象征与时空流转</h5>
            <div className="active-pos-card">
              <span className="pos-badge">{activeCardPos.positionLabel}</span>
              {getCardArtUrl(activeCardPos.card, school) && (
                <div className="lens-card-art-preview">
                  <img
                    src={getCardArtUrl(activeCardPos.card, school)!}
                    alt={activeSchoolVariant.nameZh}
                    className={`lens-thumb-img ${activeCardPos.isReversed ? "is-reversed" : ""}`}
                    loading="lazy"
                  />
                </div>
              )}
              <h4>
                {activeSchoolVariant.nameZh} ({activeCardPos.isReversed ? "逆位" : "正位"})
              </h4>
              <p className="pos-desc">
                {activeCardPos.isReversed
                  ? activeCardPos.card.reversedReading
                  : activeCardPos.card.uprightReading}
              </p>
              <div className="pos-keywords-wrap">
                {(activeCardPos.isReversed
                  ? activeCardPos.card.reversedKeywords
                  : activeCardPos.card.uprightKeywords
                ).map((kw, i) => (
                  <span key={i} className="kw-tag">
                    {kw}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: 牌义 */}
        {activeTab === "meanings" && (
          <div
            className="lens-pane meanings-pane"
          >
            <h5 className="lens-sub-title">完整古典牌义与对应系统</h5>
            <div className="meaning-detail-box">
              {getCardArtUrl(activeCardPos.card, school) && (
                <div className="lens-card-art-preview">
                  <img
                    src={getCardArtUrl(activeCardPos.card, school)!}
                    alt={activeSchoolVariant.nameZh}
                    className="lens-thumb-img"
                    loading="lazy"
                  />
                </div>
              )}
              <div className="meaning-meta-row">
                <span>
                  <strong>元素:</strong> {activeCardPos.card.element}
                </span>
                <span>
                  <strong>天象对应:</strong> {activeCardPos.card.astrologyCorrespond}
                </span>
              </div>
              <div className="reading-block">
                <h6>【正位释义】</h6>
                <p>{activeCardPos.card.uprightReading}</p>
                <div className="kw-line">
                  {activeCardPos.card.uprightKeywords.join(" · ")}
                </div>
              </div>
              <div className="reading-block">
                <h6>【逆位释义】</h6>
                <p>{activeCardPos.card.reversedReading}</p>
                <div className="kw-line">
                  {activeCardPos.card.reversedKeywords.join(" · ")}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: 综合 */}
        {activeTab === "synthesis" && (
          <div
            className="lens-pane synthesis-pane"
          >
            <h5 className="lens-sub-title">四大元素能量天平</h5>
            <ul className="synthesis-points">
              <li>
                <strong>四大元素配比:</strong> 火({stats.fire})、水({stats.water})、风({stats.air})、土({stats.earth})。{stats.dominantElement}能量占上风。
              </li>
              <li>
                <strong>阴阳动力学:</strong> 阳性外显动力 {stats.yang}，阴性内蕴感受 {stats.yin}。
                {stats.yang > stats.yin
                  ? "偏向主动开创、向外表达与理性突破。"
                  : stats.yin > stats.yang
                    ? "偏向内在沉淀、情感直觉与稳固防御。"
                    : "阴阳势能势均力敌，处于平衡调和态。"}
              </li>
              <li>
                <strong>大阿尔卡纳比重 ({stats.majorPercent}%):</strong>{" "}
                {stats.majorPercent >= 50
                  ? "受命运与大周期的不可抗力影响显著，具有重大人生里程碑性质。"
                  : "更多聚焦于当下的具体事务处理与微观心智交互。"}
              </li>
            </ul>
          </div>
        )}

        {/* Tab 5: 对读 */}
        {activeTab === "contrast" && (
          <div
            className="lens-pane contrast-pane"
          >
            <h5 className="lens-sub-title">牌阵能量脉络对读</h5>
            {spread.length >= 2 ? (
              <>
                <p>
                  <strong>{spread[0]?.positionLabel} ➔ {spread[1]?.positionLabel}:</strong>{" "}
                  从《{getCardSchoolVariant(spread[0].card, school).nameZh}》的经历与既有心智模式，流向当前《{getCardSchoolVariant(spread[1].card, school).nameZh}》的现状焦点，表明在理性认知与现实抉择中存在深刻的心理承接。
                </p>
                {spread.length >= 3 && (
                  <p>
                    <strong>{spread[1]?.positionLabel} ➔ {spread[2]?.positionLabel}:</strong>{" "}
                    若能妥善化解当下《{getCardSchoolVariant(spread[1].card, school).nameZh}》的课题，势能将顺利导向《{getCardSchoolVariant(spread[2].card, school).nameZh}》的觉醒与升华。
                  </p>
                )}
              </>
            ) : (
              <p>单张神谕模式，聚焦于核心意象的深度洞察与当下启示。</p>
            )}
          </div>
        )}

        {/* Tab 6: 定局 */}
        {activeTab === "oracle" && (
          <div
            className="lens-pane oracle-pane"
          >
            <h5 className="lens-sub-title">神谕定局与行动箴言</h5>
            <blockquote className="oracle-quote">
              “凡事皆有其时。倾听内在真理之利剑，莫在犹豫与回避中消磨心力；宇宙正吹响变革的号角，顺应天道召唤即可破局而生。”
            </blockquote>
            <div className="action-advice-list">
              <div>✦ 保持思维的透明与界限清晰，拒绝模糊拖延。</div>
              <div>✦ 直面两难抉择，摘下自我蒙蔽的眼罩。</div>
              <div>✦ 拥抱即将到来的重大清算与升级契机。</div>
            </div>
          </div>
        )}
      </>}
      </TabsContent>
      ))}
    </Tabs>
  );
}

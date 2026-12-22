import { HeluoPeriodTable, heluoJieQiLabel, HELUO_MONTH_JIE, type HeluoPeriodRow, type HeluoVerseDictEntry } from "./HeluoPeriodTable";
import { Bookmark, Check, Copy, Sparkles } from "lucide-react";
import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Button } from "@/components/ui/button";
import { ShuSuanInspectorPane } from "./ShuSuanInspectorPane";
import { ShuSuanReadingLinks } from "./ShuSuanReadingLinks";
import { ShuSuanCorpusNote } from "./ShuSuanVerseCard";
import { ShuSuanEditorialMasthead } from "./ShuSuanEditorialMasthead";
import { copyPlainText, makeShuSuanBookmarkId, useShuSuanBookmarks } from "./shusuanBookmarks";
import { askShuSuanVerse, computeNominalAge } from "./shusuanDisplayHelpers";
import { useId, useState } from "react";
import verses from "../../ai/original/shusuan/data/heluoTiaowen.json";
import { guaRelations, periodLiShu, wangShuai, seasonFit, isXiongPair } from "../../ai/original/shusuan/heluoLocal.js";
import { Gua64 } from "../../platform/liuyao/GuaConst.js";
import type { HeluoGuaData, HeluoResult } from "./heluoNativeModel";
import "./nanji-workbench.css";
import "./heluo-workbench.css";

interface HeluoWangShuai {
  low?: { wuxing?: string; state?: string };
  up?: { wuxing?: string; state?: string };
}
interface HeluoEnergyItem {
  gua?: string;
  present?: boolean;
}
interface HeluoJudgement {
  extras?: {
    season?: string;
    jianDuan?: string;
    shuLi?: { tian?: unknown; di?: unknown };
    sanhou?: string;
    xiaoxi?: { gua?: string; monthLabel?: string };
    bianYi?: string;
    benWei?: string[];
    duiXian?: { hu?: string; fu?: string };
    duiHou?: { hu?: string; fu?: string };
  };
  jiNian?: { huangdi?: number | string; yuan?: string; yunNo?: number | string; ganzhi?: string };
  mingGe?: { jiCount?: number; xiongCount?: number; jiGe?: string; xiongGe?: string; jiHit?: string[]; xiongHit?: string[] };
  shiJi?: { hitCount?: number; hit?: string[] };
  judge?: {
    yuan?: { tian?: HeluoEnergyItem; di?: HeluoEnergyItem };
    fanYuan?: { tian?: HeluoEnergyItem; di?: HeluoEnergyItem };
    huagong?: unknown;
    fanhua?: unknown;
    deSheng?: boolean | null;
    deTime?: boolean | null;
    deTi?: HeluoEnergyItem;
    erShu?: { tian?: unknown; tianState?: unknown; di?: unknown; diState?: unknown };
    yuanTang?: { dangWei?: boolean; youYing?: boolean; heLi?: boolean };
    xie?: boolean | null;
  };
  classify?: { primary?: string; severity?: string[] };
  wangX?: HeluoWangShuai | null;
  wangH?: HeluoWangShuai | null;
  seasonFit?: { season?: string; tian?: unknown; di?: unknown } | null;
  shun?: { label?: string };
  zhong?: unknown;
}
type Level = "segment" | "year" | "month" | "day";
const dictionary = verses as Record<string, HeluoVerseDictEntry>;
const show = (value: unknown) => value == null || value === "" ? "—" : String(value);
const yuanRank = (pos: unknown) => ({5:"上吉（五最尊）",2:"次吉（二得中）",3:"中平（三四）",4:"中平（三四）",1:"下（初上位卑）",6:"下（初上位卑）"} as Record<string,string>)[String(pos)] || "—";
const qiState = (gua: HeluoWangShuai | null | undefined) => gua ? "内"+show(gua.low?.wuxing)+show(gua.low?.state)+"/外"+show(gua.up?.wuxing)+show(gua.up?.state) : "—";
const lineName = (lines: unknown, pos: unknown) => {
  const n = Number(pos);
  if (!Array.isArray(lines) || n < 1 || n > 6 || ![0, 1].includes(lines[n - 1])) return "—";
  const sign = lines[n - 1] ? "九" : "六";
  return n === 1 ? `初${sign}` : n === 6 ? `上${sign}` : `${sign}${["", "", "二", "三", "四", "五"][n]}`;
};
const verdict = (row: HeluoPeriodRow) => (row.gua ? dictionary[row.gua]?.yao?.[String(row.pos)]?.verdict : undefined) || "—";
const trigramByBits: Record<string, string> = { "111":"乾", "110":"兌", "101":"離", "100":"震", "011":"巽", "010":"坎", "001":"艮", "000":"坤" };
const naJiaGan: Record<string, string[]> = { 乾:["甲","壬"], 坤:["乙","癸"], 震:["庚","庚"], 巽:["辛","辛"], 坎:["戊","戊"], 離:["己","己"], 艮:["丙","丙"], 兌:["丁","丁"] };
const relatives: Record<string, string> = { 父母:"父",兄弟:"兄",官鬼:"官",妻财:"財",妻財:"財",子孙:"子",子孫:"子" };
function naJia(lines: number[], pos: number) {
  const gua = (Gua64 as Array<{value?:number[];yaoname?:string[]}>).find(g =>
    g.value?.length === 6 && g.value.every((value, i) => value === lines[i]));
  const entry = gua?.yaoname?.[pos - 1];
  if (!entry) return "";
  const trigram = trigramByBits[lines.slice(pos <= 3 ? 0 : 3, pos <= 3 ? 3 : 6).join("")];
  const stem = naJiaGan[trigram]?.[pos <= 3 ? 0 : 1] || "";
  let relation = entry.slice(2), tail = "";
  if (/[世应應]$/.test(relation)) { tail = relation.slice(-1).replace("應", "应"); relation = relation.slice(0, -1); }
  return `${relatives[relation] || relation}${stem}${entry[0]}${tail ? ` ${tail}` : ""}`;
}

function GuaCard({ id, title, gua, summary }: { id: string; title: string; gua: HeluoGuaData; summary?: { hu?: string; fu?: string } }) {
  const [copied, setCopied] = useState(false);
  const { isBookmarked, toggleBookmark } = useShuSuanBookmarks();
  const source = (gua.name ? dictionary[gua.name] : undefined) || {};
  const yao = source.yao?.[String(gua.yuan)] || {};
  const lines: number[] = Array.isArray(gua.lines) ? gua.lines : [];
  const yuanLabel = lineName(lines, gua.yuan);
  const verseSummary = [source.gist, yao.yaoci, yao.detail].filter(Boolean).join("；") || show(gua.name);
  const headingLabel = `${title} · ${show(gua.name)}`;
  const bookmarkId = makeShuSuanBookmarkId({
    schoolLabel: "河洛理数",
    title: headingLabel,
    code: yuanLabel,
    verse: verseSummary,
  });
  const starred = Boolean(gua.name) && isBookmarked(bookmarkId);
  return (
    <SharedCard as="section" size="sm" id={id} tabIndex={-1} className={`${INFO_CARD} nanji-info-card heluo-gua shusuan-reading-section`} aria-label={title}>
      <SharedSectionHeader title={<>{title}</>} titleAs="h3" />
      <div className="heluo-gua-top">
        <div className="heluo-lines" aria-label={`${gua.name}六爻`}>
          {[...lines].map((line, i) => ({ line, pos: i + 1 })).reverse().map(({ line, pos }) => (
            <div className={pos === gua.yuan ? "heluo-line is-yuan" : "heluo-line"} key={pos}>
              <span className="heluo-najia">{naJia(lines, pos)}</span>
              <span className={line ? "heluo-mark yang" : "heluo-mark yin"} aria-hidden="true" />
              <span>
                {lineName(lines, pos)}
                {pos === gua.yuan && <strong className="heluo-yuan-label"> · 元堂</strong>}
              </span>
            </div>
          ))}
        </div>
        <div>
          <div className="heluo-gua-head-row">
            <strong>
              {show(gua.name)}　{show(source.verdict)}
            </strong>
            {gua.name ? (
              <div className="shusuan-verse-actions">
                <button
                  type="button"
                  className="shusuan-verse-action-btn is-revealable"
                  data-active={copied ? "true" : undefined}
                  aria-label={`复制 ${title}`}
                  onClick={async () => {
                    const ok = await copyPlainText(`河洛理数 · ${headingLabel}（元堂 ${yuanLabel}）：${verseSummary}`);
                    if (ok) {
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 1600);
                    }
                  }}
                >
                  {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                  <span className={copied ? undefined : "shusuan-verse-btn-label"}>{copied ? "已复制" : "复制"}</span>
                </button>
                <button
                  type="button"
                  className="shusuan-verse-action-btn is-bookmark-quiet"
                  data-active={starred ? "true" : undefined}
                  aria-pressed={starred}
                  aria-label={starred ? `取消摘录 ${title}` : `摘录 ${title}`}
                  onClick={() =>
                    toggleBookmark({
                      schoolLabel: "河洛理数",
                      title: headingLabel,
                      code: yuanLabel,
                      verse: verseSummary,
                    })
                  }
                >
                  <Bookmark size={12} aria-hidden="true" fill={starred ? "currentColor" : "none"} />
                </button>
                <button
                  type="button"
                  className="shusuan-verse-ask-btn"
                  title={`问灵枢译解「${headingLabel}」`}
                  aria-label={`灵枢译解 ${title}`}
                  onClick={() =>
                    askShuSuanVerse({
                      schoolLabel: "河洛理数",
                      heading: `${headingLabel}（元堂 ${yuanLabel}）`,
                      verse: verseSummary,
                    })
                  }
                >
                  <Sparkles size={11} aria-hidden="true" />
                  <span>译解</span>
                </button>
              </div>
            ) : null}
          </div>
          <p>元堂 · {yuanLabel}</p>
          <p>{show(source.gist)}</p>
          {summary && <p>互卦 {show(summary.hu)} · 覆卦 {show(summary.fu)}</p>}
        </div>
      </div>
      <details>
        <summary>经文（卦义·卦辞·总诀）</summary>
        {[source.meaning, source.guaci, source.zongjue].filter(Boolean).map((s, i) => <p key={i}>{s}</p>)}
      </details>
      <h4>
        {show(gua.name)} · {yuanLabel}　{show(yao.verdict)}
      </h4>
      {([
        ["易经爻辞", yao.yaoci],
        ["摘要", yao.detail],
        ["诗歌", yao.shige],
        ["易经爻辞推命", source.mingtiao?.[title.startsWith("先天") ? "xiantian" : "houtian"]],
      ] as Array<[string, string | undefined]>).map(([label, text]) =>
        text ? (
          <div className="heluo-verse" key={label}>
            <span>{label}</span>
            <p>{text}</p>
          </div>
        ) : null,
      )}
    </SharedCard>
  );
}

function InfoCard({ id, title, rows }: { id?: string; title: string; rows: Array<[string, unknown]> }) {
  return <SharedCard as="section" size="sm" id={id} tabIndex={id ? -1 : undefined}
    className={`${INFO_CARD} nanji-info-card${id ? " shusuan-reading-section" : ""}`}><SharedSectionHeader title={<>{title}</>} titleAs="h3" /><dl>
    {rows.map(([label, value]) => <SharedKeyValueRow as="div" key={label} label={<>{label}</>} value={<>{show(value)}</>} />)}
  </dl></SharedCard>;
}

export interface HeluoViewProps {
  native: HeluoResult | null;
  busy: boolean;
  error: string;
  showDays: boolean;
  birthDate?: string;
  onRetry: () => void;
  onSegment: (n: number) => void;
  onYear: (n: number) => void;
  onMonth: (n: number) => void;
  onDay: (n: number) => void;
}

export function HeluoReferenceMain({ native, busy, error, showDays, birthDate, onRetry, onSegment, onYear, onMonth, onDay }: HeluoViewProps) {
  const sectionId = useId();
  const [expanded, setExpanded] = useState<number | null>(null);
  const [showMonths, setShowMonths] = useState(false);
  const [showMonthDays, setShowMonthDays] = useState(false);
  const [level, setLevel] = useState<Level>("segment");
  const [openKey, setOpenKey] = useState("");
  const nominalAge = computeNominalAge(birthDate);
  if (!native) return <div className="heluo-state" aria-busy={busy}>
    {busy ? <p role="status">正在计算河洛命盘…</p> : error ? <p role="alert">{error} <Button size="sm" onClick={onRetry} variant="outline" type="button">重试</Button></p>
      : <p role="status">请填写完整出生日期、时间和时区。</p>}
  </div>;
  const reading = native.reading, selection = native.selected, all = native.daYun.all;
  const judgement: HeluoJudgement = native.analysisStatus === "verified" && native.judgement ? (native.judgement as HeluoJudgement) : {};
  const extra = judgement.extras || {}, ji = judgement.jiNian || {}, ge = judgement.mingGe || {};
  const shiji = judgement.shiJi || {}, judge = judgement.judge || {};
  const sectionText = native.texts[level];
  const x = reading.xian || {}, h = reading.hou || {};
  const wangX = (judgement.wangX ?? (extra.season ? wangShuai(x.name, extra.season) : null)) as HeluoWangShuai | null;
  const wangH = (judgement.wangH ?? (extra.season ? wangShuai(h.name, extra.season) : null)) as HeluoWangShuai | null;
  const liShu = (row: HeluoPeriodRow) => {
    if (native.analysisStatus !== "verified" || !judge.yuan || !judge.fanYuan || !judge.huagong || !judge.fanhua || !Array.isArray(row.lines)) return "—";
    const relations = (guaRelations(row.lines, reading) as string[]).filter(item => !item.includes("即"));
    const items = periodLiShu(row.lines, judge) as Array<{text:string}>;
    return [...relations, ...items.map(item => item.text)].join(" · ") || "—";
  };
  const overview: Array<[string, unknown]> = [
    ["纪年", ji.huangdi != null ? `黄帝 ${ji.huangdi} 年 · ${ji.yuan || ""}${ji.yunNo || ""}运 · ${ji.ganzhi || ""}` : "—"],
    ["简断", extra.jianDuan], ["数理（适中带）", `天数 ${show(reading.tian)} · ${show(extra.shuLi?.tian)}　地数 ${show(reading.di)} · ${show(extra.shuLi?.di)}`],
    ["数名", [judgement.classify?.primary,...(judgement.classify?.severity || [])].filter(Boolean).join(" · ")], ["气运", extra.sanhou],
    ["值月消息卦", extra.xiaoxi?.gua ? `${show(extra.xiaoxi.monthLabel)}月建${show(native.birth?.fourPillars.month?.slice(1))} · ${extra.xiaoxi.gua}` : "—"],
    ["元气化工", judge.yuan ? `天元 ${show(judge.yuan.tian?.gua)} · 地元 ${show(judge.yuan.di?.gua)} · 化工 ${show(native.solarTerm?.hg?.join("、"))}` : "—"],
    ["先后天八卦变化", extra.bianYi], ["五命", [native.birth?.fourPillars.year && native.birth.fourPillars.year+"生人",native.birth?.yearNaYin,...(extra.benWei || [])].filter(Boolean).join(" · ")],
    ["元堂爻位", lineName(x.lines,x.yuan)+" · "+yuanRank(x.yuan)],
    ["卦气旺衰", wangX || wangH ? "先天 "+qiState(wangX)+" · 后天 "+qiState(wangH) : null],
    ["命局对体",Array.isArray(x.lines) && Array.isArray(h.lines) ? isXiongPair(x.lines,h.lines) || "—" : null],
    ["命格", ge.jiCount != null ? `吉${ge.jiCount}/12 ${show(ge.jiGe)}　凶${ge.xiongCount}/12 ${show(ge.xiongGe)}` : "—"],
    ["十吉", shiji.hitCount != null ? `${shiji.hitCount}/10　${(shiji.hit || []).join("、")}` : "—"],
  ];
  const currentSegIndex = nominalAge != null
    ? all.findIndex((row) => nominalAge >= Number(row.ageStart) && nominalAge <= Number(row.ageEnd))
    : -1;
  const fp = native.birth?.fourPillars;
  return <>
    <ShuSuanEditorialMasthead
      title="河洛理数"
      badge={`${show(reading.gender)}命`}
      pillars={
        fp?.year
          ? [
              { label: "年柱", value: show(fp.year) },
              { label: "月柱", value: show(fp.month) },
              { label: "日柱", value: show(fp.day) },
              { label: "时柱", value: show(fp.hour) },
            ]
          : undefined
      }
    />
    <div className="heluo-heading">
      <span className="heluo-twin-eyebrow">先后天本命对卦</span>
      <strong>{show(x.name)} ⇄ {show(h.name)}</strong>
      <dl className="shusuan-telemetry-strip heluo-twin-metrics">
        <div className="shusuan-telemetry-item" data-accent="true">
          <dt>天数</dt>
          <dd className="xy-telemetry-num">{show(reading.tian)}（{show(reading.tianGua)}）</dd>
        </div>
        <div className="shusuan-telemetry-item">
          <dt>地数</dt>
          <dd className="xy-telemetry-num">{show(reading.di)}（{show(reading.diGua)}）</dd>
        </div>
        <div className="shusuan-telemetry-item">
          <dt>元堂</dt>
          <dd>{lineName(x.lines, x.yuan)} · {yuanRank(x.yuan)}</dd>
        </div>
        {wangX || wangH ? (
          <div className="shusuan-telemetry-item">
            <dt>卦气</dt>
            <dd>先天{qiState(wangX)} / 后天{qiState(wangH)}</dd>
          </div>
        ) : null}
      </dl>
    </div>
    <ShuSuanReadingLinks label="河洛盘面章节" items={[
      { id: sectionId + "-xian", label: "先天卦" }, { id: sectionId + "-hou", label: "后天卦" },
      { id: sectionId + "-period", label: "大限流年" }, { id: sectionId + "-overview", label: "起卦详情" },
    ]} />
    {native.analysisStatus && native.analysisStatus !== "verified" && <p role="note">当前出生参数的节气与命运判断暂不可用，以下仅展示已取得的选运结果。</p>}
    <div className="heluo-gua-pair heluo-codex-hero">
      <GuaCard id={sectionId + "-xian"} title="先天卦（本命）" gua={x} summary={extra.duiXian} />
      <GuaCard id={sectionId + "-hou"} title="后天卦" gua={h} summary={extra.duiHou} />
    </div>
    <SharedCard as="section" size="sm" id={sectionId + "-period"} tabIndex={-1} className={`${INFO_CARD} nanji-info-card heluo-period shusuan-reading-section`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SharedSectionHeader title="大限（岁运）" titleAs="h3" />
        {currentSegIndex >= 0 ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setExpanded(currentSegIndex);
              setShowMonths(false);
              setShowMonthDays(false);
              setLevel("segment");
              onSegment(currentSegIndex);
            }}
          >
            定位当限（第{currentSegIndex + 1}大限 · {nominalAge}岁）
          </Button>
        ) : null}
      </div>
      <p className="shusuan-result-subtitle">阳爻 9 年、阴爻 6 年。点行读爻辞，点箭头展开流年、流月和流日。</p>
      <HeluoPeriodTable label="河洛大限表" headers={["年龄","卦","动爻","阴阳·吉凶"]} rows={all} level="segment" openKey={openKey} setOpenKey={setOpenKey} lineName={lineName} reading={reading}
        rowKey={row=>[row.ageStart,row.gua,row.pos].join("|")}
        cells={row=>{
          const isCurrent = nominalAge != null && nominalAge >= Number(row.ageStart) && nominalAge <= Number(row.ageEnd);
          return <><td>{row.ageStart}–{row.ageEnd}{isCurrent ? <em className="shusuan-current-age-badge">当限</em> : null}</td><td>{show(row.gua)}</td><td>{lineName(row.lines,row.pos)}</td><td>{row.yang ? "阳9" : "阴6"} {verdict(row)}</td></>;
        }}
        drill={(_row,index)=><Button size="sm" aria-label={(expanded===index ? "收起" : "展开")+"第"+(index+1)+"大限"} aria-expanded={expanded===index} onClick={()=>{
          if(expanded===index){setExpanded(null);setShowMonths(false);setShowMonthDays(false);return;}
          setExpanded(index);setShowMonths(false);setShowMonthDays(false);setLevel("segment");onSegment(index);
        }} variant="outline" type="button">{expanded===index ? "▴" : "▾"}</Button>} />
      {expanded != null && Number(selection.selection.segmentIndex)===expanded && <>
        <h4>第{expanded+1}大限 · 流年</h4>
        <HeluoPeriodTable label={"第"+(expanded+1)+"大限流年"} headers={["岁","年·干支","卦","爻","理数"]} rows={selection.years} level="year" openKey={openKey} setOpenKey={setOpenKey} lineName={lineName} reading={reading}
          rowKey={row=>[expanded,row.age,row.gua,row.pos].join("|")}
          cells={row=><><td>{show(row.age)}</td><td>{show(row.ganzhi)}<small className="heluo-jieqi">{row.year ? row.year+"年"+(heluoJieQiLabel(Number(row.year),"立春") ? " · 立春 "+heluoJieQiLabel(Number(row.year),"立春") : "") : ""}</small></td>
            <td>{show(row.gua)}</td><td>{lineName(row.lines,row.pos)} {verdict(row)}</td><td>{liShu(row)}</td></>}
          drill={(row,i)=>{const active=showMonths && Number(selection.selection.yearIndex)===i;return <Button size="sm" aria-label={(active ? "收起" : "展开")+String(row.year ?? "")+"年流月"} aria-expanded={active} onClick={()=>{
            setShowMonths(!active);setShowMonthDays(false);setLevel("year");if(!active)onYear(i);
          }} variant="outline" type="button">{active ? "▴" : "▾"}</Button>;}} />
        {showMonths && <><h4>流月</h4>
          <HeluoPeriodTable label="河洛流月表" headers={["月","流月卦","动爻","理数","旺衰"]} rows={selection.months} level="month" openKey={openKey} setOpenKey={setOpenKey} lineName={lineName} reading={reading}
            rowKey={(row,i)=>[expanded,selection.year?.year,selection.year?.age,i,row.gua,row.pos].join("|")}
            cells={row=>{const zhi=row.zhi || "";const season=({寅:"春",卯:"春",辰:"春",巳:"夏",午:"夏",未:"夏",申:"秋",酉:"秋",戌:"秋",亥:"冬",子:"冬",丑:"冬"} as Record<string,string>)[zhi];
              const ws=(season && row.gua ? wangShuai(row.gua,season) : null) as HeluoWangShuai | null;
              const year=Number(selection.year?.year || selection.years[Number(selection.selection.yearIndex)]?.year);
              const term=HELUO_MONTH_JIE[zhi] || "",stamp=heluoJieQiLabel(zhi==="丑" ? year+1 : year,term);
              return <><td>{show(row.label)}月 {show(row.zhi)}{stamp && <small className="heluo-jieqi">{term} {stamp}</small>}</td><td>{show(row.gua)}</td><td>{lineName(row.lines,row.pos)}</td><td>{liShu(row)}</td><td>{ws ? show(ws.low?.state)+"/"+show(ws.up?.state) : "—"}</td></>;}}
            drill={(row,i)=>{const active=showMonthDays && Number(selection.selection.month)===i+1;return <Button size="sm" aria-label={show(row.label)+"月 "+show(row.zhi)} aria-expanded={active} onClick={()=>{
              setShowMonthDays(!active);setLevel("month");if(!active)onMonth(i+1);
            }} variant="outline" type="button">{active ? "▴" : "▾"}</Button>;}} />
        </>}
        {showDays && showMonthDays && <><h4>流日</h4><p>此处为河洛拟制流日，不等同实际农历日。</p>
          <HeluoPeriodTable label="河洛流日表" headers={["日","流日卦","动爻","理数"]} rows={selection.days} level="day" openKey={openKey} setOpenKey={setOpenKey} lineName={lineName} reading={reading}
            rowKey={(row,i)=>[expanded,selection.year?.year,selection.month?.month,i,row.gua,row.pos].join("|")}
            cells={(row,i)=><><td>第{i+1}日</td><td>{show(row.gua)}</td><td>{lineName(row.lines,row.pos)}</td><td>{liShu(row)}</td></>}
            drill={(row,i)=><Button size="sm" aria-label={"第"+(i+1)+"日"} onClick={()=>{setLevel("day");onDay(i+1);setOpenKey("day:"+[expanded,selection.year?.year,selection.month?.month,i,row.gua,row.pos].join("|"));}} variant="outline" type="button">查看</Button>} />
        </>}
        {sectionText && <div className="heluo-selected-verse"><h4>{show(sectionText.gua)} · 第{show(sectionText.pos)}爻</h4>
          <p>{show(sectionText.yao?.yaoci)}</p><p>{show(sectionText.yao?.detail)}</p></div>}
      </>}
    </SharedCard>
    <details className="heluo-details-disclosure" id={sectionId + "-overview"} open>
      <summary className="heluo-details-summary">
        <span>起卦详情（{overview.length} 项理数参数）</span>
        <span className="text-xs font-normal text-xy-text-muted">点击可收起</span>
      </summary>
      <div className="heluo-overview-grid mt-2">
        <InfoCard title="起卦详情" rows={overview} />
      </div>
    </details>
    <ShuSuanCorpusNote extra="「数理（适中带）」以天 25–40 / 地 30–50 判定得中；右栏「二数（对25/30基线）」以严格 25/30 基线判定过与不足" />
  </>;
}

export function HeluoReferenceInspector({ native, manualPillars }: { native: HeluoResult | null; manualPillars?: {year:string;month:string;day:string;hour:string} }) {
  const reading = native?.reading || {}, pillars = native?.birth?.fourPillars || manualPillars;
  const j: HeluoJudgement = native?.analysisStatus === "verified" && native.judgement ? (native.judgement as HeluoJudgement) : {};
  const judge = j.judge || {}, extra = j.extras || {};
  const seasonal = (j.seasonFit ?? (extra.season ? seasonFit(reading.tian, reading.di, extra.season) : null)) as { season?: string; tian?: unknown; di?: unknown } | null;
  const energy = (item: HeluoEnergyItem | undefined) => item ? `${show(item.gua)}（${item.present ? "命卦有" : "命卦无"}）` : "—";
  const cards: Array<[string, Array<[string, unknown]>]> = [
    ["四柱", [["年柱", pillars?.year], ["月柱", pillars?.month], ["日柱", pillars?.day], ["时柱", pillars?.hour]]],
    ["起卦", [["天数", `${show(reading.tian)} → ${show(reading.tianGua)}`], ["地数", `${show(reading.di)} → ${show(reading.diGua)}`],
      ["先天卦", reading.xian?.name ? reading.xian.name+"（"+lineName(reading.xian.lines,reading.xian.yuan)+"）" : null], ["后天卦", reading.hou?.name ? reading.hou.name+"（"+lineName(reading.hou.lines,reading.hou.yuan)+"）" : null], ["节气",(native?.solarTerm?.houLabel || extra.sanhou || "")+(native?.solarTerm?.tuyong ? " · 土用" : "")]]],
    ["卦气", [["天元气", energy(judge.yuan?.tian)], ["地元气", energy(judge.yuan?.di)],
      ["反天元", energy(judge.fanYuan?.tian)], ["反地元", energy(judge.fanYuan?.di)],
      ["化工", native?.solarTerm?.hg?.join("、")], ["反化工", native?.solarTerm?.fh?.join("、")]]],
    ["得失 · 二数 · 元堂", [["得势", judge.deSheng == null ? null : judge.deSheng ? "是" : "否"],
      ["得时", judge.deTime == null ? null : judge.deTime ? "是" : "否"], ["得体", energy(judge.deTi)],
      ["顺逆", j.shun?.label], ["元堂", lineName(reading.xian?.lines,reading.xian?.yuan)+" · "+yuanRank(reading.xian?.yuan)],
      ["众宗",j.zhong],["二数（对25/30基线）",judge.erShu ? "天"+show(judge.erShu.tian)+"（"+show(judge.erShu.tianState)+"） · 地"+show(judge.erShu.di)+"（"+show(judge.erShu.diState)+"）" : null],
      ["元堂判格",judge.yuanTang ? (judge.yuanTang.dangWei ? "当位" : "不当位")+" · "+(judge.yuanTang.youYing ? "有应" : "无应")+" · "+(judge.yuanTang.heLi ? "顺气" : "逆气") : null],
      ["叶格",judge.xie == null ? null : judge.xie ? "叶" : "不叶"],
      ["时令顺逆",seasonal ? show(seasonal.season)+"宜 · 天"+show(seasonal.tian)+" 地"+show(seasonal.di) : null]]],
    ["断验", [["时令", extra.season],["吉格",j.mingGe?.jiHit?.join("、")],["凶格",j.mingGe?.xiongHit?.join("、")], ["十吉", j.shiJi?.hitCount == null ? null : `${j.shiJi.hitCount}/10 ${(j.shiJi.hit || []).join("、")}`],
      ["纪年", j.jiNian?.huangdi == null ? null : `黄帝 ${j.jiNian.huangdi} 年 · ${j.jiNian.yuan}${j.jiNian.yunNo}运 · ${j.jiNian.ganzhi}`]]],
  ];
  return (
    <ShuSuanInspectorPane
      subtitle="河洛理数 · 先后天与卦气"
      tabsAriaLabel="河洛信息页签"
      activeKey="pan"
      onChange={() => {}}
      hideSingleTab
      items={[
        {
          key: "pan",
          label: "命盘",
          children: (
            <div className="nanji-overview" aria-label="河洛命盘信息">
              {cards.map(([title, rows]) => <InfoCard key={title} title={title} rows={rows} />)}
            </div>
          ),
        },
      ]}
    />
  );
}

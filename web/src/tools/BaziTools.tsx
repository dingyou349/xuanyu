import { Button } from "@/components/ui/button";
import { useEffect, useMemo, useRef, useState } from "react";
import { Solar } from "lunar-javascript";
import { TextInput, FieldSelect } from "../components/shared";
import { BaziMonthTime, SixtyJiaZi } from "../platform/zeri/ZWConst.js";
import { buildLocalBaziResult } from "../platform/zeri/baziLunarLocal.js";
import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from "../platform/yizhangjing/dayBoundary.js";
import { GLOBAL_SETTINGS_EVENT } from "../shell/globalSettings";
import { copyToClipboard } from "../platform/tauriBridge";
import { yieldToMain } from "../platform/yieldToMain";

type Pillars = { year: string; month: string; day: string; time: string };
const EMPTY: Pillars = { year: "", month: "", day: "", time: "" };
const options = (items: string[]) => [{ value: "", label: "请选择" }, ...items.map(value => ({ value, label: value }))];

function PillarFields({ value, onChange }: { value: Pillars; onChange: (value: Pillars) => void }) {
  const months: string[] = value.year ? BaziMonthTime.month[value.year[0]] || [] : [];
  const times = validTimes(value.day);
  return <div className="small-tool-fields small-tool-pillars">
    <FieldSelect label="年柱" value={value.year} searchable options={options(SixtyJiaZi)} onChange={year => onChange({ ...value, year, month: "" })} />
    <FieldSelect label="月柱" value={value.month} searchable options={options(months)} onChange={month => onChange({ ...value, month })} />
    <FieldSelect label="日柱" value={value.day} searchable options={options(SixtyJiaZi)} onChange={day => onChange({ ...value, day, time: "" })} />
    <FieldSelect label="时柱" value={value.time} searchable options={options(times)} onChange={time => onChange({ ...value, time })} />
  </div>;
}

const complete = (value: Pillars) => Object.values(value).every(Boolean);
const BRANCHES = "子丑寅卯辰巳午未申酉戌亥";

/** Search representative wall-clock times in each matching 60-year cycle, then verify every result with the chart engine. */
type DayRules = { after23: number; lateZi: number };
const currentDayRules = (): DayRules => ({ after23: defaultAfter23NewDay(), lateZi: defaultLateZiHourUseNextDay() });
function validTimes(day: string, rules: DayRules = currentDayRules()): string[] {
  if (!day) return [];
  const result: string[] = [...(BaziMonthTime.time[day[0]] || [])];
  const index = SixtyJiaZi.indexOf(day);
  if (index >= 0 && rules.after23 === 1 && rules.lateZi === 0) {
    const previous = SixtyJiaZi[(index + 59) % 60];
    const late = BaziMonthTime.time[previous[0]]?.[0];
    if (late && !result.includes(late)) result.push(late);
  }
  return result;
}
export async function findBaziCandidates(want: Pillars, fromYear: number, direction: "past" | "future", count: number, cancelled: () => boolean = () => false, rules: DayRules = currentDayRules()): Promise<string[]> {
  if (!complete(want) || !Number.isInteger(fromYear) || fromYear < 1 || fromYear > 9999 || !Number.isInteger(count) || count < 1 || count > 3) {
    throw new Error("请选择四柱、1 至 9999 年的起始年份及 1 至 3 个结果。");
  }
  const yearIndex = SixtyJiaZi.indexOf(want.year), dayIndex = SixtyJiaZi.indexOf(want.day), branch = BRANCHES.indexOf(want.month[1]), timeBranch = BRANCHES.indexOf(want.time[1]);
  if (yearIndex < 0 || dayIndex < 0 || branch < 0 || timeBranch < 0 || !(BaziMonthTime.month[want.year[0]] || []).includes(want.month) || !validTimes(want.day, rules).includes(want.time)) {
    throw new Error("四柱组合无效。");
  }
  const years = Array.from({ length: 9998 }, (_, i) => i + 1).filter(year => ((year - 4 - yearIndex) % 60 + 60) % 60 === 0);
  if (direction === "past") years.reverse();
  const results: string[] = [], { after23, lateZi } = rules;
  for (const year of years) {
    if (cancelled()) return [];
    if (direction === "past" && year > fromYear || direction === "future" && year + 1 < fromYear) continue;
    const month = branch === 0 ? 12 : branch === 1 ? 1 : branch;
    const calendarYear = year + (branch === 1 ? 1 : 0);
    if (calendarYear < 1 || calendarYear > 9999) continue;
    const first = Solar.fromYmd(calendarYear, month, 1);
    const firstIndex = SixtyJiaZi.indexOf(first.getLunar().getDayInGanZhiExact2());
    const indexes = timeBranch === 0 && after23 ? [dayIndex, (dayIndex + 59) % 60] : [dayIndex];
    const matching: string[] = [];
    for (const targetIndex of indexes) {
      const offset = (targetIndex - firstIndex + 60) % 60;
      if (offset > 45) continue;
      const day = first.next(offset), candidateYear = day.getYear();
      if (candidateYear < 1 || candidateYear > 9999 || (direction === "past" ? candidateYear > fromYear : candidateYear < fromYear)) continue;
      const hours = timeBranch === 0 ? [0, 23] : [timeBranch * 2];
      for (const hour of hours) {
        const solar = Solar.fromYmdHms(day.getYear(), day.getMonth(), day.getDay(), hour, 30, 0), lunar = solar.getLunar();
        if (lunar.getYearInGanZhiExact() !== want.year || lunar.getMonthInGanZhiExact() !== want.month) continue;
        const date = solar.toYmd(), time = `${String(hour).padStart(2, "0")}:30:00`;
        try {
          const result = buildLocalBaziResult({ date, time, zone: "+08:00", lon: "120e00", lat: "0n00", timeAlg: 1, gender: 1, after23NewDay: after23, lateZiHourUseNextDay: lateZi });
          const cols = result?.bazi?.fourColumns;
          if (cols && cols.year?.ganzi === want.year && cols.month?.ganzi === want.month && cols.day?.ganzi === want.day && cols.time?.ganzi === want.time) matching.push(`${date} ${time.slice(0, 5)}`);
        } catch { /* Out-of-range lunar values are skipped. */ }
      }
    }
    matching.sort();
    if (direction === "past") matching.reverse();
    for (const item of matching) if (!results.includes(item)) results.push(item);
    if (results.length >= count) break;
    await yieldToMain();
  }
  return results.slice(0, count);
}

export function InverseBaziTool({ onApplyChartTime }: { onApplyChartTime?: (dateTime: string, gender: number) => void } = {}) {
  const [pillars, setPillars] = useState<Pillars>(EMPTY), [year, setYear] = useState(String(new Date().getFullYear()));
  const [direction, setDirection] = useState<"past" | "future">("past"), [count, setCount] = useState("1");
  const [gender, setGender] = useState(1);
  const [resultRules, setResultRules] = useState<DayRules | null>(null);
  const [results, setResults] = useState<string[] | null>(null), [status, setStatus] = useState(""), [running, setRunning] = useState(false);
  const request = useRef(0);
  const invalidate = () => { request.current++; setRunning(false); setResults(null); setResultRules(null); setStatus(""); };
  useEffect(() => {
    const changed = () => { request.current++; setRunning(false); setResults(null); setResultRules(null); setStatus("全局日界设置已改变，请重新查找。"); };
    window.addEventListener(GLOBAL_SETTINGS_EVENT, changed);
    return () => { request.current++; window.removeEventListener(GLOBAL_SETTINGS_EVENT, changed); };
  }, []);
  const search = async () => {
    const id = ++request.current; setRunning(true); setResults(null); setStatus("");
    const rules = currentDayRules();
    try {
      const found = await findBaziCandidates(pillars, Number(year), direction, Number(count), () => id !== request.current, rules);
      if (id === request.current) { setResultRules(rules); setResults(found); if (!found.length) setStatus("在本地支持的年份内没有找到匹配时刻。"); }
    } catch (e) { if (id === request.current) setStatus(e instanceof Error ? e.message : String(e)); }
    finally { if (id === request.current) setRunning(false); }
  };
  const firstLuck = useMemo(() => {
    if (!results?.length || !resultRules) return null;
    const [date, time] = results[0].split(" ");
    try {
      const result = buildLocalBaziResult({ date, time: `${time}:00`, zone: "+08:00", lon: "120e00", lat: "0n00", timeAlg: 1, gender,
        after23NewDay: resultRules.after23, lateZiHourUseNextDay: resultRules.lateZi });
      return result?.bazi || null;
    } catch { return null; }
  }, [results, gender, resultRules]);
  return <div className="small-tool-panel small-tool-stack">
    <PillarFields value={pillars} onChange={value => { setPillars(value); invalidate(); }} />
    <div className="small-tool-fields">
      <label>起始年份<TextInput aria-label="起始年份" type="number" min="1" max="9999" value={year} onChange={e => { setYear(e.target.value); invalidate(); }} /></label>
      <FieldSelect label="查找方向" value={direction} options={[{ value: "past", label: "向前查" }, { value: "future", label: "向后查" }]} onChange={value => { setDirection(value); invalidate(); }} />
      <label>结果时间数量<TextInput aria-label="结果时间数量" type="number" min="1" max="3" value={count} onChange={e => { setCount(e.target.value); invalidate(); }} /></label>
      <FieldSelect label="性别" value={gender} options={[{ value: 1, label: "男" }, { value: 0, label: "女" }]} onChange={setGender} />
    </div>
    <Button variant="default" loading={running} onClick={() => void search()} type="button">查找</Button>
    <p className="small-tool-hint">按东八区钟表时及全局日界、晚子时口径回代；每个时辰列代表时刻，节气交接附近请再核对。当前支持公元 1–9999 年。</p>
    {status && <p role="status">{status}</p>}
    {results && results.length > 0 && (
      <section>
        <h3>结果时间</h3>
        <ul className="flex flex-col gap-1.5">
          {results.map(item => (
            <li key={item} className="flex flex-wrap items-center justify-between gap-2">
              <span className="xy-telemetry-num font-medium">{item}</span>
              <span className="inline-flex items-center gap-1.5">
                <Button
                  size="xs"
                  variant="outline"
                  type="button"
                  onClick={() => {
                    void copyToClipboard(item);
                    setStatus(`已复制时刻：${item}`);
                  }}
                >
                  复制
                </Button>
                <Button
                  size="xs"
                  variant="default"
                  type="button"
                  onClick={() => {
                    if (onApplyChartTime) {
                      onApplyChartTime(item, gender);
                    } else if (typeof window !== "undefined") {
                      window.dispatchEvent(new CustomEvent("xuanyu:apply-bazi-time", { detail: { dateTime: item, gender } }));
                      setStatus(`已载入时刻：${item}`);
                    }
                  }}
                >
                  用此时刻排盘
                </Button>
              </span>
            </li>
          ))}
        </ul>
      </section>
    )}
    {firstLuck && <section aria-label="第一个时间的大运概览"><h3>第一个时间的大运概览</h3>
      <p className="small-tool-hint">起运：{firstLuck.directInfo || firstLuck.directTime}</p>
      <div className="small-tool-luck">{((firstLuck.mainDirection || []) as Array<{ ganzi?: string; year?: number | string; age?: number | string }>).filter((item) => item.ganzi).map((item) =>
        <div key={`${item.year}-${item.ganzi}`}><strong>{item.ganzi}</strong><span>{item.year} 年</span><span>{item.age} 岁</span></div>)}</div>
    </section>}
  </div>;
}

type PatternData = Record<string, string | number | null>;
const ATTRS = ["配偶数", "有孩子", "有儿子", "易受伤", "易生病", "易牢狱"];
const freshPattern = (): PatternData => ({ "格局": "", "格局码": -1, "格局成立": -1, "格局级别": -1, "描述": "", ...Object.fromEntries(ATTRS.map(key => [key, -1])) });
const patternKey = (p: Pillars, gender: number) => `baziPattern_local::${p.year}_${p.month}_${p.day}_${p.time}::g${gender}`;
const patternIdentity = (p: Pillars, gender: number) => `${p.year}|${p.month}|${p.day}|${p.time}|${gender}`;

function safeDescription(html: string): string {
  const template = document.createElement("template");
  if (!/<[a-z][\s\S]*?>/i.test(html)) {
    const text = document.createElement("div"); text.textContent = html;
    return text.innerHTML.replace(/\n/g, "<br>");
  }
  template.innerHTML = html;
  const allowed = new Set(["P", "BR", "STRONG", "B", "EM", "I", "U", "S", "UL", "OL", "LI", "BLOCKQUOTE", "H1", "H2", "H3", "SPAN", "A"]);
  const clean = (parent: ParentNode) => {
    for (const node of Array.from(parent.childNodes)) {
      if (node.nodeType === Node.COMMENT_NODE) { node.remove(); continue; }
      if (!(node instanceof HTMLElement)) { if (node.nodeType !== Node.TEXT_NODE) node.remove(); continue; }
      if (["SCRIPT", "STYLE", "IFRAME", "OBJECT", "SVG", "MATH"].includes(node.tagName)) { node.remove(); continue; }
      clean(node);
      if (!allowed.has(node.tagName)) { node.replaceWith(...Array.from(node.childNodes)); continue; }
      const href = node.tagName === "A" ? node.getAttribute("href") : null;
      for (const attr of Array.from(node.attributes)) node.removeAttribute(attr.name);
      if (href && /^(https?:|mailto:)/i.test(href)) node.setAttribute("href", href);
    }
  };
  clean(template.content);
  return template.innerHTML;
}

function insertPlainTextAtSelection(container: HTMLElement, text: string) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) {
    container.appendChild(document.createTextNode(text));
    return;
  }
  const range = sel.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) {
    container.appendChild(document.createTextNode(text));
    return;
  }
  range.deleteContents();
  const node = document.createTextNode(text);
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
}

function PatternEditor({ initial, disabled, onChange }: { initial: string; disabled: boolean; onChange: (value: string) => void }) {
  const editor = useRef<HTMLDivElement>(null);
  useEffect(() => { if (editor.current) editor.current.innerHTML = safeDescription(initial); }, []);
  const applyFormat = (name: "bold" | "italic" | "underline" | "ul" | "ol") => {
    if (disabled || !editor.current) return;
    editor.current.focus();
    const sel = window.getSelection();
    const range = sel && sel.rangeCount > 0 && editor.current.contains(sel.getRangeAt(0).commonAncestorContainer)
      ? sel.getRangeAt(0)
      : (() => {
          const r = document.createRange();
          r.selectNodeContents(editor.current!);
          r.collapse(false);
          return r;
        })();
    if (name === "ul" || name === "ol") {
      const list = document.createElement(name);
      const li = document.createElement("li");
      const content = range.extractContents();
      li.appendChild(content.textContent?.trim() ? content : document.createTextNode("条目"));
      list.appendChild(li);
      range.insertNode(list);
      range.selectNodeContents(li);
    } else {
      const tag = name === "bold" ? "strong" : name === "italic" ? "em" : "u";
      const el = document.createElement(tag);
      const content = range.extractContents();
      el.appendChild(content.childNodes.length ? content : document.createTextNode("\u200B"));
      range.insertNode(el);
      range.selectNodeContents(el);
    }
    if (sel) { sel.removeAllRanges(); sel.addRange(range); }
    onChange(safeDescription(editor.current.innerHTML));
  };
  return <div className="small-tool-editor">
    <div className="small-tool-editor-toolbar" aria-label="描述格式">
      {([{ label: "加粗", command: "bold", text: "B" }, { label: "斜体", command: "italic", text: "I" },
        { label: "下划线", command: "underline", text: "U" }, { label: "项目列表", command: "ul", text: "• 列表" },
        { label: "编号列表", command: "ol", text: "1. 列表" }] as const).map(item =>
        <Button key={item.command} size="sm" disabled={disabled} aria-label={item.label} onMouseDown={e => e.preventDefault()} onClick={() => applyFormat(item.command)} variant="outline" type="button">{item.text}</Button>)}
    </div>
    <div ref={editor} role="textbox" aria-label="描述" aria-multiline="true" aria-disabled={disabled} contentEditable={!disabled} suppressContentEditableWarning
      className="small-tool-editor-content" onInput={e => onChange(safeDescription(e.currentTarget.innerHTML))}
      onPaste={e => { e.preventDefault(); if (editor.current) { insertPlainTextAtSelection(editor.current, e.clipboardData.getData("text/plain")); onChange(safeDescription(editor.current.innerHTML)); } }} onDrop={e => e.preventDefault()} />
  </div>;
}

export function BaziPatternTool() {
  const [pillars, setPillars] = useState<Pillars>(EMPTY), [gender, setGender] = useState(-1), [loaded, setLoaded] = useState("");
  const [data, setData] = useState<PatternData>(freshPattern), [status, setStatus] = useState("");
  const [editorRevision, setEditorRevision] = useState(0);
  const identity = patternIdentity(pillars, gender), ready = complete(pillars) && loaded === identity;
  const find = () => {
    if (!complete(pillars)) { setStatus("请先选择四柱。"); return; }
    try {
      const read = (g: number) => { const raw = localStorage.getItem(patternKey(pillars, g)); return raw ? JSON.parse(raw) : null; };
      const saved = gender === -1 ? (read(1) || read(0)) : read(gender);
      setData(saved && typeof saved === "object" && !Array.isArray(saved) ? { ...freshPattern(), ...saved } : freshPattern());
      setLoaded(identity); setEditorRevision(version => version + 1); setStatus(saved ? "已读取本机记录。" : "本机没有此记录，可填写后保存。");
    } catch { setStatus("无法读取本机记录，请检查浏览器存储。原记录未改动。"); }
  };
  const save = () => {
    if (!ready) { setStatus("选择改变后请先查找，再编辑保存。"); return; }
    const genders = gender === -1 ? [0, 1] : [gender];
    let saved = 0;
    for (const g of genders) {
      try { localStorage.setItem(patternKey(pillars, g), JSON.stringify(data)); saved++; } catch { /* Report partial persistence. */ }
    }
    setStatus(saved === genders.length ? "八字格局已保存到本机。" : `保存了 ${saved}/${genders.length} 份；其余未写入，请检查浏览器存储。`);
  };
  const update = (key: string, value: string | number) => setData(previous => ({ ...previous, [key]: value }));
  const select = (key: string, labels: string[]) => <FieldSelect key={key} label={key} disabled={!ready} value={Number(data[key] ?? -1)} onChange={value => update(key, value)} options={labels.map((label, index) => ({ value: index - 1, label }))} />;
  return <div className="small-tool-panel small-tool-stack">
    <PillarFields value={pillars} onChange={value => { setPillars(value); setStatus(""); }} />
    <div className="small-tool-row"><FieldSelect label="性别" value={gender} onChange={value => { setGender(value); setStatus(""); }} options={[{ value: -1, label: "不区分" }, { value: 0, label: "女" }, { value: 1, label: "男" }]} />
      <Button variant="default" onClick={find} type="button">查找</Button><Button disabled={!ready} onClick={save} variant="outline" type="button">保存到本机</Button></div>
    {!ready && complete(pillars) && <p className="small-tool-hint">四柱或性别改变后，请先查找对应记录。</p>}
    {status && <p role="status">{status}</p>}
    <h3>格局</h3><div className="small-tool-fields">
      {select("格局码", ["未知", "官格", "煞格", "印格", "财格", "食神格", "伤官格", "比劫格", "阳刃格", "从旺", "从弱", "杂格"])}
      <label>格局简要说明<TextInput aria-label="格局简要说明" disabled={!ready} value={String(data["格局"] ?? "")} onChange={e => update("格局", e.target.value)} /></label>
      {select("格局成立", ["未知", "破格", "格局成立"])}
      {select("格局级别", ["未知", "贫困户", "低保户", "普通人", "小福贵", "中福贵", "大福贵", "金字塔尖"])}
      {ATTRS.map((key, index) => select(key, index < 3 ? ["未知", "没有", "一个", "多个"] : ["未知", "否", "是"]))}
    </div>
    <div><h3>描述</h3><PatternEditor key={editorRevision} initial={String(data["描述"] ?? "")} disabled={!ready} onChange={value => update("描述", value)} /></div>
  </div>;
}

import { Checkbox } from "@/components/ui/checkbox";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useId, useState } from "react";
import { XQModal } from "../../components/xq-ui/XQModal";
import { PD_CUSTOM_TERMS_STORAGE, parsePdCustomTerms, readSavedPdCustomTerms } from "../../direction/pdOriginalCustomTerms";
// Reference table uses [planet, start, end]; the editor stores [planet, width].
// @ts-expect-error vendored JavaScript data
import { EGYPTIAN_TERMS } from "./astroConst";

type Cell = [string, number];
type Table = Cell[][];
const signs = [["Aries", "白羊"], ["Taurus", "金牛"], ["Gemini", "双子"], ["Cancer", "巨蟹"],
  ["Leo", "狮子"], ["Virgo", "处女"], ["Libra", "天秤"], ["Scorpio", "天蝎"],
  ["Sagittarius", "射手"], ["Capricorn", "摩羯"], ["Aquarius", "水瓶"], ["Pisces", "双鱼"]] as const;
const stars = [["saturn", "土"], ["jupiter", "木"], ["mars", "火"], ["venus", "金"], ["mercury", "水"]] as const;
const clone = (table: Table): Table => table.map(row => row.map(([star, width]) => [star, width]));
function template(): Table {
  return signs.map(([key]) => EGYPTIAN_TERMS[key].map(([star, from, to]: [string, number, number]) => [star.toLowerCase(), to - from]));
}
function valid(table: Table): boolean {
  return table.length === 12 && table.every(row => row.length === 5 && row.every(([star, width]) =>
    stars.some(([id]) => id === star) && Number.isFinite(width) && width > 0) && Math.abs(row.reduce((sum, [, width]) => sum + width, 0) - 30) < 1e-9);
}
function initial(values: Record<string, unknown>): {day: Table; night: Table | null} {
  try {
    const raw = readSavedPdCustomTerms(null, values);
    if (raw) {
      const table = parsePdCustomTerms(raw);
      if (valid(table.day as Table) && (!table.night || valid(table.night as Table)))
        return { day: clone(table.day as Table), night: table.night ? clone(table.night as Table) : null };
    }
  } catch { /* An invalid or absent saved table starts from the Egyptian template. */ }
  return { day: template(), night: null };
}

export function TermsEditor({values, onClose, onSaved}: {
  values: Record<string, unknown>; onClose: () => void; onSaved: (table: {day: Table; night: Table | null}) => void;
}) {
  const [seed] = useState(() => initial(values));
  const [day, setDay] = useState(seed.day);
  const [night, setNight] = useState<Table | null>(seed.night);
  const [tab, setTab] = useState<"day" | "night">("day");
  const tabId = useId();
  const [jsonOpen, setJsonOpen] = useState(false);
  const [json, setJson] = useState("");
  const [message, setMessage] = useState("");
  const table = tab === "night" && night ? night : day;
  const update = (row: number, column: number, field: 0 | 1, value: string | number) => {
    const change = (previous: Table): Table => {
      const next = clone(previous);
      if (field === 0) next[row][column][0] = String(value);
      else next[row][column][1] = Number(value) || 0;
      return next;
    };
    if (tab === "night" && night) setNight(previous => previous ? change(previous) : previous);
    else setDay(change);
    setMessage("");
  };
  const save = () => {
    if (!valid(day) || (night && !valid(night))) { setMessage("每个星座须有五界，宽度均为正数且合计 30°。"); return; }
    const result = { day: clone(day), night: night ? clone(night) : null };
    try {
      const text = JSON.stringify(result);
      localStorage.setItem(PD_CUSTOM_TERMS_STORAGE, text);
      if (localStorage.getItem(PD_CUSTOM_TERMS_STORAGE) !== text) throw new Error("存储不可用");
      onSaved(result);
    } catch { setMessage("保存失败，请检查本地存储是否可用。"); }
  };
  const importJson = () => {
    try {
      const parsed = parsePdCustomTerms(json);
      const nextDay = parsed.day as Table, nextNight = parsed.night as Table | null;
      if (!valid(nextDay) || (nextNight && !valid(nextNight))) throw new Error("界表只接受水、金、火、木、土，且每座须合计 30°。");
      setDay(clone(nextDay)); setNight(nextNight ? clone(nextNight) : null); setTab("day"); setJsonOpen(false); setMessage("界表已导入，请保存并生效。");
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
  };
  const exportJson = async () => {
    const text = JSON.stringify({ day, night });
    setJson(text); setJsonOpen(true);
    try { await navigator.clipboard.writeText(text); setMessage("界表 JSON 已复制到剪贴板。"); }
    catch { setMessage("请从下方文本框复制界表 JSON。"); }
  };
  return <XQModal open title="自定义界表" width={780} className="relative-terms-modal" footer={null} onClose={onClose}>
    <div className="relative-terms-toolbar">
      <Tabs unstyled value={tab} onValueChange={value => { if (value === "day" || value === "night") setTab(value); }}
        render={<TabsList unstyled activateOnFocus aria-label="昼夜界表" />}>
        <TabsTrigger unstyled value="day" id={`${tabId}-day`} aria-controls={`${tabId}-panel`}>{night ? "昼界表" : "昼夜同表"}</TabsTrigger>
        {night && <TabsTrigger unstyled value="night" id={`${tabId}-night`} aria-controls={`${tabId}-panel`}>夜界表</TabsTrigger>}
      </Tabs>
      <label><Checkbox checked={!night} onCheckedChange={checked => { setNight(checked ? null : clone(day)); if (checked) setTab("day"); }} />夜表同昼表</label>
      <ShadcnButton unstyled type="button" onClick={() => { if (tab === "night" && night) setNight(template()); else setDay(template()); }}>从埃及模板复制</ShadcnButton>
      <ShadcnButton unstyled type="button" onClick={() => void exportJson()}>导出 JSON</ShadcnButton>
      <ShadcnButton unstyled type="button" onClick={() => { setJson(""); setJsonOpen(true); setMessage(""); }}>导入 JSON</ShadcnButton>
    </div>
    <div className="relative-terms-scroll" role="tabpanel" id={`${tabId}-panel`} aria-labelledby={`${tabId}-${tab}`}><table className="relative-terms-table"><thead><tr><th>星座</th>{[1, 2, 3, 4, 5].map(index => <th key={index}>第{index}界</th>)}<th>合计</th></tr></thead>
      <tbody>{table.map((row, rowIndex) => {
        const sum = row.reduce((value, [, width]) => value + width, 0), good = Math.abs(sum - 30) < 1e-9;
        return <tr key={signs[rowIndex][0]}><th scope="row">{signs[rowIndex][1]}</th>{row.map(([star, width], index) =>
          <td key={index}><ShadcnNativeSelect unstyled aria-label={`${signs[rowIndex][1]}第${index + 1}界星体`} value={star} onChange={event => update(rowIndex, index, 0, event.target.value)}>
            {stars.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</ShadcnNativeSelect>
            <ShadcnInput unstyled type="number" min="1" max="26" step="1" aria-label={`${signs[rowIndex][1]}第${index + 1}界宽度`} value={width}
              onChange={event => update(rowIndex, index, 1, event.target.value)} /></td>)}
          <td className={good ? "relative-terms-valid" : "relative-terms-invalid"}>{sum}° {good ? "✓" : "✗"}</td></tr>;
      })}</tbody></table></div>
    {jsonOpen && <div className="relative-terms-json"><label>界表 JSON<ShadcnTextarea unstyled aria-label="界表 JSON" value={json} onChange={event => setJson(event.target.value)} rows={6} /></label>
      <ShadcnButton unstyled type="button" onClick={importJson}>应用导入</ShadcnButton><ShadcnButton unstyled type="button" onClick={() => setJsonOpen(false)}>关闭文本框</ShadcnButton></div>}
    {message && <p role="status">{message}</p>}
    <div className="relative-terms-actions"><ShadcnButton unstyled type="button" onClick={onClose}>取消</ShadcnButton>
      <ShadcnButton unstyled type="button" disabled={!valid(day) || Boolean(night && !valid(night))} onClick={save}>保存并生效</ShadcnButton></div>
    <p className="relative-settings-note">每座五界宽度合计须为 30°；保存后随排盘传递界表。</p>
  </XQModal>;
}

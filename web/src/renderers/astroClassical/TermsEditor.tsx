import { Checkbox } from "@/components/ui/checkbox";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Table as SharedTable } from "@/components/ui/table";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useId, useState } from "react";
import { AppModal } from "../../components/ui/adaptive-dialog";
import { useCompactViewport } from "../../hooks/useCompactViewport";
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

export function TermsEditor({values, onClose, onSaved, embedded = false}: {
  values: Record<string, unknown>; onClose?: () => void; onSaved: (table: {day: Table; night: Table | null}) => void; embedded?: boolean;
}) {
  const phone = useCompactViewport("(max-width: 767px)");
  const [seed] = useState(() => initial(values));
  const [day, setDay] = useState(seed.day);
  const [night, setNight] = useState<Table | null>(seed.night);
  const [tab, setTab] = useState<"day" | "night">("day");
  const [activeSignIdx, setActiveSignIdx] = useState(0);
  const [showFullTable, setShowFullTable] = useState(false);
  const tabId = useId();
  const [configOpen, setConfigOpen] = useState(false);
  const [configText, setConfigText] = useState("");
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
  const importConfig = () => {
    try {
      const parsed = parsePdCustomTerms(configText);
      const nextDay = parsed.day as Table, nextNight = parsed.night as Table | null;
      if (!valid(nextDay) || (nextNight && !valid(nextNight))) throw new Error("界表只接受水、金、火、木、土，且每座须合计 30°。");
      setDay(clone(nextDay)); setNight(nextNight ? clone(nextNight) : null); setTab("day"); setConfigOpen(false); setMessage("界表配置已导入，请保存并生效。");
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
  };
  const exportConfig = async () => {
    const text = JSON.stringify({ day, night });
    setConfigText(text); setConfigOpen(true);
    try { await navigator.clipboard.writeText(text); setMessage("界表配置已复制到剪贴板。"); }
    catch { setMessage("请从下方文本框复制界表配置。"); }
  };
  const useCardEditor = phone && !showFullTable;
  const activeRow = table[activeSignIdx] || table[0];
  const activeSum = activeRow.reduce((value, [, width]) => value + width, 0);
  const activeGood = Math.abs(activeSum - 30) < 1e-9;

  const content = (
    <div className="grid gap-3">
      <div className="relative-terms-toolbar flex flex-wrap items-center gap-2">
        <Tabs className="gap-0" value={tab} onValueChange={value => { if (value === "day" || value === "night") setTab(value); }}
          render={<TabsList variant="segmented" shape="rounded" fill={false} activateOnFocus aria-label="昼夜界表" />}>
          <TabsTrigger value="day" id={`${tabId}-day`} aria-controls={`${tabId}-panel`}>{night ? "昼界表" : "昼夜同表"}</TabsTrigger>
          {night && <TabsTrigger value="night" id={`${tabId}-night`} aria-controls={`${tabId}-panel`}>夜界表</TabsTrigger>}
        </Tabs>
        <label className="inline-flex min-h-9 items-center gap-1.5 text-xs"><Checkbox checked={!night} onCheckedChange={checked => { setNight(checked ? null : clone(day)); if (checked) setTab("day"); }} />夜表同昼表</label>
        <ShadcnButton variant="outline" size="compact" type="button" onClick={() => { if (tab === "night" && night) setNight(template()); else setDay(template()); }}>从埃及模板复制</ShadcnButton>
        <ShadcnButton variant="outline" size="compact" type="button" onClick={() => void exportConfig()}>导出界表配置</ShadcnButton>
        <ShadcnButton variant="outline" size="compact" type="button" onClick={() => { setConfigText(""); setConfigOpen(true); setMessage(""); }}>导入界表配置</ShadcnButton>
        {phone && (
          <ShadcnButton variant="ghost" size="compact" type="button" onClick={() => setShowFullTable(v => !v)}>
            {showFullTable ? "切换逐座卡片" : "查看全表"}
          </ShadcnButton>
        )}
      </div>

      {useCardEditor ? (
        <div role="tabpanel" id={`${tabId}-panel`} aria-labelledby={`${tabId}-${tab}`} className="grid gap-2.5">
          <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="选择要编辑的星座">
            {signs.map(([id, label], idx) => {
              const rowSum = table[idx].reduce((v, [, w]) => v + w, 0);
              const rowOk = Math.abs(rowSum - 30) < 1e-9;
              return (
                <ShadcnButton
                  key={id}
                  type="button"
                  size="sm"
                  variant={activeSignIdx === idx ? "default" : "outline"}
                  aria-pressed={activeSignIdx === idx}
                  onClick={() => setActiveSignIdx(idx)}
                >
                  {label}{!rowOk ? " !" : ""}
                </ShadcnButton>
              );
            })}
          </div>
          <div className="grid gap-2 rounded-lg border border-xy-border bg-xy-surface p-3">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>{signs[activeSignIdx][1]}座 · 五界配置</span>
              <span className={activeGood ? "relative-terms-valid" : "relative-terms-invalid"}>合计 {activeSum}° {activeGood ? "✓" : "✗"}</span>
            </div>
            {activeRow.map(([star, width], index) => (
              <div key={index} className="grid grid-cols-[auto_minmax(0,1fr)_88px] items-center gap-2">
                <span className="text-xs text-xy-text-secondary">第{index + 1}界</span>
                <ShadcnNativeSelect aria-label={`${signs[activeSignIdx][1]}第${index + 1}界星体`} value={star}
                  onChange={event => update(activeSignIdx, index, 0, event.target.value)}>
                  {stars.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </ShadcnNativeSelect>
                <ShadcnInput type="number" min="1" max="26" step="1" aria-label={`${signs[activeSignIdx][1]}第${index + 1}界宽度`}
                  value={width} onChange={event => update(activeSignIdx, index, 1, event.target.value)} />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <SharedTable density="compact" className="relative-terms-table" containerProps={{ className: "relative-terms-scroll", role: "tabpanel", id: `${tabId}-panel`, "aria-labelledby": `${tabId}-${tab}` }}><thead><tr><th>星座</th>{[1, 2, 3, 4, 5].map(index => <th key={index}>第{index}界</th>)}<th>合计</th></tr></thead>
          <tbody>{table.map((row, rowIndex) => {
            const sum = row.reduce((value, [, width]) => value + width, 0), good = Math.abs(sum - 30) < 1e-9;
            return <tr key={signs[rowIndex][0]}><th scope="row">{signs[rowIndex][1]}</th>{row.map(([star, width], index) =>
              <td key={index}><ShadcnNativeSelect aria-label={`${signs[rowIndex][1]}第${index + 1}界星体`} value={star} onChange={event => update(rowIndex, index, 0, event.target.value)}>
                {stars.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</ShadcnNativeSelect>
                <ShadcnInput type="number" min="1" max="26" step="1" aria-label={`${signs[rowIndex][1]}第${index + 1}界宽度`} value={width}
                  onChange={event => update(rowIndex, index, 1, event.target.value)} /></td>)}
              <td className={good ? "relative-terms-valid" : "relative-terms-invalid"}>{sum}° {good ? "✓" : "✗"}</td></tr>;
          })}</tbody></SharedTable>
      )}

      {configOpen && <div className="relative-terms-json grid gap-2"><label className="grid gap-1 text-xs">界表配置文本<ShadcnTextarea aria-label="界表配置文本" value={configText} onChange={event => setConfigText(event.target.value)} rows={6} /></label>
        <div className="flex flex-wrap gap-2"><ShadcnButton variant="default" size="sm" type="button" onClick={importConfig}>应用导入</ShadcnButton><ShadcnButton variant="outline" size="sm" type="button" onClick={() => setConfigOpen(false)}>关闭文本框</ShadcnButton></div></div>}
      {message && <p role="status" className="m-0 text-xs text-xy-text-secondary">{message}</p>}
      <div className="relative-terms-actions flex flex-wrap gap-2">
        {!embedded && onClose && <ShadcnButton variant="outline" size="sm" type="button" onClick={onClose}>取消</ShadcnButton>}
        <ShadcnButton variant="default" size="sm" type="button" disabled={!valid(day) || Boolean(night && !valid(night))} onClick={save}>保存并生效</ShadcnButton>
      </div>
      <p className="relative-settings-note">每座五界宽度合计须为 30°；保存后随排盘传递界表。</p>
    </div>
  );

  if (embedded) return content;
  return <AppModal open title="自定义界表" width={780} className="relative-terms-modal" footer={null} onClose={onClose ?? (() => {})}>{content}</AppModal>;
}

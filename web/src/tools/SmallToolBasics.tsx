import { Button as ShadcnButton } from "@/components/ui/button";
import { useMemo, useState } from "react";
import { Solar } from "lunar-javascript";
import { TextInput, FieldSelect } from "../components/shared";
import { civilJdnOfYmd, civilMonthDays, parseCivilInputDate } from "../platform/calendar/civilCalendar";
import { NaYin, SixtyJiaZi } from "../platform/zeri/ZWConst.js";
import { chartZoneCurrentCivil } from "../renderers/astro/astroOriginalRadixParams";
import { DivinationTimeField } from "../renderers/horary/DivinationTimeField";
import { parseAstroCivilTime, shiftAstroCivilTime, type AstroCivilStep } from "../renderers/astroSettings/astroCivilStep";
import { CivilPlaceField } from "../components/time/CivilTimeControls";
import { CityPickerModal } from "../components/CityPickerModal";
import { parseCoordinateDegrees, type TimePlaceValue } from "../components/time/TimePlaceControls";
import { addCivilDays, calculateHorizon, convertCelestialCoordinates, differenceCivilDays } from "./smallToolMath";

export type ToolProfile = { date?: string; time?: string; zone?: string; latitude?: string | number; longitude?: string | number; cityName?: string };
const pad = (value: number) => String(value).padStart(2, "0");
const signedDate = (year: number, month: number, day: number) => `${year < 0 ? "-" : ""}${String(Math.abs(year)).padStart(4, "0")}-${pad(month)}-${pad(day)}`;
const rounded = (value: number) => `${Number(value.toFixed(3))}°`;

function currentMoment(zone: string) {
  try { return chartZoneCurrentCivil(new Date(), zone); }
  catch { return chartZoneCurrentCivil(new Date(), "+08:00"); }
}

export function NaYinTool() {
  const [selected, setSelected] = useState("");
  const groups = Array.from({ length: 6 }, (_, index) => SixtyJiaZi.slice(index * 10, index * 10 + 10));
  return <div className="small-tool-panel">
    <div className="small-tool-nayin-select"><FieldSelect label="选干支高亮定位" value={selected} onChange={setSelected} searchable
      options={[{ value: "", label: "全部干支" }, ...SixtyJiaZi.map((value: string) => ({ value, label: value }))]} /></div>
    <div className="small-tool-nayin-grid" aria-label="六十甲子纳音">
      {groups.map((group: string[], index: number) => <div key={index}>{group.map(gz =>
        <div key={gz} className={selected === gz ? "is-selected" : ""}>{gz} -- {NaYin[gz]}</div>)}</div>)}
    </div>
  </div>;
}

function LunarMonth({ date }: { date: string }) {
  const [inspectedDay, setInspectedDay] = useState<number | null>(null);
  const p = parseCivilInputDate(date);
  const days = p ? civilMonthDays(p.year, p.month) : [];
  const lead = p && days.length ? ((civilJdnOfYmd(p.year, p.month, days[0]) + 1) % 7 + 7) % 7 : 0;
  if (!p) return null;
  const lunarLabel = (day: number) => {
    if (p.year < 1 || p.year > 9999) return "";
    try {
      const lunar = Solar.fromYmd(p.year, p.month, day).getLunar();
      return lunar.getJieQi() || (lunar.getDay() === 1 ? `${lunar.getMonthInChinese()}月` : lunar.getDayInChinese());
    } catch { return ""; }
  };
  const inspectedDate = inspectedDay === null ? "" : signedDate(p.year, p.month, inspectedDay);
  let inspectedDetails = "";
  if (inspectedDay !== null && p.year > 0 && p.year <= 9999) {
    try {
      const lunar = Solar.fromYmd(p.year, p.month, inspectedDay).getLunar();
      inspectedDetails = [
        `农历${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`,
        lunar.getDayInGanZhi(), lunar.getJieQi(),
      ].filter(Boolean).join(" · ");
    } catch { /* Keep the civil date visible outside the lunar calendar's range. */ }
  }
  const selectedDay = inspectedDay ?? p.day;
  return <div className="small-tool-calendar" aria-label="结果月历">
    <strong>{p.year < 0 ? `公元前 ${Math.abs(p.year)}` : p.year} 年 {p.month} 月</strong>
    {inspectedDate && <p role="status">{[inspectedDate, inspectedDetails].filter(Boolean).join(" · ")}</p>}
    <div className="small-tool-calendar-grid">
      {["日", "一", "二", "三", "四", "五", "六"].map(day => <span key={day}>周{day}</span>)}
      {Array.from({ length: lead }, (_, index) => <span key={`empty-${index}`} />)}
      {days.map(day => <ShadcnButton unstyled type="button" key={day} className={day === selectedDay ? "is-selected" : ""}
        aria-current={day === selectedDay ? "date" : undefined}
        aria-label={`${p.year}年${p.month}月${day}日`} onClick={() => setInspectedDay(day)}>
        <b>{day}</b><small>{lunarLabel(day)}</small>
      </ShadcnButton>)}
    </div>
  </div>;
}

function DateToolSelector({ label, date, zone, onChange }: {
  label: string; date: string; zone: string; onChange: (date: string) => void;
}) {
  const [step, setStep] = useState<AstroCivilStep>("1mo");
  const [error, setError] = useState("");
  const change = (next: string) => { setError(""); onChange(next); };
  return <div>
    <span>{label}</span>
    <DivinationTimeField presentation="inline" label={label} value={{ date, time: "12:00:00", zone }}
      precision="date" showZone={false} onCommit={value => change(value.date)}
      step={step} onStepChange={setStep} stepOptions={["1y", "1mo"]}
      onShift={direction => {
        try { change(shiftAstroCivilTime(date, "12:00:00", step, direction).date); }
        catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
      }}
      onNow={() => change(currentMoment(zone).date)} />
    {error && <p role="alert">{error}</p>}
  </div>;
}

export function DateTool({ zone }: { zone: string }) {
  const now = useMemo(() => currentMoment(zone).date, [zone]);
  const [start, setStart] = useState(now), [target, setTarget] = useState(now);
  const [direction, setDirection] = useState(1), [count, setCount] = useState("0"), [error, setError] = useState("");
  const calculate = (date = start) => {
    try {
      if (!/^\d+$/.test(count) || !Number.isSafeInteger(Number(count))) throw new Error("天数须为非负整数。");
      setTarget(addCivilDays(date, direction * Number(count))); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  const updateStart = (next: string) => { setStart(next); calculate(next); };
  const updateTarget = (next: string) => {
    setTarget(next);
    try { const delta = differenceCivilDays(start, next); setDirection(delta < 0 ? -1 : 1); setCount(String(Math.abs(delta))); setError(""); }
    catch { /* Keep an incomplete date editable until calculation. */ }
  };
  return <div className="small-tool-panel small-tool-stack">
    <DateToolSelector label="起始日期" date={start} zone={zone} onChange={updateStart} />
    <div className="small-tool-row">
      <FieldSelect ariaLabel="日期计算方向" value={direction} onChange={setDirection} options={[{ value: 1, label: "增加" }, { value: -1, label: "减少" }]} />
      <TextInput type="number" min="0" step="1" aria-label="天数" value={count} onChange={e => setCount(e.target.value)} suffix="天" />
      <ShadcnButton variant="default" onClick={() => calculate()} type="button">计算</ShadcnButton>
    </div>
    <h3>计算结果</h3>
    <DateToolSelector label="目标日期" date={target} zone={zone} onChange={updateTarget} />
    {error && <p role="alert">{error}</p>}
    <LunarMonth key={target} date={target} />
  </div>;
}

export function CoordinateTool() {
  const [type, setType] = useState<"ecliptic" | "equatorial">("ecliptic");
  const [lon, setLon] = useState("0"), [lat, setLat] = useState("0");
  const [result, setResult] = useState<{ lon: number; lat: number } | null>(null), [error, setError] = useState("");
  const calculate = () => {
    try {
      if (!lon.trim() || !lat.trim()) throw new Error("请填写经度和纬度。");
      setResult(convertCelestialCoordinates(Number(lon), Number(lat), type)); setError("");
    } catch (e) { setResult(null); setError(e instanceof Error ? e.message : String(e)); }
  };
  return <div className="small-tool-panel small-tool-stack">
    <div className="small-tool-fields">
      <FieldSelect label="输入坐标" value={type} onChange={value => { setType(value); setResult(null); }} options={[{ value: "ecliptic", label: "黄道坐标" }, { value: "equatorial", label: "赤道坐标" }]} />
      <label>经度（°）<TextInput aria-label="输入经度" type="number" min="0" max="360" step="0.001" value={lon} onChange={e => { setLon(e.target.value); setResult(null); }} /></label>
      <label>纬度（°）<TextInput aria-label="输入纬度" type="number" min="-90" max="90" step="0.001" value={lat} onChange={e => { setLat(e.target.value); setResult(null); }} /></label>
    </div>
    <ShadcnButton variant="default" onClick={calculate} type="button">计算</ShadcnButton>
    <p className="small-tool-hint">按固定黄赤交角 23.44° 换算，不取日期或历元；按当日交角请用地平坐标。</p>
    {error && <p role="alert">{error}</p>}
    {result && <section aria-label="坐标换算结果"><h3>{type === "ecliptic" ? "赤道坐标" : "黄道坐标"}</h3><div className="small-tool-results">
      <div><span>{type === "ecliptic" ? "赤经" : "黄经"}</span><strong>{rounded(result.lon)}</strong></div>
      <div><span>{type === "ecliptic" ? "赤纬" : "黄纬"}</span><strong>{rounded(result.lat)}</strong></div>
    </div></section>}
  </div>;
}

export function HorizonTool({ profile }: { profile: ToolProfile }) {
  const zone = profile.zone || "+08:00";
  const [place, setPlace] = useState<TimePlaceValue>(() => {
    const now = currentMoment(zone);
    return { date: parseCivilInputDate(profile.date) ? String(profile.date) : now.date, time: profile.time || now.time,
      zone, latitude: profile.latitude, longitude: profile.longitude, cityName: profile.cityName || "" };
  });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [type, setType] = useState<"ecliptic" | "equatorial">("ecliptic"), [lon, setLon] = useState("0"), [lat, setLat] = useState("0");
  const [result, setResult] = useState<ReturnType<typeof calculateHorizon> | null>(null), [error, setError] = useState("");
  const calculate = () => {
    try {
      const latitude = parseCoordinateDegrees(place.latitude, "latitude"), longitude = parseCoordinateDegrees(place.longitude, "longitude");
      if (latitude === undefined || longitude === undefined || !lon.trim() || !lat.trim()) throw new Error("请填写观测地点及坐标。");
      setResult(calculateHorizon({ ...place, latitude, longitude, coordLon: Number(lon), coordLat: Number(lat), type })); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  let complete = true;
  try { parseAstroCivilTime(`${place.date} ${place.time}`); } catch { complete = false; }
  return <div className="small-tool-panel small-tool-stack">
    <h4>观测时间与地点</h4>
    {complete ? <DivinationTimeField presentation="inline" label="地平坐标" value={place}
      onCommit={next => setPlace(current => ({ ...current, ...next }))} /> :
      <label>观测时刻<TextInput aria-label="地平坐标时刻" value={place.time}
        onChange={event => setPlace(current => ({ ...current, time: event.target.value }))} /></label>}
    <CivilPlaceField cityName={place.cityName} latitude={place.latitude} longitude={place.longitude}
      aria-label="地平坐标选择地点" onClick={() => setPickerOpen(true)} />
    <CityPickerModal staged coordinatesOnly isOpen={pickerOpen} resetOnReopen
      initialCityName={place.cityName || "当前坐标"} initialZone={place.zone}
      initialLatitude={parseCoordinateDegrees(place.latitude, "latitude")} initialLongitude={parseCoordinateDegrees(place.longitude, "longitude")}
      onCancel={() => setPickerOpen(false)} onConfirm={location => {
        setPickerOpen(false);
        setPlace(current => ({ ...current, latitude: location.latitude, longitude: location.longitude, cityName: location.fullName || location.city }));
      }} />
    <div className="small-tool-fields">
      <label>观测经度（东正西负）<TextInput aria-label="观测经度" value={place.longitude ?? ""} onChange={e => { setPlace({ ...place, longitude: e.target.value }); }} /></label>
      <label>观测纬度（北正南负）<TextInput aria-label="观测纬度" value={place.latitude ?? ""} onChange={e => { setPlace({ ...place, latitude: e.target.value }); }} /></label>
      <FieldSelect label="输入坐标" value={type} onChange={value => { setType(value); }} options={[{ value: "ecliptic", label: "黄道坐标" }, { value: "equatorial", label: "赤道坐标" }]} />
      <label>经度（°）<TextInput aria-label="天体经度" type="number" min="0" max="360" step="0.001" value={lon} onChange={e => { setLon(e.target.value); }} /></label>
      <label>纬度（°）<TextInput aria-label="天体纬度" type="number" min="-90" max="90" step="0.001" value={lat} onChange={e => { setLat(e.target.value); }} /></label>
    </div>
    <ShadcnButton variant="default" onClick={calculate} type="button">计算</ShadcnButton>
    {error && <p role="alert">{error}</p>}
    {result && <div className="small-tool-results" aria-label="地平坐标结果">
      <div><span>地平经度（方位角，南起向西）</span><strong>{rounded(result.azimuth)}</strong></div>
      <div><span>真地平纬度</span><strong>{rounded(result.altitudeTrue)}</strong></div>
      <div><span>视地平纬度</span><strong>{rounded(result.altitudeAppa)}</strong></div>
    </div>}
  </div>;
}

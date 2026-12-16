import { Button } from "@/components/ui/button";
import { TechniqueQuickFunctions } from "../../components/workbench/TechniqueQuickFunctions";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Chart } from "../../types";
import { getSession, getSessionGeneration } from "../../api";
import { canonicalSourceValue } from "../../ai/sourceIdentity";
import { readSmallDivinationWorkspace, smallDivinationSourceKey, smallDivinationSnapshotMeta } from "../../platform/smallDivinationCase";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { TextInput, RadioSegmentedControl, FieldSelect, SidebarSection } from "../../components/shared/index";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { calculateChartNative } from "../../platform/tauriBridge";
import { GAN, ZHI, GONG_GUA, FANG_WEI_RING, TUI_DUAN, LIU_YUE_MONTH_NAMES } from "../../platform/feigong/feigongConst.js";
import { mingGong, liuNian, liuYue } from "../../platform/feigong/feigongJu.js";
import { zhuKe, gongDuan, shenDuan, xingDuan, yingQi, shiXiangKey, shengKeRel, wuXingOf, xingShenSunYi } from "../../platform/feigong/feigongDuan.js";
import { object } from "../../utils/resultValue";
import { invokeCnyibuNativeResult } from "../cnyibuNativeRpc";
import { TimePlaceControls, parseCoordinateDegrees, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import { ResultShell } from "../result-shell/ResultShell";
import { WorkbenchInfoTabs } from "../../components/workbench/WorkbenchInfoTabs";
import { haptic } from "../../mobile/mobileHaptics";
import { CnyibuDualPersonaWrapper } from "./CnyibuDualPersonaWrapper";
import type { FeiGongGongDuan, FeiGongJu, FeiGongLiuNianRow, NativeLiurengChartResponse } from "./divinationTypes";
import "./wang-ji-board.css";

type QiMode = "hour" | "manualZhi" | "manualNum" | "yearZhi";
type Tab = "zhuke" | "gongmian" | "minggong" | "duan" | "tuiduan";
type Form = { qiMode: QiMode; zhi: string; num: string; yearZhi: string; useDayGZ: boolean; dayGan: string; dayZhi: string; age: string; gender: "male" | "female"; ask: string; koujing: "zheng" | "yi"; month: number };
type Course = { hourZhi: string; dayGan: string; dayZhi: string; key: string };
type Draft = { moment: TimePlaceValue; form: Form; ju: FeiGongJu | null; castMoment: string; tab: Tab; course?: Course | null };
const defaults: Form = { qiMode: "hour", zhi: "子", num: "", yearZhi: "子", useDayGZ: true, dayGan: "甲", dayZhi: "子", age: "", gender: "male", ask: "", koujing: "zheng", month: 1 };
const tabs: { value: Tab; label: string }[] = [{ value: "zhuke", label: "主客" }, { value: "gongmian", label: "宫面" }, { value: "minggong", label: "命宫·运气" }, { value: "duan", label: "断语·应期" }, { value: "tuiduan", label: "推断" }];
const sourceDrafts = new Map<string, Draft>();
const settingsKey = "xuanyu.feigong.workbench.settings.v1";
const zhiOptions = (ZHI as string[]).map(v => ({ value: v, label: v }));
const ganOptions = (GAN as string[]).map(v => ({ value: v, label: v }));
const ring = FANG_WEI_RING as number[];
const gua = GONG_GUA as Record<number, string>;
function remember(key: string, draft: Draft) { sourceDrafts.delete(key); sourceDrafts.set(key, draft); while (sourceDrafts.size > 4) sourceDrafts.delete(sourceDrafts.keys().next().value!); }
function readSettings(): Pick<Form, "qiMode" | "koujing"> {
  try { const v = JSON.parse(localStorage.getItem(settingsKey) || "{}"); return { qiMode: (["hour", "manualZhi", "manualNum", "yearZhi"] as string[]).includes(v.qiMode) ? v.qiMode : "hour", koujing: v.koujing === "yi" ? "yi" : "zheng" }; }
  catch { return { qiMode: "hour", koujing: "zheng" }; }
}
function sourceKey(chart: Chart) { return canonicalSourceValue({ account: getSession()?.user?.id || "", generation: getSessionGeneration(), workspace: smallDivinationSourceKey(chart) }); }
function initialMoment(chart: Chart): TimePlaceValue {
  const p = object(chart.params);
  return { date: String(p.date || ""), time: String(p.time || ""), zone: String(p.zone || ""), latitude: parseCoordinateDegrees(p.latitude ?? p.lat, "latitude"), longitude: parseCoordinateDegrees(p.longitude ?? p.lon, "longitude"), cityName: String(p.cityName || p.place || "") };
}
function courseFrom(value: unknown, key: string): Course {
  const rec = object(value);
  const nl = object(rec.nongli), cols = object(rec.fourColumns);
  const day = Array.from(String(object(cols.day).ganzi || nl.dayGanZi || ""));
  const hour = Array.from(String(object(cols.time).ganzi || nl.time || ""));
  if (!ganOptions.some(x => x.value === day[0]) || !zhiOptions.some(x => x.value === day[1]) || !zhiOptions.some(x => x.value === hour[1])) throw Error("同课历法缺少日干支或时支，请检查时间地点。");
  return { dayGan: day[0], dayZhi: day[1], hourZhi: hour[1], key };
}
const rpc = <T,>(family: string, method: string, args: unknown[]) => invokeCnyibuNativeResult<T>("cnyibu/feigong-original-native", { family, method, args }, { requireFalse: ["completeModuleAvailable"], label: "飞宫" });
const field = (label: string, content: ReactNode) => <label className="wangji-field"><span>{label}</span>{content}</label>;
function Row({ title, children }: { title: string; children: ReactNode }) { return <div className="fg-info-row"><b>{title}</b><div>{children}</div></div>; }

function Wheel({ ju, selectedGong, onSelectGong }: { ju: FeiGongJu; selectedGong: number | null; onSelectGong: (gong: number) => void }) {
  const zk = zhuKe(ju), c = 215;
  const point = (r: number, deg: number) => [c + r * Math.cos(deg * Math.PI / 180), c + r * Math.sin(deg * Math.PI / 180)];
  const angle = (g: number) => 90 + ring.indexOf(g) * 45;
  const sector = (r0: number, r1: number, a: number) => {
    const [x0, y0] = point(r1, a - 22.5), [x1, y1] = point(r1, a + 22.5), [x2, y2] = point(r0, a + 22.5), [x3, y3] = point(r0, a - 22.5);
    return `M ${x0} ${y0} A ${r1} ${r1} 0 0 1 ${x1} ${y1} L ${x2} ${y2} A ${r0} ${r0} 0 0 0 ${x3} ${y3} Z`;
  };
  return <svg className="fg-wheel" viewBox="0 0 430 430" role="img" aria-label={`飞宫同心盘 起支${ju.qiZhi} 建起${ju.jianZhi} 青龙落${ju.longGong}宫`}>
    {ring.includes(zk?.zhuGong) && <path d={sector(56, 140, angle(zk.zhuGong))} fill="var(--xy-success)" opacity=".14" />}
    {ring.includes(zk?.keGong) && <path d={sector(56, 140, angle(zk.keGong))} fill="var(--xy-danger)" opacity=".12" />}
    {ring.includes(ju.longGong) && <path d={sector(140, 196, angle(ju.longGong))} fill="var(--xy-accent)" opacity=".1" />}
    {[196, 140, 56].map(r => <circle key={r} cx={c} cy={c} r={r} fill="none" stroke="var(--xy-border)" strokeWidth={r === 196 ? 1.5 : 1} />)}
    {Array.from({ length: 12 }, (_, i) => { const [x1, y1] = point(140, 105 + i * 30), [x2, y2] = point(196, 105 + i * 30); return <line key={`z${i}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--xy-border)" />; })}
    {Array.from({ length: 8 }, (_, i) => { const [x1, y1] = point(56, 112.5 + i * 45), [x2, y2] = point(140, 112.5 + i * 45); return <line key={`g${i}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--xy-border)" />; })}
    <g role="button" tabIndex={0} aria-label="中宫查宫" aria-pressed={selectedGong === 5}
      className={`fg-palace-hit${selectedGong === 5 ? " is-selected" : ""}`}
      onClick={() => onSelectGong(5)}
      onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelectGong(5); } }}>
      <circle className="fg-palace-sector" cx={c} cy={c} r={55} />
      <text x={c} y={c - 6} textAnchor="middle" fontSize="11" fill="var(--xy-accent)">中宫</text>
      <text x={c} y={c + 15} textAnchor="middle" fontSize="19" fill="var(--xy-text)">{ju.tianGan.zhongGong.join("")}</text>
    </g>
    {ring.map(g => { const [x, y] = point(92, angle(g)); const d = gongDuan(ju, g); const active = selectedGong === g;
      return <g key={g} textAnchor="middle" role="button" tabIndex={0} aria-label={`${g}宫 ${gua[g]} 查宫`} aria-pressed={active}
        className={`fg-palace-hit${active ? " is-selected" : ""}`}
        onClick={() => onSelectGong(g)}
        onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelectGong(g); } }}>
        <path className="fg-palace-sector" d={sector(56, 140, angle(g))} />
        <text x={x} y={y - 14} fontSize="11" fill="var(--xy-text-muted)">{g} {gua[g]}</text><text x={x} y={y + 2} fontSize="15" fill="var(--xy-text)">{d.gan.join("")}</text><text x={x} y={y + 18} fontSize="12" fill="var(--xy-accent)">{d.men ? `${d.men}门` : ""}</text>
        {zk?.zhuGong === g && <text x={x - 26} y={y + 2} fontSize="11" fill="var(--xy-success)">主</text>}{zk?.keGong === g && <text x={x + 26} y={y + 2} fontSize="11" fill="var(--xy-danger)">客</text>}
      </g>; })}
    {(ZHI as string[]).map((z, i) => { const [x, y] = point(168, 90 + i * 30); return <g key={z} textAnchor="middle"><text x={x} y={y - 12} fontSize="13" fill={z === ju.qiZhi ? "var(--xy-accent)" : "var(--xy-text)"}>{z}</text><text x={x} y={y + 3} fontSize="11" fill="var(--xy-text-muted)">{ju.yuanShen[z]}</text><text x={x} y={y + 17} fontSize="11" fill="var(--xy-text-muted)">{ju.tianXing[z]}</text></g>; })}
  </svg>;
}

export function FeiGongBoard({ chart }: { chart: Chart }) {
  const key = sourceKey(chart);
  return <FeiGongWorkspace key={key} chart={chart} source={key} />;
}
function FeiGongWorkspace({ chart, source }: { chart: Chart; source: string }) {
  const stored = (readSmallDivinationWorkspace(chart)?.state || sourceDrafts.get(source)) as Draft | undefined;
  const [moment, setMoment] = useState(() => stored?.moment || initialMoment(chart));
  const [form, setForm] = useState<Form>(() => stored?.form || { ...defaults, ...readSettings() });
  const [ju, setJu] = useState<FeiGongJu | null>(() => stored?.ju || null);
  const [castMoment, setCastMoment] = useState(() => stored?.castMoment || "");
  const [tab, setTab] = useState<Tab>(() => stored?.tab || "zhuke");
  const [selectedGong, setSelectedGong] = useState<number | null>(null);
  const [course, setCourse] = useState<Course | null>(() => stored?.course || null);
  const [error, setError] = useState(""), [calendarError, setCalendarError] = useState(""), [loading, setLoading] = useState(false), [retry, setRetry] = useState(0);
  const momentKey = JSON.stringify(moment);
  const needsCalendar = form.qiMode === "hour" || form.useDayGZ;
  const waitingForCalendar = needsCalendar && course?.key !== momentKey;
  const calendarIssue = needsCalendar ? calendarError : "";
  const castDisabled = loading || waitingForCalendar;
  const [recast, setRecast] = useState<string | null>(() => stored?.ju && stored.castMoment !== momentKey ? momentKey : null);
  const request = useRef(0), snapshotRequest = useRef(0);
  const draft = useRef<Draft>({ moment, form, ju, castMoment, tab, course }); draft.current = { moment, form, ju, castMoment, tab, course };
  useEffect(() => () => { request.current++; snapshotRequest.current++; remember(source, draft.current); }, [source]);
  useEffect(() => { try { localStorage.setItem(settingsKey, JSON.stringify({ qiMode: form.qiMode, koujing: form.koujing })); } catch { /* session only */ } }, [form.qiMode, form.koujing]);
  useEffect(() => {
    if (stored?.course?.key === momentKey && retry === 0) return;
    let live = true; setCourse(null); setCalendarError("");
    const latitude = parseCoordinateDegrees(moment.latitude, "latitude"), longitude = parseCoordinateDegrees(moment.longitude, "longitude");
    if (!moment.date || !moment.time || !moment.zone || latitude === undefined || longitude === undefined) { setCalendarError("请填写完整的起局时间和地点。"); return () => { live = false; }; }
    const p = object(chart.params), options = object(p.options), calendarOptions: Record<string, unknown> = {};
    for (const name of ["timeAlg", "after23NewDay", "lateZiHourUseNextDay"]) if (options[name] !== undefined) calendarOptions[name] = options[name];
    calculateChartNative<NativeLiurengChartResponse>({ kind: "liureng-gods", name: "飞宫同课", params: { ...p, ...moment, latitude, longitude, options: calendarOptions } })
      .then(value => { if (live) setCourse(courseFrom(value?.result?.liureng, momentKey)); })
      .catch(cause => { if (live) setCalendarError(cause instanceof Error ? cause.message : String(cause)); });
    return () => { live = false; };
  }, [momentKey, retry]);
  const cast = async (calendar: Course | null, key: string) => {
    const id = ++request.current; snapshotRequest.current++; invalidateTechniqueSnapshot("feigong"); setLoading(true); setError("");
    if (needsCalendar && (!calendar || calendar.key !== key)) { setLoading(false); setJu(null); setError(calendarIssue || "请等待同课历法，或使用手动干支及起支。"); return; }
    const num = Number(form.num);
    if (form.qiMode === "manualNum" && (!Number.isSafeInteger(num) || num < 1)) { setLoading(false); setJu(null); setError("数取请输入大于零的整数。"); return; }
    try {
      const zhi = await rpc<string>("ju", "resolveQiZhi", [{ mode: form.qiMode, hourZhi: calendar?.hourZhi, zhi: form.zhi, num, yearZhi: form.yearZhi }]);
      if (!zhiOptions.some(x => x.value === zhi)) throw Error("未能取得合法起支。");
      const next = await rpc<FeiGongJu | null>("ju", "buildJu", [{ zhi, dayGan: form.useDayGZ ? calendar?.dayGan : form.dayGan, dayZhi: form.useDayGZ ? calendar?.dayZhi : form.dayZhi }]);
      if (!next?.tianGan?.gongGan || !Array.isArray(next.tianGan.zhongGong) || !next?.baMen?.gongMen || !next.yuanShen || !next.tianXing) throw Error("飞宫盘面数据不完整。");
      if (id !== request.current) return;
      setJu(next); setCastMoment(key); setSelectedGong(null); setLoading(false); haptic("medium");
    } catch (cause) { if (id === request.current) { setJu(null); setLoading(false); setError(cause instanceof Error ? cause.message : String(cause)); } }
  };
  useEffect(() => {
    if (recast && (course?.key === recast || !needsCalendar)) {
      setRecast(null);
      void cast(course?.key === recast ? course : null, recast);
    }
  }, [recast, course?.key, needsCalendar]);
  const visible = !loading && !recast ? ju : null;
  useEffect(() => {
    const id = ++snapshotRequest.current;
    if (!visible) { invalidateTechniqueSnapshot("feigong"); return; }
    invalidateTechniqueSnapshot("feigong");
    const timeLines = [`时间:${moment.date} ${moment.time} ${moment.zone}`, `地点:${moment.cityName || "未命名地点"} ${String(moment.longitude ?? "")} ${String(moment.latitude ?? "")}`];
    rpc("snapshot", "buildFeiGongSnapshotText", [visible, { askEvent: form.ask, mingAge: Number(form.age) || null, mingGender: form.gender, liuYueMonth: form.month, koujing: form.koujing, timeLines }])
      .then(text => { if (id === snapshotRequest.current && typeof text === "string" && text.trim()) saveTechniqueSnapshot("feigong", text, { tab: "飞宫盘", source: "cnyibu/feigong-original-native", ...smallDivinationSnapshotMeta(chart, { moment, form, ju: visible, castMoment, tab, course }, text) }); })
      .catch(() => { /* A failed snapshot remains unavailable; the visible board is still real. */ });
    return () => { snapshotRequest.current++; };
  }, [chart, visible, form, castMoment, tab, course, momentKey]);
  const put = <K extends keyof Form>(key: K, value: Form[K]) => setForm(old => ({ ...old, [key]: value }));
  const changeMoment = (next: TimePlaceValue) => { const key = JSON.stringify(next); if (key !== momentKey && ju) { request.current++; snapshotRequest.current++; setLoading(false); invalidateTechniqueSnapshot("feigong"); setRecast(key); } setMoment(next); };
  const start = () => { setRecast(null); void cast(course, momentKey); };
  const zk = visible ? zhuKe(visible) : null;
  const mg = visible && Number(form.age) > 0 ? mingGong({ age: Number(form.age), gender: form.gender, ju: visible }) : null;
  const years = visible?.dayZhi ? liuNian({ dayZhi: visible.dayZhi, gender: form.gender, maxAge: 12, ju: visible }) : [];
  const month = visible ? liuYue({ ju: visible, monthNum: form.month }) : null;
  const rel = month && mg?.gong != null ? shengKeRel(wuXingOf(month.zhi), wuXingOf(gua[mg.gong])) : null;
  const monthShen = month ? shenDuan(month.shen) : null;
  const sunyi = rel && monthShen ? xingShenSunYi(monthShen.jiXiong, rel) : null;
  const info = () => {
    if (tab === "tuiduan") return <>{(TUI_DUAN as string[]).map((text, i) => <Row key={i} title={`第${i + 1}条`}>{text}</Row>)}</>;
    if (!visible) return <p className="wangji-empty">{tab === "zhuke" ? "择起支后「定局」，此处显示主客落宫。" : "定局后显示对应判读。"}</p>;
    if (tab === "zhuke") return zk && (zk.zhuGong != null || zk.keGong != null) ? <><Row title="主(日干)">{zk.zhuGong != null ? `${visible.dayGan} 落 ${zk.zhuGong} 宫(${gua[zk.zhuGong] || "中"})` : "未录日干"}</Row><Row title="客(日支)">{zk.keGong != null ? `${visible.dayZhi} 落 ${zk.keGong} 宫(${gua[zk.keGong] || "中"})` : "未录日支"}</Row><p>{zk.text}</p></> : <p>未录日干支，主客不定。</p>;
    if (tab === "gongmian") return <>{ring.map(g => { const d = gongDuan(visible, g) as FeiGongGongDuan; return <Row key={g} title={`${g} ${d.gua}宫`}>门{d.men || "—"} 干{d.gan.join("") || "—"} | {d.zhis.map((z) => `${z.zhi}·${z.shen}·${z.xing}`).join(" ")}</Row>; })}</>;
    if (tab === "minggong") return <>{mg ? <><Row title="命宫">{mg.gong != null ? `${mg.gong}(${gua[mg.gong] || "中"}) · 调整数 ${mg.adjusted}${mg.zhiWu && mg.via ? ` · 值五宫看${mg.via.join("转")}` : ""}` : "不可定宫"}</Row>{(mg.flags || []).map((v: string, i: number) => <Row key={i} title="注">{v}</Row>)}</> : <p>左栏录年龄性别即定命宫（十位减三加减法，五宫看干）。</p>}
      {years.length > 0 && <><h4>流年（从日支{visible.dayZhi}起 · {form.gender === "female" ? "女逆" : "男顺"} · 一支一岁）</h4><div className="fg-years">{(years as FeiGongLiuNianRow[]).map((v) => <div key={v.age}><b>{v.age}岁</b> {v.zhi} · {v.gong}宫<br />{v.shen}·{v.xing}·{v.men}门</div>)}</div></>}
      <div className="fg-month"><b>流月</b><FieldSelect ariaLabel="飞宫流月" value={form.month} onChange={v => put("month", v)} options={(LIU_YUE_MONTH_NAMES as string[]).map((v, i) => ({ value: i + 1, label: `${v}月` }))} /></div>{month && <Row title={`${LIU_YUE_MONTH_NAMES[form.month - 1]}月·建${month.zhi}`}>{month.gong}宫 · {month.shen}·{month.xing}·{month.men}门{rel ? ` · 月对命宫:${rel}${sunyi ? `(${sunyi})` : ""}` : ""}</Row>}</>;
    const event = shiXiangKey(form.ask, { heKuiKoujing: form.koujing });
    const shen = visible.dayZhi ? shenDuan(visible.yuanShen[visible.dayZhi]) : null;
    const xing = visible.dayZhi ? xingDuan(visible.tianXing[visible.dayZhi], form.koujing) : null;
    const yq = yingQi(visible), zhug = ring.includes(zk?.zhuGong) ? gongDuan(visible, zk.zhuGong) : null, keg = ring.includes(zk?.keGong) ? gongDuan(visible, zk.keGong) : null;
    return <>{event && <Row title="事项">{event.hint}</Row>}{shen && <Row title={`日支${visible.dayZhi}`}>{shen.shen}({shen.jiXiong}):{shen.text}</Row>}{xing && <Row title="天星">{xing.xing}{xing.alias ? `·${xing.alias}` : ""}:{xing.text}</Row>}{zhug?.men && <Row title={`主宫${zk.zhuGong}门`}>{zhug.men}({zhug.menDuan?.jiXiong}):{zhug.menDuan?.ti}</Row>}{keg?.men && <Row title={`客宫${zk.keGong}门`}>{keg.men}({keg.menDuan?.jiXiong}):{keg.menDuan?.ti}</Row>}{yq && <Row title="应期">中宫{yq.zhongGong.join("")} → {yq.shi};{yq.note}</Row>}</>;
  };
  const settingsPanel = <aside data-workbench-settings="" className="wangji-settings" aria-label="飞宫设置"><h3>飞宫设置</h3>
      <SidebarSection title="时间与地点" collapsible={false}><TimePlaceControls label="飞宫" value={moment} onChange={changeMoment} referenceView heading={null} className="wangji-time-place" onApply={next => { changeMoment(next); setRetry(x => x + 1); }} /></SidebarSection>
      <SidebarSection title="起局参数" storageKey="fg.controls"><div className="fg-controls"><div className="wangji-form-grid">
        {field("起支", <FieldSelect ariaLabel="飞宫起支" value={form.qiMode} onChange={v => put("qiMode", v)} options={[{ value: "hour", label: `按占时(${course?.key === momentKey ? course.hourZhi : "?"})` }, { value: "manualZhi", label: "选支" }, { value: "manualNum", label: "数取" }, { value: "yearZhi", label: "年命佈局(生年支)" }]} />)}
        {field("日干支", <FieldSelect ariaLabel="飞宫日干支" value={form.useDayGZ ? "auto" : "manual"} onChange={v => put("useDayGZ", v === "auto")} options={[{ value: "auto", label: `随盘(${course?.key === momentKey ? course.dayGan + course.dayZhi : "?"})` }, { value: "manual", label: "手动" }]} />)}
        {form.qiMode === "manualZhi" && field("支", <FieldSelect ariaLabel="飞宫指定起支" value={form.zhi} onChange={v => put("zhi", v)} options={zhiOptions} />)}
        {form.qiMode === "yearZhi" && field("生年支", <FieldSelect ariaLabel="飞宫生年支" value={form.yearZhi} onChange={v => put("yearZhi", v)} options={zhiOptions} />)}
        {form.qiMode === "manualNum" && field("数", <TextInput aria-label="飞宫数取" type="number" min={1} placeholder="≥1" value={form.num} onChange={e => put("num", e.currentTarget.value)} />)}
        {!form.useDayGZ && field("干/支", <div className="fg-pair"><FieldSelect ariaLabel="飞宫手动日干" value={form.dayGan} onChange={v => put("dayGan", v)} options={ganOptions} /><FieldSelect ariaLabel="飞宫手动日支" value={form.dayZhi} onChange={v => put("dayZhi", v)} options={zhiOptions} /></div>)}
      </div>{field("命宫", <div className="fg-pair"><TextInput aria-label="飞宫命宫年龄" type="number" min={1} max={120} placeholder="年龄" value={form.age} onChange={e => put("age", e.currentTarget.value)} /><RadioSegmentedControl ariaLabel="飞宫命宫性别" size="sm" value={form.gender} onChange={v => put("gender", v)} options={[{ value: "male", label: "男" }, { value: "female", label: "女" }]} /></div>)}
      {field("问事", <TextInput aria-label="飞宫问事" placeholder="所占何事" value={form.ask} onChange={e => put("ask", e.currentTarget.value)} />)}
      {field("河魁口径", <RadioSegmentedControl ariaLabel="河魁口径" size="sm" value={form.koujing} onChange={v => put("koujing", v)} options={[{ value: "zheng", label: "正传·收" }, { value: "yi", label: "异文·开" }]} />)}<small>收/开之河魁·贵人归属两说</small>
      <Button className="fg-cast w-full" onClick={start} disabled={castDisabled} variant="outline" type="button">定局</Button>
      {error && <p role="alert" className="wangji-error">{error}</p>}{calendarIssue && <p role="alert" className="wangji-error">{calendarIssue} <Button size="sm" onClick={() => setRetry(x => x + 1)} variant="outline" type="button">重试</Button></p>}{loading && <p role="status">正在定局…</p>}</div></SidebarSection>
    </aside>;
  const selectedDuan = visible && selectedGong != null && selectedGong !== 5 ? (gongDuan(visible, selectedGong) as FeiGongGongDuan) : null;
  const selectGong = (gong: number) => { haptic("selection"); setSelectedGong(prev => prev === gong ? null : gong); };
  const stage = <main className="wangji-center" aria-label="飞宫盘面">{visible ? <article className="wangji-board fg-board"><header><div><h2>飞宫同心盘</h2><span>内环八宫卦·飞干·八门 / 外环十二支·原神·建除天星</span></div><span>起支 {visible.qiZhi} · 建起 {visible.jianZhi} · 青龙落{visible.longGong}宫</span></header><Wheel ju={visible} selectedGong={selectedGong} onSelectGong={selectGong} />
    {selectedGong != null && <div className="fg-palace-inspect" role="status" aria-label="已选宫位详览">
      {selectedGong === 5 ? (
        <><strong>中宫（五宫）</strong><span>寄干：{visible.tianGan.zhongGong.join("") || "—"}</span></>
      ) : selectedDuan ? (
        <><strong>{selectedGong} {selectedDuan.gua}宫</strong><span>门：{selectedDuan.men ? `${selectedDuan.men}门` : "—"} · 干：{selectedDuan.gan.join("") || "—"} · {selectedDuan.zhis.map((z) => `${z.zhi}·${z.shen}·${z.xing}`).join(" / ")}</span></>
      ) : null}
    </div>}
  </article> : <div className="wangji-empty">
    {loading || (recast && !calendarIssue) ? "正在按当前时地定局…" : error || calendarIssue || "请择起支而定局"}
    {waitingForCalendar && !calendarIssue && !recast && <p role="status">正在准备同课历法…</p>}
  </div>}</main>;
  const details = <aside className="wangji-information" aria-label="局面判读"><h3>局面判读</h3><WorkbenchInfoTabs label="局面判读" items={tabs} value={tab} onChange={setTab} panelClassName="wangji-information-content fg-information">{info()}</WorkbenchInfoTabs></aside>;
  const feigongPlainResult = visible
    ? {
        title: `起支 ${visible.qiZhi} · 建起 ${visible.jianZhi} · 青龙落${visible.longGong}宫`,
        subBadge: visible.dayZhi ? `日支 ${visible.dayZhi}` : undefined,
      }
    : undefined;
  return <CnyibuDualPersonaWrapper kind="feigong" title="飞宫小奇门" chart={chart} result={feigongPlainResult}>
  <ResultShell kind="feigong" rootClassName="fg-shell xy-workbench-frame" ariaLabel="飞宫小奇门结果">
    <TechniqueQuickFunctions kind="feigong" label="飞宫" save hasResult={Boolean(visible)}
      actions={[{ label: "定局", desktopOnly: true, onClick: start, disabled: castDisabled }]} />
    <ResponsiveWorkbench desktopColumns="standard" desktopFill title="飞宫小奇门" className="wangji-workspace fg-workspace mundane-mobile-workbench"
      overlayClassName="mundane-mobile-overlay" settings={settingsPanel} details={details}
      desktopContent={<>{settingsPanel}{stage}{details}</>}
      stage={<div className="mundane-mobile-stage">
        <div className="mundane-mobile-actions"><Button variant="default" onClick={start} disabled={castDisabled} type="button">定局</Button></div>
        {error && <p role="alert" className="wangji-error">{error}</p>}
        {calendarIssue && <p role="alert" className="wangji-error">{calendarIssue} <Button size="sm" onClick={() => setRetry(x => x + 1)} variant="outline" type="button">重试</Button></p>}
        {loading && <p role="status">正在定局…</p>}
        {visible ? <><p className="mundane-mobile-scroll-hint">左右滑动查看完整盘面</p><div className="mundane-mobile-chart-scroll fg-mobile-chart-scroll" role="region" aria-label="飞宫盘面放大查看" tabIndex={0}>{stage}</div></> : stage}
      </div>} />
  </ResultShell>
  </CnyibuDualPersonaWrapper>;
}

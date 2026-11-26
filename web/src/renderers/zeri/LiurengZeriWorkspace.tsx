import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Button } from "@/components/ui/button";
import { useEffect, useMemo, useState } from "react";
import { XQInput, XQModal, XQSelect, XQSideSection, XQTextArea, XQToastNotice } from "../../components/xq-ui";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { archiveRepository } from "../../archive/repository";
import { buildLiurenPanelsFromEngine } from "../../platform/liureng/panels";
import { ZHANDUAN_CATEGORIES } from "../../platform/liureng/LRZhanDuanDoc.js";
import { astroYear } from "../../platform/calendar/civilCalendar";
import { buildJinKouRunYear } from "../../platform/jinkou/runYear";
import { calculateChartNative } from "../../platform/tauriBridge";
import { signForYuejiang } from "../../platform/liureng/compute";
import { computeLiurengScanPan } from "../../platform/zeri/liurengZeriScanV3132.js";
import { zeriCaseSubtab } from "../../platform/zeri/zeriCase";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { liuyaoCoordinate, LiuYaoTimePlace, type LiuYaoTimePlaceValue } from "../liuyao/LiuYaoTimePlace";
import { LiuRenRightDeck, type LiurenDeckTab } from "../liureng/LiuRenRightDeck";
import { LiuRenSquareBoard } from "../liureng/LiuRenSquareBoard";
import { CirclePan } from "../liureng/LiuRenCirclePan";
import { JinKouBirthSection, readJinKouBirth } from "../jinkou/JinKouBirthSection";
import { LiurengZeriPanel } from "./LiurengZeriPanel";
import { useZeriAiSnapshot, zeriGeoFromChart, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import "../liuyao/liuyao-workspace.css";
import "../liureng/liuren-workspace.css";
import "../liureng/liuren-reference-workbench.css";
import "./TianxingZeriWorkspace.css";

type Options = { guirengType: number; yueMode: string; yinyangSystem: string; after23NewDay: number; lateZiHourUseNextDay: number; [key: string]: any };
const DEFAULT_OPTIONS: Options = { guirengType: 2, yueMode: "zhongqi", yinyangSystem: "danmu", after23NewDay: 1, lateZiHourUseNextDay: 1,
  fenZhouYe: "chenhun", seHaiMethod: "app", seHaiBoundary: "app", shiRuKe: false, yearShenShaSort: "sanyuan", tuWangShuai: "siji", zhangshengElem: "",
  xiangOn: false, zhanCategory: "general", liurengStyle: "square", liurengBirth: "" };
const GUIREN = ["六壬法贵人", "遁甲法贵人", "星占法贵人", "甲戊兼牛羊", "干合阳阴贵"];

export function LiurengZeriWorkspace({ chart, zone }: ZeriPanelProps) {
  const [initial] = useState(() => {
    const source = chart?.params || {};
    const saved = zeriCaseSubtab(chart) === "liurengzeri";
    const geo = zeriGeoFromChart(chart);
    const resolvedZone = String(zone || source.zone || "+08:00");
    let now = { date: "", time: "" };
    try { now = chartZoneCurrentCivil(new Date(), resolvedZone); } catch { /* invalid zone is reported by the workbench */ }
    return {
      place: { date: saved ? String(source.date || "") : now.date, time: saved ? String(source.time || "") : now.time,
        zone: resolvedZone, latitude: geo.lat, longitude: geo.lon, cityName: geo.pos } as LiuYaoTimePlaceValue,
      options: { ...DEFAULT_OPTIONS, ...(saved ? source.options || {} : {}) } as Options,
    };
  });
  const [place, setPlace] = useState(initial.place);
  const [options, setOptions] = useState<Options>(initial.options);
  const [deckTab, setDeckTab] = useState<LiurenDeckTab>("dage");
  const [selectedBranch, setSelectedBranch] = useState("");
  const [circlePreview, setCirclePreview] = useState(false);
  const [birthRetry, setBirthRetry] = useState(0);
  const [birthDraftVersion, setBirthDraftVersion] = useState(0);
  const [birthContext, setBirthContext] = useState<{ key: string; status: "loading" | "ready" | "error"; yearGanZi?: string; error?: string } | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchVisited, setSearchVisited] = useState(false);
  const [caseOpen, setCaseOpen] = useState(false);
  const [caseName, setCaseName] = useState("");
  const [caseNotes, setCaseNotes] = useState("");
  const [caseError, setCaseError] = useState("");
  const [caseMessage, setCaseMessage] = useState("");
  const [caseBusy, setCaseBusy] = useState(false);
  const latitude = liuyaoCoordinate(place.latitude, "latitude"), longitude = liuyaoCoordinate(place.longitude, "longitude");
  const birthKey = typeof options.liurengBirth === "string" ? options.liurengBirth : "";
  const birth = useMemo(() => readJinKouBirth(birthKey), [birthKey]);
  useEffect(() => {
    if (!birth || !birthKey) { setBirthContext(null); return; }
    let current = true;
    setBirthContext({ key: birthKey, status: "loading" });
    calculateChartNative<any>({ kind: "liureng-gods", name: "六壬卜卦人", params: {
      date: birth.date, time: birth.time, zone: birth.zone, latitude: birth.latitude, longitude: birth.longitude,
      gender: birth.gender === "female" ? "female" : "male",
      options: { after23NewDay: birth.after23NewDay, lateZiHourUseNextDay: birth.lateZiHourUseNextDay },
    } }).then(response => {
      if (!current) return;
      const lr = response?.result?.liureng;
      const raw = String(lr?.fourColumns?.year?.ganzi || lr?.nongli?.yearGanZi || lr?.nongli?.yearJieqi || lr?.nongli?.year || "");
      const yearGanZi = raw.match(/[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/)?.[0];
      if (!yearGanZi) throw new Error("未返回卜卦人生年干支。");
      setBirthContext({ key: birthKey, status: "ready", yearGanZi });
    }).catch(error => {
      if (current) setBirthContext({ key: birthKey, status: "error", error: error instanceof Error ? error.message : String(error) });
    });
    return () => { current = false; };
  }, [birthKey, birthRetry]);
  const currentBirth = birthContext?.key === birthKey ? birthContext : null;

  const pan = useMemo(() => {
    if (latitude === undefined || longitude === undefined || !place.date || !place.time) return null;
    try {
      chartZoneCurrentCivil(new Date(), place.zone);
      return computeLiurengScanPan({ zone: place.zone, lat: latitude, lon: longitude, gpsLat: latitude, gpsLon: longitude, ad: 1 }, options, place.date, place.time);
    } catch { return null; }
  }, [place.date, place.time, place.zone, latitude, longitude, options]);
  const pillar = (key: string) => pan?.fourColumns?.[key]?.ganzi || pan?.fourColumns?.[key]?.ganZhi || "";
  const computed = pan && { ...pan, meta: { dayGanZi: pillar("day"), hourZhi: pillar("time").slice(1), yue: pan.yue, isDiurnal: pan.diurnal } };
  const panels = useMemo(() => {
    if (!pan) return null;
    const gz = (key: string) => pan.fourColumns?.[key]?.ganzi || pan.fourColumns?.[key]?.ganZhi || "";
    const dateYear = (date: string) => {
      const match = /^(-?\d{1,6})[-/]/.exec(date);
      return match ? astroYear(Number(match[1])) : NaN;
    };
    const yearGanZi = currentBirth?.status === "ready" ? currentBirth.yearGanZi || "" : "";
    const runyear = birth && yearGanZi ? buildJinKouRunYear({
      birthYear: dateYear(birth.date), birthGanZi: yearGanZi, eventYear: dateYear(place.date),
      eventGanZi: gz("year"), gender: birth.gender,
    }) : null;
    return buildLiurenPanelsFromEngine({ dayGanZi: gz("day"), timeGanZi: gz("time"), monthGanZi: gz("month"), yearGanZi: gz("year"),
      sign: signForYuejiang(pan.yue) || "", isDiurnal: pan.diurnal, guirengType: options.guirengType,
      yearShenShaSort: options.yearShenShaSort, tuWangShuai: options.tuWangShuai, zhangshengElem: options.zhangshengElem,
      zhanCategory: options.zhanCategory, benMingBranch: yearGanZi[1] || "", runyear, prebuilt: pan });
  }, [pan, options.guirengType, options.yearShenShaSort, options.tuWangShuai, options.zhangshengElem, options.zhanCategory, birth, currentBirth, place.date]);
  const circleCourse = computed && panels?.ok ? { ...computed, panels } : null;
  const xiangEnabled = options.xiangOn === true || options.xiangOn === 1 || options.xiangOn === "1";
  const pickBranch = (branch: string) => {
    setSelectedBranch(previous => previous === branch ? "" : branch);
    setDeckTab("xiang");
  };
  useZeriAiSnapshot("择日·六壬", () => pan ? [
    `时间：${place.date} ${place.time}（时区 ${place.zone}）`,
    `地点：${place.cityName || "未命名地点"}（${longitude}, ${latitude}）`,
    `四柱：${["year", "month", "day", "time"].map(pillar).join(" ")}`,
    `月将：${pan.yue}；${pan.diurnal ? "昼占" : "夜占"}；贵人：${pan.layout?.guizi || "未取数"}`,
    `课式：${pan.sanChuan?.name || "未取数"}；三传：${(pan.sanChuan?.cuang || []).join(" / ") || "未取数"}`,
    ...(pan.ke?.raw || []).map((row: string[], index: number) => `${index + 1}课：${row.join(" / ")}`),
  ].join("\n") : "", [pan, place.date, place.time, place.zone, place.cityName, latitude, longitude]);

  const adopt = (payload: ZeriAdoptPayload, frozen: Record<string, unknown>) => {
    setPlace(previous => ({ ...previous, date: payload.dateStr, time: payload.timeStr, zone: payload.zone,
      latitude: payload.latitude ?? previous.latitude, longitude: payload.longitude ?? previous.longitude,
      cityName: payload.pos || previous.cityName }));
    const { _natal, liurengBirth: _birth, liurengStyle: _style, xiangOn: _xiang, zhanCategory: _category, ...scanOptions } = frozen;
    const natal = _natal && typeof _natal === "object" ? _natal as any : null;
    const sourceBirth = natal?.birth;
    const nextBirth = sourceBirth && typeof sourceBirth.date === "string" && typeof sourceBirth.time === "string" && typeof sourceBirth.zone === "string" &&
      typeof natal.male === "boolean" && Number.isInteger(natal.bornYear) && Number(sourceBirth.date.slice(0, 4)) === natal.bornYear ? {
        date: sourceBirth.date, time: sourceBirth.time, zone: sourceBirth.zone, gender: natal.male ? "male" : "female",
        latitude: payload.latitude ?? birth?.latitude ?? latitude, longitude: payload.longitude ?? birth?.longitude ?? longitude,
        cityName: payload.pos || birth?.cityName || place.cityName || "", after23NewDay: scanOptions.after23NewDay !== 0,
        lateZiHourUseNextDay: scanOptions.lateZiHourUseNextDay !== 0,
      } : null;
    const hasNextBirth = nextBirth && nextBirth.latitude !== undefined && nextBirth.longitude !== undefined;
    setOptions(previous => ({ ...previous, ...scanOptions,
      ...(hasNextBirth ? { liurengBirth: JSON.stringify(nextBirth) } : {}) }));
    if (hasNextBirth) setBirthDraftVersion(version => version + 1);
    setSelectedBranch(""); setCaseMessage(""); setSearchOpen(false);
  };
  const saveCase = async () => {
    if (!pan || caseBusy) return;
    const name = caseName.trim();
    if (!name) { setCaseError("请输入事件名称。"); return; }
    setCaseBusy(true); setCaseError("");
    try {
      const params = { date: place.date, time: place.time, zone: place.zone, latitude, longitude, cityName: place.cityName, options };
      await archiveRepository.saveLocal({ kind: "zeri", name, params: JSON.parse(JSON.stringify(params)),
        result: JSON.parse(JSON.stringify(pan)), coreVersion: "zeri-liureng-v1", calculatedAt: new Date().toISOString() },
        { recordType: "case", name, notes: caseNotes, settings: { schema: "zeri-liureng-v1", module: "liurengzeri" } });
      setCaseOpen(false); setCaseMessage("事盘已保存到本地档案。");
    } catch (error) { setCaseError(error instanceof Error ? error.message : String(error)); }
    finally { setCaseBusy(false); }
  };
  const update = (key: keyof Options, value: string | number | boolean) => { setOptions(previous => ({ ...previous, [key]: value })); setCaseMessage(""); };
  const settings = <aside data-workbench-settings="" className="liureng-zeri-sidebar">
      <h2>六壬设置</h2>
      <Button size="sm" onClick={() => { setSearchVisited(true); setSearchOpen(true); }} variant="outline" type="button">六壬择日…</Button>
      <Button size="sm" disabled={!pan} onClick={() => { setCaseName(`六壬 ${place.date} ${place.time}`); setCaseNotes(""); setCaseError(""); setCaseMessage(""); setCaseOpen(true); }} variant="outline" type="button">存为事盘</Button>
      
      <XQSideSection title="时间与地点"><LiuYaoTimePlace label="六壬" heading={null} referenceView value={place} onChange={next => { setPlace(next); setCaseMessage(""); }} />
        <XQSelect label="盘式" value={options.liurengStyle === "circle" ? "circle" : "square"} onChange={value => update("liurengStyle", value)}
          options={[{ value: "square", label: "方盘" }, { value: "circle", label: "圆盘" }]} />
      </XQSideSection>
      <JinKouBirthSection key={birthDraftVersion} title="卜卦人出生时间" label="卜卦人出生" value={birth} defaultPlace={place}
        defaultBoundary={{ after23NewDay: options.after23NewDay !== 0, lateZiHourUseNextDay: options.lateZiHourUseNextDay !== 0 }}
        onConfirm={next => { update("liurengBirth", next ? JSON.stringify(next) : ""); setSelectedBranch(""); }} />
      {currentBirth?.status === "loading" && <ResultFeedback  status={<>正在取得卜卦人生年干支…</>} />}
      {currentBirth?.status === "error" && <ResultFeedback  error={<>卜卦人生年未取到：{currentBirth.error} <Button size="sm" onClick={() => setBirthRetry(value => value + 1)} variant="outline" type="button">重试出生资料</Button></>} />}
      <XQSideSection title="选项"><div className="liureng-zeri-options">
        <XQSelect label="十二长生" value={options.zhangshengElem} options={[{ value: "", label: "随日干" }, ...["木", "火", "土", "金", "水"].map(value => ({ value, label: value }))]} onChange={value => update("zhangshengElem", value)} />
        <XQSelect label="贵人体系" value={options.guirengType} options={GUIREN.map((label, value) => ({ value, label }))} onChange={value => update("guirengType", Number(value))} />
        <XQSelect label="起课法" value="zheng" disabled title="择日按正时正将扫描" options={[{ value: "zheng", label: "正时正将" }]} />
        <XQSelect label="换将" value={options.yueMode} options={[{ value: "zhongqi", label: "中气过宫" }, { value: "jieqi", label: "按节换将" }]} onChange={value => update("yueMode", value)} />
        <XQSelect label="分昼夜" value={options.fenZhouYe} options={[{ value: "chenhun", label: "晨昏分昼夜" }, { value: "maoyou", label: "卯酉分昼夜" }, { value: "yinshen", label: "寅申分昼夜" }]} onChange={value => update("fenZhouYe", value)} />
        <XQSelect label="涉害取舍" value={options.seHaiMethod} options={[{ value: "app", label: "仅下贼上" }, { value: "standard", label: "标准深浅两向" }, { value: "mengzhongji", label: "直取孟仲季" }]} onChange={value => update("seHaiMethod", value)} />
        <XQSelect label="涉害起讫" value={options.seHaiBoundary} options={[{ value: "app", label: "计起点不计本家" }, { value: "both", label: "两端皆计" }, { value: "neither", label: "皆不计" }]} onChange={value => update("seHaiBoundary", value)} />
        <XQSelect label="始入课" value={options.shiRuKe ? 1 : 0} options={[{ value: 0, label: "并入重审" }, { value: 1, label: "单列·九法变十法" }]} onChange={value => update("shiRuKe", value === 1)} />
        <XQSelect label="取象" value={xiangEnabled ? 1 : 0} options={[{ value: 0, label: "关闭" }, { value: 1, label: "开启" }]} onChange={value => {
          update("xiangOn", value === 1); if (value !== 1) setSelectedBranch("");
        }} />
        <XQSelect label="占事类型" value={options.zhanCategory} options={ZHANDUAN_CATEGORIES.map((item: any) => ({ value: item.key, label: item.name }))} onChange={value => update("zhanCategory", value)} />
        <XQSelect label="年神排序" value={options.yearShenShaSort} options={[{ value: "sanyuan", label: "四利三元序" }, { value: "suigui", label: "太岁排轮" }]} onChange={value => update("yearShenShaSort", value)} />
        <XQSelect label="昼夜阳阴归属" value={options.yinyangSystem} disabled={options.guirengType !== 0} options={[{ value: "danmu", label: "旦暮系" }, { value: "yinyang", label: "阴阳系" }]} onChange={value => update("yinyangSystem", value)} />
        <XQSelect label="土旺衰" value={options.tuWangShuai} options={[{ value: "siji", label: "四季月土旺" }, { value: "huotu", label: "火土同宫" }]} onChange={value => update("tuWangShuai", value)} />
        <XQSelect label="换日" value={options.after23NewDay} options={[{ value: 1, label: "23点算第二天" }, { value: 0, label: "24点算第二天" }]} onChange={value => update("after23NewDay", Number(value))} />
        <XQSelect label="晚子时干" value={options.lateZiHourUseNextDay} options={[{ value: 1, label: "次日干" }, { value: 0, label: "当日干" }]} onChange={value => update("lateZiHourUseNextDay", Number(value))} />
      </div></XQSideSection>
    <XQModal open={searchOpen} keepMounted title="六壬择日·择时工作台" width="min(1200px, 96vw)" className="tianxing-search-modal" onClose={() => setSearchOpen(false)}>
      {searchVisited && <LiurengZeriPanel compact chart={{ params: { ...place, latitude, longitude } }} dateStr={place.date} timeStr={place.time}
        zone={place.zone} initialScanOptions={options} onPickSearch={adopt} />}
    </XQModal>
    <XQModal open={caseOpen} title="存为事盘" width={420} className="tianxing-search-modal" closable={!caseBusy} onClose={() => { if (!caseBusy) setCaseOpen(false); }} footer={<>
      <Button disabled={caseBusy} onClick={() => setCaseOpen(false)} variant="outline" type="button">取消</Button><Button variant="default" loading={caseBusy} onClick={() => void saveCase()} type="button">保存事盘</Button>
    </>}>
      <div className="tianxing-field"><label htmlFor="liureng-case-name">事件名称</label><XQInput id="liureng-case-name" aria-label="事件名称" value={caseName} maxLength={80} onChange={event => setCaseName(event.target.value)} /></div>
      <div className="tianxing-field"><label htmlFor="liureng-case-notes">备注</label><XQTextArea id="liureng-case-notes" aria-label="备注" value={caseNotes} maxLength={20000} onChange={event => setCaseNotes(event.target.value)} /></div>
      <p>{place.date} {place.time} · {place.cityName} · {place.zone}</p>
      {caseError && <ResultFeedback  error={<>{caseError}</>} />}
    </XQModal>
    </aside>;
  const stage = <main className="liureng-zeri-chart">
    {computed ? <><p className="liureng-zeri-caption">{place.date} {place.time} · {pillar("day")}日 · 月将{pan.yue} · {pan.sanChuan?.name}</p>
      {options.liurengStyle !== "circle" && <p className="liureng-zeri-scroll-hint">左右滑动查看完整课盘</p>}
      <div className="liureng-zeri-board-scroll" role="region" aria-label="六壬课盘，可横向滚动" tabIndex={0}>
        {options.liurengStyle === "circle" && circleCourse ? <CirclePan course={circleCourse} enabled={xiangEnabled} selected={selectedBranch} onPick={pickBranch} /> :
          <LiuRenSquareBoard computed={computed} backendLiuren={{ ...pan.lrGods, xun: pan.xun }} selectedBranch={selectedBranch} onSelectBranch={xiangEnabled ? pickBranch : undefined} />}
      </div>
      {circleCourse && <Button size="sm" onClick={() => setCirclePreview(true)} variant="outline" type="button">圆形盘</Button>}</> : <ResultFeedback  error={<>无法生成课盘，请检查时间、时区与地点。</>} />}
  </main>;
  const details = <aside className="liureng-zeri-deck">{panels && <LiuRenRightDeck panels={panels} activeTab={deckTab} onTabChange={setDeckTab}
    category={options.zhanCategory} onCategoryChange={value => update("zhanCategory", value)} xiangEnabled={xiangEnabled} selectedBranch={selectedBranch} />}</aside>;
  return <section className="liureng-zeri-workspace xy-liuren technique-sub-panel" aria-label="六壬择日工作台">
    <XQToastNotice message={caseMessage} tone="success" onConsumed={() => setCaseMessage("")} />
    <ResponsiveWorkbench desktopColumns="standard" title="六壬择日" className="liureng-zeri-layout" overlayClassName="xy-liuren liureng-zeri-overlay"
      settings={settings} stage={stage} details={details} preserveStage />
    <XQModal title="圆形盘" open={circlePreview} onClose={() => setCirclePreview(false)} width={430}>{circleCourse && <CirclePan course={circleCourse} />}</XQModal>
  </section>;
}

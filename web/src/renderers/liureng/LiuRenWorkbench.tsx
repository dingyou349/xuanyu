import { NumericTimeBasisSelect } from "../../components/time/CivilTimeControls";
import { Button as ShadcnButton } from "@/components/ui/button";
import { TechniqueQuickFunctions } from "../../components/result/TechniqueQuickFunctions";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Chart } from "../../types";
import { canonicalSourceValue, sourceSignature } from "../../ai/sourceIdentity";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { XQInput, XQModal, XQSelect, XQSideSection } from "../../components/xq-ui";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { calculateChartNative } from "../../platform/tauriBridge";
import { LIUREN_QI_METHODS } from "../../platform/liureng/compute";
import { getXun, ZiList } from "../../platform/liureng/LRConst.js";
import { ZHANDUAN_CATEGORIES } from "../../platform/liureng/LRZhanDuanDoc.js";
import { buildLiurenWorkbenchPan, type LiurenOptions } from "../../platform/liureng/workbench";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { JinKouBirthSection, type JinKouBirth } from "../jinkou/JinKouBirthSection";
import { liuyaoCoordinate, LiuYaoTimePlace } from "../liuyao/LiuYaoTimePlace";
import { birthFrom, liurenBirthRequest, liurenBirthYear, liurenEventRequests, liurenSnapshotText, optionsFrom, placeFrom, readLiurengFrozenCourse, serializeLiurengFrozenCourse, validPlace } from "./liurenSource";
import { LiuRenRightDeck, type LiurenDeckTab } from "./LiuRenRightDeck";
import { CirclePan } from "./LiuRenCirclePan";
import { ResultShell } from "../result-shell/ResultShell";
import "../liuyao/liuyao-workspace.css";
import "./liuren-workspace.css";
import "./liuren-reference-workbench.css";

const branches: string[] = ZiList;
const gans = Array.from("甲乙丙丁戊己庚辛壬癸");
const jiangShort: Record<string, string> = { 贵人: "贵", 螣蛇: "蛇", 朱雀: "雀", 六合: "合", 勾陈: "勾", 青龙: "龙", 天空: "空", 白虎: "虎", 太常: "常", 玄武: "玄", 太阴: "阴", 天后: "后" };
const shortJiang = (name: string) => jiangShort[name] || name;
const object = (value: unknown): Record<string, any> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
const choices = (values: readonly [string, string][]) => values.map(([value, label]) => ({ value, label }));

type Course = ReturnType<typeof buildLiurenWorkbenchPan>;
const houses = [
  { zhi: "巳", row: 1, col: 1 }, { zhi: "午", row: 1, col: 2 }, { zhi: "未", row: 1, col: 3 }, { zhi: "申", row: 1, col: 4 },
  { zhi: "酉", row: 2, col: 4 }, { zhi: "戌", row: 3, col: 4 }, { zhi: "亥", row: 4, col: 4 }, { zhi: "子", row: 4, col: 3 },
  { zhi: "丑", row: 4, col: 2 }, { zhi: "寅", row: 4, col: 1 }, { zhi: "卯", row: 3, col: 1 }, { zhi: "辰", row: 2, col: 1 },
];

function SquarePan({ course, enabled, selected, onPick }: { course: Course; enabled: boolean; selected: string; onPick: (branch: string) => void }) {
  const { layout, ke, sanChuan, meta } = course;
  const xun: string[] = getXun(meta.dayGanZi[0], meta.dayGanZi[1]) || [];
  const dun = (zhi: string) => { const index = xun.indexOf(zhi); return index >= 0 ? gans[index] : "◎"; };
  return <div className="lr-reference-square" role="region" aria-label="六壬方盘">
    <div className="lr-reference-ring" aria-label="天地盘">
      {houses.map(h => {
        const index = layout.downZi.indexOf(h.zhi), up = layout.upZi[index], jiang = layout.houseTianJiang[index];
        const side = h.row === 1 ? "top" : h.row === 4 ? "bottom" : h.col === 1 ? "left" : "right";
        const gan = dun(up);
        const position = side === "top" ? { gridRow: "1 / 4", gridColumn: h.col + 2 }
          : side === "bottom" ? { gridRow: "6 / 9", gridColumn: h.col + 2 }
          : side === "left" ? { gridRow: h.row + 2, gridColumn: "1 / 4" }
          : { gridRow: h.row + 2, gridColumn: "6 / 9" };
        return <ShadcnButton unstyled key={h.zhi} type="button" disabled={!enabled} aria-label={`地盘${h.zhi}，天盘${up}，天将${jiang}，遁干${gan === "◎" ? "旬空" : gan}`} data-side={side}
          aria-pressed={enabled ? selected === up : undefined} className={`lr-reference-house ${selected === up ? "is-selected" : ""}`} style={position} onClick={() => onPick(up)}>
          <span className="lr-house-jiang">{shortJiang(jiang)}</span><span className="lr-house-dun">{gan}</span><strong>{up}</strong>
        </ShadcnButton>;
      })}
    </div>
    <div className="lr-reference-lessons">
      <div className="lr-lesson-grid" aria-label="四课">{[...ke.raw].reverse().map((row: string[], index: number) =>
        <div key={index}><span title={row[0]}>{shortJiang(row[0])}</span><strong>{row[1]}</strong><em>{row[2]}</em></div>)}</div>
      <div className="lr-transmissions" aria-label="三传">{(sanChuan.cuang || []).map((ganZhi: string, index: number) => <div key={index}>
        <span title={sanChuan.liuQin?.[index]}>{sanChuan.liuQin?.[index]?.slice(0, 1) || ""}</span><span>{ganZhi.startsWith("空") ? <span className="lr-visually-hidden">空</span> : ganZhi.slice(0, -1)}</span><strong>{ganZhi.slice(-1)}</strong><em title={sanChuan.tianJiang?.[index]}>{shortJiang(sanChuan.tianJiang?.[index] || "")}</em>
      </div>)}</div>
    </div>
    {enabled && <div className="lr-mobile-pick"><XQSelect label="选择取象宫位" value={selected} onChange={onPick} options={[
      { value: "", label: "请选择宫位" },
      ...houses.map(h => { const index = layout.downZi.indexOf(h.zhi); return {
        value: layout.upZi[index], label: `地盘${h.zhi} · 天盘${layout.upZi[index]} · ${layout.houseTianJiang[index]}`,
      }; }),
    ]} /></div>}
  </div>;
}


export function LiuRenWorkbench({ chart, onRecalculate, onSave, calculating = false, onWorkspaceOptionsChange }: {
  chart: Chart; onRecalculate?: (params: any) => void; onSave?: () => void; calculating?: boolean;
  onWorkspaceOptionsChange?: (options: Record<string, string | number | boolean>) => void;
}) {
  const params = object(chart.params), source = sourceSignature(chart);
  const [place, setPlace] = useState(() => placeFrom(params));
  const [gender, setGender] = useState(() => params.gender === "female" ? "female" : "male");
  const [options, setOptions] = useState(() => optionsFrom(params));
  const [birth, setBirth] = useState<JinKouBirth | null>(() => birthFrom(params, placeFrom(params)));
  const [style, setStyle] = useState<"square" | "circle">(() => object(params.options).liurengStyle === "circle" ? "circle" : "square");
  const [tab, setTab] = useState<LiurenDeckTab>("dage"), [selectedBranch, setSelectedBranch] = useState("");
  const [preview, setPreview] = useState(false), [error, setError] = useState(""), [retry, setRetry] = useState(0);
  const [context, setContext] = useState<{ key: string; status: "loading" | "ready" | "error"; liureng?: any; astro?: any; course?: Course; error?: string } | null>(null);
  const [birthRetry, setBirthRetry] = useState(0);
  const publishedFrozenKey = useRef<string | null>(null);
  const [birthContext, setBirthContext] = useState<{ key: string; status: "loading" | "ready" | "error"; yearGanZi?: string; error?: string } | null>(null);
  useEffect(() => { setPlace(placeFrom(params)); setGender(params.gender === "female" ? "female" : "male"); setOptions(optionsFrom(params));
    setBirth(birthFrom(params, placeFrom(params))); setStyle(object(params.options).liurengStyle === "circle" ? "circle" : "square"); setError(""); setSelectedBranch(""); publishedFrozenKey.current = null; }, [source]);
  const appliedPlace = placeFrom(params);
  const contextKey = canonicalSourceValue({ source, timeAlg: options.timeAlg, after23NewDay: options.after23NewDay, lateZiHourUseNextDay: options.lateZiHourUseNextDay, retry });
  const frozenRead = useMemo(() => {
    const raw = object(params.options).liurengFrozenCourse;
    if (raw === undefined || raw === null || raw === "") return { status: "none" as const };
    return readLiurengFrozenCourse(params, options);
  }, [source, options]);
  useEffect(() => {
    let current = true;
    if (frozenRead.status === "invalid") {
      setContext({ key: contextKey, status: "error", error: frozenRead.error || "保存的六壬冻结课盘无法恢复，请重新起课。" });
      return () => { current = false; };
    }
    if (frozenRead.status === "valid" && frozenRead.course) {
      setContext({ key: contextKey, status: "ready", course: frozenRead.course, liureng: frozenRead.course.lrGods, astro: frozenRead.course.chartLite });
      return () => { current = false; };
    }
    setContext({ key: contextKey, status: "loading" });
    if (!validPlace(appliedPlace)) { setContext({ key: contextKey, status: "error", error: "请先填写完整、有效的起课时间和地点。" }); return () => { current = false; }; }
    const requests = liurenEventRequests(params, options);
    Promise.all([
      calculateChartNative<any>(requests.calendar),
      calculateChartNative<any>(requests.astro),
    ]).then(([calendar, astro]) => {
      if (!current) return;
      if (!calendar?.result?.liureng || !astro?.result?.chart) throw new Error("未取得同课四柱或星历。");
      setContext({ key: contextKey, status: "ready", liureng: calendar.result.liureng, astro: astro.result.chart });
    }).catch(cause => { if (current) setContext({ key: contextKey, status: "error", error: cause instanceof Error ? cause.message : String(cause) }); });
    return () => { current = false; };
  }, [contextKey, frozenRead.status, frozenRead.course, frozenRead.error]);
  const current = context?.key === contextKey ? context : null;
  const birthKey = birth ? canonicalSourceValue(birth) : "";
  useEffect(() => {
    if (frozenRead.status !== "none") { setBirthContext(null); return; }
    if (!birth || !birthKey) { setBirthContext(null); return; }
    let active = true;
    setBirthContext({ key: birthKey, status: "loading" });
    calculateChartNative<any>(liurenBirthRequest(birth)).then(response => {
      if (!active) return;
      const yearGanZi = liurenBirthYear(response?.result?.liureng);
      setBirthContext({ key: birthKey, status: "ready", yearGanZi });
    }).catch(cause => {
      if (active) setBirthContext({ key: birthKey, status: "error", error: cause instanceof Error ? cause.message : String(cause) });
    });
    return () => { active = false; };
  }, [birthKey, birthRetry, frozenRead.status]);
  const currentBirth = birthContext?.key === birthKey ? birthContext : null;
  const result = useMemo((): { course?: Course; error?: string } => {
    if (current?.status !== "ready") return {};
    if (current.course) return { course: current.course };
    if (birth && currentBirth?.status !== "ready" && ["bake9", "bake10", "bake11", "bake12", "bmjs", "xnjs"].includes(options.castMethod)) {
      return { error: currentBirth?.status === "error" ? "卜卦人生年未取到，请重试。" : "正在取得卜卦人生年干支…" };
    }
    try { return { course: buildLiurenWorkbenchPan(current.liureng, current.astro, options, { date: appliedPlace.date }, birth, currentBirth?.yearGanZi) }; }
    catch (cause) { return { error: cause instanceof Error ? cause.message : String(cause) }; }
  }, [current, currentBirth, options, birth, appliedPlace.date]);
  const course = result.course;
  useEffect(() => {
    invalidateTechniqueSnapshot("liureng");
    if (!course) return;
    const gender = chart.params.gender === "female" ? 0 : chart.params.gender === "male" ? 1 : -1;
    const text = liurenSnapshotText(course, appliedPlace, options, gender);
    saveTechniqueSnapshot("liureng", text, { tab: "天地盘", sourceSignature: source });
    return registerAiSnapshot("liureng.course", () => ({ id: "liureng.course", title: "六壬天地盘、四课与三传", text }));
  }, [course, appliedPlace, options, chart.params.gender, source]);

  const syncedOptions = (next: LiurenOptions, nextBirth = birth, nextStyle = style) => ({ ...next,
    liurengBirth: nextBirth ? JSON.stringify(nextBirth) : "", liurengStyle: nextStyle });
  const update = <K extends keyof LiurenOptions>(key: K, value: LiurenOptions[K]) => {
    const next = { ...options, [key]: value }; setOptions(next); publishedFrozenKey.current = null;
    if (key === "xiangOn" && !value) setSelectedBranch("");
    onWorkspaceOptionsChange?.(syncedOptions(next));
  };
  const cast = (nextPlace = place) => {
    if (!validPlace(nextPlace)) { setError("请填写有效的起课时间、时区和地点。"); return; }
    setError("");
    const { liurengFrozenCourse: _frozen, ...savedOptions } = object(params.options);
    onRecalculate?.({ ...params, ...nextPlace, latitude: liuyaoCoordinate(nextPlace.latitude, "latitude"),
      longitude: liuyaoCoordinate(nextPlace.longitude, "longitude"), cityName: nextPlace.cityName || "未命名地点",
      place: nextPlace.cityName || "未命名地点", gender, options: { ...savedOptions, ...syncedOptions(options) } });
  };
  const nowCast = () => {
    try { const next = { ...place, ...chartZoneCurrentCivil(new Date(), place.zone) }; setPlace(next); cast(next); }
    catch { setError("请选择有效的时区。"); }
  };
  const dirty = canonicalSourceValue(place) !== canonicalSourceValue(appliedPlace) || gender !== (params.gender === "female" ? "female" : "male");
  useEffect(() => {
    if (!course || frozenRead.status !== "none" || dirty || !onWorkspaceOptionsChange) return;
    const nextOptions = syncedOptions(options);
    const frozenParams = { ...params, options: { ...object(params.options), ...nextOptions } };
    const frozen = serializeLiurengFrozenCourse(frozenParams, options, course);
    const key = canonicalSourceValue({ source, frozen });
    if (publishedFrozenKey.current === key) return;
    publishedFrozenKey.current = key;
    onWorkspaceOptionsChange({ ...nextOptions, liurengFrozenCourse: frozen });
  }, [course, frozenRead.status, dirty, onWorkspaceOptionsChange, options, source]);
  const save = () => { if (course && !dirty && !calculating) onSave?.(); };
  return <ResultShell kind="liureng-gods" title={false} className="liureng-workbench xy-liuren" ariaLabel="六壬工作台">
    <TechniqueQuickFunctions kind={["liureng-gods", "liureng", "liuren"]} label="六壬" save
      hasResult={Boolean(course) && !dirty && !calculating} onSave={onSave ? save : undefined} actions={[
        { label: "起课", onClick: () => cast(), disabled: calculating || !onRecalculate },
        { label: "此刻起课", onClick: nowCast, disabled: calculating || !onRecalculate },
      ]} />
    <ResponsiveWorkbench desktopColumns="standard" title="六壬" className="lr-workbench-layout" overlayClassName="xy-liuren"
    settings={<aside data-workbench-settings="" className="lr-workbench-sidebar">
      <h2>六壬设置</h2>
      <XQSideSection title="时间与地点" collapsible={false}>
        <LiuYaoTimePlace label="六壬" value={place} referenceView heading={null} onApply={next => cast(next)}
          onChange={(next, action) => {
            setPlace(next);
            if (action === "quick" || action === "step" || action === "now" || action === "location" || action === "confirm") cast(next);
          }} />
        <div className="lr-side-pair"><XQSelect ariaLabel="起课性别" value={gender} onChange={setGender} options={choices([["male", "男"], ["female", "女"]])} />
          <XQSelect ariaLabel="盘式" value={style} onChange={value => { setStyle(value as "square" | "circle"); onWorkspaceOptionsChange?.(syncedOptions(options, birth, value as "square" | "circle")); }} options={choices([["square", "方盘"], ["circle", "圆盘"]])} /></div>
      </XQSideSection>
      <JinKouBirthSection key={source} title="卜卦人出生时间" label="卜卦人出生" value={birth} defaultPlace={place}
        defaultBoundary={{ after23NewDay: options.after23NewDay, lateZiHourUseNextDay: options.lateZiHourUseNextDay }} onConfirm={next => {
          setBirth(next); onWorkspaceOptionsChange?.(syncedOptions(options, next)); setSelectedBranch("");
        }} />
      {currentBirth?.status === "error" && <div className="lr-error" role="alert">卜卦人生年未取到：{currentBirth.error} <ShadcnButton size="sm" onClick={() => setBirthRetry(value => value + 1)} variant="outline" type="button">重试出生资料</ShadcnButton></div>}
      <XQSideSection title="选项" storageKey="liureng.options"><div className="lr-options">
        <XQSelect label="十二长生" value={options.zhangshengElem} onChange={value => update("zhangshengElem", value)} options={choices([["", "随日干"], ["木", "木 — 甲乙寅卯"], ["火", "火 — 丙丁巳午"], ["土", "土 — 戊己辰戌丑未"], ["金", "金 — 庚辛申酉"], ["水", "水 — 壬癸亥子"]])} />
        <XQSelect label="贵人体系" value={options.guirengType} onChange={value => update("guirengType", value)} options={["六壬法贵人", "遁甲法贵人", "星占法贵人", "甲戊兼牛羊", "干合阳阴贵"].map((label, value) => ({ value, label }))} />
        <NumericTimeBasisSelect label="时间算法" value={options.timeAlg} onChange={value => update("timeAlg",value)} meanSolar={false} legacy={false} />
        <XQSelect label="起课法" value={options.castMethod} onChange={value => update("castMethod", value)} options={LIUREN_QI_METHODS.map(item => ({ value: item.key, label: item.name }))} />
        <XQSelect label="换将" value={options.yueMode} onChange={value => update("yueMode", value)} options={choices([["zhongqi", "中气过宫（默认）"], ["jieqi", "节气换将"], ["richan", "太阳过宫·日躔（含岁差）"], ["manual", "手动指定月将"]])} />
        {options.yueMode === "manual" && <XQSelect label="月将" value={options.manualYue} onChange={value => update("manualYue", value)} options={branches.map(value => ({ value, label: value }))} />}
        {options.castMethod === "xuanshi" && <XQSelect label="选时·时辰" value={options.xuanShiZhi} onChange={value => update("xuanShiZhi", value)} options={[{ value: "", label: "用正时" }, ...branches.map(value => ({ value, label: `${value}时` }))]} />}
        {["yanshu", "baoshu"].includes(options.castMethod) && <label className="lr-number-field">{options.castMethod === "baoshu" ? "报数/字数/笔画" : "演数·随感之数"}<XQInput aria-label="演数或报数" value={options.yanShuNum} onChange={event => update("yanShuNum", event.target.value)} inputMode="numeric" /></label>}
        <XQSelect label="分昼夜" value={options.fenZhouYe} onChange={value => update("fenZhouYe", value)} options={choices([["chenhun", "晨昏分昼夜（默认）"], ["maoyou", "卯酉分昼夜"], ["yinshen", "寅申分昼夜"], ["day", "手动昼占"], ["night", "手动夜占"]])} />
        <XQSelect label="涉害取舍" value={options.seHaiMethod} onChange={value => update("seHaiMethod", value)} options={choices([["app", "仅下贼上（默认）"], ["standard", "标准深浅两向"], ["mengzhongji", "直取孟仲季"]])} />
        <XQSelect label="涉害起讫" value={options.seHaiBoundary} onChange={value => update("seHaiBoundary", value)} options={choices([["app", "计起点不计本家（默认）"], ["both", "两端皆计"], ["neither", "皆不计"]])} />
        <XQSelect label="始入课" value={options.shiRuKe ? 1 : 0} onChange={value => update("shiRuKe", value === 1)} options={[{ value: 0, label: "并入重审（默认）" }, { value: 1, label: "单列·九法变十法" }]} />
        <XQSelect label="取象" value={options.xiangOn ? 1 : 0} onChange={value => update("xiangOn", value === 1)} options={[{ value: 0, label: "关闭" }, { value: 1, label: "开启" }]} />
        <XQSelect label="占事类型" value={options.zhanCategory} onChange={value => update("zhanCategory", value)} options={ZHANDUAN_CATEGORIES.map((item: any) => ({ value: item.key, label: item.name }))} />
        <XQSelect label="年神排序" value={options.yearShenShaSort} onChange={value => update("yearShenShaSort", value)} options={choices([["sanyuan", "四利三元序（默认）"], ["suigui", "太岁排轮"]])} />
        <XQSelect label="昼夜阳阴归属" value={options.yinyangSystem === "default" ? "danmu" : options.yinyangSystem} disabled={options.guirengType !== 0} onChange={value => update("yinyangSystem", value)} options={choices([["danmu", "旦暮系（默认）"], ["yinyang", "星历阳阴系"]])} />
        <XQSelect label="土旺衰" value={options.tuWangShuai} onChange={value => update("tuWangShuai", value)} options={choices([["siji", "四季月土旺（默认）"], ["huotu", "火土同宫"]])} />
        <div className="lr-sidebar-actions"><ShadcnButton variant="default" disabled={calculating || !onRecalculate} onClick={() => cast()} type="button">起课</ShadcnButton><ShadcnButton disabled={!course || dirty || calculating || !onSave} onClick={save} variant="outline" type="button">保存</ShadcnButton></div>
      </div></XQSideSection>
      {dirty && <p className="lr-status">时间、地点或性别已修改，请起课后保存。</p>}
      {error && <p role="alert" className="lr-error">{error}</p>}
    </aside>}
    stage={<main className="lr-workbench-chart">
      {current?.status === "loading" || !current ? <p role="status">正在取得同课四柱与星历…</p> : current.status === "error" ?
        <div><p role="alert" className="lr-error">{current.error}</p><ShadcnButton onClick={() => setRetry(value => value + 1)} variant="outline" type="button">重试</ShadcnButton></div> : result.error ?
        <p role="alert" className="lr-error">{result.error}</p> : course && <>
          <h3>{options.timeAlg === 0 ? "真太阳时" : "直接时间"}：{options.timeAlg === 0 ? String(current.liureng?.nongli?.solarTime || current.liureng?.nongli?.birth || "未取数") : `${appliedPlace.date} ${appliedPlace.time}`}；八字：{course.meta.yearGanZi}年 {course.meta.monthGanZi}月 {course.meta.dayGanZi}日 {course.meta.timeGanZi}时
            <span className="lr-chart-meta">课式：{course.sanChuan.name} · 月将：{course.meta.yue} · {course.meta.isDiurnal ? "昼占" : "夜占"}</span>
          </h3>
          <div className="lr-chart-actions"><ShadcnButton size="sm" onClick={() => setPreview(true)} variant="outline" type="button">圆形盘</ShadcnButton></div>
          {style === "square" ? <SquarePan course={course} enabled={options.xiangOn} selected={selectedBranch} onPick={branch => { setSelectedBranch(previous => previous === branch ? "" : branch); setTab("xiang"); }} /> :
            <CirclePan course={course} enabled={options.xiangOn} selected={selectedBranch} onPick={branch => { setSelectedBranch(previous => previous === branch ? "" : branch); setTab("xiang"); }} />}
        </>}
    </main>}
    details={<aside className="lr-workbench-deck"><h3>格局参考</h3>{course && <LiuRenRightDeck panels={course.panels} activeTab={tab} onTabChange={setTab}
      category={options.zhanCategory} onCategoryChange={value => update("zhanCategory", value)} xiangEnabled={options.xiangOn} selectedBranch={selectedBranch} />}</aside>} />
    <XQModal title="圆形盘" open={preview} onClose={() => setPreview(false)} width={430}>{course && <CirclePan course={course} />}</XQModal>
  </ResultShell>;
}

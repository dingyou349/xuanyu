import { Table as SharedTable } from "@/components/ui/table";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ChevronDown } from "lucide-react";
import { AlmanacDetailButton } from "./AlmanacDetailButton";
import { useEffect, useMemo, useRef, useState } from "react";
import { buildHuangliDay } from "../../platform/calendar/huangliDay.js";
import { EVENT_CATEGORIES } from "../../platform/calendar/tongshuData.js";
import { buildPersonalizedDates, personBazi } from "../../platform/calendar/riziEngine.js";
import { buildRiziSnapshotText } from "../../platform/calendar/riziSnapshot.js";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveCalendarTabSnapshot } from "../../ai/original/misc/save";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { dayBoundaryToAfter23NewDay, lateZiHourModeToBit } from "../../platform/yizhangjing/dayBoundary.js";
import { GLOBAL_SETTINGS_EVENT, readGlobalSettings, type GlobalSettings } from "../../shell/globalSettings";
import { XQSelect } from "../../components/xq-ui/XQSelect";
import { CivilTimeStepper } from "../../components/time/CivilTimeControls";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { parseAstroCivilTime, shiftAstroCivilTime, type AstroCivilStep } from "../astroSettings/astroCivilStep";
import { DivinationTimeField } from "../horary/DivinationTimeField";
import "./calendar-p4.css";
import { runTechnique, projectTechniqueText } from '../../techniques/client';
import { usesSkill, useTechniqueProviderFingerprint } from '../../techniques/settings';
import { techniqueSnapshotMeta } from '../../techniques/chartAdapter';
import type { TechniqueResult } from '../../techniques/protocol';

/**
 * 日子馆 · 个性化择日（原版 Star 阙 components/calendar/{RiziControls,RiziMain}.js 移植）。
 *
 * 引擎逐字随包（src/platform/calendar/riziEngine.js，金标见 rizi-original-source-parity.test.ts）：
 * 通书基线（年度吉日榜 × 建除吉位 × 黄道/凶煞）之上叠加各命主八字（复用本地八字引擎的
 * 年命/日主/用神喜忌），冲任一命主本命年支即淘汰，多命主取交集后综合评分排序。
 *
 * 严格如实：某命主八字取不到时明确标注「八字未取数」且该命主不参与评分（原版静默跳过，
 * 本端显式提示，便于用户补全出生信息），不以任何近似或示例值补齐。
 */

export interface RiziPersonInput {
  id: string;
  role: "self" | "spouse" | "family";
  name?: string;
  date: string;
  time?: string;
  zone?: string;
  gender: 0 | 1;
}

export interface RiziDayPanelProps {
  /** 宿主注入的初值（测试/存档恢复用）。 */
  defaultEvent?: string;
  defaultYear?: number;
  defaultPersons?: RiziPersonInput[];
  active?: boolean;
}

const ROLE_LABEL: Record<string, string> = { self: "本人", spouse: "配偶", family: "家人" };

function todayParts() {
  const now = new Date();
  return { year: now.getFullYear() };
}

function rowKey(d: any) {
  return d.ymd;
}

function validBirthZone(value: string): boolean {
  const match = /^([+-]?)(\d{1,2})(?::([0-5]\d))?$/.exec(value.trim());
  if (!match) return false;
  const hours = Number(match[2]);
  return hours < 14 || (hours === 14 && Number(match[3] || 0) === 0);
}

function normalizeBirthZone(value: string): string {
  const match = /^([+-]?)(\d{1,2})(?::([0-5]\d))?$/.exec(value.trim());
  if (!match || !validBirthZone(value)) throw new Error("出生时区无效，请使用 ±HH:MM");
  return `${match[1] === "-" ? "-" : "+"}${match[2].padStart(2, "0")}:${match[3] || "00"}`;
}

function currentPersonMoment() {
  return { ...chartZoneCurrentCivil(new Date(), "+08:00"), zone: "+08:00" };
}

function PersonTimeControls({ person, onChange }: { person: RiziPersonInput; onChange: (patch: Partial<RiziPersonInput>) => void }) {
  const [step, setStep] = useState<AstroCivilStep>("4m");
  const [timeError, setTimeError] = useState("");
  const label = ROLE_LABEL[person.role] || person.role;
  const time = person.time ?? "";
  const change = (patch: Partial<RiziPersonInput>) => { setTimeError(""); onChange(patch); };
  const shift = (direction: 1 | -1) => {
    try { change(shiftAstroCivilTime(person.date, time, step, direction)); }
    catch (error) { setTimeError(error instanceof Error ? error.message : "出生日期或时间无效"); }
  };
  const now = () => {
    try { change(chartZoneCurrentCivil(new Date(), normalizeBirthZone(person.zone ?? "+08:00"))); }
    catch (error) { setTimeError(error instanceof Error ? error.message : "出生时区无效"); }
  };
  let complete = true;
  try { parseAstroCivilTime(`${person.date} ${time}`); } catch { complete = false; }
  return <>
    {complete ? <DivinationTimeField presentation="inline" label={label}
      value={{ date: person.date, time, zone: person.zone ?? "+08:00" }} onCommit={change}
      step={step} onStepChange={setStep} stepOptions={["1y", "1mo", "1d", "1h", "4m"]}
      onShift={shift} onNow={now} /> : <>
      {/* 旧档案可能保存了不完整的日期或时间，保留原文供修复。 */}
      <ShadcnInput aria-label={`${label}出生日期`} placeholder="YYYY-MM-DD" value={person.date}
        onChange={(event) => change({ date: event.target.value })} />
      <ShadcnInput aria-label={`${label}出生时刻`} placeholder="HH:mm:ss" value={person.time || ""}
        onChange={(event) => change({ time: event.target.value })} />
      <label className="rizi-person-zone">
        <span className="pd-label">时区</span>
        <ShadcnInput aria-label={`${label}出生时区`} placeholder="+08:00" value={person.zone ?? "+08:00"}
          onChange={(event) => change({ zone: event.target.value })} />
      </label>
      <CivilTimeStepper label={label} step={step} onStepChange={setStep} stepOptions={["1y", "1mo", "1d", "1h", "4m"]}
        onShift={shift} onNow={now}
        nowAriaLabel={`${label}此刻`} onApply={() => change({ date: person.date, time: person.time, zone: person.zone })}
        applyAriaLabel={`${label}确定`} />
    </>}
    {timeError && <span role="alert">{timeError}</span>}
  </>;
}

export function RiziDayPanel({ defaultEvent, defaultYear, defaultPersons, active = true }: RiziDayPanelProps) {
  const providerFingerprint = useTechniqueProviderFingerprint();
  const skillMode = usesSkill('rizi');
  const [skillCalculation, setSkillCalculation] = useState<{ key: string; value: TechniqueResult } | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const initialYear = defaultYear || todayParts().year;

  const [event, setEvent] = useState<string>(defaultEvent || "marriage");
  const [year, setYear] = useState<number>(initialYear);
  const [persons, setPersons] = useState<RiziPersonInput[]>(() => (
    defaultPersons && defaultPersons.length
      ? defaultPersons
      : [{ id: "self", role: "self", name: "", ...currentPersonMoment(), gender: 1 }]
  ));
  const [selectedYmd, setSelectedYmd] = useState<string | null>(null);
  const personSequence = useRef(0);
  const detailPanel = useRef<HTMLElement>(null);
  const [showAll, setShowAll] = useState(false);
  const [computing, setComputing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [boundary, setBoundary] = useState(() => {
    const settings = readGlobalSettings();
    return { dayBoundary: settings.dayBoundary, lateZiHourMode: settings.lateZiHourMode };
  });
  useEffect(() => {
    const update = (event: Event) => {
      const settings = (event as CustomEvent<GlobalSettings>).detail || readGlobalSettings();
      setBoundary(previous => previous.dayBoundary === settings.dayBoundary && previous.lateZiHourMode === settings.lateZiHourMode
        ? previous : { dayBoundary: settings.dayBoundary, lateZiHourMode: settings.lateZiHourMode });
    };
    window.addEventListener(GLOBAL_SETTINGS_EVENT, update);
    return () => window.removeEventListener(GLOBAL_SETTINGS_EVENT, update);
  }, []);

  // 全年扫描是同步重活（原版实测冷启约 730ms）：先落「计算中」让控件即时响应，再于下一宏任务重算。
  const recomputeKey = useMemo(
    () => JSON.stringify({ event, year, showAll, persons, boundary, providerFingerprint }),
    [event, year, showAll, persons, boundary, providerFingerprint],
  );

  const personsWithBazi = useMemo(
    () => persons.map((p) => {
      if (skillMode) {
        const bazi = skillCalculation?.key === recomputeKey
          ? skillCalculation.value.data.persons.find((person: any) => person.id === p.id)?.bazi : null;
        return { ...p, bazi: bazi || null, baziError: p.date ? null : '未填出生日期' };
      }
      if (!p.date) return { ...p, bazi: null, baziError: "未填出生日期" };
      try {
        const zone = String(p.zone ?? "+08:00").trim();
        if (!validBirthZone(zone)) throw new Error("出生时区无效，请使用 ±HH:MM");
        const bazi = personBazi({
          date: p.date,
          time: p.time || "12:00:00",
          zone,
          gender: p.gender,
          after23NewDay: dayBoundaryToAfter23NewDay(boundary.dayBoundary),
          lateZiHourUseNextDay: lateZiHourModeToBit(boundary.lateZiHourMode),
        });
        return { ...p, bazi, baziError: null };
      } catch (error) {
        return { ...p, bazi: null, baziError: error instanceof Error ? error.message : String(error) };
      }
    }),
    [persons, boundary, skillMode, skillCalculation, recomputeKey],
  );

  const [computedResult, setComputedResult] = useState<{ key: string; value: any } | null>(null);
  const skillResult = skillCalculation?.key === recomputeKey ? skillCalculation.value : null;
  const result = skillMode ? skillResult?.data.result || null : computedResult?.key === recomputeKey ? computedResult.value : null;
  const skillCurrent = !skillMode || !!skillResult && (selectedYmd === skillResult.data.selectedYmd || selectedYmd === null);
  useEffect(() => {
    if (skillMode) {
      if (skillResult && skillCurrent) return;
      const abort = new AbortController();
      setComputing(true);
      setError('');
      const input = { event, year, topN: showAll ? 366 : 20,
        selectedYmd: skillResult ? selectedYmd : null,
        after23NewDay: dayBoundaryToAfter23NewDay(boundary.dayBoundary),
        lateZiHourUseNextDay: lateZiHourModeToBit(boundary.lateZiHourMode),
        persons: persons.map(person => ({ ...person, time: person.time || '12:00:00', zone: person.zone ?? '+08:00' })) };
      runTechnique('rizi', input, { signal: abort.signal }).then(value => {
        if (abort.signal.aborted) return;
        setSkillCalculation({ key: recomputeKey, value });
        setSelectedYmd(value.data.selectedYmd);
      }).catch(error => { if (!abort.signal.aborted) setError(error instanceof Error ? error.message : String(error)); })
        .finally(() => { if (!abort.signal.aborted) setComputing(false); });
      return () => abort.abort();
    }
    setComputing(true);
    setError('');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      try {
        const next = buildPersonalizedDates({
          event,
          persons: personsWithBazi.filter((p) => p.bazi),
          year,
          topN: showAll ? 366 : 20,
        });
        setComputedResult({ key: recomputeKey, value: next });
        setSelectedYmd((prev) => {
          const list = next?.list || [];
          if (prev && list.some((d: any) => d.ymd === prev)) return prev;
          return list[0] ? list[0].ymd : null;
        });
      } finally {
        setComputing(false);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, 16);
    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
    };
  }, [recomputeKey, skillMode ? selectedYmd : null, retry]);

  const list: any[] = result?.list || [];
  const selected = list.find((d) => d.ymd === selectedYmd) || null;
  const missingBazi = personsWithBazi.filter((p) => !p.bazi);

  // AI 快照：只挂真实计算结果（引擎文本 + 逐命主理由）。
  useEffect(() => {
    if (!active) return;
    if (!result || !skillCurrent) {
      invalidateTechniqueSnapshot("rizi");
      invalidateTechniqueSnapshot("calendar-rizi");
      return;
    }
    const omitted = personsWithBazi.filter(p => !p.bazi).map(p =>
      `${ROLE_LABEL[p.role] || p.role}${p.name ? `（${p.name}）` : ""}八字未取数（${p.baziError}），该命主不参与评分。`);
    const base = skillResult ? projectTechniqueText(skillResult) : buildRiziSnapshotText({
      event, year, persons: personsWithBazi, result, selectedYmd,
    });
    const text = omitted.length ? `${base}\n\n[未参与评分]\n${omitted.join("\n")}` : base;
    if (!text) return;
    // 持久化模块快照（原版 RiziMain：saveModuleAISnapshot 的 rizi 子键）：
    // 同时按原版 calendar 别名口径写 calendar-rizi；空内容不覆盖旧快照。
    saveCalendarTabSnapshot("rizi", text, { year, event, selectedYmd: selectedYmd || null, builder: "buildRiziSnapshotText",
      ...(skillResult ? techniqueSnapshotMeta(skillResult) : {}) });
    return registerAiSnapshot("calendar.rizi", () => ({
      id: "calendar.rizi",
      title: `日子馆·个性化择日（${result.label || event} · ${year}）`,
      text,
    }));
  }, [active, result, event, year, personsWithBazi, selectedYmd, skillResult, skillCurrent]);

  const day = skillMode ? skillCurrent ? skillResult?.data.day : null : selected
    ? (() => {
        const [y, m, d] = String(selected.ymd).split("-").map(Number);
        return buildHuangliDay(y, m, d);
      })()
    : null;

  const onPersonChange = (id: string, patch: Partial<RiziPersonInput>) => {
    setPersons((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  function addPerson(role: "spouse" | "family") {
    const id = `${role}-added-${++personSequence.current}`;
    const person: RiziPersonInput = { id, role, name: "", ...currentPersonMoment(), gender: role === "spouse" ? 0 : 1 };
    setPersons((previous) => [...previous, person]);
  }

  return (
    <div className="rizi-day-panel">
      <div className="rizi-workbench calendar-reading-layout">
      <section className="calendar-p4-board rizi-setup" aria-label="日子馆设置" data-workbench-settings="">
        <div className="calendar-p4-board-head"><h3>择日设置</h3></div>
        <div className="rizi-filters" role="group" aria-label="吉日榜筛选">
        <div className="pd-tool-group">
          <span className="pd-label">事项</span>
          <XQSelect ariaLabel="日子馆事项" value={event} onChange={setEvent}
            options={(EVENT_CATEGORIES || []).map((c: any) => ({ value: c.key, label: c.label }))} />
        </div>
        <div className="pd-tool-group">
          <span className="pd-label">年份</span>
          <ShadcnInput
            aria-label="日子馆年份" type="number"
            value={year} onChange={(e) => setYear(Number(e.target.value) || initialYear)}
          />
        </div>
        <div className="pd-tool-group">
          <span className="pd-label">榜长</span>
          <XQSelect ariaLabel="日子馆榜长" value={showAll ? "all" : "top20"}
            onChange={(value) => setShowAll(value === "all")}
            options={[{ value: "top20", label: "前 20 名" }, { value: "all", label: "全年候选" }]} />
        </div>
        </div>

      <Collapsible className="rizi-people">
        <CollapsibleTrigger render={<ShadcnButton type="button" variant="outline" className="rizi-people-toggle" />}>
          当事人 · {persons.length} 位 <ChevronDown aria-hidden="true" />
        </CollapsibleTrigger>
        <CollapsibleContent keepMounted className="rizi-people-content">
          {personsWithBazi.map((p) => (
            <fieldset className="rizi-person" key={p.id}>
              <legend>{ROLE_LABEL[p.role] || p.role}</legend>
              <ShadcnInput
                aria-label={`${ROLE_LABEL[p.role] || p.role}姓名`} placeholder="姓名（可选）" value={p.name || ""}
                onChange={(e) => onPersonChange(p.id, { name: e.target.value })}
              />
              <XQSelect ariaLabel={`${ROLE_LABEL[p.role] || p.role}性别`} value={p.gender}
                onChange={(gender) => onPersonChange(p.id, { gender })}
                options={[{ value: 1, label: "男" }, { value: 0, label: "女" }]} />
              <PersonTimeControls person={p} onChange={(patch) => onPersonChange(p.id, patch)} />
              {!p.bazi && p.baziError && (
                <span className="horosa-huangli-muted" data-testid={`rizi-bazi-missing-${p.id}`}>
                  八字未取数（{p.baziError}）· 该命主不参与评分
                </span>
              )}
              {p.role !== "self" && (
                <ShadcnButton type="button" size="sm" variant="ghost" className="rizi-remove-person" onClick={() => setPersons((prev) => prev.filter((x) => x.id !== p.id))}>
                  删除
                </ShadcnButton>
              )}
            </fieldset>
          ))}
          <div className="rizi-people-actions">
            {!persons.some((p) => p.role === "spouse") && (
              <ShadcnButton type="button" size="sm" variant="outline"
                onClick={() => addPerson("spouse")}>
                + 配偶
              </ShadcnButton>
            )}
            <ShadcnButton type="button" size="sm" variant="outline"
              onClick={() => addPerson("family")}>
              + 家人
            </ShadcnButton>
          </div>
        </CollapsibleContent>
      </Collapsible>
      {missingBazi.length > 0 && <p className="calendar-p4-context" role="status">
        已有 {missingBazi.length} 位当事人八字未取数；当前榜单按剩余命主与通书基线评分。
      </p>}
      </section>

      <section className="calendar-p4-board rizi-ranking" aria-label="吉日排行">
        <div className="calendar-p4-board-head">
          <div className="calendar-month-title">
            <h3>个性化吉日榜</h3>
            <p className="calendar-p4-context" aria-live="polite">{computing ? "全年扫描中…" : [
              `${year} 年`, result?.label, `显示 ${list.length} 个候选日`,
            ].filter(Boolean).join(" · ")}</p>
          </div>
          {selected && <AlmanacDetailButton target={detailPanel} desktop>查看吉日详情</AlmanacDetailButton>}
        </div>
        {error && <p className="calendar-p4-alert" role="alert">{error} <ShadcnButton size="sm" variant="outline" type="button" onClick={() => setRetry(value => value + 1)}>重试</ShadcnButton></p>}
        <SharedTable density="compact" stickyHeader wrap containerProps={{ className: showAll ? "rizi-ranking-scroll rizi-ranking-full" : "rizi-ranking-scroll" }}
          className="horosa-pd-pixel-table rizi-ranking-table" data-testid="rizi-ranking" aria-label="个性化吉日榜">
          <thead>
            <tr>
              <th scope="col">名次</th><th scope="col">日期</th><th>星期</th><th>农历</th><th>干支</th><th>建除</th><th>黄黑道</th><th>通书分</th><th scope="col">综分</th>
            </tr>
          </thead>
          <tbody>
            {list.map((d, i) => (
              <tr
                key={rowKey(d)}
                data-testid={`rizi-row-${d.ymd}`}
                aria-selected={d.ymd === selectedYmd}
                className="rizi-ranking-row"
                onClick={() => setSelectedYmd(d.ymd)}
              >
                <td>{i + 1}</td>
                <td><ShadcnButton size="sm" variant="ghost" type="button" className="rizi-ranking-date" aria-label={`选择吉日 ${d.ymd}`} aria-pressed={d.ymd === selectedYmd}
                  onClick={(event) => { event.stopPropagation(); setSelectedYmd(d.ymd); }}>{d.ymd}
                  <span className="calendar-ranking-mobile">星期{d.week} · {d.lunar} · {d.ganzhi}</span>
                  <span className="calendar-ranking-mobile">{d.jianchu} · {d.huangdao} · 通书 {d.tongshuScore} 分</span>
                </ShadcnButton>
                </td>
                <td>{d.week}</td>
                <td>{d.lunar}</td>
                <td>{d.ganzhi}</td>
                <td>{d.jianchu}</td>
                <td>{d.huangdao}</td>
                <td>{d.tongshuScore}</td>
                <td>{d.score}分</td>
              </tr>
            ))}
            {list.length === 0 && (
              <tr><td colSpan={9} className="horosa-huangli-muted">
                {computing ? "全年扫描中…" : "该年份/事项没有可用的候选日"}
              </td></tr>
            )}
          </tbody>
        </SharedTable>
      </section>

      <section data-testid="rizi-detail" className="calendar-p4-day rizi-detail" aria-label="吉日详情" ref={detailPanel} tabIndex={-1}>
        {!selected ? (
          <div className="horosa-huangli-muted">选择吉日查看理由与完整日课</div>
        ) : (
          <>
            <header className="calendar-month-title">
              <p className="calendar-p4-context">{selected.ymd} · 星期{selected.week}</p>
              <h3>{selected.lunar} · {selected.ganzhi}日</h3>
              <p className="calendar-tongshu-summary">综分 {selected.score} · 通书 {selected.tongshuScore} + 命主 {selected.score - selected.tongshuScore}</p>
            </header>
            <div className="horosa-huangli-section-body">
              <div><strong>为何吉 · 通书：</strong>
                {(selected.tongshuReasons || []).map((r: any, i: number) => (
                  <span key={i} className="rizi-reason" data-tone={r.t}>{r.text}</span>
                ))}
              </div>
            </div>
            {(selected.perPerson || []).map((pp: any, i: number) => (
              <div key={i} className="horosa-huangli-section-body">
                <div className="horosa-huangli-section-title">
                  {ROLE_LABEL[pp.role] || pp.role}{pp.name ? `（${pp.name}）` : ""} · 属{pp.shengxiao} · 得分 {pp.score}
                </div>
                <div>
                  {(pp.reasons || []).length
                    ? pp.reasons.map((r: any, j: number) => (
                        <span key={j} className="rizi-reason" data-tone={r.t}>{r.text}</span>
                      ))
                    : <span className="horosa-huangli-muted">本命平和·无冲无扶</span>}
                </div>
              </div>
            ))}
            {day && (
              <div className="horosa-huangli-section-body">
                <div className="horosa-huangli-section-title">完整老黄历日课</div>
                <div>
                  宜：{(day.yi || []).join("、") || "无"}｜忌：{(day.ji || []).join("、") || "无"}
                  <br />
                  建除 {day.jianchu?.name}（{day.jianchu?.jx}）· 黄黑道 {day.huanghei?.dao}·{day.huanghei?.shen} ·
                  二十八宿 {day.xiu?.name}（{day.xiu?.luck}）· 冲{day.chong?.desc || "未取数"} 煞{day.chong?.sha || "未取数"}
                  <br />
                  吉神：{(day.jishen || []).join("、") || "无"}｜凶煞：{(day.xiongsha || []).join("、") || "无"}
                </div>
              </div>
            )}
          </>
        )}
      </section>
      </div>
    </div>
  );
}

export default RiziDayPanel;

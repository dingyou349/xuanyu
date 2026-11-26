import { Table as SharedTable } from "@/components/ui/table";
import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { ShuSuanInspector } from "./ShuSuanInspector";
import { useEffect, useMemo } from "react";
import { XQTabs } from "../../components/xq-ui";
import { buildZhengChuanSnapshotText, saveShusuanBSnapshot } from "../../ai/original/shusuan/adapters-b";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { sourceSignature } from "../../ai/sourceIdentity";
import { computeBazi } from "../../platform/offline/offlineBazi";
import { dadingDeathMonth, dadingDeathYear, deriveDadingYearPillars } from "../../platform/shusuan/zhengchuanDading.js";
import { dadingSettingsError, type DadingSettings } from "../../platform/shusuan/zhengchuanValidation";
import type { ShuSuanLocalCalendar } from "./shusuanLocalCalendar";
import "./NanjiWorkbench.css";
import "./CanpingWorkbench.css";
import "./ZhengchuanWorkbench.css";

type Props = { calendar: ShuSuanLocalCalendar; params: Record<string, any>; date: string; time: string;
  gender: "male" | "female"; settings: DadingSettings; activeTab: string; setActiveTab: (tab: string) => void; chart: unknown };

export { dadingSettingsError } from "../../platform/shusuan/zhengchuanValidation";

export function DadingZhengchuanWorkbench({ calendar, params, date, time, gender, settings, activeTab, setActiveTab, chart }: Props) {
  const optionError = dadingSettingsError(settings, date);
  const bazi = useMemo(() => {
    if (!settings.year || optionError || !calendar.complete) return null;
    try { return computeBazi({ ...params, date, time, gender }).bazi; } catch { return null; }
  }, [calendar, params, date, time, gender, settings.year, optionError]);
  const model = useMemo<any>(() => {
    if (!calendar.complete || optionError || (settings.year && !bazi)) return null;
    const pillars = [calendar.pillars.year, calendar.pillars.month, calendar.pillars.day, calendar.pillars.hour];
    const derived = deriveDadingYearPillars(bazi, settings.year);
    const input = { pillars, dayun: settings.dayun || derived.dayun || pillars[1],
      xiaoyun: settings.xiaoyun || derived.xiaoyun || pillars[3], suijun: settings.suijun || derived.suijun || pillars[0],
      age: Number(settings.age) || derived.age || 40 };
    const year = dadingDeathYear(input);
    if (!year) return null;
    return { school: "dading", input, year, month: dadingDeathMonth(pillars[1], pillars[0][0]), derived };
  }, [calendar, optionError, bazi, settings]);
  const signature = sourceSignature(chart);
  useEffect(() => {
    if (!model) { invalidateTechniqueSnapshot("zhengchuan"); return; }
    const snapshot = buildZhengChuanSnapshotText(model) as string;
    if (snapshot) saveShusuanBSnapshot("zhengchuan", snapshot, { school: "dading", sourceSignature: signature });
    else invalidateTechniqueSnapshot("zhengchuan");
  }, [model, signature]);

  const tabs = model ? [
    { key: "ce", label: "七位策数", children: <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>七位策数</>} titleAs="h3" />
      <ul className="zhengchuan-year-list" aria-label="大定七位策数">{model.year.items.map((item: any, index: number) => <li key={index}>
        <span>{item.gz}（{item.nayin}）</span><span>太玄 {item.gan}＋{item.zhi} ＋ 本数 {item.ben} ＝ {item.ce}</span>
      </li>)}</ul></SharedCard> },
    ...(model.month?.hit ? [{ key: "siyue", label: "死月扫描", children: <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>死月扫描</>} titleAs="h3" />
      <ul className="zhengchuan-year-list" aria-label="大定死月扫描">{model.month.scan.map((item: any) => <li key={item.monthNo}>
        <span>{item.monthNo}月 {item.gz}</span><span>{item.sum}×{item.mul}={item.prod} → 余{item.r45} → 三因{item.tripled} → {item.r12}{item.exhausted ? "（尽）" : ""}</span>
      </li>)}</ul></SharedCard> }] : []),
  ] : [];
  const selected = tabs.some((tab) => tab.key === activeTab) ? activeTab : "ce";
  useEffect(() => {
    if (activeTab === "siyue" && !model?.month?.hit) setActiveTab("ce");
  }, [activeTab, model, setActiveTab]);
  return <>
    <main className="horosa-kinastro-board nanji-board zhengchuan-board" aria-label="神数正传盘面">
      <header className="nanji-board-heading"><h2>大定神数</h2></header>
      {!model ? <p role="status" className="nanji-empty">未取数：{optionError || calendar.error || "无法取得所推年份的八字推运表"}</p> : <>
        <div className="nanji-pillars" aria-label="四柱">{(["年", "月", "日", "时"] as const).map((label, i) => <div key={label}>
          <span>{label}柱</span><strong>{model.input.pillars[i]}</strong></div>)}</div>
        <p className="nanji-note">{gender === "male" ? "乾造" : "坤造"}</p>
        <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>所推之年{model.derived.year ? ` · ${model.derived.year}` : ""}</>} titleAs="h3" />
          {model.derived.year ? <dl>
            {[["虚岁", model.input.age, settings.age], ["大运", model.input.dayun, settings.dayun],
              ["小运", model.input.xiaoyun, settings.xiaoyun], ["岁君", model.input.suijun, settings.suijun]].map(([label, value, manual]) =>
              <SharedKeyValueRow as="div" key={String(label)} label={<>{label}</>} value={<>{value}{manual ? "（手订）" : label === "大运" && model.derived.beforeQiYun ? "（其时未行大运，取月柱）" : ""}</>} />)}
          </dl> : <><p className="nanji-note">左栏择一年，则虚岁、大运、小运、岁君自出；未择或未命中推运表时取本命柱，虚岁暂按 {model.input.age} 岁{settings.age ? "（手订）" : ""}。</p>
            {(settings.dayun || settings.xiaoyun || settings.suijun) && <dl>
              {[["大运", model.input.dayun, settings.dayun], ["小运", model.input.xiaoyun, settings.xiaoyun], ["岁君", model.input.suijun, settings.suijun]].map(([label, value, manual]) =>
                <SharedKeyValueRow as="div" key={String(label)} label={<>{label}</>} value={<>{value}{manual ? "（手订）" : ""}</>} />)}
            </dl>}</>}
        </SharedCard>
        <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>起推人生死数</>} titleAs="h3" /><SharedTable density="compact" containerProps={{"className":"canping-table-scroll"}} aria-label="大定推算步骤">
          <thead><tr><th>步骤</th><th>输入</th><th>得数</th></tr></thead><tbody>{model.year.steps.map((step: any, i: number) => <tr key={i}>
            <td>{i + 1} {step.label}</td><td>{step.detail}</td><td>{step.value}</td></tr>)}</tbody>
        </SharedTable></SharedCard>
        <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>结论</>} titleAs="h3" /><dl>
          <SharedKeyValueRow as="div" label={<>七位策积</>} value={<>{model.year.sum}</>} />
          <SharedKeyValueRow as="div" label={<>45 除取余</>} value={<>{model.year.r45}{model.year.exhausted ? "（整除＝尽期）" : "（不满45，三因）"}</>} />
          <SharedKeyValueRow as="div" label={<>12 除取余（见绝期）</>} value={<>{model.year.r12}</>} />
          <SharedKeyValueRow as="div" label={<>死月</>} value={<>{model.month?.hit ? `${model.month.hit.monthNo}月 ${model.month.hit.gz}` : "（未至尽数）"}</>} />
        </dl></SharedCard>
      </>}
    </main>
    <ShuSuanInspector className="shusuan-inspector-container nanji-inspector" aria-label="数算信息"><header><h2>数算信息</h2><p>大定神数</p></header>
      {model ? <XQTabs aria-label="正传信息页签" size="small" activeKey={selected} onChange={setActiveTab} items={tabs} />
        : <p className="nanji-empty">当前盘没有可展示的策数。</p>}
    </ShuSuanInspector>
  </>;
}

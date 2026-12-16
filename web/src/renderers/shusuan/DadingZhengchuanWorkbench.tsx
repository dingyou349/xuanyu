import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { ShuSuanInspectorPane } from "./ShuSuanInspectorPane";
import { ShuSuanDerivationChain } from "./ShuSuanDerivationChain";
import type { ShuSuanLivePlainSummary } from "./shusuanPlainInsights";
import { useEffect, useMemo } from "react";
import { buildZhengChuanSnapshotText } from "../../ai/original/shusuan/adapters-b";
import { useZhengchuanSnapshot } from "./shusuanDisplayHelpers";
import { sourceSignature } from "../../ai/sourceIdentity";
import { computeBazi } from "../../platform/offline/offlineBazi";
import { dadingDeathMonth, dadingDeathYear, deriveDadingYearPillars } from "../../platform/shusuan/zhengchuanDading.js";
import { dadingSettingsError, type DadingSettings } from "../../platform/shusuan/zhengchuanValidation";
import type { ShuSuanLocalCalendar } from "./shusuanLocalCalendar";
import type { DadingCeItem, DadingModel, DadingMonthScanItem, DadingStep } from "./zhengchuanTypes";
import "./nanji-workbench.css";

type Props = {
  calendar: ShuSuanLocalCalendar;
  params: Record<string, unknown>;
  date: string;
  time: string;
  gender: "male" | "female";
  settings: DadingSettings;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  chart: unknown;
  onLiveSummary?: (summary: ShuSuanLivePlainSummary | null) => void;
};

export { dadingSettingsError } from "../../platform/shusuan/zhengchuanValidation";

export function DadingZhengchuanWorkbench({
  calendar,
  params,
  date,
  time,
  gender,
  settings,
  activeTab,
  setActiveTab,
  chart,
  onLiveSummary,
}: Props) {
  const optionError = dadingSettingsError(settings, date);
  const paramsKey = JSON.stringify([
    params?.zone,
    params?.lon,
    params?.longitude,
    params?.gpsLon,
    params?.lat,
    params?.latitude,
    params?.gpsLat,
    params?.timeAlg,
    params?.after23NewDay,
    params?.lateZiHourUseNextDay,
    params?.southMonth,
  ]);
  const bazi = useMemo(() => {
    if (!settings.year || optionError || !calendar.complete) return null;
    try {
      return computeBazi({ ...params, date, time, gender }).bazi;
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calendar, paramsKey, date, time, gender, settings.year, optionError]);
  const model = useMemo<DadingModel | null>(() => {
    if (!calendar.complete || optionError || (settings.year && !bazi)) return null;
    const pillars = [calendar.pillars.year, calendar.pillars.month, calendar.pillars.day, calendar.pillars.hour];
    const derived = deriveDadingYearPillars(bazi, settings.year);
    const input = {
      pillars,
      dayun: settings.dayun || derived.dayun || pillars[1],
      xiaoyun: settings.xiaoyun || derived.xiaoyun || pillars[3],
      suijun: settings.suijun || derived.suijun || pillars[0],
      age: Number(settings.age) || derived.age || 40,
    };
    const year = dadingDeathYear(input);
    if (!year) return null;
    return { school: "dading", input, year, month: dadingDeathMonth(pillars[1], pillars[0][0]), derived } as DadingModel;
  }, [calendar, optionError, bazi, settings]);
  useZhengchuanSnapshot(
    "dading",
    model ? (buildZhengChuanSnapshotText(model) as string) : "",
    sourceSignature(chart),
  );

  useEffect(() => {
    if (!onLiveSummary) return;
    if (!model) {
      onLiveSummary(null);
      return;
    }
    onLiveSummary({
      school: "zhengchuan",
      subschool: "dading",
      headline: `七位策积 ${model.year.sum} · 45 余 ${model.year.r45} · 12 余 ${model.year.r12}`,
      metrics: [
        { label: "所推虚岁", value: `${model.input.age} 岁`, tone: "accent" },
        { label: "七位策积", value: String(model.year.sum) },
        { label: "45 除取余", value: `${model.year.r45}${model.year.exhausted ? "（尽）" : ""}` },
        { label: "12 除取余", value: String(model.year.r12) },
      ],
      highlights: [
        {
          id: "zc-dading-core",
          label: `七位策数演算（大运 ${model.input.dayun} · 岁君 ${model.input.suijun}）`,
          badge: model.year.exhausted ? "整除尽期" : "常格推演",
          tone: model.year.exhausted ? "caution" : "accent",
          detail: `以四柱配大运、小运、岁君合计七位策数 ${model.year.sum}，按古法 45 除与三因 12 除核验岁运节律。点顶部「参数」可指定任意年份自动推演。`,
        },
      ],
      aiFocus: `大定正传七位策积 ${model.year.sum}，虚岁 ${model.input.age}，45 余 ${model.year.r45}，12 余 ${model.year.r12}`,
    });
  }, [model, onLiveSummary]);

  const listTab = (key: string, label: string, ariaLabel: string, items: Array<[string | number, string, string]>) => ({
    key,
    label,
    children: (
      <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}>
        <SharedSectionHeader title={label} titleAs="h3" />
        <ul className="zhengchuan-year-list" aria-label={ariaLabel}>
          {items.map(([k, left, right]) => <li key={k}><span>{left}</span><span>{right}</span></li>)}
        </ul>
      </SharedCard>
    ),
  });
  const tabs = model
    ? [
        listTab("ce", "七位策数", "大定七位策数", model.year.items.map((item: DadingCeItem, index: number) => [
          index, `${item.gz}（${item.nayin}）`, `太玄 ${item.gan}＋${item.zhi} ＋ 本数 ${item.ben} ＝ ${item.ce}`,
        ])),
        ...(model.month?.hit
          ? [listTab("siyue", "死月扫描", "大定死月扫描", model.month.scan.map((item: DadingMonthScanItem) => [
              item.monthNo, `${item.monthNo}月 ${item.gz}`, `${item.sum}×${item.mul}=${item.prod} → 余${item.r45} → 三因${item.tripled} → ${item.r12}${item.exhausted ? "（尽）" : ""}`,
            ]))]
          : []),
      ]
    : [];
  const selected = tabs.some((tab) => tab.key === activeTab) ? activeTab : "ce";
  useEffect(() => {
    if (activeTab === "siyue" && !model?.month?.hit) setActiveTab("ce");
  }, [activeTab, model, setActiveTab]);

  return (
    <>
      <main className="xuanyu-kinastro-board nanji-board zhengchuan-board" aria-label="神数正传盘面">
        <header className="nanji-board-heading">
          <h2>神数正传 · 大定正传</h2>
          <span>{gender === "male" ? "乾造" : "坤造"}</span>
        </header>
        {!model ? (
          <p role="status" className="nanji-empty">
            暂无数据：{optionError || calendar.error || "无法推算所推年份的八字推运表"}
          </p>
        ) : (
          <>
            <div className="nanji-pillars" aria-label="四柱">
              {(["年", "月", "日", "时"] as const).map((label, i) => (
                <div key={label}>
                  <span>{label}柱</span>
                  <strong>{model.input.pillars[i]}</strong>
                </div>
              ))}
            </div>
            <p className="nanji-note">{gender === "male" ? "乾造" : "坤造"}</p>
            <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}>
              <SharedSectionHeader title={<>所推之年{model.derived.year ? ` · ${model.derived.year}` : ""}</>} titleAs="h3" />
              {!model.derived.year && (
                <p className="nanji-note">
                  在参数区择一年，则虚岁、大运、小运、岁君自出；未择或未命中推运表时取本命柱，虚岁暂按 {model.input.age} 岁{settings.age ? "（手订）" : ""}。
                </p>
              )}
              {(model.derived.year || settings.dayun || settings.xiaoyun || settings.suijun) && (
                <dl>
                  {[
                    ...(model.derived.year ? [["虚岁", model.input.age, settings.age]] : []),
                    ["大运", model.input.dayun, settings.dayun],
                    ["小运", model.input.xiaoyun, settings.xiaoyun],
                    ["岁君", model.input.suijun, settings.suijun],
                  ].map(([label, value, manual]) => (
                    <SharedKeyValueRow
                      as="div"
                      key={String(label)}
                      label={<>{label}</>}
                      value={<>{value}{manual ? "（手订）" : model.derived.year && label === "大运" && model.derived.beforeQiYun ? "（其时未行大运，取月柱）" : ""}</>}
                    />
                  ))}
                </dl>
              )}
            </SharedCard>
            <dl className="nanji-meta-grid">
              {[
                ["七位策积", String(model.year.sum)],
                ["45 除取余", `${model.year.r45}${model.year.exhausted ? "（整除＝尽期）" : "（不满45，三因）"}`],
                ["12 除取余", String(model.year.r12)],
                ["死月", model.month?.hit ? `${model.month.hit.monthNo}月 ${model.month.hit.gz}` : "（未至尽数）"],
              ].map(([label, value]) => (
                <SharedKeyValueRow as="div" key={String(label)} label={<>{label}</>} value={<>{value}</>} />
              ))}
            </dl>
            <ShuSuanDerivationChain
              title="起推人生死数"
              ariaLabel="大定推算步骤"
              steps={model.year.steps.map((step: DadingStep, i: number) => ({
                key: i,
                label: step.label,
                input: step.detail,
                result: String(step.value),
              }))}
            />
          </>
        )}
      </main>
      <ShuSuanInspectorPane
        subtitle="神数正传 · 大定正传"
        tabsAriaLabel="正传信息页签"
        activeKey={selected}
        onChange={setActiveTab}
        items={tabs}
        emptyMessage="当前盘没有可展示的策数。"
      />
    </>
  );
}

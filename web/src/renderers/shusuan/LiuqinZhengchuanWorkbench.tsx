import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { buildShusuanGapsTabItem, ShuSuanInspectorPane } from "./ShuSuanInspectorPane";
import { ShuSuanDerivationChain } from "./ShuSuanDerivationChain";
import type { ShuSuanLivePlainSummary } from "./shusuanPlainInsights";
import { useEffect, useMemo } from "react";
import { buildZhengChuanSnapshotText } from "../../ai/original/shusuan/adapters-b";
import { useZhengchuanSnapshot } from "./shusuanDisplayHelpers";
import { sourceSignature } from "../../ai/sourceIdentity";
import { calcLiuqin } from "../../platform/shusuan/zhengchuanLiuqin.js";
import type { ShuSuanLocalCalendar } from "./shusuanLocalCalendar";
import type { LiuqinCandidate, LiuqinModel } from "./zhengchuanTypes";
import "./nanji-workbench.css";

type Props = {
  calendar: ShuSuanLocalCalendar;
  gender: "male" | "female";
  askHour: string;
  env: string;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  chart: unknown;
  onLiveSummary?: (summary: ShuSuanLivePlainSummary | null) => void;
};
const show = (value: unknown) => (value == null || value === "" ? "—" : String(value));

function Steps({ title, steps }: { title: string; steps: Array<{ label: string; detail: string; value: unknown }> }) {
  return (
    <ShuSuanDerivationChain
      title={title}
      ariaLabel={`${title}步骤`}
      steps={steps.map((step, index) => ({
        key: index,
        label: step.label,
        input: step.detail,
        result: show(step.value),
      }))}
    />
  );
}

export function LiuqinZhengchuanWorkbench({
  calendar,
  gender,
  askHour,
  env,
  activeTab,
  setActiveTab,
  chart,
  onLiveSummary,
}: Props) {
  const model = useMemo<LiuqinModel | null>(() => {
    if (!calendar.complete || !calendar.lunar) return null;
    const pillars = [calendar.pillars.year, calendar.pillars.month, calendar.pillars.day, calendar.pillars.hour];
    const hour = "子丑寅卯辰巳午未申酉戌亥".includes(askHour) && askHour ? askHour : pillars[3][1];
    const defaultEnv = "卯辰巳午未申".includes(hour) ? "晴" : "明";
    return calcLiuqin({
      pillars,
      gender: gender === "male" ? 1 : 0,
      lunarMonth: calendar.lunar.month,
      lunarDay: calendar.lunar.day,
      isLeapMonth: calendar.lunar.leap,
      yearZhi: pillars[0][1],
      hourZhi: pillars[3][1],
      yangYear: "甲丙戊庚壬".includes(pillars[0][0]),
      askHourZhi: hour,
      env: env || defaultEnv,
    }) as LiuqinModel;
  }, [calendar, gender, askHour, env]);
  useZhengchuanSnapshot(
    "liuqin",
    model ? (buildZhengChuanSnapshotText(model) as string) : "",
    sourceSignature(chart),
  );

  const sx = model?.shengxiao,
    xs = model?.xingshi,
    xj = model?.xuanji;

  useEffect(() => {
    if (!onLiveSummary) return;
    if (!model) {
      onLiveSummary(null);
      return;
    }
    const sp = sx?.items?.spouse;
    const pa = sx?.items?.parent;
    const xingshiText = xs?.missing
      ? "本格不推"
      : xs?.candidates?.map((c: LiuqinCandidate) => c.name).slice(0, 6).join("、") || "无合者";
    onLiveSummary({
      school: "zhengchuan",
      subschool: "liuqin",
      headline: `夫妻属${sp?.dun?.shengxiao || "—"} · 父母属${pa?.dun?.shengxiao || "—"}`,
      metrics: [
        { label: "夫妻宫旬遁", value: sp ? `${sp.gong}宫 → 属${sp.dun.shengxiao}` : "—", tone: "accent" },
        { label: "父母宫旬遁", value: pa ? `${pa.gong}宫 → 属${pa.dun.shengxiao}` : "—" },
        { label: "玄机卦动爻", value: xj?.dongYao ? `${show(xj.gong)} · ${xj.dongYao}爻动` : "—" },
        { label: "妻室姓氏", value: xingshiText },
      ],
      highlights: [
        {
          id: "zc-liuqin-core",
          label: "旬遁六亲属相与玄机卦推演",
          badge: "六亲正传",
          tone: "accent",
          detail: `夫妻宫 ${sp?.gong || "—"}（${sp?.gz || "—"}）遁得属${sp?.dun?.shengxiao || "—"}；父母宫 ${pa?.gong || "—"}（${pa?.gz || "—"}）遁得属${pa?.dun?.shengxiao || "—"}。点顶部「参数」可切换演算时辰与天象。`,
        },
      ],
      aiFocus: `六亲正传夫妻宫遁得属${sp?.dun?.shengxiao || "—"}、父母宫遁得属${pa?.dun?.shengxiao || "—"}，玄机卦 ${show(xj?.gong)} ${xj?.dongYao || "—"}爻动`,
    });
  }, [model, sx, xs, xj, onLiveSummary]);

  const tabs = model
    ? [
        {
          key: "shengxiao",
          label: "六亲属相",
          children: (
            <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}>
              <SharedSectionHeader title={<>六亲属相</>} titleAs="h3" />
              <dl>
                {(["spouse", "parent"] as const).map((key) => {
                  const item = sx!.items[key];
                  return (
                    <SharedKeyValueRow
                      as="div"
                      key={key}
                      label={<>{key === "spouse" ? "夫妻" : "父母"}</>}
                      value={
                        <>
                          {item.gong} 宫 {item.gz} → 遁得 {item.dun.hitGz} → 属 {item.dun.shengxiao}
                        </>
                      }
                    />
                  );
                })}
              </dl>
            </SharedCard>
          ),
        },
        {
          key: "xingshi",
          label: "妻室姓氏",
          children: (
            <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}>
              <SharedSectionHeader title={<>妻室姓氏</>} titleAs="h3" />
              {xs?.missing ? (
                <>
                  <strong>本格不推</strong>
                  <p>{xs.missing}</p>
                </>
              ) : (
                <>
                  <p>{xs?.candidates?.map((c: LiuqinCandidate) => `${c.name}（${c.zhi} 栏）`).join("、") || "此格无合者"}</p>
                  <p>{xs?.chengShuNote}</p>
                </>
              )}
            </SharedCard>
          ),
        },
        {
          key: "xuanji",
          label: "玄机卦",
          children: (
            <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}>
              <SharedSectionHeader title={<>玄机卦动爻</>} titleAs="h3" />
              <dl>
                <SharedKeyValueRow as="div" label={<>宫位</>} value={<>{show(xj?.gong)}</>} />
                <SharedKeyValueRow as="div" label={<>四象</>} value={<>{show(xj?.sixiang)}</>} />
                <SharedKeyValueRow as="div" label={<>动爻</>} value={<>{xj?.dongYao ? `${xj.dongYao} 爻动` : "—"}</>} />
              </dl>
            </SharedCard>
          ),
        },
        buildShusuanGapsTabItem(model.meta?.gaps),
      ]
    : [];
  const selected = tabs.some((tab) => tab.key === activeTab) ? activeTab : "shengxiao";

  return (
    <>
      <main className="xuanyu-kinastro-board nanji-board zhengchuan-board" aria-label="神数正传盘面">
        <header className="nanji-board-heading">
          <h2>神数正传 · 六亲属相姓氏断</h2>
          <span>{gender === "male" ? "乾造" : "坤造"}</span>
        </header>
        {!model ? (
          <p role="status" className="nanji-empty">
            暂无数据：{calendar.error || "缺少农历月日"}
          </p>
        ) : (
          <>
            <div className="nanji-pillars" aria-label="四柱">
              {(["年", "月", "日", "时"] as const).map((label, index) => (
                <div key={label}>
                  <span>{label}柱</span>
                  <strong>{model.input.pillars[index]}</strong>
                </div>
              ))}
            </div>
            <p className="nanji-note">{gender === "male" ? "乾造" : "坤造"}</p>
            <dl className="nanji-meta-grid">
              {[
                ["夫妻宫旬遁", sx?.items?.spouse ? `${sx.items.spouse.gong}宫 → 属 ${sx.items.spouse.dun.shengxiao}` : "—"],
                ["父母宫旬遁", sx?.items?.parent ? `${sx.items.parent.gong}宫 → 属 ${sx.items.parent.dun.shengxiao}` : "—"],
                ["玄机卦动爻", xj?.dongYao ? `${show(xj.gong)} · ${xj.dongYao} 爻动` : "—"],
              ].map(([label, value]) => (
                <SharedKeyValueRow as="div" key={String(label)} label={<>{label}</>} value={<>{value}</>} />
              ))}
            </dl>
            <Steps title="十二宫与六亲宫" steps={sx!.steps} />
            <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}>
              <SharedSectionHeader title={<>旬遁断属相</>} titleAs="h3" />
              <dl>
                {(["spouse", "parent"] as const).map((key) => {
                  const item = sx!.items[key],
                    dun = item.dun;
                  return (
                    <SharedKeyValueRow
                      as="div"
                      key={key}
                      label={<>{key === "spouse" ? "夫妻宫" : "父母宫"}</>}
                      value={
                        <>
                          {item.gz} → {dun.ganUsed} 居 {dun.p0Gua}
                          {dun.p0} → 起 {dun.xunShou} 顺数 {dun.k} 位落 {dun.pGua}
                          {dun.p} → {dun.dunGan} → {dun.hitGz} → 属 {dun.shengxiao}
                        </>
                      }
                    />
                  );
                })}
              </dl>
            </SharedCard>
            <Steps title="秘音断妻姓氏" steps={xs!.steps} />
            {xj && <Steps title="玄机卦动爻" steps={xj.steps} />}
          </>
        )}
      </main>
      <ShuSuanInspectorPane
        subtitle="神数正传 · 六亲正传"
        tabsAriaLabel="正传信息页签"
        activeKey={selected}
        onChange={setActiveTab}
        items={tabs}
        emptyMessage="当前盘没有可展示的结果。"
      />
    </>
  );
}

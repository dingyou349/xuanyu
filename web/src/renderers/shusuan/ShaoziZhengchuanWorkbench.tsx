import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Button } from "@/components/ui/button";
import { ShuSuanInspector } from "./ShuSuanInspector";
import { useEffect, useMemo, useState } from "react";
import { XQTabs } from "../../components/xq-ui";
import { buildZhengChuanSnapshotText, saveShusuanBSnapshot } from "../../ai/original/shusuan/adapters-b";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { sourceSignature } from "../../ai/sourceIdentity";
import { invokeChartRpc } from "../../platform/tauriBridge";
import { shaoziSettingsError } from "../../platform/shusuan/zhengchuanValidation";
import { checkedNatal } from "./ShaoziNativePanel";
import type { ShuSuanLocalCalendar } from "./shusuanLocalCalendar";
import "./NanjiWorkbench.css";
import "./ZhengchuanWorkbench.css";

type Props = {
  calendar: ShuSuanLocalCalendar;
  gender: "male" | "female";
  fatherAge: string;
  motherAge: string;
  yuan: string;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  chart: unknown;
};
type Request = {
  pillars: string[]; gender: "男" | "女"; fatherAge: number; motherAge: number;
  lunarMonth: number; lunarDay: number; isLeapMonth: boolean; yuan: string;
};
type Native = ReturnType<typeof checkedNatal>;
const categories = ["性情", "祖业", "财运", "职业"] as const;
const record = (value: unknown): Record<string, any> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, any> : {};
const shown = (value: unknown) => value === null || value === undefined || value === "" ? "未取数" : String(value);

function sameRequest(input: unknown, request: Request) {
  const received = record(input);
  return Array.isArray(received.pillars) && received.pillars.length === 4
    && received.pillars.every((value: unknown, index: number) => value === request.pillars[index])
    && (["gender", "fatherAge", "motherAge", "lunarMonth", "lunarDay", "isLeapMonth", "yuan"] as const)
      .every((key) => received[key] === request[key]);
}

export function ShaoziZhengchuanWorkbench({ calendar, gender, fatherAge, motherAge, yuan, activeTab, setActiveTab, chart }: Props) {
  const optionError = shaoziSettingsError(fatherAge, motherAge, yuan);
  const requestKey = useMemo(() => {
    if (!calendar.complete || !calendar.lunar || optionError) return "";
    return JSON.stringify({
      pillars: [calendar.pillars.year, calendar.pillars.month, calendar.pillars.day, calendar.pillars.hour],
      gender: gender === "female" ? "女" : "男", fatherAge: Number(fatherAge), motherAge: Number(motherAge),
      lunarMonth: calendar.lunar.month, lunarDay: calendar.lunar.day, isLeapMonth: calendar.lunar.leap, yuan,
    } satisfies Request);
  }, [calendar, gender, fatherAge, motherAge, yuan, optionError]);
  const [result, setResult] = useState<{ key: string; value: Native } | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!requestKey) return;
    let alive = true;
    const request = JSON.parse(requestKey) as Request;
    setResult(null);
    setFailure(null);
    invokeChartRpc<unknown>("shusuan/shaozi-natal", { params: request }).then((raw) => {
      const value = checkedNatal(raw);
      if (!sameRequest(record(value.reading).input, request)) throw new Error("后端结果与当前输入不一致，请重试。");
      if (alive) setResult({ key: requestKey, value });
    }).catch((error: unknown) => {
      if (alive) setFailure({ key: requestKey, message: error instanceof Error ? error.message : "邵子计算失败" });
    });
    return () => { alive = false; };
  }, [requestKey, retry]);

  const current = requestKey && result?.key === requestKey ? result.value : null;
  const currentFailure = requestKey && failure?.key === requestKey ? failure.message : "";
  const signature = sourceSignature(chart);
  useEffect(() => {
    if (!current) { invalidateTechniqueSnapshot("zhengchuan"); return; }
    const verses = Object.fromEntries(Object.values(current.verses)
      .filter((verse) => verse.num !== null && verse.text)
      .map((verse) => [String(verse.num), verse.text]));
    try {
      const text = buildZhengChuanSnapshotText(current.reading, verses) as string;
      if (text) saveShusuanBSnapshot("zhengchuan", text, { school: "shaozi", sourceSignature: signature });
      else invalidateTechniqueSnapshot("zhengchuan");
    } catch { invalidateTechniqueSnapshot("zhengchuan"); }
  }, [current, signature]);

  const reading = record(current?.reading);
  const xt = record(reading.xianTian), ht = record(reading.houTian);
  const tian = record(reading.tianMing), di = record(reading.diMing), ren = record(reading.renMing);
  const hcTian = record(ht.tianCalc), hcDi = record(ht.diCalc), dong = record(ht.dongCalc);
  const dress = record(reading.dress), yaos = Array.isArray(dress.yaos) ? dress.yaos : [];
  const notes = Array.isArray(reading.notes) ? reading.notes : [];
  const tabs = [
    { key: "benming", label: "断本命", children: <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>断本命</>} titleAs="h3" /><dl>
      {categories.map((category) => {
        const value = record(record(reading.benming)[category]);
        const verse = current?.verses[category];
        return <div key={category}><dt>{category} {verse?.num ?? ""}</dt><dd>{verse?.text || (verse?.num != null ? "条文未取数" : "未取数")}</dd>
          {(value.gua || value.sound) && <dd>{[value.gua, value.sound].filter(Boolean).join(" · ")}</dd>}</div>;
      })}
    </dl></SharedCard> },
    { key: "dress", label: "装卦", children: <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`} aria-label="邵子正传装卦"><SharedSectionHeader title={<>装卦</>} titleAs="h3" />
      {yaos.length ? <ul className="zhengchuan-year-list">{[...yaos].reverse().map((entry, index) => {
        const row = record(entry); return <li key={row.pos ?? index}>
          <span>{shown(row.pos)}爻 {shown(row.gz)} {row.moving ? "动" : ""}</span>
          <span>{[row.wuxing, row.liuqin, row.shiYing].filter(Boolean).join(" ")}</span>
        </li>;
      })}</ul> : <p>当前盘未生成装卦。</p>}
    </SharedCard> },
    ...(notes.length ? [{ key: "notes", label: "说明", children: <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>说明</>} titleAs="h3" />{notes.map((note: string, index: number) => <p key={index}>{note}</p>)}</SharedCard> }] : []),
  ];
  const selected = tabs.some((tab) => tab.key === activeTab) ? activeTab : "benming";
  return <>
    <main className="horosa-kinastro-board nanji-board zhengchuan-board" aria-label="神数正传盘面">
      <header className="nanji-board-heading"><h2>邵子神数</h2></header>
      {!requestKey ? <p role="status" className="nanji-empty">未取数：{calendar.error || (!calendar.complete ? "缺少完整四柱" : !calendar.lunar ? "缺少农历月日" : optionError)}</p>
        : currentFailure ? <p role="alert">{currentFailure} <Button size="sm" onClick={() => setRetry((n) => n + 1)} variant="outline" type="button">重试</Button></p>
        : !current ? <p role="status" className="nanji-empty">正在计算邵子神数…</p>
        : <>
          <div className="nanji-pillars" aria-label="四柱">{(["年", "月", "日", "时"] as const).map((label, index) => <div key={label}>
            <span>{label}柱</span><strong>{(record(reading.input).pillars as string[])[index]}</strong></div>)}</div>
          <p className="nanji-note">{gender === "male" ? "乾造" : "坤造"}</p>
          <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>先天命卦</>} titleAs="h3" /><dl>
            <SharedKeyValueRow as="div" label={<>天数（奇数和）</>} value={<>{shown(xt.tian)} → 余 {shown(xt.tianRem)} → {shown(xt.tianGua)}</>} />
            <SharedKeyValueRow as="div" label={<>地数（偶数和）</>} value={<>{shown(xt.di)} → 余 {shown(xt.diRem)} → {shown(xt.diGua)}</>} />
            <SharedKeyValueRow as="div" label={<>配法</>} value={<>{xt.groupA ? "阳男阴女：天上地下" : "阴男阳女：天下地上"}</>} />
            <SharedKeyValueRow as="div" label={<>先天命卦</>} value={<>{shown(record(xt.gua).name)}</>} />
          </dl></SharedCard>
          <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>三命数</>} titleAs="h3" /><dl>
            <SharedKeyValueRow as="div" label={<>天命数</>} value={<>{shown(tian.num)}{tian.special ? "（整除特例）" : ""}</>} /><SharedKeyValueRow as="div" label={<>地命数</>} value={<>{shown(di.num)}{di.special ? "（整除特例）" : ""}</>} />
            <SharedKeyValueRow as="div" label={<>人命数</>} value={<>{shown(ren.gua)} {shown(ren.guaNum)} ＋ {shown(ren.sound)} {shown(ren.qiNum)} ＝ {shown(ren.num)}</>} />
          </dl></SharedCard>
          <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}><SharedSectionHeader title={<>后天命卦</>} titleAs="h3" /><dl>
            <SharedKeyValueRow as="div" label={<>上卦</>} value={<>{shown(hcDi.sum)} ÷ 9 余 {shown(hcDi.rem)} → {shown(ht.up)}</>} />
            <SharedKeyValueRow as="div" label={<>下卦</>} value={<>{shown(hcTian.sum)} ÷ 9 余 {shown(hcTian.rem)} → {shown(ht.lo)}</>} />
            <SharedKeyValueRow as="div" label={<>后天命卦</>} value={<>{shown(record(ht.gua).name)}</>} />
            <SharedKeyValueRow as="div" label={<>动爻</>} value={<>人命数四位和 {shown(dong.digits)} ÷ 6 余 {shown(dong.rem)} → {shown(ht.dongYao)}爻动</>} />
            <SharedKeyValueRow as="div" label={<>变卦</>} value={<>{shown(record(ht.bianGua).name)}</>} />
          </dl></SharedCard>
        </>}
    </main>
    <ShuSuanInspector className="shusuan-inspector-container nanji-inspector" aria-label="数算信息">
      <header><h2>数算信息</h2><p>邵子神数</p></header>
      {current ? <XQTabs aria-label="正传信息页签" size="small" activeKey={selected} onChange={setActiveTab} items={tabs} />
        : <p className="nanji-empty">当前盘没有可展示的条文。</p>}
    </ShuSuanInspector>
  </>;
}

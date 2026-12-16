import { KeyValueRow as SharedKeyValueRow } from "@/components/shared/KeyValueRow";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Button } from "@/components/ui/button";
import { ShuSuanInspectorPane } from "./ShuSuanInspectorPane";
import { ShuSuanDerivationChain } from "./ShuSuanDerivationChain";
import { ShuSuanCorpusNote, ShuSuanVerseCard } from "./ShuSuanVerseCard";
import type { ShuSuanLivePlainSummary } from "./shusuanPlainInsights";
import { useEffect, useMemo, useState } from "react";
import { buildZhengChuanSnapshotText } from "../../ai/original/shusuan/adapters-b";
import { asRecord } from "./shusuanConstants";
import { useZhengchuanSnapshot } from "./shusuanDisplayHelpers";
import { sourceSignature } from "../../ai/sourceIdentity";
import { invokeChartRpc } from "../../platform/tauriBridge";
import { shaoziSettingsError } from "../../platform/shusuan/zhengchuanValidation";
import { checkedNatal } from "./ShaoziNativePanel";
import type { ShuSuanLocalCalendar } from "./shusuanLocalCalendar";
import "./nanji-workbench.css";

type Props = {
  calendar: ShuSuanLocalCalendar;
  gender: "male" | "female";
  fatherAge: string;
  motherAge: string;
  yuan: string;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  chart: unknown;
  onLiveSummary?: (summary: ShuSuanLivePlainSummary | null) => void;
};
type Request = {
  pillars: string[];
  gender: "男" | "女";
  fatherAge: number;
  motherAge: number;
  lunarMonth: number;
  lunarDay: number;
  isLeapMonth: boolean;
  yuan: string;
};
type Native = ReturnType<typeof checkedNatal>;
const categories = ["性情", "祖业", "财运", "职业"] as const;
const record = asRecord;
const shown = (value: unknown) => (value === null || value === undefined || value === "" ? "暂无数据" : String(value));

function sameRequest(input: unknown, request: Request) {
  const received = record(input);
  return (
    Array.isArray(received.pillars) &&
    received.pillars.length === 4 &&
    received.pillars.every((value: unknown, index: number) => value === request.pillars[index]) &&
    (["gender", "fatherAge", "motherAge", "lunarMonth", "lunarDay", "isLeapMonth", "yuan"] as const).every(
      (key) => received[key] === request[key],
    )
  );
}

export function ShaoziZhengchuanWorkbench({
  calendar,
  gender,
  fatherAge,
  motherAge,
  yuan,
  activeTab,
  setActiveTab,
  chart,
  onLiveSummary,
}: Props) {
  const optionError = shaoziSettingsError(fatherAge, motherAge, yuan);
  const requestKey = useMemo(() => {
    if (!calendar.complete || !calendar.lunar || optionError) return "";
    return JSON.stringify({
      pillars: [calendar.pillars.year, calendar.pillars.month, calendar.pillars.day, calendar.pillars.hour],
      gender: gender === "female" ? "女" : "男",
      fatherAge: Number(fatherAge),
      motherAge: Number(motherAge),
      lunarMonth: calendar.lunar.month,
      lunarDay: calendar.lunar.day,
      isLeapMonth: calendar.lunar.leap,
      yuan,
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
    invokeChartRpc<unknown>("shusuan/shaozi-natal", { params: request })
      .then((raw) => {
        const value = checkedNatal(raw);
        if (!sameRequest(record(value.reading).input, request)) throw new Error("排盘结果与当前输入不一致，请重试。");
        if (alive) setResult({ key: requestKey, value });
      })
      .catch((error: unknown) => {
        if (alive) setFailure({ key: requestKey, message: error instanceof Error ? error.message : "邵子计算失败" });
      });
    return () => {
      alive = false;
    };
  }, [requestKey, retry]);

  const current = requestKey && result?.key === requestKey ? result.value : null;
  const currentFailure = requestKey && failure?.key === requestKey ? failure.message : "";
  const snapshot = useMemo(() => {
    if (!current) return "";
    const verses = Object.fromEntries(
      Object.values(current.verses)
        .filter((verse) => verse.num !== null && verse.text)
        .map((verse) => [String(verse.num), verse.text]),
    );
    try {
      return (buildZhengChuanSnapshotText(current.reading, verses) as string) || "";
    } catch {
      return "";
    }
  }, [current]);
  useZhengchuanSnapshot("shaozi", snapshot, sourceSignature(chart));

  const reading = record(current?.reading);
  const xt = record(reading.xianTian),
    ht = record(reading.houTian);
  const tian = record(reading.tianMing),
    di = record(reading.diMing),
    ren = record(reading.renMing);
  const hcTian = record(ht.tianCalc),
    hcDi = record(ht.diCalc),
    dong = record(ht.dongCalc);
  const dress = record(reading.dress),
    yaos = Array.isArray(dress.yaos) ? dress.yaos : [];
  const notes = Array.isArray(reading.notes) ? reading.notes : [];

  useEffect(() => {
    if (!onLiveSummary) return;
    if (!current) {
      onLiveSummary(null);
      return;
    }
    const xGua = shown(record(xt.gua).name);
    const hGua = shown(record(ht.gua).name);
    const bGua = shown(record(ht.bianGua).name);
    const firstCat = categories.find((c) => current.verses[c]?.text);
    onLiveSummary({
      school: "zhengchuan",
      subschool: "shaozi",
      headline: `先天 ${xGua} → 后天 ${hGua}（变 ${bGua}）`,
      metrics: [
        { label: "先天命卦", value: xGua, tone: "accent" },
        { label: "后天命卦", value: `${hGua}（${shown(ht.dongYao)}爻动）` },
        { label: "变卦", value: bGua },
        { label: "三命数", value: `天${shown(tian.num)} · 地${shown(di.num)} · 人${shown(ren.num)}` },
      ],
      highlights: [
        {
          id: "zc-shaozi-gua",
          label: `先天「${xGua}」→ 后天「${hGua}」→ 变卦「${bGua}」`,
          badge: "三命起卦",
          tone: "accent",
          detail: `由父母生年虚岁（父 ${fatherAge} / 母 ${motherAge}）与四柱天地数起三命数，合参性情、祖业、财运、职业四门断语。`,
        },
        ...(firstCat
          ? [
              {
                id: "zc-shaozi-verse",
                label: `${firstCat}条文 · ${current.verses[firstCat]?.num ?? ""}`.trim(),
                badge: "本命条文",
                tone: "auspicious" as const,
                detail: `本命${firstCat}提示：「${String(current.verses[firstCat]?.text)}」（详见左侧四门断语与装卦）`,
              },
            ]
          : []),
      ],
      aiFocus: `邵子正传先天卦 ${xGua}、后天卦 ${hGua}（${shown(ht.dongYao)}爻动变 ${bGua}），三命数 天${shown(tian.num)}/地${shown(di.num)}/人${shown(ren.num)}`,
    });
  }, [current, xt, ht, tian, di, ren, fatherAge, motherAge, onLiveSummary]);

  const tabs = [
    {
      key: "benming",
      label: "断本命",
      children: (
        <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}>
          <SharedSectionHeader title={<>断本命</>} titleAs="h3" />
          <div className="shusuan-result-verses">
            {categories.map((category) => {
              const value = record(record(reading.benming)[category]);
              const verse = current?.verses[category];
              return (
                <ShuSuanVerseCard
                  key={category}
                  schoolLabel="神数正传 · 邵子"
                  title={category}
                  code={verse?.num ?? undefined}
                  meta={[value.gua, value.sound].filter(Boolean).join(" · ") || undefined}
                  verse={verse?.text || (verse?.num != null ? "条文暂无数据" : "暂无数据")}
                  disableAsk={!verse?.text}
                />
              );
            })}
          </div>
        </SharedCard>
      ),
    },
    {
      key: "dress",
      label: "装卦",
      children: (
        <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`} aria-label="邵子正传装卦">
          <SharedSectionHeader title={<>装卦</>} titleAs="h3" />
          {yaos.length ? (
            <ul className="zhengchuan-year-list">
              {yaos.toReversed().map((entry, index) => {
                const row = record(entry);
                return (
                  <li key={String(row.pos ?? index)}>
                    <span>
                      {shown(row.pos)}爻 {shown(row.gz)} {row.moving ? "动" : ""}
                    </span>
                    <span>{[row.wuxing, row.liuqin, row.shiYing].filter(Boolean).join(" ")}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p>当前盘未生成装卦。</p>
          )}
        </SharedCard>
      ),
    },
    ...(notes.length
      ? [
          {
            key: "notes",
            label: "说明",
            children: (
              <SharedCard as="section" size="sm" className={`${INFO_CARD} nanji-info-card`}>
                <SharedSectionHeader title={<>说明</>} titleAs="h3" />
                {notes.map((note: string, index: number) => (
                  <p key={index}>{note}</p>
                ))}
              </SharedCard>
            ),
          },
        ]
      : []),
  ];
  const selected = tabs.some((tab) => tab.key === activeTab) ? activeTab : "benming";

  return (
    <>
      <main className="xuanyu-kinastro-board nanji-board zhengchuan-board" aria-label="神数正传盘面">
        <header className="nanji-board-heading">
          <h2>神数正传 · 邵子正传</h2>
          <span>{gender === "male" ? "乾造" : "坤造"}</span>
        </header>
        {!requestKey ? (
          <p role="status" className="nanji-empty">
            暂无数据：{calendar.error || (!calendar.complete ? "缺少完整四柱" : !calendar.lunar ? "缺少农历月日" : optionError)}
          </p>
        ) : currentFailure ? (
          <p role="alert">
            {currentFailure}{" "}
            <Button size="sm" onClick={() => setRetry((n) => n + 1)} variant="outline" type="button">
              重试
            </Button>
          </p>
        ) : !current ? (
          <p role="status" className="nanji-empty">
            正在计算邵子神数…
          </p>
        ) : (
          <>
            <div className="nanji-pillars" aria-label="四柱">
              {(["年", "月", "日", "时"] as const).map((label, index) => (
                <div key={label}>
                  <span>{label}柱</span>
                  <strong>{(record(reading.input).pillars as string[])[index]}</strong>
                </div>
              ))}
            </div>
            <p className="nanji-note">{gender === "male" ? "乾造" : "坤造"}</p>
            <dl className="nanji-meta-grid">
              {[
                ["先天命卦", shown(record(xt.gua).name)],
                ["后天命卦", `${shown(record(ht.gua).name)}（${shown(ht.dongYao)}爻动）`],
                ["变卦", shown(record(ht.bianGua).name)],
                ["三命数", `天 ${shown(tian.num)} · 地 ${shown(di.num)} · 人 ${shown(ren.num)}`],
              ].map(([label, value]) => (
                <SharedKeyValueRow as="div" key={String(label)} label={<>{label}</>} value={<>{value}</>} />
              ))}
            </dl>
            <ShuSuanDerivationChain
              title="先天命卦 · 三命数 · 后天演卦"
              omitInlineIndex
              steps={[
                { label: "天数（奇数和）", result: `${shown(xt.tian)} → 余 ${shown(xt.tianRem)} → ${shown(xt.tianGua)}` },
                { label: "地数（偶数和）", result: `${shown(xt.di)} → 余 ${shown(xt.diRem)} → ${shown(xt.diGua)}` },
                { label: "先天命卦", input: xt.groupA ? "阳男阴女：天上地下" : "阴男阳女：天下地上", result: shown(record(xt.gua).name) },
                { label: "天命数 / 地命数", input: [tian.special ? "天整除特例" : "", di.special ? "地整除特例" : ""].filter(Boolean).join(" · ") || undefined, result: `天 ${shown(tian.num)} · 地 ${shown(di.num)}` },
                { label: "人命数", result: `${shown(ren.gua)} ${shown(ren.guaNum)} ＋ ${shown(ren.sound)} ${shown(ren.qiNum)} ＝ ${shown(ren.num)}` },
                { label: "上卦", result: `${shown(hcDi.sum)} ÷ 9 余 ${shown(hcDi.rem)} → ${shown(ht.up)}` },
                { label: "下卦", result: `${shown(hcTian.sum)} ÷ 9 余 ${shown(hcTian.rem)} → ${shown(ht.lo)}` },
                { label: "动爻", result: `人命数四位和 ${shown(dong.digits)} ÷ 6 余 ${shown(dong.rem)} → ${shown(ht.dongYao)}爻动 · 变 ${shown(record(ht.bianGua).name)}` },
              ]}
            />
            <ShuSuanCorpusNote extra="可在右栏「断本命」细读性情、祖业、财运、职业四门诗笺，并在「装卦」页签核查六爻纳甲世应" />
          </>
        )}
      </main>
      <ShuSuanInspectorPane
        subtitle="神数正传 · 邵子正传"
        tabsAriaLabel="正传信息页签"
        activeKey={selected}
        onChange={setActiveTab}
        items={current ? tabs : []}
        emptyMessage="当前盘没有可展示的条文。"
      />
    </>
  );
}

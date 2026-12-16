import type React from "react";
import { sourceSignature } from "../../ai/sourceIdentity";
import { HeluoNativePeriodPanel } from "./HeluoNativePeriodPanel";
import type { HeluoAdvancedOptions, HeluoSettings } from "./HeluoOptions";
import { DadingZhengchuanWorkbench } from "./DadingZhengchuanWorkbench";
import type { DadingSettings } from "./DadingOptions";
import { LiuqinZhengchuanWorkbench } from "./LiuqinZhengchuanWorkbench";
import { XinyiZhengchuanWorkbench } from "./XinyiZhengchuanWorkbench";
import type { XinyiSettings } from "./XinyiOptions";
import { ShaoziWorkbench } from "./ShaoziWorkbench";
import { TiebanWorkbench } from "./TiebanWorkbench";
import { TiebanFrameworkPanel } from "./TiebanFrameworkPanel";
import { TiebanZhengchuanWorkbench } from "./TiebanZhengchuanWorkbench";
import { ShaoziZhengchuanWorkbench } from "./ShaoziZhengchuanWorkbench";
import { FendjingWorkbench } from "./FendjingWorkbench";
import { NanjiWorkbench } from "./NanjiWorkbench";
import { ChunziWorkbench } from "./ChunziWorkbench";
import { BeijiWorkbench } from "./BeijiWorkbench";
import { CanpingWorkbench } from "./CanpingWorkbench";
import { SCHOOL_UNAVAILABLE_REASON } from "./shusuanBoardHelpers";
import { SCHOOL_NAV, type ShuSuanBoardProps, type ShuSuanInfoTab, type ShuSuanSchool } from "./shusuanConstants";
import type { ShuSuanFourPillars, ShuSuanLocalCalendar } from "./shusuanLocalCalendar";
import type { ShuSuanLivePlainSummary } from "./shusuanPlainInsights";

export interface ShuSuanStageRouterProps {
  chart: ShuSuanBoardProps["chart"];
  params: Record<string, unknown>;
  sourceOptions: Record<string, unknown>;
  activeSchool: ShuSuanSchool;
  activeTab: ShuSuanInfoTab;
  setActiveTab: (tab: ShuSuanInfoTab) => void;
  viewMode: "plain" | "pro";
  dateStr: string;
  timeStr: string;
  zone: string;
  gender: "male" | "female";
  sameResultBirth: boolean;
  localCalendar: ShuSuanLocalCalendar;
  nativeDisplayPillars: ShuSuanFourPillars;
  nativeDisplayComplete: boolean;
  nativeCanping: Record<string, unknown> | null;
  verifiedSchool: boolean;
  heluoZiShu: string;
  heluoSettings: HeluoSettings;
  setHeluoSettings: React.Dispatch<React.SetStateAction<HeluoSettings>>;
  onHeluoAdvancedChange: (next: HeluoAdvancedOptions) => void;
  zhengchuanSchool: string;
  zhengchuanAskGz: string;
  zhengchuanFatherAge: string;
  zhengchuanMotherAge: string;
  zhengchuanYuan: string;
  liuqinHour: string;
  liuqinEnv: string;
  dadingSettings: DadingSettings;
  xinyiSettings: XinyiSettings;
  tiebanPillars: ShuSuanFourPillars | null;
  tiebanPillarSourceLabel: string;
  tiebanFrameworkOptions: {
    school: "north" | "south";
    keSystem: string;
    ke: number;
    gender: "male" | "female";
    birthYear?: number;
  };
  tiebanTwinFen: string;
  tiebanGuofang: boolean;
  tiebanKeSystem: string;
  tiebanFrameworkSnapshot: string;
  onLiveSummary: (summary: ShuSuanLivePlainSummary | null) => void;
}

export function ShuSuanStageRouter({
  chart,
  params,
  sourceOptions,
  activeSchool,
  activeTab,
  setActiveTab,
  viewMode,
  dateStr,
  timeStr,
  zone,
  gender,
  sameResultBirth,
  localCalendar,
  nativeDisplayPillars,
  nativeDisplayComplete,
  nativeCanping,
  verifiedSchool,
  heluoZiShu,
  heluoSettings,
  setHeluoSettings,
  onHeluoAdvancedChange,
  zhengchuanSchool,
  zhengchuanAskGz,
  zhengchuanFatherAge,
  zhengchuanMotherAge,
  zhengchuanYuan,
  liuqinHour,
  liuqinEnv,
  dadingSettings,
  xinyiSettings,
  tiebanPillars,
  tiebanPillarSourceLabel,
  tiebanFrameworkOptions,
  tiebanTwinFen,
  tiebanGuofang,
  tiebanKeSystem,
  tiebanFrameworkSnapshot,
  onLiveSummary,
}: ShuSuanStageRouterProps) {
  if (activeSchool === "shaozi") {
    return <ShaoziWorkbench chart={chart} activeTab={activeTab} setActiveTab={setActiveTab} viewMode={viewMode} />;
  }
  if (activeSchool === "heluo") {
    return (
      <HeluoNativePeriodPanel
        chart={{ ...chart, params: { ...params, zone } }}
        dateStr={dateStr}
        timeStr={timeStr}
        gender={gender}
        ziShuMode={heluoZiShu}
        referenceLayout
        snapshotEnabled={sameResultBirth}
        settings={heluoSettings}
        setSettings={setHeluoSettings}
        onLiveSummary={onLiveSummary}
        onAdvancedChange={onHeluoAdvancedChange}
      />
    );
  }
  if (activeSchool === "zhengchuan" && zhengchuanSchool === "tieban") {
    return (
      <TiebanZhengchuanWorkbench
        calendar={localCalendar}
        gender={gender}
        askGz={zhengchuanAskGz}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onLiveSummary={onLiveSummary}
        chart={{
          ...chart,
          params: {
            ...params, date: dateStr, time: timeStr, zone, gender,
            options: { ...sourceOptions, zhengchuanSchool, zhengchuanAskGz },
          },
        }}
      />
    );
  }
  if (activeSchool === "zhengchuan" && zhengchuanSchool === "shaozi") {
    return (
      <ShaoziZhengchuanWorkbench
        calendar={localCalendar}
        gender={gender}
        fatherAge={zhengchuanFatherAge}
        motherAge={zhengchuanMotherAge}
        yuan={zhengchuanYuan}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onLiveSummary={onLiveSummary}
        chart={{
          ...chart,
          params: {
            ...params, date: dateStr, time: timeStr, zone, gender,
            options: { ...sourceOptions, zhengchuanSchool, zhengchuanFatherAge, zhengchuanMotherAge, zhengchuanYuan },
          },
        }}
      />
    );
  }
  if (activeSchool === "zhengchuan" && zhengchuanSchool === "dading") {
    return (
      <DadingZhengchuanWorkbench
        calendar={localCalendar}
        params={{ ...params, zone }}
        date={dateStr}
        time={timeStr}
        gender={gender}
        settings={dadingSettings}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onLiveSummary={onLiveSummary}
        chart={{
          ...chart,
          params: {
            ...params, date: dateStr, time: timeStr, zone, gender,
            options: {
              ...sourceOptions, zhengchuanSchool, zhengchuanAskGz, zhengchuanFatherAge, zhengchuanMotherAge, zhengchuanYuan,
              zhengchuanDadingYear: dadingSettings.year, zhengchuanDadingAge: dadingSettings.age,
              zhengchuanDadingDayun: dadingSettings.dayun, zhengchuanDadingXiaoyun: dadingSettings.xiaoyun,
              zhengchuanDadingSuijun: dadingSettings.suijun,
            },
          },
        }}
      />
    );
  }
  if (activeSchool === "zhengchuan" && zhengchuanSchool === "liuqin") {
    return (
      <LiuqinZhengchuanWorkbench
        calendar={localCalendar}
        gender={gender}
        askHour={liuqinHour}
        env={liuqinEnv}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onLiveSummary={onLiveSummary}
        chart={{
          ...chart,
          params: {
            ...params, date: dateStr, time: timeStr, zone, gender,
            options: { ...sourceOptions, zhengchuanSchool, zhengchuanLiuqinHour: liuqinHour, zhengchuanLiuqinEnv: liuqinEnv },
          },
        }}
      />
    );
  }
  if (activeSchool === "zhengchuan" && zhengchuanSchool === "xinyi") {
    return (
      <XinyiZhengchuanWorkbench
        gender={gender}
        settings={xinyiSettings}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onLiveSummary={onLiveSummary}
        chart={{
          ...chart,
          params: {
            ...params, date: dateStr, time: timeStr, zone, gender,
            options: {
              ...sourceOptions, zhengchuanSchool,
              zhengchuanXinyiItem: xinyiSettings.item, zhengchuanXinyiSound: xinyiSettings.sound,
              zhengchuanXinyiKe: xinyiSettings.ke, zhengchuanXinyiGong: xinyiSettings.gong,
              zhengchuanXinyiZhi: xinyiSettings.xqZhi, zhengchuanXinyiYushu: xinyiSettings.xqYushu,
            },
          },
        }}
      />
    );
  }
  if (activeSchool === "nanji") return <NanjiWorkbench chart={chart} activeTab={activeTab} setActiveTab={setActiveTab} />;
  if (activeSchool === "chunzi") return <ChunziWorkbench chart={chart} activeTab={activeTab} setActiveTab={setActiveTab} />;
  if (activeSchool === "beiji") return <BeijiWorkbench chart={chart} activeTab={activeTab} setActiveTab={setActiveTab} />;
  if (activeSchool === "fendjing") return <FendjingWorkbench chart={chart} activeTab={activeTab} setActiveTab={setActiveTab} />;
  if (activeSchool === "tieban") {
    const useSnapshot = sameResultBirth && (!nativeDisplayComplete || (["year", "month", "day", "hour"] as const).every((k) => tiebanPillars?.[k] === nativeDisplayPillars[k]));
    return (
      <TiebanWorkbench
        chart={chart}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        viewMode={viewMode}
        framework={
          <TiebanFrameworkPanel
            frameworkOnly
            pillars={tiebanPillars}
            opts={tiebanFrameworkOptions}
            twinFen={tiebanTwinFen}
            adopted={tiebanGuofang}
            requestedKeSystemLabel={tiebanKeSystem}
            pillarSourceLabel={tiebanPillarSourceLabel}
          />
        }
        frameworkSnapshot={useSnapshot ? tiebanFrameworkSnapshot : ""}
      />
    );
  }
  if (verifiedSchool && nativeCanping) {
    return (
      <CanpingWorkbench
        result={nativeCanping}
        params={params}
        sourceSignature={sourceSignature(chart)}
        calculatedAt={chart.calculatedAt}
      />
    );
  }
  return (
    <main
      className="xuanyu-kinastro-board shusuan-native-unavailable"
      role="status"
      aria-label="数算盘面状态"
      style={{ padding: "28px", lineHeight: 1.8 }}
    >
      <h3>当前门派尚未排盘</h3>
      <p>
        「{SCHOOL_NAV.find((s) => s.id === activeSchool)?.label || activeSchool}」：
        当前暂缺{SCHOOL_UNAVAILABLE_REASON[activeSchool]?.need || "排盘结果"}。
        {SCHOOL_UNAVAILABLE_REASON[activeSchool]?.note || "当前门派暂未开放。"}
      </p>
      <p>请通过顶部「参数」核对出生信息与选项后，点击「起盘」开始推算。</p>
    </main>
  );
}

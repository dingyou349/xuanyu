import { useEffect, useState } from "react";
import type React from "react";
import { shusuanOptionDefaults, writeShuSuanPageSettings } from "./shusuanPageSettings";
import { asRecord, type ShuSuanBoardProps } from "./shusuanConstants";
import { readHeluoAdvancedOptions, readHeluoSettings, type HeluoAdvancedOptions, type HeluoSettings } from "./HeluoOptions";
import { readDadingSettings } from "./DadingOptions";
import { readXinyiSettings } from "./XinyiOptions";
import { readTiebanFrameworkSettings, readTiebanMainSettings } from "./TiebanOptions";
import { readNanjiSettings } from "./NanjiOptions";
import { readChunziSettings } from "./ChunziOptions";
import { readBeijiSettings } from "./BeijiOptions";
import { coerceShuSuanGender } from "./shusuanBoardHelpers";
import type { ShuSuanFourPillars } from "./shusuanLocalCalendar";

export function heluoInputOptions(advanced: HeluoAdvancedOptions) {
  return advanced.heluoAdvanced
    ? advanced
    : {
        heluoTimeAlg: Number(advanced.heluoTimeAlg),
        heluoAfter23NewDay: Number(advanced.heluoAfter23NewDay),
        heluoLateZiHourUseNextDay: Number(advanced.heluoLateZiHourUseNextDay),
      };
}

export function useShuSuanSchoolOptions({
  chart,
  r,
  params,
  sourceOptions,
  pagePreferences,
  resultViewIdentity,
  dateStr,
  timeStr,
  gender,
  onWorkspaceOptionsChange,
}: {
  chart: ShuSuanBoardProps["chart"];
  r: Record<string, unknown>;
  params: Record<string, unknown>;
  sourceOptions: Record<string, unknown>;
  pagePreferences: ReturnType<typeof import("./shusuanPageSettings").readShuSuanPageSettings>;
  resultViewIdentity?: number;
  dateStr: string;
  timeStr: string;
  gender: "male" | "female";
  onWorkspaceOptionsChange?: ShuSuanBoardProps["onWorkspaceOptionsChange"];
}) {
  const preferredOptions = (kind: string) => ({ ...shusuanOptionDefaults(kind, pagePreferences), ...sourceOptions });
  const restoredTieban = readTiebanFrameworkSettings(preferredOptions("tieban"));
  const sourceFendjing = asRecord(r.fendjing);

  const [beijiSettings, setBeijiSettings] = useState(() => readBeijiSettings(sourceOptions));
  const beijiSourceKey = JSON.stringify(
    Object.entries(sourceOptions).filter(([key]) => key.startsWith("beiji")).sort(([a], [b]) => a.localeCompare(b)),
  );
  useEffect(() => {
    if (chart.kind === "beiji") setBeijiSettings(readBeijiSettings(sourceOptions));
  }, [chart.kind, beijiSourceKey]);

  const [nanjiSettings, setNanjiSettings] = useState(() =>
    readNanjiSettings(sourceOptions, String(params.date || r.dateStr || ""), String(params.time || r.timeStr || "")),
  );
  const [nanjiError, setNanjiError] = useState("");
  const nanjiSourceKey = JSON.stringify(
    Object.entries(sourceOptions).filter(([key]) => key.startsWith("nanji")).sort(([a], [b]) => a.localeCompare(b)),
  );
  useEffect(() => {
    if (chart.kind !== "nanji") return;
    setNanjiSettings(readNanjiSettings(sourceOptions, String(params.date || r.dateStr || ""), String(params.time || r.timeStr || "")));
    setNanjiError("");
  }, [chart.kind, nanjiSourceKey, params.date, params.time, r.dateStr, r.timeStr]);

  const sourceChunzi = asRecord(r.chunzi);
  const [chunziSettings, setChunziSettings] = useState(() => readChunziSettings(preferredOptions("chunzi"), sourceChunzi, dateStr));
  const [chunziError, setChunziError] = useState("");
  const chunziSourceKey = JSON.stringify(
    Object.entries(sourceOptions).filter(([key]) => key.startsWith("chunzi")).sort(([a], [b]) => a.localeCompare(b)),
  );
  useEffect(() => {
    if (chart.kind !== "chunzi") return;
    setChunziSettings(readChunziSettings(preferredOptions("chunzi"), sourceChunzi, String(params.date || r.dateStr || "")));
    setChunziError("");
  }, [chart.kind, chunziSourceKey, params.date, r.dateStr, sourceChunzi.autoKe, sourceChunzi.lunarMonth, sourceChunzi.lunarDay]);

  const [ke, setKe] = useState<string>(() => (chart.kind === "tieban" ? restoredTieban.ke : String(sourceOptions.ke ?? r.ke ?? "初刻")));
  const [useKey, setUseKey] = useState<boolean>(() => Boolean(sourceOptions.useKey ?? pagePreferences.useKey ?? r.useKey ?? true));
  const [pillarOverride, setPillarOverride] = useState<boolean>(() =>
    ["yearGz", "monthGz", "dayGz", "hourGz"].some((key) => Boolean(sourceOptions[key])),
  );
  const [overridePillars, setOverridePillars] = useState<ShuSuanFourPillars>({
    year: String(sourceOptions.yearGz || ""),
    month: String(sourceOptions.monthGz || ""),
    day: String(sourceOptions.dayGz || ""),
    hour: String(sourceOptions.hourGz || ""),
  });

  const [tiebanMethod, setTiebanMethod] = useState<string>(() =>
    preferredOptions("tieban").method === "suanpan" ? "算盘打数" : "扣入法",
  );
  const [tiebanMainSettings, setTiebanMainSettings] = useState(() => readTiebanMainSettings(preferredOptions("tieban")));
  const [tiebanError, setTiebanError] = useState("");
  const mainSourceKey = chart.kind === "tieban" && resultViewIdentity !== undefined
    ? resultViewIdentity
    : JSON.stringify([chart.id, chart.kind, chart.name, params.date, params.time, params.zone, params.gender, sourceOptions]);
  const [tiebanSchool, setTiebanSchool] = useState<string>(restoredTieban.school);
  const [tiebanKeSystem, setTiebanKeSystem] = useState<string>(restoredTieban.keSystem);
  const [tiebanTwinFen, setTiebanTwinFen] = useState<string>(restoredTieban.twinFen);
  const [tiebanGuofang, setTiebanGuofang] = useState<boolean>(restoredTieban.adopted);

  useEffect(() => {
    if (!["shaozi", "shusuan", "tieban"].includes(chart.kind)) return;
    setTiebanMainSettings(readTiebanMainSettings(preferredOptions("tieban")));
    if (chart.kind === "tieban") {
      setTiebanSchool(restoredTieban.school);
      setTiebanKeSystem(restoredTieban.keSystem);
      setTiebanTwinFen(restoredTieban.twinFen);
      setTiebanGuofang(restoredTieban.adopted);
      setKe(restoredTieban.ke);
    }
    setTiebanError("");
    setTiebanMethod(preferredOptions("tieban").method === "suanpan" ? "算盘打数" : "扣入法");
    setPillarOverride(["yearGz", "monthGz", "dayGz", "hourGz"].some((key) => Boolean(sourceOptions[key])));
    setOverridePillars({
      year: String(sourceOptions.yearGz || ""),
      month: String(sourceOptions.monthGz || ""),
      day: String(sourceOptions.dayGz || ""),
      hour: String(sourceOptions.hourGz || ""),
    });
  }, [mainSourceKey]);

  const [fendjingManual, setFendjingManual] = useState<boolean>(() => Boolean(sourceFendjing.stemOverride ?? sourceOptions.stemOverride ?? false));
  const [fendjingYearStem, setFendjingYearStem] = useState<string>(() => String(sourceOptions.yearStem ?? (sourceFendjing.stemOverride ? sourceFendjing.yearStem : "甲") ?? "甲"));
  const [fendjingHourStem, setFendjingHourStem] = useState<string>(() => String(sourceOptions.hourStem ?? (sourceFendjing.stemOverride ? sourceFendjing.hourStem : "甲") ?? "甲"));

  useEffect(() => {
    if (chart.kind === "shaozi") {
      setKe(String(sourceOptions.ke ?? r.ke ?? "初刻"));
      setUseKey(Boolean(r.useKey ?? sourceOptions.useKey ?? true));
    } else if (chart.kind === "fendjing") {
      setFendjingManual(Boolean(sourceFendjing.stemOverride ?? sourceOptions.stemOverride ?? false));
      setFendjingYearStem(String(sourceOptions.yearStem ?? (sourceFendjing.stemOverride ? sourceFendjing.yearStem : "甲") ?? "甲"));
      setFendjingHourStem(String(sourceOptions.hourStem ?? (sourceFendjing.stemOverride ? sourceFendjing.hourStem : "甲") ?? "甲"));
    }
  }, [
    chart.kind, r.ke, r.useKey, sourceOptions.ke, sourceOptions.useKey,
    sourceOptions.stemOverride, sourceOptions.yearStem, sourceOptions.hourStem,
    sourceFendjing.stemOverride, sourceFendjing.yearStem, sourceFendjing.hourStem,
  ]);

  const [canpingMethod, setCanpingMethod] = useState<string>(() => String(sourceOptions.canpingMethod ?? r.method ?? pagePreferences.canpingMethod ?? "ming"));
  const [canpingDayun, setCanpingDayun] = useState<string>(() => String(sourceOptions.dayunRule ?? r.dayunRule ?? pagePreferences.canpingDayun ?? "mingGongQiyun"));
  useEffect(() => {
    if (chart.kind === "canping" && r.method) setCanpingMethod(String(r.method));
    if (chart.kind === "canping" && r.dayunRule) setCanpingDayun(String(r.dayunRule));
  }, [chart.kind, r.method, r.dayunRule]);

  const initialHeluoOptions = { ...shusuanOptionDefaults("heluo", pagePreferences), ...sourceOptions, ...params };
  const [heluoZiShu, setHeluoZiShuState] = useState<string>(() => (initialHeluoOptions.ziShuMode === "single" ? "single" : "pair"));
  const [heluoSettings, setHeluoSettingsState] = useState<HeluoSettings>(() => readHeluoSettings(initialHeluoOptions));
  const [heluoAdvanced, setHeluoAdvanced] = useState<HeluoAdvancedOptions>(() => readHeluoAdvancedOptions(params));
  const heluoSourceKey = JSON.stringify([
    chart.kind, chart.id, chart.calculationId, params.date, params.time, params.zone, params.latitude, params.longitude,
    params.gender, Object.entries(initialHeluoOptions).filter(([key]) =>
      ["ziShuMode", "jiGongMode", "quHuaGong", "pureGanKunVariant", "liuNianStep2", "liunianStep2",
        "liuYueMode", "zhiZunEnabled", "showDays", "huangdiOffset"].includes(key) || key.startsWith("heluo"))
      .sort(([a], [b]) => a.localeCompare(b)),
  ]);
  useEffect(() => {
    if (chart.kind !== "heluo") return;
    setHeluoZiShuState(initialHeluoOptions.ziShuMode === "single" ? "single" : "pair");
    setHeluoSettingsState(readHeluoSettings(initialHeluoOptions));
    setHeluoAdvanced(readHeluoAdvancedOptions(params));
  }, [heluoSourceKey]);

  const publishHeluoOptions = (ziShuMode: string, settings: HeluoSettings, advanced = heluoAdvanced) => {
    const sourceDate = String(params.date || r.dateStr || "");
    const sourceTime = String(params.time || r.timeStr || "");
    const seconds = (value: string) => (/^\d{2}:\d{2}$/.test(value) ? `${value}:00` : value);
    if (chart.kind !== "heluo" || dateStr !== sourceDate || seconds(timeStr) !== seconds(sourceTime)
      || gender !== coerceShuSuanGender(params.gender ?? r.gender)) return;
    onWorkspaceOptionsChange?.({ ...settings, ziShuMode, ...heluoInputOptions(advanced) });
  };
  const setHeluoZiShu = (value: string) => {
    writeShuSuanPageSettings({ heluoZiShu: value });
    setHeluoZiShuState(value);
    publishHeluoOptions(value, heluoSettings);
  };
  const setHeluoSettings: React.Dispatch<React.SetStateAction<HeluoSettings>> = (action) => {
    const next = typeof action === "function" ? action(heluoSettings) : action;
    setHeluoSettingsState(next);
    writeShuSuanPageSettings({
      heluoQuHuaGong: next.quHuaGong, heluoJiGong: next.jiGongMode, heluoZhiZun: next.zhiZunEnabled,
      heluoPureGanKun: next.pureGanKunVariant, heluoLiunianStep2: next.liuNianStep2, heluoLiuYueMode: next.liuYueMode,
      heluoHuangdiOffset: next.huangdiOffset, heluoShowLiuRi: next.showDays,
    });
    publishHeluoOptions(heluoZiShu, next);
  };

  const requestedZhengchuanSchool = String(sourceOptions.zhengchuanSchool ?? pagePreferences.zhengchuanSchool ?? "tieban");
  const restoredZhengchuanSchool = ["tieban", "shaozi", "dading", "liuqin", "xinyi"].includes(requestedZhengchuanSchool) ? requestedZhengchuanSchool : "tieban";
  const [zhengchuanSchool, setZhengchuanSchool] = useState<string>(() => restoredZhengchuanSchool);
  const [zhengchuanAskGz, setZhengchuanAskGz] = useState(() => String(sourceOptions.zhengchuanAskGz || ""));
  const [zhengchuanFatherAge, setZhengchuanFatherAge] = useState(() => String(sourceOptions.zhengchuanFatherAge ?? "27"));
  const [zhengchuanMotherAge, setZhengchuanMotherAge] = useState(() => String(sourceOptions.zhengchuanMotherAge ?? "26"));
  const [zhengchuanYuan, setZhengchuanYuan] = useState(() => String(sourceOptions.zhengchuanYuan || "zhong"));
  const [liuqinHour, setLiuqinHour] = useState(() => String(sourceOptions.zhengchuanLiuqinHour || ""));
  const [liuqinEnv, setLiuqinEnv] = useState(() => String(sourceOptions.zhengchuanLiuqinEnv || ""));
  const [xinyiSettings, setXinyiSettings] = useState(() => readXinyiSettings(sourceOptions));
  const [dadingSettings, setDadingSettings] = useState(() => readDadingSettings(sourceOptions));
  const zhengchuanSourceKey = JSON.stringify([
    chart.id, chart.kind, params.date, params.time, params.gender,
    Object.entries(sourceOptions).filter(([key]) => key.startsWith("zhengchuan")).sort(([a], [b]) => a.localeCompare(b)),
  ]);
  useEffect(() => {
    if (chart.kind !== "zhengchuan") return;
    setZhengchuanSchool(restoredZhengchuanSchool);
    setZhengchuanAskGz(String(sourceOptions.zhengchuanAskGz || ""));
    setZhengchuanFatherAge(String(sourceOptions.zhengchuanFatherAge ?? "27"));
    setZhengchuanMotherAge(String(sourceOptions.zhengchuanMotherAge ?? "26"));
    setZhengchuanYuan(String(sourceOptions.zhengchuanYuan || "zhong"));
    setLiuqinHour(String(sourceOptions.zhengchuanLiuqinHour || ""));
    setLiuqinEnv(String(sourceOptions.zhengchuanLiuqinEnv || ""));
    setXinyiSettings(readXinyiSettings(sourceOptions));
    setDadingSettings(readDadingSettings(sourceOptions));
  }, [chart.kind, zhengchuanSourceKey]);

  return {
    beijiSettings, setBeijiSettings, nanjiSettings, setNanjiSettings, nanjiError, setNanjiError,
    chunziSettings, setChunziSettings, chunziError, setChunziError, ke, setKe, useKey, setUseKey,
    pillarOverride, setPillarOverride, overridePillars, setOverridePillars,
    tiebanMethod, setTiebanMethod, tiebanMainSettings, setTiebanMainSettings, tiebanError, setTiebanError,
    tiebanSchool, setTiebanSchool, tiebanKeSystem, setTiebanKeSystem, tiebanTwinFen, setTiebanTwinFen,
    tiebanGuofang, setTiebanGuofang,
    fendjingManual, setFendjingManual, fendjingYearStem, setFendjingYearStem, fendjingHourStem, setFendjingHourStem,
    canpingMethod, setCanpingMethod, canpingDayun, setCanpingDayun,
    heluoZiShu, setHeluoZiShu, heluoSettings, setHeluoSettings, heluoAdvanced, setHeluoAdvanced, publishHeluoOptions,
    zhengchuanSchool, setZhengchuanSchool, zhengchuanAskGz, setZhengchuanAskGz,
    zhengchuanFatherAge, setZhengchuanFatherAge, zhengchuanMotherAge, setZhengchuanMotherAge,
    zhengchuanYuan, setZhengchuanYuan, liuqinHour, setLiuqinHour, liuqinEnv, setLiuqinEnv,
    xinyiSettings, setXinyiSettings, dadingSettings, setDadingSettings,
  };
}

import { lazy, type ReactNode } from "react";
import type { SuZhanBirth, SuZhanChartOptions } from "../platform/suzhan/adapters";
import { SHUSUAN_KINDS } from "../renderers/shusuan/shusuanPageSettings";
import {
  cetianResultWorkspace,
  eastAsiaResultWorkspace,
  feiGongResultWorkspace,
  geoMancyResultWorkspace,
  guiceResultWorkspace,
  jinKouResultWorkspace,
  jingJueResultWorkspace,
  lingQiJingResultWorkspace,
  sanshiResultWorkspace,
  shenYiShuResultWorkspace,
  shuSuanResultWorkspace,
  suZhanResultWorkspace,
  taiXuanResultWorkspace,
  tongSheFaResultWorkspace,
  wangJiResultWorkspace,
  wuZhaoResultWorkspace,
  xianQinResultWorkspace,
  xiaoChengTuResultWorkspace,
  xiaoLiuRenResultWorkspace,
  yiZhangJingResultWorkspace,
  zeriResultWorkspace,
  zhufangResultWorkspace,
} from "../resultWorkspaceLoaders";
import { object, type RecordData } from "../utils/resultValue";
import { asArray, ResultBlockGrid, Sections } from "./GenericResultBlocks";
import type { ModuleResultsProps } from "./resultTypes";

const TaiYiNativeBoard = lazy(() =>
  import("../renderers/taiyi/TaiYiNativeBoard").then((m) => ({ default: m.TaiYiNativeBoard })),
);
const LiuRenStudio = lazy(() =>
  import("../renderers/liuren/LiuRenStudio").then((m) => ({ default: m.LiuRenStudio })),
);
const QiMenStudio = lazy(() =>
  import("../renderers/qimen/QiMenStudio").then((m) => ({ default: m.QiMenStudio })),
);
const LiuYaoNativeBoard = lazy(() =>
  import("../renderers/liuyao/LiuYaoNativeBoard").then((m) => ({ default: m.LiuYaoNativeBoard })),
);

const JinKouBoard = jinKouResultWorkspace.Component;
const TongSheFaPanel = tongSheFaResultWorkspace.Component;
const GuiceBoard = guiceResultWorkspace.Component;
const XiaoLiuRenBoard = xiaoLiuRenResultWorkspace.Component;
const FeiGongBoard = feiGongResultWorkspace.Component;
const XianQinWorkbench = xianQinResultWorkspace.Component;
const YiZhangJingPanel = yiZhangJingResultWorkspace.Component;
const CetianWorkbench = cetianResultWorkspace.Component;
const EastAsiaPanel = eastAsiaResultWorkspace.Component;
const ZhufangPanel = zhufangResultWorkspace.Component;
const SuZhanPanel = suZhanResultWorkspace.Component;
const SanShiUnitedPanel = sanshiResultWorkspace.Component;
const ZeriBoard = zeriResultWorkspace.Component;
const XiaoChengTuPanel = xiaoChengTuResultWorkspace.Component;
const ShuSuanBoard = shuSuanResultWorkspace.Component;
const LingQiJingBoard = lingQiJingResultWorkspace.Component;
const GeoMancyBoard = geoMancyResultWorkspace.Component;
const WangJiBoard = wangJiResultWorkspace.Component;
const WuZhaoBoard = wuZhaoResultWorkspace.Component;
const TaiXuanBoard = taiXuanResultWorkspace.Component;
const JingJueBoard = jingJueResultWorkspace.Component;
const ShenYiShuBoard = shenYiShuResultWorkspace.Component;

function asOptionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function asCoordinate(value: unknown): string | number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim().length > 0) return value;
  return undefined;
}

function asNumberOption(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function buildSuZhanInputProps(rawParams: unknown): {
  birth: SuZhanBirth | null;
  initialOptions: Partial<SuZhanChartOptions>;
  initialInfoTab?: string;
  initialStep?: string;
  rawOptions: RecordData;
} {
  const p = object(rawParams);
  const rawOptions = object(p.options);
  const lon = p.longitude ?? p.lon;
  const lat = p.latitude ?? p.lat;
  const rawGender = rawOptions.suzhanGender ?? p.gender;
  const gender: -1 | 0 | 1 =
    rawGender === 0 || rawGender === "0" || rawGender === "female" || rawGender === "女"
      ? 0
      : rawGender === 1 || rawGender === "1" || rawGender === "male" || rawGender === "男"
        ? 1
        : -1;
  const parsedLon = asCoordinate(lon);
  const parsedLat = asCoordinate(lat);
  const zone = typeof p.zone === "string" && p.zone.trim() ? p.zone : undefined;
  const place = p.cityName ?? p.place;

  // 保留原始方向坐标；时地不完整时不猜测时区或经纬度。
  const birth: SuZhanBirth | null =
    p.date && p.time && zone && parsedLon !== undefined && parsedLat !== undefined
      ? {
          date: String(p.date),
          time: String(p.time),
          zone,
          lon: parsedLon,
          lat: parsedLat,
          cityName: typeof place === "string" ? place : undefined,
          gender,
        }
      : null;

  const ayanNumber = (value: unknown): number =>
    typeof value === "number" || (typeof value === "string" && value.trim() !== "")
      ? Number(value)
      : Number.NaN;

  const initialOptions: Partial<SuZhanChartOptions> = {
    ...(asNumberOption(rawOptions.szchart) !== undefined ? { szchart: asNumberOption(rawOptions.szchart) } : {}),
    ...(asNumberOption(rawOptions.szshape) !== undefined ? { szshape: asNumberOption(rawOptions.szshape) } : {}),
    ...(asNumberOption(rawOptions.doubingSu28) !== undefined ? { doubingSu28: asNumberOption(rawOptions.doubingSu28) } : {}),
    ...(asNumberOption(rawOptions.houseStartMode) !== undefined ? { houseStartMode: asNumberOption(rawOptions.houseStartMode) } : {}),
    ...(rawOptions.ascRaMode === "improved" || rawOptions.ascRaMode === "classic"
      ? { ascRaMode: rawOptions.ascRaMode }
      : {}),
    ...((p.hsys ?? rawOptions.hsys) != null ? { hsys: Number(p.hsys ?? rawOptions.hsys) } : {}),
    ...((p.zodiacal ?? rawOptions.zodiacal) != null ? { zodiacal: Number(p.zodiacal ?? rawOptions.zodiacal) } : {}),
    ...((p.siderealAyanamsa ?? rawOptions.siderealAyanamsa) != null
      ? { siderealAyanamsa: String(p.siderealAyanamsa ?? rawOptions.siderealAyanamsa) }
      : {}),
    ...((p.userAyanT0 ?? rawOptions.userAyanT0) != null
      ? { userAyanT0: ayanNumber(p.userAyanT0 ?? rawOptions.userAyanT0) }
      : {}),
    ...((p.userAyanDeg ?? rawOptions.userAyanDeg) != null
      ? { userAyanDeg: ayanNumber(p.userAyanDeg ?? rawOptions.userAyanDeg) }
      : {}),
  };

  return {
    birth,
    initialOptions,
    initialInfoTab: asOptionalString(rawOptions.suzhanInfoTab),
    initialStep: asOptionalString(rawOptions.suzhanStep),
    rawOptions,
  };
}

export function renderEasternModuleResult(
  props: ModuleResultsProps,
  r: RecordData,
): ReactNode | null {
  const {
    chart,
    resultViewIdentity,
    onRecalculate,
    calculating,
    onSave,
    onSanshiOptionsChange,
    onSanshiWorkspaceChange,
    onSanshiSnapshotChange,
    onTaiyiWorkspaceChange,
    onLiuyaoWorkspaceChange,
    onLiuyaoSaveParams,
    onLingqiWorkspaceChange,
    showMobileDrawer,
    setShowMobileDrawer,
    variant,
    referenceDate,
  } = props;

  if (chart.kind === "cetian-yiyu") {
    return (
      <CetianWorkbench
        chart={chart}
        onRecalculate={onRecalculate}
        calculating={calculating}
        onWorkspaceOptionsChange={(options) => onSanshiOptionsChange?.(chart, options)}
      />
    );
  }
  if (chart.kind === "dongya") return <EastAsiaPanel chart={chart} onRecalculate={onRecalculate} />;
  if (chart.kind === "zhufang") return <ZhufangPanel chart={chart} onRecalculate={onRecalculate} />;
  if (chart.kind === "qimen") {
    return (
      <QiMenStudio
        chart={chart}
        onRecalculate={onRecalculate}
        onSave={onSave}
        calculating={calculating}
        showMobileDrawer={showMobileDrawer}
        setShowMobileDrawer={setShowMobileDrawer}
      />
    );
  }
  if (chart.kind === "taiyi") {
    return (
      <TaiYiNativeBoard
        chart={chart}
        onWorkspaceChange={
          onTaiyiWorkspaceChange ? (current) => onTaiyiWorkspaceChange(chart, current) : undefined
        }
      />
    );
  }
  if (chart.kind === "jinkou") {
    const rows = asArray(r.rows);
    return (
      <>
        {rows.length > 0 && typeof object(rows[0]).ganZhi === "string" ? (
          <JinKouBoard
            chartParams={chart.params}
            result={r}
            sourceChart={chart}
            onRecalculate={onRecalculate}
            onSave={onSave}
            calculating={calculating}
            onWorkspaceOptionsChange={(options) => onSanshiOptionsChange?.(chart, options)}
          />
        ) : (
          <>
            <ResultBlockGrid
              blocks={[
                { title: "四位", value: r.rows },
                { title: "天地神将盘", value: r.plates },
              ]}
            />
            <Sections value={r.sections} />
          </>
        )}
      </>
    );
  }
  if (chart.kind === "geomancy") {
    return (
      <GeoMancyBoard
        chart={chart}
        result={r}
        onRecalculate={onRecalculate}
        calculating={calculating}
      />
    );
  }
  if (chart.kind === "guazhan") {
    return (
      <LiuYaoNativeBoard
        chart={chart}
        onWorkspaceChange={
          onLiuyaoWorkspaceChange ? (params) => onLiuyaoWorkspaceChange(chart, params) : undefined
        }
        onSaveParams={
          onLiuyaoSaveParams ? (params) => onLiuyaoSaveParams(chart, params) : undefined
        }
      />
    );
  }
  if (chart.kind === "tongshefa") return <TongSheFaPanel chart={chart} />;
  if (chart.kind === "guice") return <GuiceBoard chart={chart} />;
  if (chart.kind === "xiaoliuren") return <XiaoLiuRenBoard chart={chart} />;
  if (chart.kind === "feigong") return <FeiGongBoard chart={chart} />;
  if (chart.kind === "sanshi") {
    const p = object(chart.params);
    return (
      <SanShiUnitedPanel
        chart={chart}
        onOptionsChange={onSanshiOptionsChange}
        onWorkspaceChange={onSanshiWorkspaceChange}
        onSnapshotChange={onSanshiSnapshotChange}
        onRecalculate={onRecalculate}
        calculating={calculating}
        dateStr={asOptionalString(p.date)}
        timeStr={asOptionalString(p.time)}
        zone={asOptionalString(p.zone)}
        lon={asCoordinate(p.longitude ?? p.lon)}
        lat={asCoordinate(p.latitude ?? p.lat)}
        question={asOptionalString(p.question)}
      />
    );
  }
  if (chart.kind === "zeri") {
    const p = object(chart.params);
    // 工作台二级页签（tianxing/qimen/…/indiazeri）必须落到对应分册；
    // 缺省才回天星。否则从「印度/紫微/六壬…」进入时仍会显示天星分册。
    return (
      <ZeriBoard
        chart={chart}
        dateStr={asOptionalString(p.date)}
        timeStr={asOptionalString(p.time)}
        zone={asOptionalString(p.zone)}
        referenceDate={referenceDate}
        initialTab={variant}
        externalTabs
        onRecalculate={onRecalculate}
      />
    );
  }
  if (chart.kind === "suzhan") {
    const suzhan = buildSuZhanInputProps(chart.params);
    return (
      <SuZhanPanel
        birth={suzhan.birth}
        standalone
        initialOptions={suzhan.initialOptions}
        initialInfoTab={suzhan.initialInfoTab}
        initialStep={suzhan.initialStep}
        onWorkspaceOptionsChange={(options) => onSanshiOptionsChange?.(chart, options)}
        onRecalculate={
          onRecalculate
            ? (updated) =>
                onRecalculate({
                  ...updated,
                  options: { ...suzhan.rawOptions, ...object(updated.options) },
                })
            : undefined
        }
      />
    );
  }
  if (chart.kind === "xianqin") {
    return (
      <XianQinWorkbench
        chart={chart}
        onRecalculate={onRecalculate}
        calculating={calculating}
        onWorkspaceOptionsChange={(options) => onSanshiOptionsChange?.(chart, options)}
      />
    );
  }
  if (chart.kind === "yizhangjing") {
    return (
      <YiZhangJingPanel
        chart={chart}
        onRecalculate={onRecalculate}
        calculating={calculating}
        referenceDate={referenceDate}
        onWorkspaceOptionsChange={(options) => onSanshiOptionsChange?.(chart, options)}
      />
    );
  }
  if (chart.kind === "xiaochengtu") return <XiaoChengTuPanel chart={chart} />;
  if (SHUSUAN_KINDS.has(chart.kind) || chart.kind === "zhengguan") {
    return (
      <ShuSuanBoard
        chart={chart}
        variant={variant}
        hideMobileSchoolBar
        resultViewIdentity={resultViewIdentity}
        onRecalculate={onRecalculate}
        calculating={calculating}
        onWorkspaceOptionsChange={(options) => onSanshiOptionsChange?.(chart, options)}
        onSelectSchool={(school) => {
          if (onRecalculate) onRecalculate({ technique: school }, undefined, { allowCache: true });
        }}
      />
    );
  }
  if (chart.kind === "lingqijing") {
    return (
      <LingQiJingBoard
        chart={chart}
        result={r}
        onSave={onSave}
        onWorkspaceChange={
          onLingqiWorkspaceChange ? (workspace) => onLingqiWorkspaceChange(chart, workspace) : undefined
        }
      />
    );
  }
  if (chart.kind === "taixuan") {
    return (
      <TaiXuanBoard
        chart={chart}
        result={r}
        onRecalculate={onRecalculate}
        calculating={calculating}
        onWorkspaceOptionsChange={(options) => onSanshiOptionsChange?.(chart, options)}
      />
    );
  }
  if (chart.kind === "jingjue") {
    return (
      <JingJueBoard
        chart={chart}
        result={r}
        onRecalculate={onRecalculate}
        calculating={calculating}
        onWorkspaceOptionsChange={(options) => onSanshiOptionsChange?.(chart, options)}
      />
    );
  }
  if (chart.kind === "shenyishu") {
    return (
      <ShenYiShuBoard
        chart={chart}
        result={r}
        onRecalculate={onRecalculate}
        calculating={calculating}
        onWorkspaceOptionsChange={(options) => onSanshiOptionsChange?.(chart, options)}
      />
    );
  }
  if (chart.kind === "wangji") {
    return (
      <WangJiBoard
        chart={chart}
        result={r}
        onRecalculate={onRecalculate}
        calculating={calculating}
      />
    );
  }
  if (["liureng-gods", "liureng", "liuren"].includes(chart.kind)) {
    return (
      <LiuRenStudio
        chart={chart}
        onRecalculate={onRecalculate}
        onSave={onSave}
        calculating={calculating}
        onWorkspaceOptionsChange={(options) => onSanshiOptionsChange?.(chart, options)}
      />
    );
  }
  if (chart.kind === "wuzhao") {
    return (
      <WuZhaoBoard
        chart={chart}
        result={r}
        onRecalculate={onRecalculate}
        calculating={calculating}
        onWorkspaceOptionsChange={(options) => onSanshiOptionsChange?.(chart, options)}
      />
    );
  }
  return null;
}

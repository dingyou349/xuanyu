import React from "react";
import { elapsedDaysForArc, formatElapsedHM } from "./astroPrimaryTrueMotion";
import type { OriginalPrimaryViewMode, PrimaryCircleType } from "./astroPrimarySphereGeometry";

export interface PrimarySphereDiagnosticsProps {
  sourcePointsCount: number;
  showHouses: boolean;
  pdFrame: string;
  originalHouses: { cusps: Array<number | null>; full: boolean };
  obliquity: number;
  pointEps: number;
  viewMode: OriginalPrimaryViewMode;
  showTrueMotion: boolean;
  arc: number;
  motionDrifts: Array<{ id: string; dLon: number; speedSource: string }>;
  animationEndpoint: { ra: number; decl: number } | null;
  encounterGap: number | null;
  encounter: { method: string; declError: number } | null;
  kind: PrimaryCircleType | null;
  natalRamc: number;
  latitude: number;
  category: string;
  sampledSignificatorLatitudeMode?: string;
  sampled?: Array<Array<{ ra: number; decl: number }>>;
}

export function PrimarySphereDiagnostics({
  sourcePointsCount,
  showHouses,
  pdFrame,
  originalHouses,
  obliquity,
  pointEps,
  viewMode,
  showTrueMotion,
  arc,
  motionDrifts,
  animationEndpoint,
  encounterGap,
  encounter,
  kind,
  natalRamc,
  latitude,
  category,
  sampledSignificatorLatitudeMode,
  sampled,
}: PrimarySphereDiagnosticsProps) {
  return (
    <details className="primary-sky-diagnostics">
      <summary>天球几何与运动说明</summary>
      <p aria-label="主限三维点位来源说明">
        {sourcePointsCount > 0
          ? `已解析 ${sourcePointsCount} 个天球点位；`
          : "当前未加载完整古典星点集，仅显示出生盘基础星体及所选事件；"}
        虚点显示仅依据星历点位计算，不按屏幕坐标合成应期。
      </p>
      {showHouses && (
        <p role="status" aria-label="主限三维本命宫制与宫首完整性">
          定局宫制 {pdFrame} · 本命固定宫首{" "}
          {originalHouses.cusps.filter((n) => n !== null && Number.isFinite(n)).length} 个
          {!originalHouses.full &&
            (originalHouses.cusps.filter((n) => n !== null).length === 0
              ? " · 缺少有效 RAMC／纬度／黄赤交角，暂未生成宫首"
              : " · 极圈内该分宫法无稳定中间宫头，只列四轴；未补造中间宫头")}
        </p>
      )}
      <p aria-label="主限三维双黄赤交角">
        黄道框架真黄赤交角 {obliquity.toFixed(9)}° · 事件点／位置圈平均黄赤交角 {pointEps.toFixed(9)}°
      </p>
      <p aria-label="主限三维视角说明">
        视角：
        {viewMode === "globe"
          ? "天球仪外视"
          : viewMode === "observer"
            ? "观测者面南（天顶向上）"
            : "球心环视（拖拽改变方向、滚轮缩放视场40–100°）"}
        。 背景星空仅作装饰。
      </p>
      {showTrueMotion && (
        <p aria-label="主限星体自行历时与漂移">
          主限弧等效物理历时 {formatElapsedHM(elapsedDaysForArc(arc))}；
          真位层是出生时刻黄经日行速度的一阶可视化估算，并非重新计算的 Swiss 事件星历。
          {motionDrifts.length > 0
            ? " 漂移：" +
              motionDrifts
                .map(
                  (d) =>
                    `${d.id} ${d.dLon >= 0 ? "+" : ""}${d.dLon.toFixed(6)}°(${d.speedSource === "instant" ? "本命瞬时速" : "平均速近似"})`,
                )
                .join("；")
            : " 当前无超过0.005°的可显示自行。"}
        </p>
      )}
      {animationEndpoint && (
        <p aria-label="主限三维动画终点及相遇圈残差">
          迫星动画终点：RA {animationEndpoint.ra.toFixed(6)}°， Dec {animationEndpoint.decl.toFixed(6)}°。
          {encounterGap !== null && Number.isFinite(encounterGap)
            ? `位置圈命中点与动画终点球面角距 ${encounterGap.toFixed(6)}° · ${
                encounter?.method === "sample-nearest" ? "Swiss 采样最近赤纬点，非精确相交" : "解析位置圈交点"
              }`
            : " 当前位置圈未找到有效交点，不绘制虚假相遇标记。"}
          {encounter?.method === "sample-nearest"
            ? ` · 采样赤纬残差 ${encounter.declError.toFixed(6)}°`
            : ""}
          {encounterGap !== null && encounterGap > 0.1
            ? " 注意：命中圈交点不等于旋转动画终点，画面不宣称完全重合。"
            : ""}
        </p>
      )}
      {kind && (
        <p aria-label="主限位置圈类型">
          应星位置圈：{kind} · 本命 RAMC {natalRamc.toFixed(4)}° · 地理纬度 {latitude.toFixed(4)}° ·
          真实主限弧 {arc.toFixed(4)}°
          {kind === "sampled"
            ? sampledSignificatorLatitudeMode === "source-sky-latitude"
              ? " · 位置圈采用古典星点集黄纬"
              : category === "M"
                ? " · 世俗 M 类采用应星真实黄纬"
                : " · 黄道 Z 类采用应星零黄纬"
            : null}
          {kind === "sampled" && sampled?.length
            ? ` · Swiss ${sampled.reduce((n, part) => n + part.length, 0)} 个实测采样点`
            : ""}
        </p>
      )}
      <p aria-label="主限相遇点几何验收" role="status">
        {encounter
          ? encounter.method === "analytic"
            ? "大圆与迫星等赤纬圈解析交点（精确球面几何）"
            : "Swiss 采样位置圈最近点（近似，赤纬偏差 " + encounter.declError.toFixed(6) + "°）"
          : "当前应星位置圈与迫星等赤纬圈无可用几何交点；未绘制虚拟相遇连线。"}
        {category === "M" ? " 世俗相位只标记相遇环，不绘制定角连线。" : ""}
      </p>
    </details>
  );
}

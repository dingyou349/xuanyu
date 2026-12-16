import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AstroOriginalPrimaryEvent3DSphere } from "../src/direction/AstroOriginalPrimaryEvent3DSphere";
import { AstroPrimaryEventTimeline } from "../src/direction/AstroPrimaryEventTimeline";
import { TL_YEAR_OPTIONS, originalPrimaryAxisYears, readOriginalPrimaryAxisOverride } from "../src/direction/astroPrimaryTimelineLayout";
import { ORIGINAL_PD_FRAME_DEFAULTS, originalPrimaryGroupVisibility } from "../src/direction/astroPrimaryLayerVisibilityOriginal";
import { originalPrimaryFocusStyle, originalPrimaryPickRow, originalPrimaryPickScreen, originalPrimarySourceIdOfBody } from "../src/direction/astroPrimaryOriginalPicking";
import {
  ORIGINAL_PULSE_MS, ORIGINAL_SCRUB_MS, dot, eastOf, northOf,
  originalAutoResetSpin, originalDeclCircleGreatIntersect, originalDeclCirclePolylineHit,
  originalEaseInOutCubic, originalPlayDuration, originalPrimaryArcPath, originalPrimaryCircleBasis,
  originalPrimaryDrawRange, originalPrimaryEncounter, originalPrimaryFrameAnnotations,
  originalPrimaryPulseEmissive, originalPrimaryPulseEnvelope, originalPrimaryPulseLineMix,
  originalPrimaryScrubFraction, originalPromissorEq, originalPromissorSpin, rotateByArc, spherical, zenithOf,
  type OriginalGreatBasis,
} from "../src/direction/astroPrimarySphereGeometry";
import {
  MEAN_DAILY_MOTION, SIDEREAL_ROTATION_DEG_PER_DAY, appendOriginalTrail, bodySpeedMapOf,
  eclToEqTrue, elapsedDaysForArc, formatElapsedHM, originalTrailFade, originalTrailGradient,
  properSpeedOfPoint, sourceTrueMotionEntries, trueMotionDeltaLon, trueMotionPoint,
} from "../src/direction/astroPrimaryTrueMotion";
import type { PdQueryParams } from "../src/direction/primaryDirectionEngine";
import { chooseOpenValue, chooseSelectElementValue, chooseSelectValue, openSelect } from "./helpers/select";

const close10 = (a: number, b: number) => expect(a).toBeCloseTo(b, 10);
const close9 = (a: number, b: number) => expect(a).toBeCloseTo(b, 9);
const STAR_ALDEBARAN = {
  id: "FS_Aldebaran_0", role: "promittor" as const, kind: "star",
  natal: { lon: 69.01, lat: 0.34, ra: 70.12, decl: 21.5, raZ: 69.6, declZ: 21.4 },
  directed: { lon: 80.5, lat: 0.34, ra: 82.62, decl: 21.5, raZ: 82.1, declZ: 21.4, lonZ: 80.5 },
};
const renderSphere = (props: Partial<React.ComponentProps<typeof AstroOriginalPrimaryEvent3DSphere>>) =>
  render(<AstroOriginalPrimaryEvent3DSphere ramc={112.5} natalRamc={100} latitude={31.2} obliquity={23.44} arc={12.5} projection="ptolemy" category="Z" significatorId="N_Moon_0" objects={[]} markers={[]} {...props} />);

describe("direction-primary-e1-axis-event-autoplay-original", () => {
  const params: PdQueryParams = { date: "2024/04/05", time: "05:06:00", zone: "-08:00", lat: "57S52", lon: "124W46", pdYears: 100 };

  it("直接运行WindowsgetAxisYears的10种独立golden及8档上限", () => {
    expect([[null, 100], [null, 120.7], [null, 0], [50, 100], [80, 100], [100, 150], [120, 50], [200, 100], [300, 50], [360, 80]]
      .map(([override, base]) => originalPrimaryAxisYears(override as number | null, base as number)))
      .toEqual([100, 121, 100, 50, 80, 100, 120, 200, 300, 360]);
    expect([...TL_YEAR_OPTIONS]).toEqual([50, 80, 100, 120, 150, 200, 300, 360]);
  });

  it("构造器对存储年限按20至360钳制，坏值不抢pdYears默认值", () => {
    expect(readOriginalPrimaryAxisOverride()).toBeNull();
    for (const [text, want] of [["10", 20], ["20", 20], ["50", 50], ["360", 360], ["400", 360]] as const) {
      localStorage.setItem("horosa.pdsphere.axisYears", text); expect(readOriginalPrimaryAxisOverride()).toBe(want);
    }
    for (const text of ["", "bad", "0", "-1"]) { localStorage.setItem("horosa.pdsphere.axisYears", text); expect(readOriginalPrimaryAxisOverride()).toBeNull(); }
  });

  it("年龄轴选项只要求上层重算，不扩轴伪造未来应期", () => {
    const change = vi.fn();
    const { rerender } = render(<AstroPrimaryEventTimeline rows={[]} params={params} baseYears={100} axisYears={100} onSelect={vi.fn()} onAxisYearsChange={change} />);
    expect(screen.getByRole("combobox", { name: "主限年龄轴真实计算上限" })).toHaveAttribute("data-slot", "select-trigger");
    chooseSelectValue("主限年龄轴真实计算上限", "150"); expect(change).toHaveBeenCalledWith(150);
    rerender(<AstroPrimaryEventTimeline rows={[]} params={params} baseYears={100} axisYears={150} axisYearsOverride={150} onSelect={vi.fn()} onAxisYearsChange={change} />);
    chooseSelectValue("主限年龄轴真实计算上限", "follow"); expect(change).toHaveBeenLastCalledWith(null);
    expect(screen.getByText(/更改年限重新运行主限原生计算/)).toBeTruthy();
  });
});

describe("direction-primary-original-frame-hot-visibility", () => {
  afterEach(() => { for (const k of ["horosa.pdsphere.frameLayers", "horosa.pdsphere.starfield", "horosa.pdsphere.showHouses"]) localStorage.removeItem(k); });

  it("七层默认开启且所有分组键完整（禁用不销毁几何）", () => {
    expect(originalPrimaryGroupVisibility(ORIGINAL_PD_FRAME_DEFAULTS, false, true, true)).toEqual({
      ecliptic: true, eclipticLabels: true, grid: true, equator: true, equatorLabels: true,
      horizon: true, horizonLabels: true, meridian: true, meridianLabels: true,
      primeVertical: true, primeVerticalLabels: true, houses: false, houseLabels: false, starfield: true, position: true,
    });
  });

  it("标注受对应的圈和总标注开关共同控制", () => {
    expect(originalPrimaryGroupVisibility({ ...ORIGINAL_PD_FRAME_DEFAULTS, labels: false }, true, true, true)).toMatchObject({
      ecliptic: true, eclipticLabels: false, equator: true, equatorLabels: false, horizon: true, horizonLabels: false,
      meridian: true, meridianLabels: false, primeVertical: true, primeVerticalLabels: false, houses: true, houseLabels: true, starfield: true, position: true,
    });
    expect(originalPrimaryGroupVisibility({ ...ORIGINAL_PD_FRAME_DEFAULTS, ecliptic: false }, true, false, false)).toMatchObject({
      ecliptic: false, eclipticLabels: false, houses: true, houseLabels: true, starfield: false, position: false,
    });
  });

  it("四圈名称、方位和升落浮标处于参考天球的对应位置", () => {
    const ramc = 100, phi = 32, labels = originalPrimaryFrameAnnotations(ramc, phi), byName = (t: string) => labels.find(a => a.text === t)!;
    expect(labels.map(a => a.text)).toEqual(["天赤道", "天顶", "东点", "北点", "地平圈", "子午圈", "卯酉圈", "东 · 升 ↑", "↓ 西 · 落"]);
    const zen = zenithOf(ramc, phi), east = eastOf(ramc), north = northOf(ramc, phi)!;
    close10(dot(byName("天顶").point, zen), 1); close10(dot(byName("东点").point, east), 1); close10(dot(byName("北点").point, north), 1);
    close10(dot(byName("地平圈").point, zen), 0); close10(dot(byName("子午圈").point, east), 0); close10(dot(byName("卯酉圈").point, north), 0);
    expect(byName("天顶")).toMatchObject({ layer: "meridian", mark: true });
    expect(byName("东点")).toMatchObject({ layer: "primeVertical", mark: true });
    expect(byName("北点")).toMatchObject({ layer: "horizon", mark: true });
    expect(byName("东 · 升 ↑")).toMatchObject({ layer: "horizon", beacon: true });
    close10(dot(byName("↓ 西 · 落").point, east), -1);
  });

  it("四圈+网格显隐各自独立，不互相干扰", () => {
    for (const k of ["grid", "equator", "horizon", "meridian", "primeVertical"] as const) {
      const visible = originalPrimaryGroupVisibility({ ...ORIGINAL_PD_FRAME_DEFAULTS, [k]: false }, false, true, false);
      expect(visible[k], k).toBe(false);
      if (k !== "grid") expect(visible[`${k}Labels`]).toBe(false);
      for (const other of ["grid", "equator", "horizon", "meridian", "primeVertical"] as const) if (other !== k) expect(visible[other], other).toBe(true);
    }
  });

  it("真实页面所有框架开关保存与重挂载恢复，不依赖WebGL设备", () => {
    localStorage.setItem("horosa.pdsphere.frameLayers", JSON.stringify(ORIGINAL_PD_FRAME_DEFAULTS));
    const props = { ramc: 100, natalRamc: 90, latitude: 31, arc: 8 };
    const view = renderSphere(props);
    for (const name of ["主限三维显示赤道网格", "主限三维显示子午圈", "主限三维显示星座及宫位标签"]) {
      const toggle = screen.getByRole("checkbox", { name });
      expect(toggle).toBeChecked(); fireEvent.click(toggle); expect(toggle).not.toBeChecked();
    }
    expect(JSON.parse(localStorage.getItem("horosa.pdsphere.frameLayers")!)).toMatchObject({ grid: false, meridian: false, labels: false });
    fireEvent.click(screen.getByRole("checkbox", { name: "主限三维程序化星空" })); expect(localStorage.getItem("horosa.pdsphere.starfield")).toBe("off");
    fireEvent.click(screen.getByRole("checkbox", { name: "主限三维显示本命定局宫首" })); expect(localStorage.getItem("horosa.pdsphere.showHouses")).toBe("1");
    view.unmount(); renderSphere(props);
    expect(screen.getByRole("checkbox", { name: "主限三维显示子午圈" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "主限三维显示本命定局宫首" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "主限三维程序化星空" })).not.toBeChecked();
  });
});

describe("direction-primary-original-pick-roster", () => {
  afterEach(() => { for (const key of ["horosa.pdsphere.focusMode", "horosa.pdsphere.virtualToggles", "horosa.pdsphere.showHouses"]) localStorage.removeItem(key); });

  it("只能在实际计算的原版事件表中选与点编号相同且距离当前年龄最近的行", () => {
    const row = (id: string, ageNum: number, degree: number, date: string) => ({ promittorId: id, significatorId: "N_MC_0", ageNum, degree, date });
    const rows = [row("N_Moon_0", 1, 1, "2000-01-01"), row("N_Moon_0", 30, 30, "2030-01-01"), row("N_Sun_0", 31, 31, "2031-01-01"), row("N_Moon_0", 55, 55, "2055-01-01")];
    expect(originalPrimaryPickRow(rows, "N_Moon_0", 29)?.ageNum).toBe(30);
    expect(originalPrimaryPickRow(rows, "N_Moon_0", 54)?.ageNum).toBe(55);
    expect(originalPrimaryPickRow(rows, "N_Moon_0")?.ageNum).toBe(1);
    expect(originalPrimaryPickRow(rows, "N_Sun_0", 29)?.date).toBe("2031-01-01");
    expect(originalPrimaryPickRow(rows, "N_Venus_0", 30)).toBeNull();
    expect(originalPrimarySourceIdOfBody("Moon")).toBe("N_Moon_0");
    expect(originalPrimarySourceIdOfBody("FS_Aldebaran_0")).toBe("FS_Aldebaran_0");
    expect(originalPrimarySourceIdOfBody("")).toBe("");
  });

  it("原版14px最近屏幕距离，虚点及球背拒拾，球心档允许从内部拾取", () => {
    const front = { x: 0, y: 0, z: 1 }, back = { x: 0, y: 0, z: -1 };
    const points = [{ id: "N_Back_0", position: back }, { id: "N_Front_0", position: front }, { id: "D_Virtual_60", position: front, isVirtual: true }, { id: "N_Hidden_0", position: front, visible: false }];
    const camera = { x: 0, y: 0, z: 4 }, project = () => ({ x: 0, y: 0, z: 0 });
    expect(originalPrimaryPickScreen(points, camera, project, 50, 50, 100, 100)).toBe("N_Front_0");
    expect(originalPrimaryPickScreen(points, camera, project, 64, 50, 100, 100)).toBeNull();
    expect(originalPrimaryPickScreen([points[0]], camera, project, 50, 50, 100, 100)).toBeNull();
    expect(originalPrimaryPickScreen([points[0]], { x: 0, y: 0, z: 0.02 }, project, 50, 50, 100, 100, true)).toBe("N_Back_0");
    expect(originalPrimaryPickScreen([points[2]], camera, project, 50, 50, 100, 100)).toBeNull();
  });

  it("选中迫星隐藏，应星高亮1.45；聚焦隐藏其余，全显淡到0.55", () => {
    expect(originalPrimaryFocusStyle("promissor", false)).toEqual({ visible: false, opacity: 0, scale: 1 });
    expect(originalPrimaryFocusStyle("significator", true)).toEqual({ visible: true, opacity: 1, scale: 1.45 });
    expect(originalPrimaryFocusStyle("ambient", true).visible).toBe(false);
    expect(originalPrimaryFocusStyle("ambient", false)).toEqual({ visible: true, opacity: 0.55, scale: 1 });
  });

  it("三维原版真实点池开关保存、原生编号选择与无后端时拒绝假应期", () => {
    const onPickSource = vi.fn((id: string) => id === "N_Moon_0");
    renderSphere({
      latitude: 32, projection: "campanus", onPickSource,
      sourcePoints: [{ id: "N_Sun_0", kind: "planet", ra: 12, decl: 8 }, { id: "N_Moon_0", kind: "planet", ra: 34, decl: 2 }, { id: "D_Sun_60", kind: "aspect", ra: 62, decl: 11 }],
    });
    const focus = screen.getByRole("checkbox", { name: "主限三维聚焦模式" });
    expect(focus).toBeChecked(); fireEvent.click(focus); expect(localStorage.getItem("horosa.pdsphere.focusMode")).toBe("all");
    const aspect = screen.getByRole("checkbox", { name: "主限三维相位点显隐" });
    expect(aspect).toBeChecked(); fireEvent.click(aspect); expect(JSON.parse(localStorage.getItem("horosa.pdsphere.virtualToggles")!).aspect).toBe(false);
    const select = screen.getByLabelText("主限三维从真实星点选应期");
    expect(screen.getByLabelText("主限三维点位来源说明").textContent).toContain("3 个天球点位");
    expect(select).toHaveAttribute("data-slot", "select-trigger");
    openSelect("主限三维从真实星点选应期");
    expect(screen.getAllByRole("option").map(option => option.textContent)).toContain("N_Moon_0");
    expect(screen.getAllByRole("option").map(option => option.textContent)).not.toContain("D_Sun_60");
    chooseOpenValue("N_Moon_0"); expect(onPickSource).toHaveBeenCalledWith("N_Moon_0");
    expect(screen.getByText(/已选择真实主限事件/).closest(".xy-toast-stack")).not.toBeNull();
    expect(screen.queryByLabelText("主限三维原生星点拾取结果")).toBeNull();
    chooseSelectElementValue(screen.getByLabelText("主限三维从真实星点选应期"), "N_Sun_0");
    expect(screen.getByText(/不生成预测/).closest(".xy-toast-stack")).not.toBeNull();
  });
});

describe("direction-primary-sphere-encounter-original-golden", () => {
  const base: OriginalGreatBasis = { u: { x: 1, y: 0, z: 0 }, w: { x: 0, y: 1, z: 0 }, n: { x: 0, y: 0, z: 1 } };
  const segs = [[{ ra: 10, decl: -30 }, { ra: 15, decl: -20 }], [{ ra: 220, decl: 34 }, { ra: 225, decl: 40 }]];
  const mk = [STAR_ALDEBARAN, {
    id: "N_Moon_0", role: "significator" as const, kind: "body",
    natal: { lon: 95, lat: 2.4, ra: 100, decl: 15, raZ: 98, declZ: 14 },
    directed: { lon: 108, lat: 2.4, ra: 112.5, decl: 15, raZ: 110.5, declZ: 14, lonZ: 105 },
  }];

  it("原版源函数赤纬30度与负22.5度解析大圆两交点逐数字", () => {
    const a = originalDeclCircleGreatIntersect(30, base)!; expect(a).toHaveLength(2);
    close10(a[0].x, -0.8660254037844387); close10(a[0].y, 0.49999999999999994); close10(a[1].x, 0.8660254037844387); close10(a[1].y, 0.49999999999999983);
    const b = originalDeclCircleGreatIntersect(-22.5, base)!;
    close10(b[0].x, -0.9238795325112868); close10(b[0].y, -0.38268343236508967); close10(b[1].x, 0.9238795325112867); close10(b[1].y, -0.3826834323650898);
  });

  it("原版切线、赤道整圈重合、赤纬不可解边界原样处理", () => {
    const tangent = originalDeclCircleGreatIntersect(90, base)!; expect(tangent).toHaveLength(2); close10(tangent[0].y, 1); close10(tangent[1].y, 1);
    expect(originalDeclCircleGreatIntersect(0, { ...base, w: { x: 0, y: 0, z: 1 } })).toBeNull();
    expect(originalDeclCircleGreatIntersect(60, { u: { x: Math.sqrt(0.96), y: 0.2, z: 0 }, w: { x: 0, y: 0, z: 1 }, n: { x: 0, y: 0, z: 0 } })).toBeNull();
    const atEquator = originalDeclCircleGreatIntersect(0, base)!; close10(atEquator[0].x, -1); close10(atEquator[1].x, 1);
  });

  it("原版采样折线按全线段最小赤纬偏差选点，不假装精确插值", () => {
    expect(originalDeclCirclePolylineHit(35, segs)).toEqual({ ra: 220, decl: 34 });
    expect(originalDeclCirclePolylineHit(-22, segs)).toEqual({ ra: 15, decl: -20 });
    expect(originalDeclCirclePolylineHit(22, [])).toBeNull();
  });

  it("时圈以应星真赤经求解析相交，且从双解中选距实际落点近的那一个", () => {
    const encounter = originalPrimaryEncounter("hour-circle", 100, 31.2, 23.44, { ra: 100, decl: 15 }, { ra: 50, decl: 30 }, 50, "N_Moon_0", "Z")!;
    expect(encounter.method).toBe("analytic"); close10(encounter.declError, 0);
    const target = spherical(100, 30); close10(encounter.point.x, target.x); close10(encounter.point.y, target.y); close10(encounter.point.z, target.z);
    close10(dot(encounter.point, originalPrimaryCircleBasis("hour-circle", 100, 31.2, 23.44, { ra: 100, decl: 15 })!.n), 0);
  });

  it("Placidus/Topocentric只返回有来源的采样近似，不造解析交点", () => {
    const found = originalPrimaryEncounter("sampled", 100, 31.2, 23.44, { ra: 100, decl: 15 }, { ra: 50, decl: 35.2 }, 12, "N_Moon_0", "M", segs)!;
    expect(found.method).toBe("sample-nearest"); close10(found.declError, 1.2);
    const p = spherical(220, 34); close10(found.point.x, p.x); close10(found.point.y, p.y); close10(found.point.z, p.z);
    expect(originalPrimaryEncounter("sampled", 100, 31.2, 23.44, { ra: 100, decl: 15 }, { ra: 50, decl: 35.2 }, 12, "N_Moon_0", "M")).toBeNull();
  });

  it("渲染层标清解析精确、采样近似和M类无定角连线", () => {
    renderSphere({ projection: "placidus", category: "M", markers: mk, sampled: segs });
    const info = screen.getByLabelText("主限相遇点几何验收");
    expect(info.textContent).toContain("采样位置圈最近点"); expect(info.textContent).toContain("近似"); expect(info.textContent).toContain("世俗相位只标记相遇环");
  });

  it("数据不够时UI给出无命中提示，不能以黄道相位名义绘制假相遇线", () => {
    renderSphere({ projection: "placidus", markers: mk });
    expect(screen.getByLabelText("主限相遇点几何验收").textContent).toContain("未绘制虚拟相遇连线");
  });
});

describe("direction-primary-sphere-original-motion-oracle", () => {
  const star = { ra: 70.12, decl: 21.5, raZ: 69.6, declZ: 21.4 };

  it("Z/T模式迫星必须用零纬投影，M必须保留真实纬，不能混入本命真实赤纬", () => {
    expect(originalPromissorEq(star, "Z")).toEqual({ ra: 69.6, decl: 21.4 });
    expect(originalPromissorEq(star, "M")).toEqual({ ra: 70.12, decl: 21.5 });
    expect(originalPromissorEq(star, "T")).toEqual({ ra: 69.6, decl: 21.4 });
    expect(originalPromissorEq({ ra: 78, decl: -21 }, "Z")).toEqual({ ra: 78, decl: -21 });
  });

  it("选中恒星3D经纬路径以原版迫星有效赤经为起点，保留运动圈赤纬", () => {
    for (const cat of ["Z", "M"]) {
      const start = originalPromissorEq(star, cat), path = originalPrimaryArcPath(start, 12.5, "N_Moon_0", cat);
      expect(path).toHaveLength(97);
      const first = spherical(start.ra, start.decl), at = rotateByArc(start, originalPromissorSpin(12.5, "N_Moon_0", cat)), end = spherical(at.ra, at.decl);
      close10(path[0].x, first.x); close10(path[0].y, first.y); close10(path[0].z, first.z);
      close10(path[96].x, end.x); close10(path[96].y, end.y); close10(path[96].z, end.z);
      expect(path.every(v => Math.abs(Math.hypot(v.x, v.y, v.z) - 1) < 1e-10)).toBe(true);
    }
  });

  it("原版主限号序：行星顺向+arc，MC轴和M/T两类-arc，converse不二次翻转", () => {
    expect([originalPromissorSpin(12.5, "N_Moon_0", "Z"), originalPromissorSpin(12.5, "N_MC_0", "Z"), originalPromissorSpin(-12.5, "N_Moon_0", "M"), originalPromissorSpin(12.5, "N_Moon_0", "T")])
      .toEqual([12.5, -12.5, 12.5, -12.5]);
    const path = originalPrimaryArcPath(star, -12.5, "N_MC_0", "Z");
    close10(path[96].y, spherical(star.ra, star.decl).y); close10(path[96].x, spherical(82.62, 21.5).x);
  });

  it("原版长短弧门槛与三次缓动：实际执行源码golden逐数字", () => {
    expect([12.5, 60, 60.001].map(originalPlayDuration)).toEqual([2500, 2500, 4000]);
    for (const [p, want] of [[0, 0], [0.125, 0.0078125], [0.25, 0.0625], [0.5, 0.5], [0.75, 0.9375], [0.875, 0.9921875], [1, 1]] as const) close10(originalEaseInOutCubic(p), want);
    expect(originalEaseInOutCubic(-1)).toBe(0); expect(originalEaseInOutCubic(2)).toBe(1);
  });

  it("Windows原版播放后600毫秒保持事件角，900毫秒三次缓动返回本命", () => {
    for (const spin of [12.5, -23.6]) {
      close10(originalAutoResetSpin(spin, 0), spin); close10(originalAutoResetSpin(spin, 600), spin);
      close10(originalAutoResetSpin(spin, 825), spin * (1 - 0.0625)); close10(originalAutoResetSpin(spin, 1050), spin * 0.5);
      close10(originalAutoResetSpin(spin, 1275), spin * (1 - 0.9375)); close10(originalAutoResetSpin(spin, 1500), 0);
    }
  });

  it("3D自动复位偏好使用原版本地键，控制勾选可持久保存", () => {
    const key = "horosa.pdsphere.autoResetAfterPlay"; localStorage.setItem(key, "1");
    const { unmount } = renderSphere({ latitude: 31.23, arc: -12.5, projection: "regiomontanus", category: "M", significatorId: "N_MC_0", markers: [STAR_ALDEBARAN] });
    const toggle = screen.getByRole("checkbox", { name: "播放后自动复位" });
    expect(toggle).toBeChecked(); fireEvent.click(toggle); expect(toggle).not.toBeChecked(); expect(localStorage.getItem(key)).toBe("0");
    unmount(); localStorage.removeItem(key); cleanup();
  });

  it("无WebGL拒绝假画布，仍呈现选中目标位置圈和控制入口", () => {
    renderSphere({ latitude: 31.23, projection: "regiomontanus", markers: [STAR_ALDEBARAN] });
    expect(screen.getByRole("group", { name: "主限三维控制" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "播放所选主限弧" })).toHaveProperty("disabled", true);
    expect(screen.getAllByRole("status").some(p => /三维视图/.test(p.textContent || ""))).toBe(true);
    expect(screen.getByLabelText("主限三维球面画布").querySelector("canvas")).toBeNull();
  });
});

describe("direction-primary-sphere-pulse-scrub-original-oracle", () => {
  const moon = {
    id: "N_Moon_0", role: "significator" as const, kind: "body",
    natal: { lon: 100, lat: 2, ra: 105, decl: 11, raZ: 104, declZ: 10 },
    directed: { lon: 112.5, lat: 2, ra: 117.5, decl: 11, raZ: 116.5, declZ: 10, lonZ: 111.5 },
  };

  it("原版PDSphereEngine._pulseSelection逐帧金标：1100ms产生两峰", () => {
    expect(ORIGINAL_PULSE_MS).toBe(1100);
    const values = [0, 137.5, 275, 412.5, 550, 687.5, 825, 962.5, 1100].map(originalPrimaryPulseEmissive);
    [1, 1.9, 2.8, 1.9, 1, 1.9, 2.8, 1.9, 1].forEach((v, i) => close9(values[i], v));
    close9(originalPrimaryPulseEnvelope(275), 1); close9(originalPrimaryPulseEnvelope(550), 0); close9(originalPrimaryPulseEnvelope(825), 1);
  });

  it("采样折线无emissive通道时按原版颜色白化85%双峰", () => {
    for (const [time, want] of [[0, 0], [137.5, 0.425], [275, 0.85], [412.5, 0.425], [550, 0], [687.5, 0.425], [825, 0.85], [962.5, 0.425], [1100, 0]]) close9(originalPrimaryPulseLineMix(time), want);
  });

  it("原版rotateToRow 600ms三次缓动，12.5度逆轴号序不双翻", () => {
    expect(ORIGINAL_SCRUB_MS).toBe(600);
    [0, 150, 300, 450, 600].map(ms => originalPrimaryScrubFraction(0, 1, ms) * 12.5).forEach((v, i) => close9(v, [0, 0.78125, 6.25, 11.71875, 12.5][i]));
    expect(originalPromissorSpin(12.5, "N_MC_0", "Z")).toBe(-12.5);
  });

  it("从已有姿态滑向新的真实弧进度，不从零重新播放", () => {
    close9(originalPrimaryScrubFraction(0.75, 0.25, 0), 0.75); close9(originalPrimaryScrubFraction(0.75, 0.25, 300), 0.5);
    close9(originalPrimaryScrubFraction(0.75, 0.25, 600), 0.25); close9(originalPrimaryScrubFraction(0.75, 0.25, 1200), 0.25);
    close9(originalPrimaryScrubFraction(0, 1, -1), 0); close9(originalPrimaryScrubFraction(1, 0, 1000), 0);
  });

  it("原版96段动态实线路径：中点49点，终点97点", () => {
    expect(originalPrimaryDrawRange(0.5)).toBe(49); expect(originalPrimaryDrawRange(1)).toBe(97);
    expect(originalPrimaryDrawRange(0)).toBe(1); expect(originalPrimaryDrawRange(2)).toBe(97); expect(originalPrimaryDrawRange(-2)).toBe(1);
  });

  it("选中当前真实主限事件弧定位控件在无WebGL时禁用，不会模拟天文结果", () => {
    renderSphere({ latitude: 31.23, markers: [STAR_ALDEBARAN, moon] });
    const input = screen.getByLabelText("所选真实主限事件弧进度") as HTMLInputElement;
    expect(input.type).toBe("range"); expect(input.disabled).toBe(true); expect(input.value).toBe("0");
    expect(screen.getByLabelText("主限弧定位百分比").textContent).toBe("0%");
    expect(screen.getByRole("status", { name: "主限三维视图不可用原因" })).toHaveTextContent("你仍可查看天球坐标数据");
  });

  it("即使未包含有效迫星或应星，也不能允许滑块触发虚假的演算", () => {
    renderSphere({ latitude: 31.23, markers: [moon] });
    expect((screen.getByLabelText("所选真实主限事件弧进度") as HTMLInputElement).disabled).toBe(true);
  });
});

describe("direction-primary-true-motion-trail-original-golden", () => {
  const bodies = [
    { id: "Mercury", lon: 24.5, lat: -0.12, ra: 22.6, decl: 8.1, lonspeed: -1.2345 },
    { id: "Moon", lon: 195.25, lat: 5.12, ra: 195.2, decl: -1, lonspeed: 12.5123 },
    { id: "Sun", lon: 122.34, lat: 0.5, ra: 124.72, decl: 20.12, lonspeed: 0.957 },
    { id: "Venus", lon: 250.12, lat: -2, ra: 247, decl: -21 },
  ];
  const markers = [
    { id: "A_Mercury_0", role: "promittor" as const, kind: "antiscia", natal: { lon: 155.5, lat: 0, ra: 155.3, decl: 9.6, raZ: 155.3, declZ: 9.6 }, directed: { lon: 167.5, lat: 0, ra: 167.3, decl: 8, raZ: 167.3, declZ: 8, lonZ: 167.5 } },
    { id: "N_Moon_0", role: "significator" as const, kind: "body", natal: { lon: 195.25, lat: 5.12, ra: 195.2, decl: -1, raZ: 194, declZ: -3.2 }, directed: { lon: 208, lat: 5.12, ra: 208, decl: -1, raZ: 206, declZ: -3.2, lonZ: 205.1 } },
  ];
  beforeEach(() => { localStorage.clear(); cleanup(); });

  it("源代码恒星日转速及顺逆主限弧物理历时精确", () => {
    close10(SIDEREAL_ROTATION_DEG_PER_DAY, 360.98564736629);
    close10(elapsedDaysForArc(12.5), 0.03462741549753729); close10(elapsedDaysForArc(-45), -0.12465869579113424);
    expect(formatElapsedHM(elapsedDaysForArc(12.5))).toBe("≈0时50分"); expect(formatElapsedHM(elapsedDaysForArc(-45))).toBe("前≈3时0分");
  });

  it("真实瞬时lonspeed优先且负号不丢，映点取相反速度，平均兜底诚实", () => {
    const speed = bodySpeedMapOf({ chart: { objects: bodies } }), get = (id: string) => speed[id];
    expect(speed).toEqual({ Mercury: -1.2345, Moon: 12.5123, Sun: 0.957 });
    close10(properSpeedOfPoint("N_Mercury_0", "planet", get), -1.2345); close10(properSpeedOfPoint("A_Mercury_0", "antiscia", get), 1.2345);
    close10(properSpeedOfPoint("N_Moon_0", "planet", get), 12.5123); close10(properSpeedOfPoint("N_Venus_0", "planet", get), 0.98565);
    expect(MEAN_DAILY_MOTION["North Node"]).toBeLessThan(0);
    expect(properSpeedOfPoint("FS_Aldebaran_0", "star", get)).toBe(0);
    expect(properSpeedOfPoint("LT_Pars Spirit_0", "lot", get)).toBe(0);
    expect(properSpeedOfPoint("T_Jupiter_Aries", "term", get)).toBe(0);
  });

  it("真黄纬黄道转赤道与原版实运行输出逐数对照", () => {
    const eq = eclToEqTrue(122.34, 0.5, 23.44);
    close10(eq.ra, 124.7298849152138); close10(eq.decl, 20.125680231708586);
    close10(trueMotionDeltaLon(-1.2345, 12.5, 1), -0.042747544431709784);
    close10(trueMotionDeltaLon(13.1764, -45, 0.5), -0.8212764196111506);
    close10(trueMotionDeltaLon(-1.2345, 12.5, 0), 0);
    close10(trueMotionPoint(24.5, -0.12, 23.44, -1.2345, 12.5, 1).ra, eclToEqTrue(24.5 - 0.042747544431709784, -0.12, 23.44).ra);
  });

  it("复合层应星与迫星去重、瞬时逆行及虚点反速、无速均值声明", () => {
    const entries = sourceTrueMotionEntries(bodies, { id: "A_Mercury_0", kind: "antiscia", lon: 155.5, lat: -1.2 }, "Z");
    const retro = entries.find(e => e.id === "Mercury")!, mirrored = entries.find(e => e.id === "A_Mercury_0")!, venus = entries.find(e => e.id === "Venus")!;
    expect(retro.mu).toBe(-1.2345); expect(retro.speedSource).toBe("instant");
    expect(mirrored.mu).toBe(1.2345); expect(mirrored.lat).toBe(0); expect(venus.speedSource).toBe("mean");
    expect(sourceTrueMotionEntries(bodies, { id: "FS_Aldebaran_0", kind: "star", lon: 69, lat: 0.34 }, "Z").some(e => e.isProm)).toBe(false);
  });

  it("原版三维N_真实点以planet/node分类时，物理星体真位不会重复计数", () => {
    for (const kind of ["planet", "node", "body"]) {
      const entries = sourceTrueMotionEntries(bodies, { id: "N_Moon_0", kind, lon: 195.25, lat: 5.12 }, "M"), chosen = entries.filter(e => e.id === "N_Moon_0");
      expect(entries.filter(e => e.id === "Moon")).toHaveLength(0);
      expect(chosen).toHaveLength(1); expect(chosen[0].isProm).toBe(true); expect(chosen[0].mu).toBe(12.5123); expect(chosen[0].speedSource).toBe("instant");
    }
    const antiscion = sourceTrueMotionEntries(bodies, { id: "A_Mercury_0", kind: "antiscia", lon: 155.5, lat: 0 }, "Z");
    expect(antiscion.some(p => p.id === "Mercury")).toBe(true); expect(antiscion.find(p => p.id === "A_Mercury_0")?.mu).toBe(1.2345);
    expect(properSpeedOfPoint("PD_Mercury_0", "planet", key => (key === "Mercury" ? -1.2345 : undefined))).toBe(-1.2345);
  });

  it("尾迹≤420点、老尾暗新头亮和900ms渐隐原版验收", () => {
    let points: Array<{ x: number; y: number; z: number }> = [];
    for (let i = 0; i < 425; i++) points = appendOriginalTrail(points, { x: i, y: i * 0.5, z: 0 });
    expect(points).toHaveLength(420); expect(points[0].x).toBe(5); expect(points[419].x).toBe(424);
    expect(originalTrailGradient(4)).toEqual([0, 1 / 3, 2 / 3, 1]);
    close10(originalTrailFade(0), 0.9); close10(originalTrailFade(450), 0.45); close10(originalTrailFade(900), 0);
    expect(appendOriginalTrail(points, { x: NaN, y: 0, z: 0 })).toBe(points);
  });

  it("三维UI默认启用复合运动，可关闭并按原版存储开关，不用模拟Swiss星历", () => {
    renderSphere({ objects: bodies, markers });
    const control = screen.getByRole("checkbox", { name: "星体复合运动真位（本命冻结／自行漂移）" });
    expect(control).toBeChecked();
    const text = screen.getByLabelText("主限星体自行历时与漂移").textContent;
    expect(text).toContain("一阶可视化估算"); expect(text).toContain("本命瞬时速"); expect(text).toContain("平均速近似");
    fireEvent.click(control);
    expect(localStorage.getItem("horosa.pdsphere.trueMotion")).toBe("0");
    expect(screen.queryByLabelText("主限星体自行历时与漂移")).toBeNull();
  });
});

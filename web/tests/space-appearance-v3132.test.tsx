import { useState } from "react";
import * as THREE from "three";
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { SpaceDisplayControls } from "../src/renderers/space/SpaceDisplayControls";
import {
  applySpaceAppearance,
  defaultSpaceAppearance,
  readSpaceAppearance,
  resetSpaceAppearanceColors,
  resizeSpaceCamera,
  resolveEffectiveSpaceAppearance,
  resolveSpacePalette,
  SPACE_APPEARANCE_KEY,
  updateSpaceAppearance,
  useSpaceAppearance,
} from "../src/renderers/space/spaceAppearance";

beforeEach(() => localStorage.removeItem(SPACE_APPEARANCE_KEY));

it("preserves the selected field of view across portrait and landscape resizes", () => {
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 2000);
  const scene = new THREE.Scene();
  applySpaceAppearance(scene, camera, { ...defaultSpaceAppearance, fov: 45 });
  resizeSpaceCamera(camera, 0.5);
  const horizontalFov = 2 * Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) * 180 / Math.PI;
  expect(horizontalFov).toBeCloseTo(45, 6);
  applySpaceAppearance(scene, camera, { ...defaultSpaceAppearance, fov: 70 });
  const changedHorizontalFov = 2 * Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) * 180 / Math.PI;
  expect(changedHorizontalFov).toBeCloseTo(70, 6);
  resizeSpaceCamera(camera, 1.5);
  expect(camera.fov).toBe(70);
});

describe("三维天球显示设置", () => {
  it("同步已经挂载的独立和分至工作台，不覆盖另一处刚保存的设置", () => {
    function AppearanceSettings({ label }: { label: string }) {
      const value = useSpaceAppearance();
      return <section aria-label={label}>
        <output>{value.fov}°</output>
        <button onClick={() => updateSpaceAppearance(previous => ({ ...previous, fov: 60 }))}>调整视野</button>
        <button onClick={() => updateSpaceAppearance(previous => ({ ...previous, showEarth: false }))}>隐藏地球</button>
      </section>;
    }
    render(<><AppearanceSettings label="独立星盘" /><AppearanceSettings label="分至星盘" /></>);
    const standalone = within(screen.getByRole("region", { name: "独立星盘" }));
    const seasonal = within(screen.getByRole("region", { name: "分至星盘" }));
    fireEvent.click(standalone.getByRole("button", { name: "调整视野" }));
    expect(seasonal.getByRole("status")).toHaveTextContent("60°");
    fireEvent.click(seasonal.getByRole("button", { name: "隐藏地球" }));
    expect(readSpaceAppearance()).toMatchObject({ fov: 60, showEarth: false });
  });

  it("将渲染参数作用于真实场景对象，而不重建画布", () => {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
    const ambient = new THREE.AmbientLight(); ambient.name = "space-ambient"; scene.add(ambient);
    const sun = new THREE.DirectionalLight(); sun.name = "space-sun-light"; scene.add(sun);
    const grid = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial()); grid.userData.spaceGrid = true; scene.add(grid);
    const texture = new THREE.Texture();
    const text = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture })); text.userData.spaceText = true; scene.add(text);
    const group = new THREE.Group(); group.userData.spaceStarGroup = true; scene.add(group);
    const stars = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial());
    stars.userData = { spaceStar: true, baseColor: 0xffffff, baseSize: 3 }; group.add(stars);
    const near = new THREE.Group(); near.userData.spaceNearby = true; scene.add(near);
    applySpaceAppearance(scene, camera, { ...defaultSpaceAppearance, fov: 70, background: "#123456", gridColor: "#123abc",
      textColor: "#abcdef", sunColor: "#eeccaa", ambientColor: "#aabbcc", sunIntensity: 3, ambientIntensity: 0.15,
      starDistance: 100, starRadius: 3, hideNearby: false, encoding: "Linear" });
    expect((scene.background as THREE.Color).getHexString()).toBe("123456");
    expect(camera.fov).toBe(70);
    expect(grid.material.color.getHexString()).toBe("123abc");
    expect(text.material.color.getHexString()).toBe("abcdef");
    expect(texture.colorSpace).toBe(THREE.LinearSRGBColorSpace);
    expect(sun.color.getHexString()).toBe("eeccaa");
    expect(sun.intensity).toBe(3);
    expect(ambient.intensity).toBe(0.15);
    expect(stars.material.opacity).toBeCloseTo(0.5);
    expect(stars.material.size).toBe(6);
    expect(group.scale.x).toBeCloseTo(235 / 185);
    expect(near.visible).toBe(true);
  });

  it("恢复有效设置，忽略损坏、越界与未知值", () => {
    localStorage.setItem(SPACE_APPEARANCE_KEY, JSON.stringify({ fov: 72, starRadius: 900, hideNearby: false,
      background: "#123abc", encoding: "bad", autoRotate: "yes" }));
    expect(readSpaceAppearance()).toMatchObject({ fov: 72, starRadius: 1.5, hideNearby: false,
      background: "#123abc", encoding: "sRGB", autoRotate: false });
    localStorage.setItem(SPACE_APPEARANCE_KEY, "not-json");
    expect(readSpaceAppearance()).toEqual(defaultSpaceAppearance);
  });

  it("显示参考端的视角、开关和可访问渲染控件，并反馈改动", () => {
    function Demo() {
      const [value, setValue] = useState(defaultSpaceAppearance);
      return <SpaceDisplayControls value={value} onChange={patch => setValue(previous => ({ ...previous, ...patch }))}
        onPreset={() => {}} available={{ webgl: true, equator: true, ascendant: true, virtual28: true, su28: true, polar: true, fixed: true, dipperLine: true }} />;
    }
    render(<Demo />);
    expect(screen.getByRole("button", { name: "春分点" })).toBeEnabled();
    expect(screen.getByRole("switch", { name: "有云地球" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("switch", { name: "隐藏地球附近星体" })).toBeChecked();
    fireEvent.click(screen.getByRole("switch", { name: "隐藏地球附近星体" }));
    expect(screen.getByRole("switch", { name: "隐藏地球附近星体" })).not.toBeChecked();
    const fov = screen.getByRole("slider", { name: "摄像机视野" });
    expect(fov).toHaveValue("45");
    fireEvent.change(fov, { target: { value: "70" } });
    expect(fov).toHaveValue("70");
    fireEvent.change(screen.getByLabelText("星盘背景"), { target: { value: "#123456" } });
    expect(screen.getByLabelText("星盘背景")).toHaveValue("#123456");
  });

  it("按墨韵与素笺主题映射默认天空配色，并保留用户显式覆盖与复位能力", () => {
    const ink = resolveSpacePalette(defaultSpaceAppearance, "ink");
    const paper = resolveSpacePalette(defaultSpaceAppearance, "paper");
    expect(ink).toMatchObject({ background: "#080B12", gridColor: "#4A5263", textColor: "#F3EEE6" });
    expect(paper).toMatchObject({ background: "#EFECE4", gridColor: "#7C7468", textColor: "#182320" });

    const custom = { ...defaultSpaceAppearance, background: "#112233", fov: 62 };
    expect(resolveEffectiveSpaceAppearance(custom, "paper")).toMatchObject({
      background: "#112233",
      gridColor: "#7C7468",
      textColor: "#182320",
    });

    updateSpaceAppearance(() => custom);
    resetSpaceAppearanceColors();
    expect(readSpaceAppearance()).toMatchObject({
      background: defaultSpaceAppearance.background,
      gridColor: defaultSpaceAppearance.gridColor,
      fov: 62,
    });
  });
});

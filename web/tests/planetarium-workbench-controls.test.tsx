// @ts-nocheck
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PlanetariumBabylon from "../src/planetarium/PlanetariumBabylon";
import { PlanetariumMain } from "../src/planetarium/PlanetariumMain";
import { cachePlanetariumState } from "../src/planetarium/planetariumParams";
import * as planetariumService from "../src/planetarium/planetariumService";

vi.mock("../src/renderers/planetarium/PlanetariumLayersPanel", () => ({
  PlanetariumLayersPanel: (props: any) => (
    <>
      <div
        data-testid="layers-panel"
        data-date={props.chartParams && props.chartParams.date}
        data-time={props.chartParams && props.chartParams.time}
        data-lat={String(props.chartParams && props.chartParams.latitude)}
        data-hsys={String(props.chartParams && props.chartParams.hsys)}
        data-active={String(props.active)}
        data-theme={String(props.theme)}
      />
      <div data-testid="observation">{JSON.stringify(props.chartParams)}</div>
    </>
  ),
}));

vi.mock("../src/planetarium/PlanetariumRenderer", () => ({
  default: class {},
  asterismColor: () => null,
  toSkyVector: () => null,
  toSkyVectorInto: () => null,
}));

function stubBabylonLifecycle() {
  for (const method of ["componentDidMount", "componentDidUpdate", "componentWillUnmount"]) {
    vi.spyOn(PlanetariumBabylon.prototype as any, method).mockImplementation(() => {});
  }
}

class FakeScene extends React.Component<any, any> {
  constructor(props: any) {
    super(props);
    this.state = {
      time: props.initialObservation?.time || props.fields.time.value,
      observerOverride: props.initialObservation?.observerOverride || null,
      magLimit: 4.0,
    };
  }
  render() {
    return (
      <div>
        <span data-testid="scene-time">{this.state.time.format("YYYY-MM-DD HH:mm:ss")}</span>
        <button onClick={() => {
          const time = this.state.time.clone();
          time.hour = 18; time.setZone("+09:00"); time.calcJdn();
          this.setState({ time, observerOverride: { gpsLat: 35.68, gpsLon: 139.76, label: "东京", prevZone: "+08:00" } });
        }}>修改观测</button>
      </div>
    );
  }
}

beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("天文馆三维控制", () => {
  beforeEach(() => { stubBabylonLifecycle(); });

  it("按小时和日期步进可跨越闰日并回到原时刻", () => {
    vi.spyOn(PlanetariumBabylon.prototype as any, "requestState").mockImplementation(() => {});
    render(<PlanetariumBabylon fields={{ date: { value: "2024-02-28" }, time: { value: "23:30:00" }, zone: { value: "+08:00" } }} />);
    fireEvent.click(screen.getByRole("button", { name: "+1时" }));
    expect(screen.getByRole("button", { name: "修改观测时间，当前 2024-02-29 00:30:00" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "+1日" }));
    expect(screen.getByRole("button", { name: "修改观测时间，当前 2024-03-01 00:30:00" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "-1日" }));
    fireEvent.click(screen.getByRole("button", { name: "-1时" }));
    expect(screen.getByRole("button", { name: "修改观测时间，当前 2024-02-28 23:30:00" })).toBeInTheDocument();
  });

  it("观察模式与播放速度支持方向键，暂停保留独立操作", async () => {
    render(<PlanetariumBabylon fields={{}} />);
    const views = screen.getByRole("radiogroup", { name: "观察模式" });
    const ground = within(views).getByRole("radio", { name: "地表观测" });
    const orbit = within(views).getByRole("radio", { name: "天球外观" });
    expect(ground).toBeChecked();
    await act(async () => { ground.focus(); });
    fireEvent.keyDown(ground, { key: "ArrowRight" });
    await waitFor(() => expect(orbit).toHaveFocus());
    expect(orbit).toBeChecked();

    const speeds = screen.getByRole("radiogroup", { name: "时间播放速度" });
    const one = within(speeds).getByRole("radio", { name: "1x" });
    const sixty = within(speeds).getByRole("radio", { name: "60x" });
    fireEvent.click(one); expect(one).toBeChecked();
    await act(async () => { one.focus(); });
    fireEvent.keyDown(one, { key: "ArrowRight" });
    await waitFor(() => expect(sixty).toHaveFocus());
    expect(sixty).toBeChecked();
    const pause = screen.getByRole("button", { name: "暂停" });
    expect(pause).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(pause);
    expect(pause).toHaveAttribute("aria-pressed", "true");
    expect(sixty).not.toBeChecked();
  });

  it("恒星图层状态控制共享星等滑块，键盘可调整数值", () => {
    render(<PlanetariumBabylon fields={{}} />);
    fireEvent.click(screen.getByRole("button", { name: "图层与设置" }));
    const stars = screen.getByRole("button", { name: "恒星" });
    const slider = screen.getByRole("slider", { name: "星等上限" });
    expect(stars).toHaveAttribute("aria-pressed", "true"); expect(slider).toBeEnabled();
    fireEvent.click(stars); expect(stars).toHaveAttribute("aria-pressed", "false"); expect(slider).toBeDisabled();
    fireEvent.click(stars); expect(stars).toHaveAttribute("aria-pressed", "true"); expect(slider).toBeEnabled();
    const before = Number(slider.getAttribute("aria-valuenow"));
    fireEvent.keyDown(slider, { key: "ArrowRight" });
    expect(Number(slider.getAttribute("aria-valuenow"))).toBeCloseTo(before + 0.1);
    expect(screen.getByRole("button", { name: /开发者遥测/ })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "角距测量" })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(screen.getByRole("button", { name: "角距测量" }));
    expect(screen.getByRole("button", { name: "角距测量·开" })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("天文馆 · 七图层天图入口", () => {
  it("三维尚未载入时切换，仍使用 fields 中的真实时间、地点和宫制", async () => {
    cleanup();
    const load = vi.spyOn(PlanetariumMain.prototype, "ensureLoaded").mockImplementation(() => {});
    render(<PlanetariumMain active fields={{ date: { value: "2001-02-03" }, time: { value: "04:05:06" }, zone: { value: "+09:00" }, lat: { value: 35.68 }, lon: { value: 139.76 }, hsys: { value: 2 } }} />);
    fireEvent.click(screen.getByRole("radio", { name: /七图层/ }));
    const panel = screen.getByTestId("layers-panel");
    expect(panel.getAttribute("data-date")).toBe("2001-02-03"); expect(panel.getAttribute("data-time")).toBe("04:05:06");
    expect(panel.getAttribute("data-lat")).toBe("35.68"); expect(panel.getAttribute("data-hsys")).toBe("2");
    load.mockRestore();
  });

  it("默认 3D 场景；切到七图层天图渲染数据面板（透传观测参数），可切回", async () => {
    cleanup();
    render(<PlanetariumMain active chartParams={{ date: "2026-10-17", time: "12:00:00", latitude: 39.9, longitude: 116.4, zone: "+08:00" }} theme="obsidian" />);
    expect(screen.queryByTestId("layers-panel")).toBeNull();
    expect(screen.getByText(/3D 真实星空天文馆/)).toBeTruthy();
    const scene = screen.getByRole("radio", { name: /3D 星空/, checked: true });
    scene.focus(); fireEvent.keyDown(scene, { key: "ArrowRight" });
    await waitFor(() => expect(screen.getByRole("radio", { name: /七图层/, checked: true })).toHaveFocus());
    const panel = screen.getByTestId("layers-panel");
    expect(panel.getAttribute("data-date")).toBe("2026-10-17"); expect(panel.getAttribute("data-lat")).toBe("39.9");
    expect(panel.getAttribute("data-active")).toBe("true"); expect(panel.getAttribute("data-theme")).toBe("obsidian");
    expect(screen.queryByText(/3D 真实星空天文馆/)).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /3D 星空/ }));
    expect(screen.queryByTestId("layers-panel")).toBeNull();
    expect(screen.getByText(/3D 真实星空天文馆/)).toBeTruthy();
  });
});

describe("天文馆观测状态", () => {
  it("公元前输入保留纪元和钟面，不回退到现代年份", () => {
    const host = new PlanetariumMain({ chartParams: { date: "-0044-03-15", time: "12:34:56", zone: "+05:30", latitude: 30, longitude: 120 } });
    const fields = host.getNormalizedFields();
    expect(fields.time.value).toMatchObject({ ad: -1, year: 44, month: 3, date: 15, hour: 12, minute: 34, second: 56, zone: "+05:30" });
    expect(fields.date.value).toMatchObject({ ad: -1, year: 44, month: 3, date: 15 });
  });

  it("视图往返保留刚调整的地点与时间，并让七图层请求相同观测条件", () => {
    vi.spyOn(PlanetariumMain.prototype, "ensureLoaded").mockImplementation(() => {});
    const host = React.createRef<PlanetariumMain>();
    render(<PlanetariumMain ref={host} active chartParams={{ date: "1990-01-01", time: "12:00:00", latitude: 30, longitude: 120, zone: "+08:00" }} />);
    act(() => host.current!.setState({ LoadedComponent: FakeScene }));
    fireEvent.click(screen.getByRole("button", { name: "修改观测" }));
    fireEvent.click(screen.getByRole("radio", { name: "七图层天图" }));
    expect(JSON.parse(screen.getByTestId("observation").textContent!)).toMatchObject({ date: "1990-01-01", time: "18:00:00", zone: "+09:00", latitude: 35.68, longitude: 139.76, pos: "东京" });
    fireEvent.click(screen.getByRole("radio", { name: "3D 星空" }));
    expect(screen.getByTestId("scene-time").textContent).toBe("1990-01-01 18:00:00");
  });

  it("父组件仅重新渲染时保持字段对象稳定，资料真正变化时更新", () => {
    const instance = new PlanetariumMain({ chartParams: { date: "1990-01-01", time: "12:00:00", cityName: "杭州", latitude: 30, longitude: 120 } });
    const first = instance.getNormalizedFields(); expect(first.pos.value).toBe("杭州");
    instance.props = { chartParams: { date: "1990-01-01", time: "12:00:00", cityName: "杭州", latitude: 30, longitude: 120 } };
    expect(instance.getNormalizedFields()).toBe(first);
    instance.props = { chartParams: { date: "1990-01-02", time: "12:00:00", cityName: "杭州", latitude: 30, longitude: 120 } };
    expect(instance.getNormalizedFields()).not.toBe(first);
  });

  it("真实三维场景以保存的时刻和自选地点重新打开，保留回命盘地点的能力", () => {
    const host = new PlanetariumMain({ chartParams: { date: "1990-01-01", time: "12:00:00", latitude: 30, longitude: 120 } });
    const time = host.getNormalizedFields().time.value.clone(); time.hour = 18;
    const observerOverride = { gpsLat: 35.68, gpsLon: 139.76, label: "东京", prevZone: "+08:00" };
    const scene = new PlanetariumBabylon({ fields: host.getNormalizedFields(), initialObservation: { time, observerOverride } });
    expect(scene.state.time.hour).toBe(18); expect(scene.state.observerOverride).toEqual(observerOverride);
  });

  it("重新打开三维场景时，旧缓存按当前观测时刻重新校准", async () => {
    stubBabylonLifecycle();
    const host = new PlanetariumMain({ chartParams: { date: "1990-01-02", time: "12:00:00", latitude: 30, longitude: 120 } });
    const fields = host.getNormalizedFields(), oldTime = fields.time.value.clone(); oldTime.addSecond(-86400);
    const cached = { observer: { jd: oldTime.jdn, lat: 30, lon: 120 }, meta: { renderedCatalogCount: 6000 }, bodies: [], stars: {}, sky: {} };
    cachePlanetariumState(cached);
    const fetchState = vi.spyOn(planetariumService, "fetchPlanetariumState").mockResolvedValue({ ...cached, observer: { ...cached.observer, jd: fields.time.value.jdn } });
    const scene = React.createRef<any>(); render(<PlanetariumBabylon ref={scene} fields={fields} />);
    scene.current.renderer = { updateData: () => 0, updateProjectedTime: () => 0 };
    await act(async () => { scene.current.bootstrapState(); });
    await waitFor(() => expect(fetchState).toHaveBeenCalledWith(expect.objectContaining({ date: "1990-01-02", time: "12:00:00" })));
    await waitFor(() => expect(scene.current.state.data.observer.jd).toBeCloseTo(fields.time.value.jdn));
  });

  it("缓存校准在途时再次调整时间，迟到的旧结果不能覆盖当前天空", async () => {
    stubBabylonLifecycle();
    const host = new PlanetariumMain({ chartParams: { date: "1990-01-02", time: "12:00:00", latitude: 30, longitude: 120 } });
    const fields = host.getNormalizedFields(), oldTime = fields.time.value.clone(); oldTime.addSecond(-86400);
    const cached = { observer: { jd: oldTime.jdn, lat: 30, lon: 120 }, meta: { renderedCatalogCount: 6000 }, bodies: [], stars: {}, sky: {} };
    cachePlanetariumState(cached);
    let resolveCalibration: (value: any) => void;
    const response = new Promise((resolve) => { resolveCalibration = resolve; });
    const nextTime = fields.time.value.clone(); nextTime.addSecond(86400);
    const fetchState = vi.spyOn(planetariumService, "fetchPlanetariumState").mockImplementation((params: any) =>
      params.date === "1990-01-02" ? response as any : Promise.resolve({ ...cached, observer: { ...cached.observer, jd: nextTime.jdn } }) as any);
    const scene = React.createRef<any>(); render(<PlanetariumBabylon ref={scene} fields={fields} />);
    const updateData = vi.fn(() => 0); scene.current.renderer = { updateData, updateProjectedTime: () => 0 };
    vi.spyOn(scene.current, "applyLocalPlaybackFrame").mockImplementation(() => {});
    const playbackCalibration = vi.spyOn(scene.current, "requestPlaybackCalibration").mockResolvedValue(undefined);
    await act(async () => { scene.current.bootstrapState(); });
    expect(fetchState).toHaveBeenCalledTimes(1);
    act(() => { scene.current.stepTime(1, "d"); });
    expect(scene.current.state.time.format("YYYY-MM-DD HH:mm:ss")).toBe("1990-01-03 12:00:00");
    expect(playbackCalibration).toHaveBeenCalledTimes(1);
    await act(async () => { resolveCalibration!({ ...cached, observer: { ...cached.observer, jd: fields.time.value.jdn } }); await response; });
    await waitFor(() => expect(fetchState).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(updateData).toHaveBeenCalledTimes(2));
    expect(updateData.mock.calls.map(([data]) => data.observer.jd)).toEqual([oldTime.jdn, nextTime.jdn]);
  });

  it("缓存校准在途时更换地点，按新地点重新校准", async () => {
    stubBabylonLifecycle();
    const host = new PlanetariumMain({ chartParams: { date: "1990-01-02", time: "12:00:00", latitude: 30, longitude: 120 } });
    const fields = host.getNormalizedFields(), oldTime = fields.time.value.clone(); oldTime.addSecond(-86400);
    const cached = { observer: { jd: oldTime.jdn, lat: 30, lon: 120 }, meta: { renderedCatalogCount: 6000 }, bodies: [], stars: {}, sky: {} };
    cachePlanetariumState(cached);
    let resolveCalibration: (value: any) => void;
    const response = new Promise((resolve) => { resolveCalibration = resolve; });
    const fetchState = vi.spyOn(planetariumService, "fetchPlanetariumState")
      .mockReturnValueOnce(response as any)
      .mockResolvedValue({ ...cached, observer: { jd: fields.time.value.jdn, lat: 35.68, lon: 139.76 } } as any);
    const scene = React.createRef<any>(); render(<PlanetariumBabylon ref={scene} fields={fields} />);
    const updateData = vi.fn(() => 0); scene.current.renderer = { updateData, updateProjectedTime: () => 0 };
    await act(async () => { scene.current.bootstrapState(); });
    act(() => scene.current.setState({ observerOverride: { lat: 35.68, lon: 139.76, gpsLat: 35.68, gpsLon: 139.76, label: "东京" } }));
    await act(async () => { resolveCalibration!({ ...cached, observer: { ...cached.observer, jd: fields.time.value.jdn } }); await response; });
    await waitFor(() => expect(fetchState).toHaveBeenCalledTimes(2));
    expect(fetchState).toHaveBeenLastCalledWith(expect.objectContaining({ gpsLat: 35.68, gpsLon: 139.76 }));
    await waitFor(() => expect(updateData).toHaveBeenCalledTimes(2));
    expect(updateData.mock.calls[1][0].observer).toMatchObject({ lat: 35.68, lon: 139.76 });
  });

  it("播放期间丢弃过期校准，暂停后按最后时刻重新获取", async () => {
    stubBabylonLifecycle();
    const host = new PlanetariumMain({ chartParams: { date: "1990-01-02", time: "12:00:00", latitude: 30, longitude: 120 } });
    const fields = host.getNormalizedFields(), oldTime = fields.time.value.clone(); oldTime.addSecond(-86400);
    const nextTime = fields.time.value.clone(); nextTime.addSecond(86400);
    const cached = { observer: { jd: oldTime.jdn, lat: 30, lon: 120 }, meta: { renderedCatalogCount: 6000 }, bodies: [], stars: {}, sky: {} };
    cachePlanetariumState(cached);
    let resolveCalibration: (value: any) => void;
    const response = new Promise((resolve) => { resolveCalibration = resolve; });
    const fetchState = vi.spyOn(planetariumService, "fetchPlanetariumState")
      .mockReturnValueOnce(response as any)
      .mockResolvedValue({ ...cached, observer: { ...cached.observer, jd: nextTime.jdn } } as any);
    const scene = React.createRef<any>(); render(<PlanetariumBabylon ref={scene} fields={fields} />);
    const updateData = vi.fn(() => 0); scene.current.renderer = { updateData, updateProjectedTime: () => 0 };
    vi.spyOn(scene.current, "requestPlaybackCalibration").mockResolvedValue(undefined);
    await act(async () => { scene.current.bootstrapState(); });
    act(() => scene.current.setState({ speed: 1, time: nextTime }));
    await act(async () => { resolveCalibration!({ ...cached, observer: { ...cached.observer, jd: fields.time.value.jdn } }); await response; });
    expect(fetchState).toHaveBeenCalledTimes(1); expect(updateData).toHaveBeenCalledTimes(1);
    act(() => scene.current.setState({ speed: 0 }));
    await act(async () => { scene.current.playbackLastFrameTime = nextTime; scene.current.setupPlayback(); });
    await waitFor(() => expect(fetchState).toHaveBeenCalledTimes(2));
    expect(fetchState).toHaveBeenLastCalledWith(expect.objectContaining({ date: "1990-01-03" }));
    await waitFor(() => expect(updateData).toHaveBeenCalledTimes(2));
    expect(updateData.mock.calls[1][0].observer.jd).toBe(nextTime.jdn);
  });
});

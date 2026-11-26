/**
 * @vitest-environment jsdom
 */
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NativeDirectionBoard as AstroDirectBoard } from "./support/nativeDirectionHarness";
import { calculateChartNative, isTauri, invokeUniversalBackendRpc } from "../src/platform/tauriBridge";
import { DEFAULT_PROFILES, type UserProfile } from "../src/profile/profileManager";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: vi.fn(() => false),
  invokeUniversalBackendRpc: vi.fn(async () => ({})),
  calculateChartNative: vi.fn(),
}));

vi.mock("../src/direction/AstroSolarLunarReturnOriginalPanel", () => ({
  AstroSolarLunarReturnOriginalPanel: ({ chart, chartParams }: any) => (
    <div
      data-testid="return-panel-probe"
      data-date={chart?.params?.date || ""}
      data-time={chart?.params?.time || ""}
      data-planet={chart?.result?.chart?.objects?.[0]?.lon || 0}
      data-profile-name={chart?.name || ""}
    >
      已基于选中档案直出返照
    </div>
  ),
}));

describe("星运板块各项技法：直接使用已选择的档案自动计算，无需手动设定本命基准", () => {
  beforeEach(() => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({});
    vi.mocked(calculateChartNative).mockReset();
    // 网页环境同样经 calculateChartNative（内部代理 /api/v1/calculate）取得真实星盘；
    // 这里直接回放同信封的真实星历结果，不依赖离线近似引擎（严禁造假）。
    vi.mocked(calculateChartNative).mockImplementation(async (body: any) => ({
      kind: body.kind,
      name: body.name || "星运本命基准盘",
      params: body.params,
      coreVersion: "real-v1",
      calculatedAt: new Date().toISOString(),
      result: {
        chart: {
          objects: [
            { id: "Sun", lon: 280.11, sign: "Capricorn", signlon: 10.11 },
            { id: "Moon", lon: 125.8, sign: "Leo", signlon: 5.8 },
            { id: "Asc", lon: 100.5, sign: "Cancer", signlon: 10.5 },
          ],
          houses: [
            { id: "House1", lon: 100.5 },
            { id: "House2", lon: 130.0 },
          ],
        },
      },
    }));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("当已选择档案且未排命盘（chart为null）时，直接基于该档案计算并驱动各项推运技法", async () => {
    const profile: UserProfile = DEFAULT_PROFILES[0]; // 我的命盘, 1990-01-01 12:00:00（后端 /charts/calculate 要求 ISO 日期）

    render(
      <AstroDirectBoard
        chart={null}
        activeProfile={profile}
      />
    );

    // 基准盘由正式后端（真实星历）异步计算。
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({name:profile.name})));

    // 切换到太阳返照技法，探测组件接收到自动计算出的有效本命基准
    const returnTab = screen.getAllByTitle(/太阳重返本命黄经返照盘/i)[0];
    fireEvent.click(returnTab);

    const probe = await screen.findByTestId("return-panel-probe");
    await waitFor(() =>
      expect(screen.getByTestId("return-panel-probe").getAttribute("data-date")).toBe("1990-01-01"));
    expect(probe.getAttribute("data-time")).toBe("12:00:00");
    // 太阳度数来自真实星历计算结果（非0），不是离线近似
    expect(Number(probe.getAttribute("data-planet"))).toBeGreaterThan(0);
  });

  it("当传入非占星盘（如八字或紫微）时，星运工作台自动使用选中的档案重算占星本命基准", async () => {
    const profile: UserProfile = DEFAULT_PROFILES[1]; // 好友-坤造, 1998-08-18 09:15:00
    const baziChart = {
      kind: "bazi",
      name: "八字排盘",
      params: { date: "1998-08-18", time: "09:15:00" },
      result: { fourColumns: {} },
    };

    render(
      <AstroDirectBoard
        chart={baziChart}
        activeProfile={profile}
      />
    );

    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({name:profile.name})));

    const returnTab = screen.getAllByTitle(/太阳重返本命黄经返照盘/i)[0];
    fireEvent.click(returnTab);

    await screen.findByTestId("return-panel-probe");
    await waitFor(() =>
      expect(screen.getByTestId("return-panel-probe").getAttribute("data-date")).toBe("1998-08-18"));
    expect(screen.getByTestId("return-panel-probe").getAttribute("data-time")).toBe("09:15:00");
    expect(Number(screen.getByTestId("return-panel-probe").getAttribute("data-planet"))).toBeGreaterThan(0);
  });

  it("当档案发生切换时，星运工作台各技法能够自动跟随新档案重新计算", async () => {
    const profile1: UserProfile = DEFAULT_PROFILES[0]; // 1990-01-01
    const profile2: UserProfile = DEFAULT_PROFILES[1]; // 1998-08-18

    const view = render(
      <AstroDirectBoard
        chart={null}
        activeProfile={profile1}
      />
    );

    const returnTab = screen.getAllByTitle(/太阳重返本命黄经返照盘/i)[0];
    fireEvent.click(returnTab);

    await screen.findByTestId("return-panel-probe");
    await waitFor(() =>
      expect(screen.getByTestId("return-panel-probe").getAttribute("data-date")).toBe("1990-01-01"));

    // 重新传入新档案
    view.rerender(
      <AstroDirectBoard
        chart={null}
        activeProfile={profile2}
      />
    );

    await waitFor(() => {
      const next = screen.getByTestId("return-panel-probe");
      expect(next.getAttribute("data-date")).toBe("1998-08-18");
      expect(next.getAttribute("data-time")).toBe("09:15:00");
    });
  });

  it("初始本命仍在排盘时禁止编辑，加载结束后才能安全重排", async () => {
    let finish!: (value: any) => void;
    vi.mocked(calculateChartNative).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const profile = DEFAULT_PROFILES[0];
    render(<AstroDirectBoard chart={null} activeProfile={profile} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button',{name:'星运工具（桌面）'}));
    const edit = screen.getByRole('button',{name:'设定本命基准'}) as HTMLButtonElement;
    expect(edit.disabled).toBe(true);
    await act(async () => finish({kind:'astrology',name:profile.name,
      params:{date:profile.date,time:profile.time,zone:profile.zone,lat:profile.latitude,lon:profile.longitude},
      result:{chart:{objects:[{id:'Sun',lon:280}]}}}));
    await waitFor(() => expect(edit.disabled).toBe(false));
    fireEvent.click(edit);
    expect(screen.getByLabelText('星运黄道模式')).toBeTruthy();
  });

  it("切换档案后立即隐藏旧本命，直到新档案的真实排盘返回", async () => {
    const pending = new Map<string,(value:any)=>void>();
    vi.mocked(calculateChartNative).mockImplementation((body:any) =>
      new Promise(resolve => { pending.set(body.name, resolve); }));
    const first = DEFAULT_PROFILES[0], second = DEFAULT_PROFILES[1];
    const result = (profile:UserProfile,lon:number) => ({kind:'astrology',name:profile.name,
      params:{date:profile.date,time:profile.time,zone:profile.zone,lat:profile.latitude,lon:profile.longitude},
      result:{chart:{objects:[{id:'Sun',lon}]}}});
    const view=render(<AstroDirectBoard chart={null} activeProfile={first} />);
    fireEvent.click(screen.getAllByTitle(/太阳重返本命黄经返照盘/i)[0]);
    await waitFor(() => expect(pending.has(first.name)).toBe(true));
    await act(async () => pending.get(first.name)!(result(first,100)));
    await waitFor(() => expect(screen.getByTestId('return-panel-probe').getAttribute('data-planet')).toBe('100'));
    view.rerender(<AstroDirectBoard chart={null} activeProfile={second} />);
    expect(screen.queryByTestId('return-panel-probe')).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:'星运工具（桌面）'}));
    expect((screen.getByRole('button',{name:'设定本命基准'}) as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect(pending.has(second.name)).toBe(true));
    await act(async () => pending.get(second.name)!(result(second,200)));
    await waitFor(() => expect(screen.getByTestId('return-panel-probe').getAttribute('data-planet')).toBe('200'));
  });

  it("旧档案的自动排盘迟到时不会覆盖新档案", async () => {
    const pending=new Map<string,(value:any)=>void>();
    vi.mocked(calculateChartNative).mockImplementation((body:any)=>new Promise(resolve=>pending.set(body.name,resolve)));
    const first=DEFAULT_PROFILES[0],second=DEFAULT_PROFILES[1];
    const result=(profile:UserProfile,lon:number)=>({kind:'astrology',name:profile.name,
      params:{date:profile.date,time:profile.time,zone:profile.zone,lat:profile.latitude,lon:profile.longitude},
      result:{chart:{objects:[{id:'Sun',lon}]}}});
    const view=render(<AstroDirectBoard chart={null} activeProfile={first}/>);
    fireEvent.click(screen.getAllByTitle(/太阳重返本命黄经返照盘/i)[0]);
    await waitFor(()=>expect(pending.has(first.name)).toBe(true));
    view.rerender(<AstroDirectBoard chart={null} activeProfile={second}/>);
    await waitFor(()=>expect(pending.has(second.name)).toBe(true));
    await act(async()=>pending.get(second.name)!(result(second,200)));
    await waitFor(()=>expect(screen.getByTestId('return-panel-probe').getAttribute('data-planet')).toBe('200'));
    await act(async()=>pending.get(first.name)!(result(first,100)));
    expect(screen.getByTestId('return-panel-probe').getAttribute('data-planet')).toBe('200');
  });

  it("自动排盘失败后允许打开本命编辑器重试", async () => {
    vi.mocked(calculateChartNative).mockRejectedValue(new Error('backend unavailable'));
    render(<AstroDirectBoard chart={null} activeProfile={DEFAULT_PROFILES[0]} />);
    fireEvent.click(screen.getByRole('button',{name:'星运工具（桌面）'}));
    expect(await screen.findByText(/自动排盘失败/)).toBeVisible();
    const edit=screen.getByRole('button',{name:'设定本命基准'}) as HTMLButtonElement;
    expect(edit.disabled).toBe(false);
    fireEvent.click(edit);
    expect(screen.getByLabelText('星运黄道模式')).toBeTruthy();
  });

  it("相同出生时间但地点不同的旧盘不能冒充选中档案", async () => {
    let finish!: (value:any)=>void;
    vi.mocked(calculateChartNative).mockImplementation(()=>new Promise(resolve=>{finish=resolve}));
    const profile=DEFAULT_PROFILES[0];
    const foreign={kind:'astrology',name:'旧地点',params:{date:profile.date,time:profile.time,
      zone:profile.zone,lat:'33s52',lon:'151e13',gender:'male'},
      result:{chart:{objects:[{id:'Sun',lon:123}]}}};
    render(<AstroDirectBoard chart={foreign} activeProfile={profile} />);
    fireEvent.click(screen.getAllByTitle(/太阳重返本命黄经返照盘/i)[0]);
    expect(screen.queryByTestId('return-panel-probe')).toBeNull();
    await waitFor(()=>expect(calculateChartNative).toHaveBeenCalled());
    await act(async()=>finish({kind:'astrology',name:profile.name,
      params:{date:profile.date,time:profile.time,zone:profile.zone,lat:profile.latitude,lon:profile.longitude},
      result:{chart:{objects:[{id:'Sun',lon:280}]}}}));
    await waitFor(()=>expect(screen.getByTestId('return-panel-probe').getAttribute('data-planet')).toBe('280'));
  });

  it("出生资料完全一致的现有星盘提供参数，但仍经原生重算", async () => {
    const profile=DEFAULT_PROFILES[0];
    const chart={kind:'astrology',name:'同地点',params:{date:'1990/01/01',time:'12:00',
      zone:'+08:00',lat:'30n00',lon:'120e00',gender:true},
      result:{chart:{objects:[{id:'Sun',lon:280}]}}};
    render(<AstroDirectBoard chart={chart} activeProfile={profile} />);
    fireEvent.click(screen.getAllByTitle(/太阳重返本命黄经返照盘/i)[0]);
    await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
      kind:'astrology',name:'同地点',fullAstrology:true,params:expect.objectContaining(chart.params),
    })));
    await waitFor(()=>expect(Number(screen.getByTestId('return-panel-probe').getAttribute('data-planet'))).toBeGreaterThan(0));
  });

  it("切换出生资料相同的不同档案时不会复用原档案命盘，重新挂载后仍如此", async () => {
    const pending = new Map<string, (value: any) => void>();
    vi.mocked(calculateChartNative).mockImplementation((body: any) =>
      new Promise(resolve => { pending.set(body.name, resolve); }));
    const first = DEFAULT_PROFILES[0];
    const second = { ...first, id: 'same-birth-2', name: '第二位' };
    const third = { ...first, id: 'same-birth-3', name: '第三位' };
    const chart = {kind:'astrology',name:'用户保存的自定义标题',
      params:{date:first.date,time:first.time,zone:first.zone,lat:first.latitude,lon:first.longitude,gender:first.gender},
      result:{chart:{objects:[{id:'Sun',lon:123}]}}};
    const result = (profile:UserProfile,lon:number) => ({kind:'astrology',name:profile.name,
      params:chart.params,result:{chart:{objects:[{id:'Sun',lon}]}}});
    const view = render(<AstroDirectBoard chart={chart} activeProfile={first} />);
    fireEvent.click(screen.getAllByTitle(/太阳重返本命黄经返照盘/i)[0]);
    expect(screen.queryByTestId('return-panel-probe')).toBeNull();
    await waitFor(()=>expect(pending.has('用户保存的自定义标题')).toBe(true));
    await act(async()=>pending.get('用户保存的自定义标题')!({...result(first,123),name:'用户保存的自定义标题'}));
    await waitFor(()=>expect(screen.getByTestId('return-panel-probe')).toHaveAttribute('data-profile-name','用户保存的自定义标题'));

    view.rerender(<AstroDirectBoard chart={chart} activeProfile={second} />);
    expect(screen.queryByTestId('return-panel-probe')).toBeNull();
    await waitFor(() => expect(pending.has(second.name)).toBe(true));
    view.rerender(<AstroDirectBoard chart={chart} activeProfile={third} />);
    await waitFor(() => expect(pending.has(third.name)).toBe(true));
    await act(async () => pending.get(second.name)!(result(second,200)));
    expect(screen.queryByTestId('return-panel-probe')).toBeNull();
    await act(async () => pending.get(third.name)!(result(third,300)));
    await waitFor(() => expect(screen.getByTestId('return-panel-probe')).toHaveAttribute('data-profile-name',third.name));

    view.unmount();
    pending.clear();
    render(<AstroDirectBoard chart={chart} activeProfile={third} chartBelongsToActiveProfile={false} />);
    fireEvent.click(screen.getAllByTitle(/太阳重返本命黄经返照盘/i)[0]);
    expect(screen.queryByTestId('return-panel-probe')).toBeNull();
    await waitFor(() => expect(pending.has(third.name)).toBe(true));
  });

  it("向宿主同步当前星运技法", async () => {
    const onActiveTechniqueChange = vi.fn();
    render(<AstroDirectBoard chart={null} activeProfile={DEFAULT_PROFILES[0]}
      onActiveTechniqueChange={onActiveTechniqueChange} />);
    expect(onActiveTechniqueChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByTitle(/太阳重返本命黄经返照盘/i)[0]);
    await waitFor(() => expect(onActiveTechniqueChange).toHaveBeenLastCalledWith('solarreturn'));
  });

  it("通过星运工具能够触发切换档案回调", async () => {
    const onSwitchProfile = vi.fn();
    const profile: UserProfile = DEFAULT_PROFILES[0];

    render(
      <AstroDirectBoard
        chart={null}
        activeProfile={profile}
        onSwitchProfile={onSwitchProfile}
      />
    );

    fireEvent.click(screen.getByRole('button',{name:'星运工具（桌面）'}));
    const switchBtn = screen.getByRole('button',{name:'切换当前档案'});
    fireEvent.click(switchBtn);

    expect(onSwitchProfile).toHaveBeenCalledTimes(1);
  });
});




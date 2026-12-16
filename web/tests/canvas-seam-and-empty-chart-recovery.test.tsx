import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { RetainedPage } from "../src/app/AppSecondaryPages";
import { EmptyChartState } from "../src/components/chart/EmptyChartState";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import { writeSharedTemporaryBirthDraft } from "../src/pages/technique/techniqueTemporaryDraft";
import { saveWorkbenchSource } from "../src/routes/workbenchSession";
import { getActiveProfile } from "../src/profile/profileManager";
import { surfaceMoodForPage } from "../src/shell/appearance";

vi.mock("../src/ResultPanel", () => ({
  ResultPanel: ({ chart }: { chart: { kind: string; name: string; params: { date?: string } } }) => (
    <div data-testid="recovered-result" data-kind={chart.kind}>
      {chart.kind} · {chart.name} · {chart.params?.date}
    </div>
  ),
}));

const WEB_ROOT = process.cwd().endsWith("web") ? process.cwd() : resolve(process.cwd(), "web");
const readWeb = (rel: string) => readFileSync(resolve(WEB_ROOT, rel), "utf8");

describe("画布通栏一致性与二级沉浸页布局契约", () => {
  it("RetainedPage 与历典/个人中心骨架不再用实底 --xy-bg 裁切外层节气渐变", () => {
    const view = render(
      <RetainedPage active>
        <div>内容</div>
      </RetainedPage>,
    );
    const wrapper = view.container.querySelector<HTMLElement>(".xy-retained-page")!;
    expect(wrapper.style.background).toBe("");
    expect(wrapper.style.isolation).toBe("isolate");
    view.unmount();

    const secondarySrc = readWeb("src/app/AppSecondaryPages.tsx");
    expect(secondarySrc).not.toContain('background: "var(--xy-bg)"');
  });

  it("典籍、验证、名人星盘、玄学史进入 studio 场域，且典籍/验证/名人星盘主区通栏去留白", () => {
    for (const page of ["chart", "planetarium", "dianji", "verify", "astrodata", "xuanshi"]) {
      expect(surfaceMoodForPage(page), `${page} 应为 studio 场域`).toBe("studio");
    }
    for (const page of ["home", "techniques", "lidian", "ai", "profile", "history"]) {
      expect(surfaceMoodForPage(page), `${page} 应保留 seasonal 场域`).toBe("seasonal");
    }

    const shellCss = readWeb("src/styles/v2/shell.css");
    expect(shellCss).toContain('.xy-retained-page[data-retained-active="false"]');
    expect(shellCss).toContain('[data-shell-page="dianji"]');
    expect(shellCss).toContain('[data-shell-page="verify"]');
    expect(shellCss).toContain('[data-shell-page="astrodata"]');

    const aiCss = readWeb("src/ai/ai-chat-layout.css");
    const aiTransitionStart = aiCss.indexOf('.xy-main[data-shell-page="ai"] > .xy-ai-transition');
    const aiTransitionBlock = aiCss.slice(aiTransitionStart, aiCss.indexOf("}", aiTransitionStart));
    expect(aiTransitionBlock).toContain("max-width: none");
  });
});

describe("EmptyChartState 竞态修复与空结果自动恢复", () => {
  let calcCalls: Array<{ kind: string; name?: string; params: Record<string, unknown> }>;

  function stubCalcFetch(delayMs = 0) {
    calcCalls = [];
    vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/modules")) return Response.json(COMPLETE_MODULE_DIRECTORY);
      if (url.endsWith("/health")) return Response.json({ coreConfigured: true, coreVersion: "test-v1" });
      if (url.endsWith("/charts/calculate") && init?.body) {
        const body = JSON.parse(String(init.body));
        calcCalls.push(body);
        if (delayMs > 0) await new Promise((resolveDelay) => setTimeout(resolveDelay, delayMs));
        return Response.json({
          kind: body.kind,
          name: body.name || "测试盘面",
          coreVersion: "test-v1",
          calculatedAt: "2026-12-12T00:00:00Z",
          params: body.params,
          result: { ok: true },
        });
      }
      return Response.json([]);
    });
  }

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    calcCalls = [];
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("刷新或直达无 viewId 的 #chart/result/astrochart 自动按当前档案排盘并替换占位历史", async () => {
    stubCalcFetch();
    history.replaceState(null, "", "/#chart/result/astrochart");
    const pushSpy = vi.spyOn(history, "pushState");

    render(<App />);

    expect(await screen.findByTestId("recovered-result")).toHaveTextContent("astrology");
    expect(screen.queryByRole("heading", { name: "尚未生成盘面" })).toBeNull();
    expect(history.state?.xuanyu?.viewId).toEqual(expect.any(String));
    expect(pushSpy).not.toHaveBeenCalled();
    pushSpy.mockRestore();
  });

  it("sessionStorage 淘汰旧 viewId 后刷新结果页会自动重算恢复，不卡空状态", async () => {
    stubCalcFetch();
    history.replaceState(
      { xuanyu: { page: "chart", step: "result", menu: "astrochart", viewId: "evicted-view-id" } },
      "",
      "/#chart/result/astrochart",
    );

    render(<App />);

    expect(await screen.findByTestId("recovered-result")).toHaveTextContent("astrology");
    expect(history.state?.xuanyu?.viewId).toBeTruthy();
    expect(history.state?.xuanyu?.viewId).not.toBe("evicted-view-id");
    expect(screen.queryByRole("heading", { name: "尚未生成盘面" })).toBeNull();
  });

  it("popstate 后紧跟同路由 hashchange 不会打断刚发起的自动重算", async () => {
    stubCalcFetch(30);
    history.replaceState(null, "", "/#home");
    render(<App />);

    act(() => {
      history.pushState(null, "", "/#chart/result/astrochart");
      window.dispatchEvent(new PopStateEvent("popstate"));
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });

    expect(await screen.findByTestId("recovered-result")).toHaveTextContent("astrology");
    expect(calcCalls.filter((c) => c.kind === "astrology")).toHaveLength(1);
    expect(screen.queryByRole("heading", { name: "尚未生成盘面" })).toBeNull();
  });

  it("曾使用临时排盘草稿时，结果页切技法不会被隐藏 TechniqueInput 同步草稿取消在途排盘", async () => {
    stubCalcFetch(25);
    const profile = getActiveProfile();
    const profileIdentity = JSON.stringify([
      profile.id, profile.date, profile.time, profile.zone,
      profile.latitude, profile.longitude, profile.gender,
      profile.cityName, profile.name, profile.isDst,
    ]);
    saveWorkbenchSource("astrology", profileIdentity, "temporary");
    writeSharedTemporaryBirthDraft({
      name: "临时命主",
      date: "1995-05-05",
      time: "08:30:00",
      zone: "+08:00",
      latitude: "31.2304",
      longitude: "121.4737",
      cityName: "上海",
      place: "上海",
      gender: "female",
    });

    history.replaceState(null, "", "/#chart/result/astrochart");
    render(<App />);

    expect(await screen.findByTestId("recovered-result")).toHaveTextContent("astrology");
    expect(screen.queryByRole("heading", { name: "尚未生成盘面" })).toBeNull();
  });

  it("EmptyChartState 无错空态支持一键立即排盘与编辑排盘资料", () => {
    const startNow = vi.fn();
    const editInput = vi.fn();
    render(
      <EmptyChartState
        calculating={false}
        moduleLabel="占星星盘"
        onStartNow={startNow}
        onEditInput={editInput}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "立即排盘" }));
    fireEvent.click(screen.getByRole("button", { name: "编辑排盘资料" }));
    expect(startNow).toHaveBeenCalledOnce();
    expect(editInput).toHaveBeenCalledOnce();
  });

  it("等待结果态的 autoStartTechnique 完成后用 replaceState 写回 viewId，不产生重复幽灵历史", async () => {
    stubCalcFetch(15);
    history.replaceState(null, "", "/#techniques");
    render(<App />);
    const pushSpy = vi.spyOn(history, "pushState");
    const replaceSpy = vi.spyOn(history, "replaceState");

    const shortcuts = await screen.findByRole("region", { name: "择象启盘" });
    fireEvent.click(within(shortcuts).getByRole("button", { name: "占星" }));

    await waitFor(() => expect(screen.getByTestId("recovered-result")).toBeVisible());
    expect(pushSpy.mock.calls).toHaveLength(1);
    expect(replaceSpy.mock.calls.length).toBeGreaterThanOrEqual(1);
    expect(history.state?.xuanyu?.viewId).toEqual(expect.any(String));
    pushSpy.mockRestore();
    replaceSpy.mockRestore();
  });
});

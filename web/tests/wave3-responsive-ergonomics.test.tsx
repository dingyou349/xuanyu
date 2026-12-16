import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import { StudioWorkspaceShell } from "../src/components/workbench/StudioWorkspaceShell";
import { TechniqueQuickFunctionsBar } from "../src/components/workbench/TechniqueQuickFunctions";
import { useVisualViewportOffset } from "../src/mobile/useVisualViewportOffset";
import { saveWorkbenchView } from "../src/routes/workbenchSession";

function ViewportOffsetHarness({ enabled }: { enabled: boolean }) {
  const open = useVisualViewportOffset(enabled);
  return <div data-testid="kb-open">{open ? "open" : "closed"}</div>;
}

class MockVisualViewport extends EventTarget {
  height: number;
  offsetTop: number;
  width: number;
  offsetLeft = 0;
  pageLeft = 0;
  pageTop = 0;
  scale = 1;

  constructor(width: number, height: number, offsetTop: number) {
    super();
    this.width = width;
    this.height = height;
    this.offsetTop = offsetTop;
  }
}

describe("Wave 3 响应式与工作台人体工学回归", () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.documentElement.style.removeProperty("--xy-kb-inset");
    document.documentElement.style.removeProperty("--drawer-keyboard-inset");
    document.documentElement.style.removeProperty("--xy-overlay-inset-bottom");
    document.documentElement.removeAttribute("data-mobile-keyboard");
  });

  it("useVisualViewportOffset 在 offsetTop > 0 时按 innerHeight - vv.height - vv.offsetTop 计算统一键盘 inset", () => {
    vi.stubGlobal("innerHeight", 844);
    const vv = new MockVisualViewport(390, 500, 128);
    vi.stubGlobal("visualViewport", vv);

    render(<ViewportOffsetHarness enabled />);

    expect(screen.getByTestId("kb-open")).toHaveTextContent("open");
    // 844 - 500 - 128 = 216（避免 iOS Safari 平移视觉视口后在底部出现悬空留白）
    expect(document.documentElement.style.getPropertyValue("--xy-kb-inset")).toBe("216px");
    expect(document.documentElement.style.getPropertyValue("--drawer-keyboard-inset")).toBe("216px");
    expect(document.documentElement.style.getPropertyValue("--xy-overlay-inset-bottom")).toBe("216px");
    expect(document.documentElement.getAttribute("data-mobile-keyboard")).toBe("open");

    act(() => {
      vv.height = 800;
      vv.offsetTop = 0;
      vv.dispatchEvent(new Event("resize"));
    });

    expect(screen.getByTestId("kb-open")).toHaveTextContent("closed");
    expect(document.documentElement.style.getPropertyValue("--xy-kb-inset")).toBe("0px");
    expect(document.documentElement.style.getPropertyValue("--drawer-keyboard-inset")).toBe("0px");
    expect(document.documentElement.style.getPropertyValue("--xy-overlay-inset-bottom")).toBe("0px");
    expect(document.documentElement.hasAttribute("data-mobile-keyboard")).toBe(false);
  });

  it("TechniqueQuickFunctionsBar 在仅有一项可见操作时正常渲染而不返回 null", () => {
    const onOpenAi = vi.fn();
    render(
      <TechniqueQuickFunctionsBar
        label="占星"
        actions={[{ id: "__quick_ai", label: "AI助手", onClick: onOpenAi }]}
      />,
    );

    const group = screen.getByRole("group", { name: "占星快捷功能" });
    expect(group).toBeInTheDocument();
    const button = screen.getByRole("button", { name: "AI助手" });
    expect(button).toBeInTheDocument();
    fireEvent.click(button);
    expect(onOpenAi).toHaveBeenCalledTimes(1);
  });

  it("StudioWorkspaceShell 外层阶段使用 <section> 而非嵌套 <main>", () => {
    const { container } = render(
      <StudioWorkspaceShell
        dataTestId="studio-shell"
        stage={<div>主盘面</div>}
        deck={<div>右栏判读</div>}
        settings={<div>参数设置</div>}
        pinnedSidebar
      />,
    );

    const shell = screen.getByTestId("studio-shell");
    expect(shell.querySelectorAll("main")).toHaveLength(0);
    const stageSection = shell.querySelector("section.xy-studio-stage-col");
    expect(stageSection).not.toBeNull();
    expect(stageSection?.getAttribute("aria-label")).toBe("盘面主舞台");
  });

  it("App 从已排盘 #chart 导航至 #lidian 再返回 #chart 时保留活动盘面会话", async () => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query,
      matches: query.includes("min-width: 1024px"),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    let calculations = 0;
    vi.stubGlobal("fetch", async (input: string) => {
      const url = String(input);
      if (url.endsWith("/modules")) return Response.json(COMPLETE_MODULE_DIRECTORY);
      if (url.endsWith("/calculate")) {
        calculations++;
        return Response.json({
          kind: "bazi",
          name: "会话保留测试盘",
          coreVersion: "test",
          calculatedAt: "2026-12-06T00:00:00Z",
          params: { date: "1992-06-15", time: "09:30:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" },
          result: { marker: "preserved-bazi" },
        });
      }
      return Response.json([]);
    });

    const restoredChart = {
      kind: "bazi",
      name: "会话保留测试盘",
      coreVersion: "test",
      calculatedAt: "2026-12-06T00:00:00Z",
      params: { date: "1992-06-15", time: "09:30:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" },
      result: {
        fourColumns: {
          year: { ganzi: "壬申", stem: { cell: "壬" }, branch: { cell: "申" } },
          month: { ganzi: "丙午", stem: { cell: "丙" }, branch: { cell: "午" } },
          day: { ganzi: "甲子", stem: { cell: "甲" }, branch: { cell: "子" } },
          hour: { ganzi: "己巳", stem: { cell: "己" }, branch: { cell: "巳" } },
        },
        dayMaster: "甲",
      },
    } as any;

    saveWorkbenchView("w3-keep-session", {
      chart: restoredChart,
      provenance: { origin: "anonymous" },
    });
    history.replaceState(
      { xuanyu: { page: "chart", step: "result", viewId: "w3-keep-session", menu: "bazi" } },
      "",
      "/#chart/result/bazi",
    );

    render(<App />);

    await waitFor(() => expect(window.location.hash).toBe("#chart/result/bazi"));
    expect(await screen.findByText(/会话保留测试盘/, {}, { timeout: 10000 })).toBeInTheDocument();

    // 导航至 #lidian：route.current 应保留原 viewId 与 step: "result"
    const topBanner = screen.getByRole("banner", { name: "顶部空间导航" });
    fireEvent.click(within(topBanner).getByRole("button", { name: "历典" }));
    await waitFor(() => expect(window.location.hash).toMatch(/^#lidian/));
    expect(history.state?.xuanyu?.viewId).toBe("w3-keep-session");
    expect(history.state?.xuanyu?.step).toBe("result");

    // 从 #lidian 返回 #chart：仍保留活动盘面与 viewId，不丢失排盘结果也不重新请求计算
    fireEvent.click(within(topBanner).getByRole("button", { name: "排盘" }));
    await waitFor(() => expect(window.location.hash).toMatch(/^#chart\/result/));
    expect(history.state?.xuanyu?.viewId).toBe("w3-keep-session");
    expect(await screen.findByText(/会话保留测试盘/)).toBeInTheDocument();
    expect(calculations).toBe(0);
  });
});

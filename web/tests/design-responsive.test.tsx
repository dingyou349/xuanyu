import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { AppShell } from "../src/shell/AppShell";
import { TechniquePage } from "../src/pages/technique/TechniquePage";
import { useMediaQuery } from "../src/hooks/useMediaQuery";

/** A MediaQueryList whose matches value can be flipped by the test. */
function controllableMedia(initial: boolean) {
  let matches = initial;
  const listeners = new Set<() => void>();
  return {
    query: {
      get matches() {
        return matches;
      },
      media: "(min-width: 1024px)",
      onchange: null,
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
      addListener: (listener: () => void) => listeners.add(listener),
      removeListener: (listener: () => void) => listeners.delete(listener),
      dispatchEvent: () => true,
    },
    set(next: boolean, emit = false) {
      matches = next;
      if (emit) listeners.forEach((listener) => listener());
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function mountShell() {
  return render(
    <AppShell
      page="home"
      onNavigate={() => {}}
      onMore={() => {}}
      moreOpen={false}
      onCloseMore={() => {}}
      onToggleSidebar={() => {}}
    >
      <div>page</div>
    </AppShell>,
  );
}

describe("共享媒体查询订阅", () => {
  it("旧 WebView 使用 addListener，卸载时释放同一个回调", () => {
    const listeners = new Set<(event: { matches: boolean }) => void>();
    const query = { matches: false, addListener: vi.fn(listener => listeners.add(listener)), removeListener: vi.fn(listener => listeners.delete(listener)) };
    vi.stubGlobal("matchMedia", () => query);
    function Probe() { return <p>{useMediaQuery("(max-width: 700px)") ? "紧凑" : "展开"}</p>; }
    const view = render(<Probe />);
    expect(screen.getByText("展开")).toBeInTheDocument();
    act(() => { query.matches = true; listeners.forEach(listener => listener({ matches: true })); });
    expect(screen.getByText("紧凑")).toBeInTheDocument();
    view.unmount();
    expect(query.removeListener).toHaveBeenCalledWith(query.addListener.mock.calls[0][0]);
    expect(listeners.size).toBe(0);
  });
});

describe("responsive shell", () => {
  it("switches between the mobile tab bar and the desktop sidebar on resize", () => {
    const media = controllableMedia(false);
    vi.stubGlobal("matchMedia", () => media.query);

    const view = mountShell();
    expect(view.container.querySelector(".xy-sidebar")).toBeNull();
    expect(view.container.querySelector(".xy-tabbar")).toBeTruthy();
    const footerMark = screen.getByRole("contentinfo").querySelector("img");
    expect(footerMark).toHaveAttribute("alt", "");
    const brandSource = footerMark!.getAttribute("src");
    expect(brandSource).toMatch(/^data:image\/svg\+xml[,;]/);
    expect(screen.getByRole("button", { name: "观象首页" }).querySelector("img")).toHaveAttribute("src", brandSource);

    act(() => {
      media.set(true);
      window.dispatchEvent(new Event("resize"));
    });
    expect(view.container.querySelector(".xy-tabbar")).toBeNull();
    expect(view.container.querySelector(".xy-sidebar")).toBeTruthy();
    expect(screen.getByRole("button", { name: "玄语首页" }).querySelector("img")).toHaveAttribute("src", brandSource);

    act(() => {
      media.set(false);
      window.dispatchEvent(new Event("resize"));
    });
    expect(view.container.querySelector(".xy-tabbar")).toBeTruthy();
    expect(view.container.querySelector(".xy-sidebar")).toBeNull();
  });

  it("keeps the sidebar collapse control reachable on desktop", () => {
    const media = controllableMedia(true);
    vi.stubGlobal("matchMedia", () => media.query);
    mountShell();
    expect(screen.getByRole("button", { name: "收起侧栏" })).toBeTruthy();
  });
});

describe("technique workbench step surface", () => {
  it("wraps both natal and direction results in the same labelled panel frame", () => {
    const { container, rerender } = render(<TechniquePage kind="astrology" label="占星" mode="natal"
      step="result" input={<div>输入</div>} result={<div>本命结果</div>} />);
    expect(container.querySelector('.xy-technique-body > .xy-panel-frame[aria-label="占星"]')).toHaveTextContent("本命结果");
    rerender(<TechniquePage kind="astrology" label="星运" mode="direction" step="result"
      input={<div>输入</div>} result={null} directionContent={<div>星运结果</div>} />);
    expect(container.querySelector('.xy-technique-body > .xy-panel-frame[aria-label="星运"]')).toHaveTextContent("星运结果");
  });
  it("marks the input/result body so CSS can widen data-heavy results", () => {
    const { container, rerender } = render(
      <TechniquePage
        kind="astrology"
        label="占星"
        mode="natal"
        step="input"
        input={<div>输入</div>}
        result={<div>结果</div>}
      />,
    );
    expect(container.querySelector(".xy-technique-body")?.getAttribute("data-step")).toBe("input");

    rerender(
      <TechniquePage
        kind="astrology"
        label="占星"
        mode="natal"
        step="result"
        input={<div>输入</div>}
        result={<div>结果</div>}
      />,
    );
    expect(container.querySelector(".xy-technique-body")?.getAttribute("data-step")).toBe("result");
  });
});

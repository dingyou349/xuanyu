import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";

function stubCompactViewport() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    matches:
      query.includes("max-width: 1023px") ||
      query.includes("max-width: 767px") ||
      query.includes("hover: none"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: () => true,
  }));
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Step 4 push-stack navigation & real history.back()", () => {
  it("hides bottom tabbar and uses real history.back() when leaving in-app /lidian/astrodata", async () => {
    stubCompactViewport();
    window.history.replaceState(null, "", "/lidian");

    const view = render(<App />);
    expect(view.container.querySelector(".xy-mobile-bar")).toBeInTheDocument();
    expect(view.container.querySelector(".xy-tabbar")).toBeNull();

    fireEvent.click(await screen.findByText("日读典藏"));
    const astrodataEntry = await screen.findByRole("button", { name: /名人星盘数据库/ });
    fireEvent.click(astrodataEntry);

    await waitFor(() => {
      expect(window.location.pathname).toBe("/lidian/astrodata");
    });
    expect(document.documentElement.getAttribute("data-shell-stack")).toBe("push");
    expect(view.container.querySelector(".xy-shell.is-push-stack")).toBeInTheDocument();
    expect(view.container.querySelector(".xy-tabbar")).toBeNull();

    const backSpy = vi.spyOn(window.history, "back");
    const backBtn = await screen.findByRole("button", { name: "返回历典" });
    fireEvent.click(backBtn);
    expect(backSpy).toHaveBeenCalledTimes(1);
  });

  it("renders single compact topbar + edge swipe strip on deep-linked #astrodata and falls back to #lidian", async () => {
    stubCompactViewport();
    window.history.replaceState(null, "", "/lidian/astrodata");

    const backSpy = vi.spyOn(window.history, "back");
    const view = render(<App />);

    expect(view.container.querySelector(".xy-tabbar")).toBeNull();
    expect(view.container.querySelector(".xy-mobile-bar")).toBeNull();
    expect(view.container.querySelector(".xy-mobile-topbar")).toBeInTheDocument();
    expect(screen.getByTestId("astrodata-edge-swipe-strip")).toBeInTheDocument();

    const backBtn = await screen.findByRole("button", { name: "返回历典" });
    fireEvent.click(backBtn);

    expect(backSpy).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(window.location.pathname).toBe("/lidian");
    });
  });

  it("pops in-app navigation stack from #chart when xuanyuCanBack is set and falls back to #techniques on deep link", async () => {
    stubCompactViewport();
    window.history.replaceState(null, "", "/home");
    window.history.pushState({ xuanyuCanBack: true }, "", "/chart");

    const backSpy = vi.spyOn(window.history, "back");
    const { unmount } = render(<App />);

    const backBtn = await screen.findByRole("button", { name: "返回技法" });
    fireEvent.click(backBtn);
    expect(backSpy).toHaveBeenCalledTimes(1);
    unmount();

    // Deep-linked #chart without in-app history falls back to #techniques
    backSpy.mockClear();
    window.history.replaceState(null, "", "/chart");
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "返回技法" }));
    expect(backSpy).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(window.location.pathname).toBe("/techniques");
    });
  });
});

import { describe, it, expect, vi, beforeEach } from "vitest";
import { render } from "@testing-library/react";
import App from "../src/App";

describe("新设计系统外壳", () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, "", "/home");
    document.documentElement.removeAttribute("data-theme");
    document.body.removeAttribute("data-theme");
  });

  it("默认应用松墨主题与新 AppShell，不再渲染旧液态玻璃光球", async () => {
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.endsWith("/modules")) {
        return Response.json([
          { kind: "astrology", label: "占星星盘", group: "基础排盘", optionFields: [] },
          { kind: "bazi", label: "四柱八字", group: "基础排盘", optionFields: [] },
        ]);
      }
      return Response.json({ coreConfigured: true });
    });

    const { container } = render(<App />);

    expect(document.documentElement.getAttribute("data-theme")).toBe("ink");
    expect(container.querySelector(".xy-shell")).not.toBeNull();
    expect(container.querySelector(".xy-tabbar")).not.toBeNull();
    expect(container.querySelector(".liquid-glass-orb")).toBeNull();
    expect(container.querySelector(".liquid-glass-ambient-stage")).toBeNull();
  });
});

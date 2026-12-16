import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import GeoCoordModal from "../src/planetarium/geoCoordModal";
import { InverseBaziTool, BaziPatternTool } from "../src/tools/BaziTools";
import { VerifyWorkspace } from "../src/verify/VerifyWorkspace";
import { useAppTheme } from "../src/app/useAppThemeAndTasks";

afterEach(cleanup);

const WEB_DIR = path.resolve(__dirname, "..");
const REPO_DIR = path.resolve(WEB_DIR, "..");

describe("Wave 5 · Secondary Workspaces, Apple Spatial Liquid Glass & Site Sync", () => {
  it("GeoCoordModal allows typing negative southern/western coordinates and validates range", () => {
    const onOk = vi.fn();
    render(
      <GeoCoordModal lat={39.9} lng={116.4} onOk={onOk}>
        <button type="button">选择观测地</button>
      </GeoCoordModal>,
    );
    fireEvent.click(screen.getByRole("button", { name: "选择观测地" }));
    const latInput = screen.getByLabelText(/^纬度/) as HTMLInputElement;
    const lngInput = screen.getByLabelText(/^经度/) as HTMLInputElement;

    fireEvent.change(latInput, { target: { value: "-" } });
    expect(latInput.value).toBe("-");
    fireEvent.change(latInput, { target: { value: "-33.8688" } });
    fireEvent.change(lngInput, { target: { value: "-151.2093" } });
    fireEvent.click(screen.getByRole("button", { name: "应用此观测地" }));

    expect(onOk).toHaveBeenCalledWith(expect.objectContaining({ lat: -33.8688, lng: -151.2093 }));
  });

  it("GeoCoordModal rejects out-of-range coordinates with an alert instead of silently clamping to 0", () => {
    const onOk = vi.fn();
    render(
      <GeoCoordModal lat={39.9} lng={116.4} onOk={onOk}>
        <button type="button">选择观测地</button>
      </GeoCoordModal>,
    );
    fireEvent.click(screen.getByRole("button", { name: "选择观测地" }));
    fireEvent.change(screen.getByLabelText(/^纬度/), { target: { value: "95" } });
    fireEvent.click(screen.getByRole("button", { name: "应用此观测地" }));

    expect(onOk).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("-90");
  });

  it("VerifyWorkspace renders 3-pane mobile switcher and collapsible statistical audit disclosure", () => {
    render(<VerifyWorkspace />);
    const switcher = screen.getByTestId("verify-mobile-pane-switch");
    expect(within(switcher).getByText(/断语库/)).toBeInTheDocument();
    expect(within(switcher).getByText("编辑命题")).toBeInTheDocument();
    expect(within(switcher).getByText("裁决证据")).toBeInTheDocument();
    const statsBanner = screen.getByTestId("verify-library-stats");
    expect(within(statsBanner).getByText("统计检验与审计详情")).toBeInTheDocument();
  });

  it("PatternEditor uses modern Selection/Range formatting without deprecated document.execCommand", () => {
    const source = readFileSync(path.join(WEB_DIR, "src/tools/BaziTools.tsx"), "utf8");
    expect(source).not.toContain("execCommand");
    render(<BaziPatternTool />);
    expect(screen.getByRole("textbox", { name: "描述" })).toBeInTheDocument();
  });

  it("InverseBaziTool exposes copy and chart-apply actions in source", () => {
    const source = readFileSync(path.join(WEB_DIR, "src/tools/BaziTools.tsx"), "utf8");
    expect(source).toContain("用此时刻排盘");
    expect(source).toContain("copyToClipboard");
    render(<InverseBaziTool />);
    expect(screen.getByRole("button", { name: "查找" })).toBeInTheDocument();
  });

  it("retires solid-glass-adapter.css, prunes dead .xy-sidebar rules, and defines canonical radius/font tokens", () => {
    expect(existsSync(path.join(WEB_DIR, "src/styles/v2/solid-glass-adapter.css"))).toBe(false);
    const tokensCss = readFileSync(path.join(WEB_DIR, "src/styles/v2/tokens.css"), "utf8");
    expect(tokensCss).toContain("--xy-radius-control: 8px");
    expect(tokensCss).toContain("--xy-radius-card: 12px");
    expect(tokensCss).toContain("--xy-radius-panel: 16px");
    expect(tokensCss).toContain("--xy-radius-sheet: 24px");
    expect(tokensCss).toContain('"Noto Serif SC Variable"');
    expect(tokensCss).toContain("--xy-font-serif: var(--xy-font-display);");
    const shellCss = readFileSync(path.join(WEB_DIR, "src/styles/v2/shell.css"), "utf8");
    expect(shellCss).not.toMatch(/^\.xy-sidebar\s*\{/m);
    const dianjiWorkspace = readFileSync(path.join(WEB_DIR, "src/dianji/DianJiWorkspace.tsx"), "utf8");
    expect(dianjiWorkspace).toContain("catalog={catalog}");
    const xuanshiView = readFileSync(path.join(WEB_DIR, "src/xuanshi/XuanShiView.tsx"), "utf8");
    expect(xuanshiView).toContain("重新载入");
    expect(xuanshiView).not.toContain("xuanshi-mobile-pills");
  });

  it("syncs site/ snow/paper/ink theme cleanly into web/ via localStorage and URL query", () => {
    localStorage.clear();
    localStorage.setItem("xuanyu-site-theme", "snow");
    const { result } = renderHook(() => useAppTheme());
    expect(result.current.theme).toBe("paper");
    expect(result.current.paperTone).toBe("snow");
    expect(localStorage.getItem("xuanyu-site-theme")).toBe("snow");

    const siteThemeSource = readFileSync(path.join(REPO_DIR, "site/src/theme.tsx"), "utf8");
    expect(siteThemeSource).toContain("xuanyu-theme");
    expect(siteThemeSource).toContain("xuanyu.paper.tone");
    const siteHeaderSource = readFileSync(path.join(REPO_DIR, "site/src/components/SiteHeader.tsx"), "utf8");
    expect(siteHeaderSource).toContain("site-menu-open");
  });
});

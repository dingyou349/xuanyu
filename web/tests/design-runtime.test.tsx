import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/api", () => ({ publicApi: vi.fn() }));

import { publicApi } from "../src/api";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/moduleForm/completeModuleDirectory";
import { CatalogProvider, useCatalog } from "../src/runtime/CatalogProvider";
import { ThemeProvider, useTheme } from "../src/runtime/ThemeProvider";
import {
  ToastProvider as RuntimeToastProvider,
  useToast,
} from "../src/runtime/ToastProvider";

const publicApiMock = vi.mocked(publicApi);

function ThemeProbe() {
  const { theme, setTheme } = useTheme();
  return <button onClick={() => setTheme("paper")}>{theme}</button>;
}

function CatalogProbe() {
  const { modules, notice, loading } = useCatalog();
  return (
    <div>
      <span data-testid="catalog-count">{modules.length}</span>
      <span data-testid="catalog-notice">{notice}</span>
      <span data-testid="catalog-standalone">
        {modules.some((module) => module.kind === "suzhan") ? "yes" : "no"}
      </span>
      <span data-testid="catalog-loading">{loading ? "yes" : "no"}</span>
    </div>
  );
}

function ToastProbe() {
  const toast = useToast();
  return <button onClick={() => toast("已保存")}>触发</button>;
}

describe("runtime", () => {
  beforeEach(() => {
    publicApiMock.mockReset();
    localStorage.clear();
  });

  it("applies and switches theme", () => {
    render(
      <ThemeProvider initial="ink">
        <ThemeProbe />
      </ThemeProvider>,
    );
    expect(screen.getByRole("button")).toHaveTextContent("ink");
    expect(document.documentElement.getAttribute("data-theme")).toBe("ink");

    fireEvent.click(screen.getByRole("button"));

    expect(screen.getByRole("button")).toHaveTextContent("paper");
    expect(document.documentElement.getAttribute("data-theme")).toBe("paper");
  });

  it("keeps the complete directory when /modules fails", async () => {
    publicApiMock.mockRejectedValueOnce(new Error("offline"));

    render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("catalog-loading")).toHaveTextContent("no"),
    );
    expect(screen.getByTestId("catalog-count")).toHaveTextContent(
      String(COMPLETE_MODULE_DIRECTORY.length),
    );
    expect(COMPLETE_MODULE_DIRECTORY.length).toBeGreaterThan(3);
    expect(screen.getByTestId("catalog-notice")).toHaveTextContent("内置完整目录");
  });

  it("merges client standalone modules when /modules succeeds", async () => {
    publicApiMock.mockResolvedValueOnce([
      {
        kind: "astrology",
        label: "占星星盘",
        group: "基础排盘",
        description: "出生星盘与行星位置",
        coverage: "complete-core",
        optionFields: [],
      },
      {
        kind: "bazi",
        label: "四柱八字",
        group: "基础排盘",
        description: "四柱、运势与完整核心数据",
        coverage: "complete-core",
        optionFields: [],
      },
      {
        kind: "ziwei",
        label: "紫微斗数",
        group: "基础排盘",
        description: "十二宫与星曜数据",
        coverage: "complete-core",
        optionFields: [],
      },
    ]);

    render(
      <CatalogProvider>
        <CatalogProbe />
      </CatalogProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("catalog-loading")).toHaveTextContent("no"),
    );
    expect(Number(screen.getByTestId("catalog-count").textContent)).toBeGreaterThan(3);
    expect(screen.getByTestId("catalog-standalone")).toHaveTextContent("yes");
    expect(screen.getByTestId("catalog-notice")).toBeEmptyDOMElement();
  });

  it("re-exports the design ToastProvider", () => {
    render(
      <RuntimeToastProvider>
        <ToastProbe />
      </RuntimeToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "触发" }));
    expect(screen.getByRole("status")).toHaveTextContent("已保存");
  });
});

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { ElectionPanel } from "../src/renderers/election/ElectionPanel";

const oracle = JSON.parse(readFileSync(path.resolve(process.cwd(), "tests/fixtures/election-original-source-oracle.json"), "utf8"));
const chart = { kind: "astrology", result: oracle.charts.c1 };
afterEach(cleanup);

describe("择日页签键盘操作", () => {
  it("判定页签支持方向键、首尾跳转并同步判读", () => {
    render(<ElectionPanel chart={chart} />);
    const overall = screen.getByRole("tab", { name: "总评" });
    const flags = screen.getByRole("tab", { name: "红线" });
    overall.focus();
    expect(overall).toHaveAttribute("tabindex", "0");
    expect(flags).toHaveAttribute("tabindex", "-1");
    fireEvent.keyDown(overall, { key: "ArrowRight" });
    expect(flags).toHaveFocus();
    expect(flags).toHaveAttribute("aria-selected", "true");
    const panel = screen.getByRole("tabpanel", { name: "红线" });
    expect(flags).toHaveAttribute("aria-controls", panel.id);
    expect(screen.getByLabelText("择日红线")).toBeVisible();
    fireEvent.keyDown(flags, { key: "End" });
    const advice = screen.getByRole("tab", { name: "建议" });
    expect(advice).toHaveFocus();
    expect(screen.getByLabelText("择日建议")).toBeVisible();
    fireEvent.keyDown(advice, { key: "Home" });
    expect(overall).toHaveFocus();
    expect(screen.getByLabelText("择日总评")).toBeVisible();
  });

  it("表格速查也能通过键盘切页并显示对应表格", () => {
    render(<ElectionPanel chart={chart} />);
    fireEvent.click(screen.getByRole("button", { name: /表格速查/ }));
    const first = screen.getByRole("tab", { name: "世界盘" });
    first.focus();
    fireEvent.keyDown(first, { key: "End" });
    const last = screen.getByRole("tab", { name: "埃及凶日" });
    expect(last).toHaveFocus();
    expect(last).toHaveAttribute("aria-selected", "true");
    const panel = screen.getByRole("tabpanel", { name: "埃及凶日" });
    expect(last).toHaveAttribute("aria-controls", panel.id);
    expect(panel).toHaveTextContent("1 月");
    fireEvent.keyDown(last, { key: "ArrowRight" });
    expect(first).toHaveFocus();
    expect(first).toHaveAttribute("aria-selected", "true");
  });
});

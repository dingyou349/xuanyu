import { fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Sidebar } from "../src/shell/Sidebar";
import { MoreSheet } from "../src/shell/MoreSheet";

afterEach(() => {
  localStorage.removeItem("horosa.ui.script");
});

describe("v3.12 interface language entry points", () => {
  it("offers the desktop language choice and saves the selected script", async () => {
    render(<Sidebar page="home" onNavigate={() => {}} />);
    const language = screen.getByRole("radiogroup", { name: "界面语言" });
    fireEvent.click(within(language).getByRole("radio", { name: "繁體" }));
    await waitFor(() => expect(localStorage.getItem("horosa.ui.script")).toBe("hant"));
    expect(within(language).getByRole("radio", { name: "繁體" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(within(language).getByRole("radio", { name: "简体" }));
    await waitFor(() => expect(localStorage.getItem("horosa.ui.script")).toBe("hans"));
  });

  it("offers the same language choice in the mobile more sheet", () => {
    render(<MoreSheet open onClose={() => {}} onNavigate={() => {}} />);
    const language = screen.getByRole("radiogroup", { name: "界面语言" });
    expect(within(language).getByRole("radio", { name: "简体" })).toHaveAttribute("aria-checked", "true");
    expect(within(language).getByRole("radio", { name: "繁體" })).toBeEnabled();
  });

  it("keeps the language action available on the collapsed desktop rail", () => {
    render(<Sidebar page="home" collapsed onNavigate={() => {}} />);
    expect(screen.getByRole("button", { name: "切换为繁体" })).toBeEnabled();
  });
});

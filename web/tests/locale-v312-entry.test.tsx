import { fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MoreSheet } from "../src/shell/MoreSheet";

afterEach(() => {
  localStorage.removeItem("horosa.ui.script");
});

describe("v3.12 interface language entry points", () => {
  it("offers the language choice in the mobile more sheet and persists script", async () => {
    render(<MoreSheet open onClose={() => {}} onNavigate={() => {}} />);
    const language = screen.getByRole("radiogroup", { name: "界面语言" });
    expect(within(language).getByRole("radio", { name: "简体" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(within(language).getByRole("radio", { name: "繁體" }));
    await waitFor(() => expect(localStorage.getItem("horosa.ui.script")).toBe("hant"));
    fireEvent.click(within(language).getByRole("radio", { name: "简体" }));
    await waitFor(() => expect(localStorage.getItem("horosa.ui.script")).toBe("hans"));
  });
});

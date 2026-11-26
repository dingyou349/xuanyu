import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import { ArchivePanel } from "../src/archive/ArchivePanel";
import { getSessionGeneration } from "../src/api";

vi.mock("../src/cloudCapabilities", () => ({ cloudArchivesEnabled: () => true }));

beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  localStorage.clear();
});

it("connects archive location tabs and changes the active location with arrow keys", async () => {
  render(<ArchivePanel session={null} generation={getSessionGeneration()} onLogin={vi.fn()}
    onOpen={vi.fn()} onSave={vi.fn()} />);
  const tabs = screen.getByRole("tablist", { name: "档案位置" });
  const local = within(tabs).getByRole("tab", { name: "本地" });
  const cloud = within(tabs).getByRole("tab", { name: "云端" });
  for (const tab of [local, cloud]) {
    expect(document.getElementById(tab.getAttribute("aria-controls")!)).toHaveAttribute("role", "tabpanel");
  }
  expect(screen.getByRole("tabpanel")).toHaveAttribute("id", local.getAttribute("aria-controls"));
  local.focus();
  fireEvent.keyDown(local, { key: "ArrowRight" });
  await waitFor(() => expect(cloud).toHaveFocus());
  expect(cloud).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", cloud.id);
  fireEvent.keyDown(cloud, { key: "Home" });
  await waitFor(() => expect(local).toHaveFocus());
  expect(local).toHaveAttribute("aria-selected", "true");
});

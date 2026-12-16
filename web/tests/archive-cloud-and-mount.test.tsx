import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pairComputationSignature } from "../src/ai/pairContext";
import { useProgressionDateRevision } from "../src/ai/useProgressionDateRevision";
import { saveUranianDisplay } from "../src/ai/original/astro/UranianDialStyle";
import { ArchivePanel } from "../src/archive/ArchivePanel";
import { getSessionGeneration } from "../src/api";

vi.mock("../src/storage/serviceStorage", () => ({
  getLocalStorageIdentity: () => "test",
  getLocalStorageMode: () => "indexeddb",
  probeLocalStorage: vi.fn(async () => false),
}));
vi.mock("../src/cloudCapabilities", () => ({ cloudArchivesEnabled: () => true }));

const source = { id: "synthetic", params: { date: "2000-01-01", time: "12:34:56", zone: "+08:00", lat: "26n04", lon: "119e19" } };

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("indexedDB", new IDBFactory());
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("量化盘叠盘档案变更", () => {
  it("成功保存、更新、删除或恢复档案后使预览重算，失败不发送变更", async () => {
    saveUranianDisplay({ showComposite: true, synastryPeople: ["lib:synthetic-partner"] });
    const { result: revision, unmount } = renderHook(() => useProgressionDateRevision(source, null, ["germany"]));
    const { archiveRepository } = await import("../src/archive/repository");
    const initial = pairComputationSignature(source, null, ["germany"]);
    let record: any;
    await act(async () => {
      record = await archiveRepository.saveLocal({
        kind: "bazi", name: "合成档案",
        params: { ...source.params, lat: 26, lon: 119, latitude: 26, longitude: 119, gender: "male" },
        result: { seed: 17 }, coreVersion: "fixture", calculatedAt: "2026-01-01T00:00:00Z",
      });
    });
    expect(revision.current).toBeGreaterThan(0);
    expect(pairComputationSignature(source, null, ["germany"])).not.toBe(initial);
    const afterSave = pairComputationSignature(source, null, ["germany"]);
    await act(async () => { await archiveRepository.updateLocal(record.id, { notes: "已修改" }); });
    expect(pairComputationSignature(source, null, ["germany"])).not.toBe(afterSave);
    await act(async () => { await archiveRepository.deleteLocal(record.id); });
    const afterDelete = pairComputationSignature(source, null, ["germany"]);
    await act(async () => { await archiveRepository.restoreLocal(record.id); });
    expect(pairComputationSignature(source, null, ["germany"])).not.toBe(afterDelete);
    const beforeFailure = pairComputationSignature(source, null, ["germany"]);
    await expect(archiveRepository.deleteLocal("invalid")).rejects.toThrow();
    expect(pairComputationSignature(source, null, ["germany"])).toBe(beforeFailure);
    unmount();
  });

  it("其他标签页的档案变更与返回页面都会使叠盘上下文失效", () => {
    saveUranianDisplay({ showDavison: true, synastryPeople: ["lib:synthetic-partner"] });
    const { result: revision, unmount } = renderHook(() => useProgressionDateRevision(source, null, ["germany"]));
    const initial = pairComputationSignature(source, null, ["germany"]);
    act(() => {
      localStorage.setItem("xuanyu.archive.revision.v1", "remote-edit");
      window.dispatchEvent(new StorageEvent("storage", { key: "xuanyu.archive.revision.v1", newValue: "remote-edit" }));
    });
    expect(revision.current).toBeGreaterThan(0);
    expect(pairComputationSignature(source, null, ["germany"])).not.toBe(initial);
    const afterStorage = pairComputationSignature(source, null, ["germany"]);
    act(() => window.dispatchEvent(new Event("focus")));
    expect(pairComputationSignature(source, null, ["germany"])).not.toBe(afterStorage);
    unmount();
  });
});

describe("archive panel navigation", () => {
  it("connects archive location tabs and changes the active location with arrow keys", async () => {
    render(<ArchivePanel session={null} generation={getSessionGeneration()} onLogin={vi.fn()} onOpen={vi.fn()} onSave={vi.fn()} />);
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
});

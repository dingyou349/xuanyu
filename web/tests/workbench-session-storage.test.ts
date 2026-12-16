import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Chart } from "../src/types";
import {
  clearCloudWorkbenchViews, clearWorkbenchDraft, loadWorkbenchDraft, loadWorkbenchView,
  saveWorkbenchDraft, saveWorkbenchView,
} from "../src/routes/workbenchSession";

const prefix = "xuanyu.workbench.view.v1.";
const chart = (name: string): Chart => ({
  kind: "astrology", name, coreVersion: "test", calculatedAt: "2026-11-03T00:00:00Z",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" },
  result: { marker: name },
} as Chart);
const anonymous = (name: string) => ({ chart: chart(name), provenance: { origin: "anonymous" as const } });

beforeEach(() => sessionStorage.clear());
afterEach(() => { vi.restoreAllMocks(); sessionStorage.clear(); });

describe("工作台会话存储", () => {
  it("恢复结果时保留所属档案身份，供星运校验参数来源", () => {
    const view = { ...anonymous("本命盘"), profileKey: "profile-A|1990-01-01" };
    expect(saveWorkbenchView("radix", view)).toBe(true);
    expect(loadWorkbenchView("radix", undefined, 0)).toEqual(view);
    const cloud = { ...view, provenance: { origin: "cloud" as const, id: "c1", userId: "A", generation: 1 } };
    expect(saveWorkbenchView("cloud-radix", cloud)).toBe(true);
    expect(loadWorkbenchView("cloud-radix", "A", 2)).toEqual({ ...cloud, provenance: { ...cloud.provenance, generation: 2 } });
    expect(loadWorkbenchView("cloud-radix", "B", 2)).toBeNull();
  });

  it("旧视图不补造档案身份，畸形身份字段不参与来源校验", () => {
    for (const profileKey of [undefined, null, 42, {}, []]) {
      sessionStorage.setItem(prefix + "legacy", JSON.stringify({ ...anonymous("旧盘"), profileKey }));
      expect(loadWorkbenchView("legacy", undefined, 0)).toEqual(anonymous("旧盘"));
    }
  });

  it("只保留最近四张视图，不影响其他存储", () => {
    sessionStorage.setItem("other-feature", "keep");
    for (let n = 1; n <= 5; n++) expect(saveWorkbenchView(String(n), anonymous(`盘${n}`))).toBe(true);
    expect(loadWorkbenchView("1", undefined, 0)).toBeNull();
    expect(loadWorkbenchView("5", undefined, 0)?.chart.name).toBe("盘5");
    expect(sessionStorage.getItem("other-feature")).toBe("keep");
  });

  it("空间不足时只清除旧视图，再尝试保存", () => {
    expect(saveWorkbenchView("old", anonymous("旧盘"))).toBe(true);
    sessionStorage.setItem("other-feature", "keep");
    const original = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === prefix + "new" && this.getItem(prefix + "old")) throw new DOMException("quota", "QuotaExceededError");
      return original.call(this, key, value);
    });
    expect(saveWorkbenchView("new", anonymous("新盘"))).toBe(true);
    expect(loadWorkbenchView("old", undefined, 0)).toBeNull();
    expect(loadWorkbenchView("new", undefined, 0)?.chart.name).toBe("新盘");
    expect(sessionStorage.getItem("other-feature")).toBe("keep");
  });

  it("损坏的记录与其他档案的草稿不会被恢复", () => {
    sessionStorage.setItem(prefix + "broken", "{");
    sessionStorage.setItem(prefix + "invalid", JSON.stringify({ chart: { kind: "astrology" }, provenance: { origin: "anonymous" } }));
    expect(loadWorkbenchView("broken", undefined, 0)).toBeNull();
    expect(loadWorkbenchView("invalid", undefined, 0)).toBeNull();
    saveWorkbenchDraft("synastry", "profile-A", { secondDate: "1985-04-17" });
    expect(loadWorkbenchDraft("synastry", "profile-A")).toEqual({ secondDate: "1985-04-17" });
    expect(loadWorkbenchDraft("synastry", "profile-B")).toEqual({});
    expect(loadWorkbenchDraft("astrology", "profile-A")).toEqual({});
  });

  it("同一档案的技法草稿各自保留，并兼容旧版单条草稿", () => {
    sessionStorage.setItem("xuanyu.workbench.draft.v1", JSON.stringify({ kind: "astrology", profile: "profile-A", values: { date: "1990-01-01" } }));
    expect(loadWorkbenchDraft("astrology", "profile-A")).toEqual({ date: "1990-01-01" });
    saveWorkbenchDraft("chart3d", "profile-A", { "option.center": "helio" });
    saveWorkbenchDraft("secondary", "profile-A", { "option.targetDate": "2026-11-04" });
    expect(loadWorkbenchDraft("astrology", "profile-A")).toEqual({ date: "1990-01-01" });
    expect(loadWorkbenchDraft("chart3d", "profile-A")).toEqual({ "option.center": "helio" });
    expect(loadWorkbenchDraft("secondary", "profile-A")).toEqual({ "option.targetDate": "2026-11-04" });
    expect(loadWorkbenchDraft("chart3d", "profile-B")).toEqual({});
    clearWorkbenchDraft();
    expect(loadWorkbenchDraft("astrology", "profile-A")).toEqual({});
    expect(loadWorkbenchDraft("chart3d", "profile-A")).toEqual({});
  });

  it("空间不足时只淘汰旧草稿，保留其他功能数据", () => {
    saveWorkbenchDraft("astrology", "profile-A", { date: "1990-01-01" });
    sessionStorage.setItem("other-feature", "keep");
    const original = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === "xuanyu.workbench.draft.v1" && value.includes('"kind":"astrology"') && value.includes('"kind":"chart3d"')) {
        throw new DOMException("quota", "QuotaExceededError");
      }
      return original.call(this, key, value);
    });
    saveWorkbenchDraft("chart3d", "profile-A", { "option.center": "helio" });
    expect(loadWorkbenchDraft("astrology", "profile-A")).toEqual({});
    expect(loadWorkbenchDraft("chart3d", "profile-A")).toEqual({ "option.center": "helio" });
    expect(sessionStorage.getItem("other-feature")).toBe("keep");
  });

  it("云端视图只属于原账号，清除云视图时保留匿名视图", () => {
    const cloud = { chart: chart("私有盘"), provenance: { origin: "cloud" as const, id: "cloud-1", userId: "A", generation: 1 } };
    expect(saveWorkbenchView("cloud", cloud)).toBe(true);
    expect(saveWorkbenchView("anon", anonymous("匿名盘"))).toBe(true);
    expect(loadWorkbenchView("cloud", "B", 2)).toBeNull();
    expect(loadWorkbenchView("cloud", "A", 3)?.provenance).toEqual({ origin: "cloud", id: "cloud-1", userId: "A", generation: 3 });
    clearCloudWorkbenchViews();
    expect(loadWorkbenchView("cloud", "A", 4)).toBeNull();
    expect(loadWorkbenchView("anon", undefined, 0)?.chart.name).toBe("匿名盘");
  });

  it("存储被禁用时安全降级", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(saveWorkbenchView("x", anonymous("盘"))).toBe(false);
    expect(loadWorkbenchView("x", undefined, 0)).toBeNull();
    expect(() => saveWorkbenchDraft("astrology", "profile", { date: "1990-01-01" })).not.toThrow();
    expect(loadWorkbenchDraft("astrology", "profile")).toEqual({});
  });
});

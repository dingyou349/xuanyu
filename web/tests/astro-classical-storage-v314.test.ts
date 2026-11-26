import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as storage from "../src/renderers/astroClassical/safeStorage.js";
import * as acgStorage from "../src/platform/acg/safeStorage.js";
import { classifyStorageKey } from "../src/renderers/astroClassical/storageKeyRegistry.js";
import { derivedWholeSignLabelOf, resolveHouseSystem } from "../src/renderers/astroClassical/wholeSignRulers.js";
import * as AstroConst from "../src/renderers/astroClassical/astroConst.js";
import { CLASSICAL_PARAM_SPEC } from "../src/renderers/astroClassical/classicalParamSpec.js";

const userKey = "horosa.lc.lifeEvents.v1";
const corrupt = '{"events":unfinished';
const archiveKeys = () => Object.keys(localStorage).filter((key) => key.startsWith("horosa.corrupt."));

beforeEach(() => {
  localStorage.clear();
  storage.__resetCorruptUnarchivedForTests();
});
afterEach(() => vi.restoreAllMocks());

describe("3.14 古典共享存储", () => {
  it("读取损坏的用户数据前先保存原串，之后的新值不会覆盖这份原串", () => {
    localStorage.setItem(userKey, corrupt);
    expect(storage.safeJsonParseFromStorage(userKey)).toBeNull();
    expect(archiveKeys()).toHaveLength(1);
    expect(localStorage.getItem(archiveKeys()[0])).toBe(corrupt);
    expect(storage.safeLocalStorageSet(userKey, "[]")).toBe(true);
    expect(localStorage.getItem(userKey)).toBe("[]");
    expect(localStorage.getItem(archiveKeys()[0])).toBe(corrupt);
  });

  it("留档撞配额时保留原串及现有挂载，拒绝覆盖，腾出空间后可以再保存", () => {
    localStorage.setItem(userKey, corrupt);
    localStorage.setItem("horosa.ai.snapshot.astro.v1", "current mount");
    const set = Storage.prototype.setItem;
    const quota = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
      if (key.startsWith("horosa.corrupt.")) throw new DOMException("full", "QuotaExceededError");
      return set.call(this, key, value);
    });
    expect(storage.safeJsonParseFromStorage(userKey)).toBeNull();
    expect(localStorage.getItem(userKey)).toBe(corrupt);
    expect(localStorage.getItem("horosa.ai.snapshot.astro.v1")).toBe("current mount");
    expect(storage.safeLocalStorageSet(userKey, "[]")).toBe(false);
    expect(localStorage.getItem(userKey)).toBe(corrupt);
    quota.mockRestore();
    expect(storage.safeLocalStorageSet(userKey, "[]")).toBe(true);
    expect(localStorage.getItem(userKey)).toBe("[]");
    expect(archiveKeys().map((key) => localStorage.getItem(key))).toEqual([corrupt]);
  });

  it("常规清理按注册表清可再生缓存，保留挂载、租约、会话身份及设置", () => {
    const values = {
      "horosa.guadesc.cache.sample": "rebuildable",
      ziweiSessionTables: "rebuildable tables",
      "horosa.ai.snapshot.astro.v1": "mounted",
      "horosa.ai.tasks.scheduler.lease": "lease",
      "horosa.ai.window.id": "session identity",
      "horosa.astro.details.v1": "settings",
    };
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
    expect(storage.clearRecoverableCaches()).toBe(2);
    expect(localStorage.getItem("horosa.guadesc.cache.sample")).toBeNull();
    expect(localStorage.getItem("ziweiSessionTables")).toBeNull();
    for (const key of Object.keys(values).slice(2)) expect(localStorage.getItem(key), key).toBe(values[key as keyof typeof values]);
    storage.purgeQuotaEmergency();
    expect(localStorage.getItem("horosa.ai.snapshot.astro.v1")).toBeNull();
    expect(localStorage.getItem("horosa.ai.tasks.scheduler.lease")).toBe("lease");
    expect(localStorage.getItem("horosa.astro.details.v1")).toBe("settings");
  });

  it("第二档配额重试能腾出挂载缓存，保留用户设置", () => {
    const key = "horosa.astro.details.v1";
    localStorage.setItem("horosa.ai.snapshot.astro.v1", "large mount");
    localStorage.setItem(key, "old settings");
    const set = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, target, value) {
      if (target === key && this.getItem("horosa.ai.snapshot.astro.v1")) throw new DOMException("full", "QuotaExceededError");
      return set.call(this, target, value);
    });
    expect(storage.safeLocalStorageSet(key, "new settings")).toBe(true);
    expect(localStorage.getItem(key)).toBe("new settings");
    expect(localStorage.getItem("horosa.ai.snapshot.astro.v1")).toBeNull();
  });

  it("地图入口也遵守古典入口设置的损坏原串保护", () => {
    localStorage.setItem(userKey, corrupt);
    const set = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
      if (key.startsWith("horosa.corrupt.")) throw new DOMException("full", "QuotaExceededError");
      return set.call(this, key, value);
    });
    expect(storage.safeJsonParseFromStorage(userKey)).toBeNull();
    expect(acgStorage.safeLocalStorageSet(userKey, "[]")).toBe(false);
    expect(localStorage.getItem(userKey)).toBe(corrupt);
  });

  it("迁移注册表后仍登记移动端新增的设置键", () => {
    for (const key of ["draconic.settings.v1", "suzhan.settings.v1", "astro.details.v1", "direction.timeLords.v314", "transform.settings.v1", "zodiacsystems.settings.v1", "dongya.settings.v1", "zhufang.settings.v1", "india.tables.settings.v1", "mundane.cycles.v1", "ai.technique-content.v1"]) {
      expect(classifyStorageKey(`horosa.${key}`), key).toMatchObject({ kind: "settings", backup: true });
    }
  });
});

describe("3.14 变换盘和印度口径", () => {
  it.each([
    ["equalFromTransform", "等宫(变换后)"],
    ["baseFromTransform", "基础宫制(变换后)"],
  ])("%s 按实算宫制标注，宫主表不按整宫折叠", (mode, label) => {
    const chart = { hsys: AstroConst.HSYS_Whole_Sign, houses: [{ hsysDerived: mode }] };
    expect(derivedWholeSignLabelOf(chart)).toBe(label);
    expect(resolveHouseSystem({ chart, params: {} })).toMatchObject({ label, isAscWholeSign: false });
  });

  it("月亮视差提示说明印占恒用地心，28宿标签采用参考端牛宿用语", () => {
    expect(CLASSICAL_PARAM_SPEC.find((entry: any) => entry.key === "topocentricMoon")?.hint).toContain("印占各盘恒用地心月");
    expect(AstroConst.INDIA_NAKSHATRA_COUNT_OPTIONS.find((entry: any) => entry.value === 28)?.label).toBe("28 宿(含牛宿 Abhijit)");
    expect(AstroConst.ANTIVERTEX).toBe("Antivertex");
  });
});

import { afterEach, describe, expect, it } from "vitest";
import {
  __resetTechniqueSnapshots,
  TECHNIQUE_SNAPSHOT_STORAGE_PREFIX,
  listTechniqueSnapshots,
  loadTechniqueSnapshot,
  removeTechniqueSnapshot,
  resolveTechniqueSnapshot,
  saveTechniqueSnapshot,
  saveTechniqueSnapshotLazy,
  techniqueSnapshotAvailability,
} from "../src/ai/techniqueSnapshots";

afterEach(() => {
  __resetTechniqueSnapshots();
});

describe("技法模块快照仓库（对齐原版 moduleAiSnapshot 语义）", () => {
  it("保存后可按模块名读回，并写入 localStorage（刷新后仍可挂载）", () => {
    const record = saveTechniqueSnapshot("solararc", "太阳弧：本命太阳推进 12°31′");
    expect(record?.module).toBe("solararc");
    expect(loadTechniqueSnapshot("solararc")?.content).toContain("推进 12°31′");
    const raw = window.localStorage.getItem(`${TECHNIQUE_SNAPSHOT_STORAGE_PREFIX}solararc`);
    expect(raw).toBeTruthy();
    expect(JSON.parse(String(raw)).content).toContain("推进 12°31′");
  });

  it("空内容不覆盖旧快照（原版同语义）", () => {
    saveTechniqueSnapshot("firdaria", "法达：日间盘，太阳大运 0-9 岁");
    expect(saveTechniqueSnapshot("firdaria", "   ")).toBeNull();
    expect(loadTechniqueSnapshot("firdaria")?.content).toContain("太阳大运");
  });

  it("latest-wins：同一模块连续保存只保留最后一次", () => {
    saveTechniqueSnapshot("profection", "小限：第 1 宫");
    saveTechniqueSnapshot("profection", "小限：第 2 宫");
    expect(loadTechniqueSnapshot("profection")?.content).toBe("小限：第 2 宫");
    expect(listTechniqueSnapshots().filter((item) => item.module === "profection")).toHaveLength(1);
  });

  it("另一个标签页更改或撤销快照时，已热缓存的内容随之更新", () => {
    const record = saveTechniqueSnapshot("solararc", "旧快照");
    const key = `${TECHNIQUE_SNAPSHOT_STORAGE_PREFIX}solararc`;
    expect(loadTechniqueSnapshot("solararc")?.content).toBe("旧快照");
    localStorage.setItem(key, JSON.stringify({ ...record, content: "新快照" }));
    window.dispatchEvent(new StorageEvent("storage", { key, storageArea: localStorage }));
    expect(loadTechniqueSnapshot("solararc")?.content).toBe("新快照");
    localStorage.removeItem(key);
    window.dispatchEvent(new StorageEvent("storage", { key, storageArea: localStorage }));
    expect(loadTechniqueSnapshot("solararc")).toBeNull();
  });

  it("按原版别名解析：liuyao/guazhan → sixyao、dunjia → qimen、germanytech → germany", () => {
    saveTechniqueSnapshot("sixyao", "六爻：地天泰");
    saveTechniqueSnapshot("qimen", "奇门：阳遁二局");
    saveTechniqueSnapshot("germany", "量化盘：90° 中点");
    expect(resolveTechniqueSnapshot("liuyao")?.module).toBe("sixyao");
    expect(resolveTechniqueSnapshot("guazhan")?.module).toBe("sixyao");
    expect(resolveTechniqueSnapshot("dunjia")?.module).toBe("qimen");
    expect(resolveTechniqueSnapshot("germanytech")?.module).toBe("germany");
    expect(techniqueSnapshotAvailability("guazhan")).toBe("ready");
  });

  it("未成盘的技法如实返回 missing，不产生替代文本", () => {
    expect(resolveTechniqueSnapshot("solararc")).toBeNull();
    expect(techniqueSnapshotAvailability("solararc")).toBe("missing");
  });

  it("lazy 构建器抛错时保留旧快照，不污染仓库", () => {
    saveTechniqueSnapshot("extrareturns", "多重回归：两次太阳返照");
    const result = saveTechniqueSnapshotLazy("extrareturns", () => {
      throw new Error("builder failed");
    });
    expect(result).toBeNull();
    expect(loadTechniqueSnapshot("extrareturns")?.content).toContain("多重回归");
  });

  it("支持删除与清空（测试/用户清理）", () => {
    saveTechniqueSnapshot("keypoints", "数字相位：45°");
    removeTechniqueSnapshot("keypoints");
    expect(loadTechniqueSnapshot("keypoints")).toBeNull();
    saveTechniqueSnapshot("keypoints", "数字相位：90°");
    __resetTechniqueSnapshots();
    expect(listTechniqueSnapshots()).toHaveLength(0);
    expect(Object.keys(window.localStorage).filter((key) => key.startsWith(TECHNIQUE_SNAPSHOT_STORAGE_PREFIX))).toHaveLength(0);
  });
});

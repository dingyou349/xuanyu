import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";
import { FengshuiEngineWorkspacePanel } from "../src/renderers/FengshuiEngineWorkspacePanel";
import { __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import {
  __resetTechniqueSnapshots, loadTechniqueSnapshot,
} from "../src/ai/techniqueSnapshots";
import { clearModuleAISnapshot } from "../src/platform/fengshui/moduleAiSnapshot.js";

/**
 * P4 AI 快照多源竞争：
 *  - 理气派快照按「来源 + 流派」分键持久化（fengshui-liqi-<school>），不再写通用 fengshui 键；
 *  - 切派时清理旧流派键，避免 AI 把过期/跨流派结果混读成当前结论；
 *  - 画布/三派/诸派各自独立 id，标题显式标注来源。
 */

function installCanvasStub() {
  const ctx = new Proxy({}, {
    get(_target, key) {
      if (key === "measureText") return () => ({ width: 0 });
      if (typeof key === "symbol") return undefined;
      return () => undefined;
    },
    set() { return true; },
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as any);
}

beforeEach(() => {
  localStorage.clear();
  __resetAiSnapshots();
  __resetTechniqueSnapshots();
  clearModuleAISnapshot("fengshui");
  installCanvasStub();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("风水 AI 快照 · 来源分流", () => {
  it("理气快照写流派键、不写通用 fengshui 键；切派清理旧流派键", async () => {
    render(<FengshuiEngineWorkspacePanel />);
    chooseSelectValue("风水画布与理气流派", "xuankong");
    await waitFor(() => {
      const record = loadTechniqueSnapshot("fengshui-liqi-xuankong");
      expect(record).toBeTruthy();
      expect(record!.meta?.source).toBe("liqi");
      expect(record!.meta?.school).toBe("xuankong");
      expect(record!.content).toContain("【风水·玄空飞星】");
    });
    // 不再写通用键，避免与画布/三派/诸派同名覆盖
    expect(loadTechniqueSnapshot("fengshui")).toBeNull();

    chooseSelectValue("风水画布与理气流派", "qiankun");
    await waitFor(() => {
      expect(loadTechniqueSnapshot("fengshui-liqi-qiankun")).toBeTruthy();
      // 旧流派键被清理，只保留当前来源+流派
      expect(loadTechniqueSnapshot("fengshui-liqi-xuankong")).toBeNull();
      expect(loadTechniqueSnapshot("fengshui")).toBeNull();
    });
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const bridge = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  invoke: vi.fn(),
}));
vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: bridge.isTauri,
  invokeUniversalBackendRpc: bridge.invoke,
}));

import { EtteillaNativePanel, exportEtteillaReportTxt } from "../src/renderers/tarot/EtteillaNativePanel";
import {
  makeEtteillaRequest,
  parseEtteillaNativeReport,
  requestNativeEtteillaReport,
} from "../src/renderers/tarot/etteillaNative";
import { TarotSpreadBoard } from "../src/renderers/TarotSpread";
import {
  ETTEILLA_SNAPSHOT_KEY,
  makeEtteillaSnapshot,
  parseEtteillaSnapshot,
  compareEtteillaSnapshotWithNative,
} from "../src/renderers/tarot/etteillaSnapshot";

const settings = {
  question: "关系",
  reversals: true,
  reversalGen: "shuffle" as const,
  showBottomCard: false,
  showCutCard: false,
  majorsOverlay: false,
  timingMethod: "suit_unit" as const,
  sig: { mode: "none" as const },
};

const nativeResponse = {
  ResultCode: 0,
  Result: {
    completeEtteillaReportAvailable: true,
    completeReportAvailable: false,
    reportPreview: "[牌阵综览]\n真实 Etteilla Rust 报告\n[逐牌详解]",
    reading: {
      deckId: "etteilla",
      spreadType: "three",
      spreadTitle: "三张",
      seed: "ui-seed",
      draws: [
        {
          cardId: 7, isReversed: false,
          position: { i: 1, label: "过去", meaning: "过去之因" },
          card: { id: 7, sid: "chariot", name_cn: "战车", name_en: "The Chariot" },
        },
        {
          cardId: 1, isReversed: true,
          position: { i: 2, label: "现在" },
          card: { id: 1, sid: "magician", name_cn: "魔术师", name_en: "The Magician" },
        },
        {
          cardId: 5, isReversed: false,
          position: { i: 3, label: "未来" },
          card: { id: 5, sid: "hierophant", name_cn: "教皇", name_en: "The Hierophant" },
        },
      ],
    },
  },
};

beforeEach(() => {
  bridge.isTauri.mockReturnValue(true);
  bridge.invoke.mockResolvedValue(nativeResponse);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  bridge.invoke.mockReset();
});

describe("Etteilla native-only client contract", () => {
  it("lets the reversal label control its dependent setting", () => {
    render(<EtteillaNativePanel onBack={() => {}} />);
    const checkbox = screen.getByRole("checkbox", { name: "启用逆位" });
    expect(checkbox).toBeChecked();
    fireEvent.click(screen.getByText("启用逆位"));
    expect(checkbox).not.toBeChecked();
    expect(screen.getByRole("combobox", { name: "埃蒂拉逆位方式" })).toBeDisabled();
  });

  it("versioned snapshots refuse wrong params, bad cards, or mismatched source reports", () => {
    const req = makeEtteillaRequest("three", "ui-seed", settings, false);
    const saved = makeEtteillaSnapshot(req, nativeResponse.Result as any);
    expect(parseEtteillaSnapshot(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    expect(() => parseEtteillaSnapshot({ ...saved, version: 2 })).toThrow();
    expect(() => parseEtteillaSnapshot({
      ...saved, request: { ...req, deckId: "rws" },
    })).toThrow();
    expect(() => parseEtteillaSnapshot({
      ...saved, result: { ...nativeResponse.Result,
        reading: { ...nativeResponse.Result.reading, draws: [nativeResponse.Result.reading.draws[0]] } },
    })).toThrow();
    expect(() => compareEtteillaSnapshotWithNative(saved, {
      ...nativeResponse.Result, reportPreview: "[牌阵综览]\n已被修改",
    } as any)).toThrow("不一致");
    compareEtteillaSnapshotWithNative(saved, nativeResponse.Result as any);
  });

  it("saves an explicit local snapshot, clears it, then reloads only after a second Rust RPC", async () => {
    localStorage.removeItem(ETTEILLA_SNAPSHOT_KEY);
    render(<EtteillaNativePanel onBack={() => {}} />);
    fireEvent.change(screen.getByRole("textbox", { name: "埃蒂拉随机种子" }), {
      target: { value: "ui-seed" },
    });
    fireEvent.click(screen.getByRole("button", { name: /原生埃蒂拉抽牌/ }));
    await waitFor(() => expect(screen.getByRole("textbox", { name: "埃蒂拉完整报告文本" })).toBeDefined());
    fireEvent.click(screen.getByRole("button", { name: "保存本机原生快照" }));
    const saved = localStorage.getItem(ETTEILLA_SNAPSHOT_KEY);
    expect(saved).not.toBeNull();
    expect(JSON.parse(saved!).request.seed).toBe("ui-seed");
    fireEvent.change(screen.getByRole("textbox", { name: "埃蒂拉随机种子" }), {
      target: { value: "different" },
    });
    expect(screen.queryByRole("textbox", { name: "埃蒂拉完整报告文本" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "从本机快照恢复并验证" }));
    await waitFor(() => expect(screen.getByText(/已由 Rust 按原始种子/)).toBeDefined());
    expect(screen.getByRole("textbox", { name: "埃蒂拉随机种子" })).toHaveProperty("value", "ui-seed");
    expect(screen.getByRole("textbox", { name: "埃蒂拉完整报告文本" })).toBeDefined();
    expect(bridge.invoke).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: "删除本机快照" }));
    expect(localStorage.getItem(ETTEILLA_SNAPSHOT_KEY)).toBeNull();
  });

  it("invalidates a verified restored report on subsequent manual changes, including repeated restores", async () => {
    const snapshot = makeEtteillaSnapshot(
      makeEtteillaRequest("three", "ui-seed", settings, false), nativeResponse.Result as any,
    );
    render(<EtteillaNativePanel initialSnapshot={snapshot} onBack={() => {}} />);
    await waitFor(() => expect(screen.getByRole("textbox", { name: "埃蒂拉完整报告文本" })).toBeDefined());
    localStorage.setItem(ETTEILLA_SNAPSHOT_KEY, JSON.stringify(snapshot));
    fireEvent.click(screen.getByRole("button", { name: "从本机快照恢复并验证" }));
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("textbox", { name: "埃蒂拉完整报告文本" })).toBeDefined();
    fireEvent.change(screen.getByRole("textbox", { name: "埃蒂拉占问主题" }), {
      target: { value: "已经改变的问题" },
    });
    expect(screen.queryByRole("textbox", { name: "埃蒂拉完整报告文本" })).toBeNull();
    localStorage.removeItem(ETTEILLA_SNAPSHOT_KEY);
  });
  it("web preview recomputes archived reports through the local Rust service", async () => {
    const saved = makeEtteillaSnapshot(
      makeEtteillaRequest("three", "ui-seed", settings, false), nativeResponse.Result as any,
    );
    bridge.isTauri.mockReturnValue(false);
    render(<EtteillaNativePanel initialSnapshot={saved} onBack={() => {}} />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledWith(
      "tarot/etteilla-full-report", expect.objectContaining({ deckId: "etteilla", seed: "ui-seed" })));
    await waitFor(() => expect(screen.getByRole("textbox", { name: "埃蒂拉完整报告文本" })).toBeDefined());
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("uses exact Rust RPC payload, rejects partial/failed responses and never fakes a fallback", async () => {
    const request = makeEtteillaRequest("three", "ui-seed", settings, true);
    const result = await requestNativeEtteillaReport(request);
    expect(result.reportPreview).toContain("真实 Etteilla Rust 报告");
    expect(bridge.invoke).toHaveBeenCalledWith("tarot/etteilla-full-report", request);
    expect(request.settings.sig.mode).toBe("none");
    expect(() => parseEtteillaNativeReport({ ResultCode: 1 }, request)).toThrow();
    expect(() => parseEtteillaNativeReport({ ResultCode: 0, Result: {} }, request)).toThrow();
    expect(() => parseEtteillaNativeReport({
      ResultCode: 0,
      Result: { ...nativeResponse.Result, reading: { ...nativeResponse.Result.reading, seed: "wrong" } },
    }, request)).toThrow();
    // Web uses the same contract and posts to the local Rust service.
    bridge.isTauri.mockReturnValue(false);
    const web = await requestNativeEtteillaReport(request);
    expect(web.reportPreview).toContain("真实 Etteilla Rust 报告");
  });

  it("allows native draw in web preview through the local Rust service", async () => {
    bridge.isTauri.mockReturnValue(false);
    render(<EtteillaNativePanel onBack={() => {}} />);
    const draw = screen.getByRole("button", { name: /原生埃蒂拉抽牌/ });
    expect(draw.hasAttribute("disabled")).toBe(false);
    fireEvent.change(screen.getByRole("textbox", { name: "埃蒂拉随机种子" }), {
      target: { value: "ui-seed" },
    });
    fireEvent.click(draw);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledWith(
      "tarot/etteilla-full-report", expect.objectContaining({ deckId: "etteilla" })));
    await waitFor(() => expect(screen.getByRole("textbox", { name: "埃蒂拉完整报告文本" })).toBeDefined());
  });

  it("shows native draws and source report after RPC, supports copy and TXT export", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const createObjectURL = vi.fn(() => "blob:etteilla-test");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { ...URL, createObjectURL, revokeObjectURL });
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const onReading = vi.fn();
    render(<EtteillaNativePanel onBack={() => {}} onReading={onReading} />);
    fireEvent.change(screen.getByRole("textbox", { name: "埃蒂拉随机种子" }), {
      target: { value: "ui-seed" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: "埃蒂拉占问主题" }), {
      target: { value: "关系" },
    });
    fireEvent.click(screen.getByRole("button", { name: /原生埃蒂拉抽牌/ }));
    await waitFor(() => expect(screen.getByRole("textbox", {
      name: "埃蒂拉完整报告文本",
    })).toBeDefined());
    expect(bridge.invoke).toHaveBeenCalledWith("tarot/etteilla-full-report", expect.objectContaining({
      deckId: "etteilla", seed: "ui-seed", spreadType: "three",
      settings: expect.objectContaining({ question: "关系" }),
    }));
    expect(screen.getByText(/过去 · 战车/)).toBeDefined();
    expect(onReading).toHaveBeenCalledWith(nativeResponse.Result, expect.objectContaining({seed:"ui-seed", deckId:"etteilla"}));
    fireEvent.click(screen.getByRole("button", { name: "复制完整报告" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(
      expect.stringContaining("真实 Etteilla Rust 报告")
    ));
    fireEvent.click(screen.getByRole("button", { name: "导出 TXT 报告" }));
    await waitFor(() => expect(createObjectURL).toHaveBeenCalledOnce());
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:etteilla-test");
    expect(anchorClick).toHaveBeenCalledOnce();
  });

  it("uses mobile Web Share for a UTF-8 TXT file when the environment supports files", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const canShare = vi.fn(() => true);
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: canShare });
    try {
      await exportEtteillaReportTxt(nativeResponse.Result as any);
      expect(canShare).toHaveBeenCalledOnce();
      expect(share).toHaveBeenCalledWith(expect.objectContaining({
        files: [expect.any(File)],
        title: "玄语 Etteilla 塔罗报告",
      }));
      const savedFile = share.mock.calls[0][0].files[0] as File;
      expect(savedFile.name).toContain("ui-seed");
      expect(savedFile.size).toBeGreaterThan(0);
    } finally {
      delete (navigator as any).share;
      delete (navigator as any).canShare;
    }
  });
  it("rejects stale native responses after settings change", async () => {
    let resolveResponse!: (value: unknown) => void;
    bridge.invoke.mockReturnValue(new Promise(resolve => { resolveResponse = resolve; }));
    render(<EtteillaNativePanel onBack={() => {}} />);
    fireEvent.change(screen.getByRole("textbox", { name: "埃蒂拉随机种子" }), {
      target: { value: "ui-seed" },
    });
    fireEvent.click(screen.getByRole("button", { name: /原生埃蒂拉抽牌/ }));
    fireEvent.change(screen.getByRole("textbox", { name: "埃蒂拉随机种子" }), {
      target: { value: "changed" },
    });
    resolveResponse(nativeResponse);
    await waitFor(() => expect(screen.getByRole("button", {
      name: /原生埃蒂拉抽牌/,
    }).hasAttribute("disabled")).toBe(false));
    expect(screen.queryByRole("textbox", { name: "埃蒂拉完整报告文本" })).toBeNull();
  });

  it("reports backend failures without showing guessed cards", async () => {
    bridge.invoke.mockRejectedValue(new Error("原生引擎暂不可用"));
    render(<EtteillaNativePanel onBack={() => {}} />);
    fireEvent.change(screen.getByRole("textbox", { name: "埃蒂拉随机种子" }), {
      target: { value: "failed-seed" },
    });
    fireEvent.click(screen.getByRole("button", { name: /原生埃蒂拉抽牌/ }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("原生引擎暂不可用"));
    expect(screen.queryByRole("textbox", { name: "埃蒂拉完整报告文本" })).toBeNull();
  });

});

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  LINGQI_ZHU_META,
  buildLingqiSnapshotText,
} from "../src/ai/original/mantic/lingqiSnapshot";
import { LingQiJingBoard } from "../src/renderers/LingQiJingBoard";
import { invokeUniversalBackendRpc } from "../src/platform/tauriBridge";
import {
  __resetTechniqueSnapshots,
  loadTechniqueSnapshot,
  saveTechniqueSnapshot,
} from "../src/ai/techniqueSnapshots";

vi.mock("../src/platform/tauriBridge", () => ({
  invokeUniversalBackendRpc: vi.fn(),
}));
const native = vi.mocked(invokeUniversalBackendRpc);

/**
 * 灵棋经 AI 快照（QA P1-1 接线）。
 *
 * 期望文本来自 `web/src/ai/original/mantic/lingqiSnapshot.ts` —— 该文件逐字提取自原版
 * `components/lingqi/lingqiSnapshot.js`（sha256 266362B3…4790），依赖已按「逐字随包 + sha 头」
 * 补齐到 `mantic/lingqi/`（lingqiJing / lingqiT2S / lingqiCastSlice）。本测试断言：
 * 真实十二棋数 → 原版段结构与真实卦名/繇辞；空数据 → 空串且不落库。
 */
const realResult = {
  source: "Original StarQue Lingqi Jing public-domain 125-reading corpus",
  counts: [1, 1, 1],
  faces: [[true, false, false, false], [true, false, false, false], [true, false, false, false]],
  index: 1,
  name: "大通",
  pattern: "上1中1下1",
  xiang: "昇騰",
  yaoci: "從小至大無有顛沛自下升髙遂至富豪宜出逺行不利伏韜",
  yanzhu: "以小慕大可致富豪",
  hezhu: "仕宦髙遷",
  chenjie: "一氣之始",
  liuzhu: "從小至大陽始生也",
  keduan: "三位俱陽少陽方長",
  duanshi: "變豹成文彩",
};
const allVisible = { yan: true, he: true, chen: true, liu: true, ke: true, shi: true };

beforeEach(() => {
  vi.clearAllMocks();
  __resetTechniqueSnapshots();
  localStorage.clear();
});

describe("灵棋经快照 · 原版 builder 真实字段", () => {
  it("真实十二棋数 → 起盘/棋势/卦象/繇辞/诸家注/课断/断诗七段，且卦名与繇辞来自随包经库", () => {
    const text = buildLingqiSnapshotText({
      counts: [1, 1, 1],
      question: "",
      category: "general",
      zhuVisible: allVisible,
      wuDay: false,
      timeLines: ["起卦时间:2026-10-10 18:43:00(+08:00)"],
    });
    expect(text).toContain("[起盘信息]");
    expect(text).toContain("(未录问事;问类:通用)");
    expect(text).toContain("起卦时间:2026-10-10 18:43:00(+08:00)");
    expect(text).toContain("[棋势]");
    // 三才数性：1=少陽（经库繁→简归一后显示为「少阳」），君/臣/民分主天/人/地
    expect(text).toContain("上位:1 枚(少阳)");
    expect(text).toContain("中位:1 枚(少阳)");
    expect(text).toContain("下位:1 枚(少阳)");
    expect(text).toContain("[卦象]");
    expect(text).toContain("大通"); // 125 卦经库真实卦名（不是面板预览名）
    expect(text).toContain("[繇辞]");
    expect(text).toContain("象曰:");
    expect(text).toContain("[诸家注]");
    for (const meta of LINGQI_ZHU_META) {
      expect(text).toContain(`${meta.label}(${meta.source}):`);
    }
    expect(text).toContain("[课断]");
    expect(text).toContain("此课:");
    expect(text).toContain("[断诗]");
    expect(text).toContain("诗曰:");
    // 原文为繁体经库 + lingqiToSimp 归一（大通卦繇辞首字「從」→「从」）
    expect(text).toContain("从小至大");
    expect(text).not.toMatch(/undefined|NaN|\[object Object\]/);
  });

  it("注家/课断/断诗开关如实入文；问类与六戊日提示来自真实输入", () => {
    const text = buildLingqiSnapshotText({
      counts: [4, 4, 4],
      question: "问事业",
      category: "career",
      zhuVisible: { yan: false, he: false, chen: false, liu: false, ke: false, shi: false },
      wuDay: true,
      timeLines: [],
    });
    expect(text).toContain("所问:问事业(问类:仕途)");
    expect(text).toContain("古法提示:占时日干为戊");
    expect(text).toContain("(注家显示已全部关闭)");
    expect(text).toContain("(课断显示已关闭)");
    expect(text).toContain("(断诗显示已关闭)");
  });

  it("空 / 非法棋数 → 空串（面板据此不落库）", () => {
    expect(buildLingqiSnapshotText(null)).toBe("");
    expect(buildLingqiSnapshotText({})).toBe("");
    expect(buildLingqiSnapshotText({ counts: [1, 1] })).toBe("");
    expect(buildLingqiSnapshotText({ counts: [9, 9, 9] })).toBe("");
  });
});

describe("灵棋经面板接线 · 真实 Rust 卦象 → 快照", () => {
  it("本地服务回包（真实 125 卦）→ 落库 lingqi，正文与 builder 同源且含真实卦名", async () => {
    // 灵棋经起卦走 /predict/native 白名单端点 lingqijing/pan，回包为 { ResultCode, Result } 信封。
    native.mockResolvedValueOnce({ ResultCode: 0, Result: realResult } as any);
    const chart = {
      kind: "lingqijing",
      result: { available: false, waitingForCast: true, source: realResult.source },
      params: { date: "2026-10-10", time: "18:43:00", zone: "+08:00" },
    };
    render(<LingQiJingBoard chart={chart} />);
    fireEvent.click(screen.getByText("掷 棋 起 卦"));
    await waitFor(() => expect(native).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(loadTechniqueSnapshot("lingqi")).not.toBeNull());
    const record = loadTechniqueSnapshot("lingqi")!;
    expect(record.content).toContain("[卦象]");
    expect(record.content).toContain("大通");
    expect(record.content).toContain("[繇辞]");
    expect(record.meta).toMatchObject({
      tab: "lingqi",
      builder: "buildLingqiSnapshotText",
      source: "ai/original/mantic/lingqiSnapshot",
    });
  });

  it("预置真实卦象的命盘（非本次起卦）同样落库；无卦象时零写入且不覆盖旧值", () => {
    render(<LingQiJingBoard chart={{ kind: "lingqijing", result: realResult, params: {} }} />);
    const first = loadTechniqueSnapshot("lingqi");
    expect(first).not.toBeNull();
    expect(first!.content).toContain("大通");
    // 空盘：不产快照，也不得覆盖上面已有的真实快照
    const { unmount } = render(<LingQiJingBoard />);
    expect(loadTechniqueSnapshot("lingqi")!.content).toBe(first!.content);
    unmount();
    // 直接验证空数据路径不写
    __resetTechniqueSnapshots();
    saveTechniqueSnapshot("lingqi", buildLingqiSnapshotText(null), { tab: "lingqi" });
    expect(loadTechniqueSnapshot("lingqi")).toBeNull();
  });
});

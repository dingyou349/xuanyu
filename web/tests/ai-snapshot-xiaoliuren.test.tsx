import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { buildXiaoLiuRenSnapshotText } from "../src/ai/original/mantic/xiaoliurenSnapshot";
import { OtherDivinationSourcePanel } from "../src/renderers/OtherDivinationSourcePanel";
import { invokeUniversalBackendRpc, isTauri } from "../src/platform/tauriBridge";
import {
  __resetTechniqueSnapshots,
  loadTechniqueSnapshot,
  saveTechniqueSnapshot,
} from "../src/ai/techniqueSnapshots";

vi.mock("../src/platform/tauriBridge", () => ({
  invokeUniversalBackendRpc: vi.fn(),
  isTauri: vi.fn(),
}));
const rpc = vi.mocked(invokeUniversalBackendRpc);
const nativeEnv = vi.mocked(isTauri);

/**
 * 小六壬 AI 快照（QA P1-1 接线）。
 *
 * 期望文本来自 `web/src/ai/original/mantic/xiaoliurenSnapshot.ts` —— 逐字抽取自原版
 * `components/xiaoliuren/XiaoLiuRenMain.js:29-93`（sha256 F2CC995E…E0DE），依赖
 * `xiaoliuren/` 下逐字随包的 const/ke（各带头注 sha256）。
 * 断言：真实 Rust 三传 → 六段结构与真实传名/生克；无三传 → 空串且不落库。
 */
const realKe = {
  school: "main",
  chuan: ["大安", "留连", "小吉"],
  nums: [1, 2, 3],
  analysis: {
    school: "main",
    chuan: ["大安", "留连", "小吉"],
    stages: [],
    pairs: [{ relText: "大安木与留连木比和", note: "文档未系断语" }],
    across: { rel: "被生", note: "原文无定论" },
    teLi: [],
    baiJie: [{ victim: "留连", aggressor: "大安", bai: "青龙" }],
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
});
beforeEach(() => {
  vi.resetAllMocks();
  __resetTechniqueSnapshots();
  localStorage.clear();
  nativeEnv.mockReturnValue(true);
  rpc.mockImplementation(async (cmd, parameters) => {
    const p = parameters as Record<string, any>;
    if (cmd === "cnyibu/interpretation-history") {
      if (p.family === "xiaoliuren") {
        return {
          ResultCode: 0,
          Result: {
            school: "main",
            chuan: realKe.chuan,
            analysis: realKe.analysis,
          },
          completeModuleAvailable: false,
        } as any;
      }
      if (p.method === "zhiNianGua") {
        return { ResultCode: 0, Result: { gua: "鼎", huajia: { start: 1984 }, shiGua: { gua: "鼎" } }, completeModuleAvailable: false } as any;
      }
      return { ResultCode: 0, Result: { gua: "姤" }, completeModuleAvailable: false } as any;
    }
    throw Error(`unexpected rpc ${cmd}`);
  });
});

describe("小六壬快照 · builder 真实字段", () => {
  it("真实三传 → 问事/起课/三传/生克/九神/化解六段，传名与三数来自真实结果", () => {
    const text = buildXiaoLiuRenSnapshotText(realKe, "", {
      timeLines: [],
      showOneThree: true,
      numsFrom: "manual",
    });
    expect(text).toContain("[问事]");
    expect(text).toContain("(未录问事)");
    expect(text).toContain("[起课]");
    expect(text).toContain("流派:主流六宫;三数:1、2、3(月/日/时,手录,作一顺数自大安起)");
    expect(text).toContain("[三传]");
    expect(text).toContain("第一传 大安 —— 我/事件主体");
    expect(text).toContain("第二传 留连 —— 他人与外界因素");
    expect(text).toContain("第三传 小吉 —— 事情的结果");
    expect(text).toContain("[生克]");
    // 主流六宫不调五行生克（如实标注）
    expect(text).toContain("主流六宫不调取五行生克");
    expect(text).toContain("[九神]");
    // DAO_YI 真实断语表（文案）：大安=木·正东 + 断语数行
    expect(text).toContain("大安:大安:木·正东");
    expect(text).toContain("求安稳,大安最吉;求变化,大安不吉。");
    expect(text).toContain("[化解]");
    expect(text).toContain("留连被大安克 → 拜青龙化解");
    expect(text).not.toMatch(/undefined|NaN|\[object Object\]/);
  });

  it("道门九宫：三传带卦象五行、相邻生克与一↔三如实入文", () => {
    const dao = {
      ...realKe,
      school: "dao",
      chuan: ["大安", "留连", "病符"],
      analysis: {
        ...realKe.analysis,
        school: "dao",
        pairs: [{ relText: "大安木克留连土", duan: "我克者为财" }],
        across: { rel: "比和", note: "原文无定论" },
        baiJie: [],
      },
    };
    const text = buildXiaoLiuRenSnapshotText(dao, "问病", {
      timeLines: [],
      showOneThree: true,
      numsFrom: "manual",
    });
    expect(text).toContain("所问:问病");
    expect(text).toContain("流派:道门九宫");
    expect(text).toContain("第一传 大安(");
    expect(text).toContain("大安木克留连土 → 我克者为财");
    expect(text).toContain("一↔三:比和");
    expect(text).toContain("本课无被克之传,无需拜解。");
  });

  it("空 ke → 空串；空三传按语义仍产骨架（因此调用方必须先校验 3 传）", () => {
    expect(buildXiaoLiuRenSnapshotText(null, "", {})).toBe("");
    // builder 只判 Array.isArray(chuan)，[] 会产「空骨架」——面板接线处已按 length===3 拦截，
    // 此处锁定语义（勿在移植件里擅自改判，否则与分叉）。
    const skeleton = buildXiaoLiuRenSnapshotText({ chuan: [] }, "", { timeLines: [] });
    expect(skeleton).toContain("[三传]");
    expect(skeleton).not.toContain("第一传");
    const dao = {
      ...realKe,
      school: "dao",
      chuan: ["大安", "留连", "病符"],
      analysis: { ...realKe.analysis, school: "dao", pairs: [{ relText: "x", duan: "y" }] },
    };
    const hidden = buildXiaoLiuRenSnapshotText(dao, "", { timeLines: [], showOneThree: false });
    expect(hidden).not.toContain("一↔三:");
    expect(saveTechniqueSnapshot("xiaoliuren", "", { tab: "xiaoliuren" })).toBeNull();
    expect(loadTechniqueSnapshot("xiaoliuren")).toBeNull();
  });
});

describe("小六壬面板接线 · Rust 真实回包 → 快照", () => {
  it("原生起课成功 → 落库 xiaoliuren，正文与 builder 同源且含真实三传", async () => {
    render(<OtherDivinationSourcePanel />);
    fireEvent.click(screen.getByRole("button", { name: "Rust 起课与判读" }));
    await waitFor(() => expect(loadTechniqueSnapshot("xiaoliuren")).not.toBeNull());
    const record = loadTechniqueSnapshot("xiaoliuren")!;
    expect(record.content).toContain("[三传]");
    expect(record.content).toContain("第一传 大安");
    expect(record.content).toContain("[九神]");
    expect(record.meta).toMatchObject({
      tab: "xiaoliuren",
      builder: "buildXiaoLiuRenSnapshotText",
      source: "ai/original/mantic/xiaoliurenSnapshot",
    });
    // 与「同一真实回包」直接喂 builder 的结果逐字节一致
    const expected = buildXiaoLiuRenSnapshotText(
      { school: "dao", chuan: realKe.chuan, nums: [3, 5, 7], analysis: realKe.analysis },
      "",
      { timeLines: [], showOneThree: true, numsFrom: "manual" },
    );
    // 面板默认流派出厂值 dao（INITIAL.school）与默认三数 3/5/7
    expect(record.content).toBe(expected);
  });

  it("网页服务失败 → 不发桌面 RPC、零写入；Rust 回包缺三传 → 不写不覆盖", async () => {
    __resetTechniqueSnapshots();
    nativeEnv.mockReturnValue(false);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED")));
    const first = render(<OtherDivinationSourcePanel />);
    fireEvent.click(screen.getByRole("button", { name: "Rust 起课与判读" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("未取数"));
    expect(rpc).not.toHaveBeenCalled();
    expect(loadTechniqueSnapshot("xiaoliuren")).toBeNull();
    first.unmount();
    vi.unstubAllGlobals();

    // 原生但回包无 chuan：不写，也不覆盖旧值
    nativeEnv.mockReturnValue(true);
    rpc.mockImplementation(async () => ({ ResultCode: 0, Result: { school: "main" }, completeModuleAvailable: false }) as any);
    saveTechniqueSnapshot("xiaoliuren", "OLD-REAL", { tab: "xiaoliuren" });
    render(<OtherDivinationSourcePanel />);
    fireEvent.click(screen.getByRole("button", { name: "Rust 起课与判读" }));
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    expect(loadTechniqueSnapshot("xiaoliuren")!.content).toBe("OLD-REAL");
  });
});

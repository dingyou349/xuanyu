import { chooseSelectElementValue } from "./helpers/select";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); });
afterEach(() => { vi.unstubAllGlobals(); });
beforeEach(() => { writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { computeLiuyaoCase } from "../src/platform/liuyao/compute";

/**
 * 六爻设置持久化与结果导出。
 *
 * - 设置：切换后写回 `horosa.liuyao.settings.v1`，重新挂载仍生效；坏 JSON 回退默认，旧存档缺键补默认。
 * - 导出：只导出当前真实引擎结果；无结果禁用；文本包含卦名/动爻/六爻装卦/断诀/应期，缺项写「未取数」。
 */

const LS_KEY = "horosa.liuyao.settings.v1";

const CHART = {
  kind: "guazhan",
  name: "六爻",
  params: {
    date: "2026-10-17",
    time: "12:00:00",
    zone: "+08:00",
    castMode: "manual",
    lines: "1,1,1,0,0,0",
    moving: "2",
  },
};

const SAME_INPUT = {
  date: "2026-10-17",
  time: "12:00:00",
  castMode: "manual" as const,
  lines: "1,1,1,0,0,0",
  moving: "2",
};

let originalCreateObjectURL: any;
let originalRevokeObjectURL: any;

beforeEach(() => {
  localStorage.clear(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true);
  originalCreateObjectURL = (URL as any).createObjectURL;
  originalRevokeObjectURL = (URL as any).revokeObjectURL;
});

afterEach(() => {
  if (originalCreateObjectURL === undefined) delete (URL as any).createObjectURL;
  else (URL as any).createObjectURL = originalCreateObjectURL;
  if (originalRevokeObjectURL === undefined) delete (URL as any).revokeObjectURL;
  else (URL as any).revokeObjectURL = originalRevokeObjectURL;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function installExportCapture() {
  let capturedText = "";
  let downloadedName = "";
  class CapturingBlob {
    constructor(parts: BlobPart[]) {
      capturedText = parts.map((part) => String(part)).join("");
    }
  }
  vi.stubGlobal("Blob", CapturingBlob as any);
  const createObjectURL = vi.fn(() => "blob:liuyao-test");
  Object.defineProperty(URL, "createObjectURL", { configurable: true, writable: true, value: createObjectURL });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, writable: true, value: vi.fn() });
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloadedName = this.download;
  });
  return {
    createObjectURL,
    click,
    text: () => capturedText,
    fileName: () => downloadedName,
  };
}

describe("六爻设置持久化", () => {
  it("切换流派/占测事项后写回，重新挂载仍保持", async () => {
    const first = render(<LiuYaoNativeBoard chart={CHART} />);
    const school = (await screen.findByLabelText("六爻流派预设"));
    const askType = screen.getByLabelText("六爻占测事项");
    expect(school).toHaveAttribute("data-value", "default");
    expect(askType).toHaveAttribute("data-value", "self");

    chooseSelectElementValue(school, "mangpai");
    chooseSelectElementValue(askType, "illness");
    expect(school).toHaveAttribute("data-value", "mangpai");
    expect(askType).toHaveAttribute("data-value", "illness");

    await waitFor(() => {
      const raw = localStorage.getItem(LS_KEY);
      expect(raw).toBeTruthy();
      const saved = JSON.parse(raw as string);
      expect(saved.school).toBe("mangpai");
      expect(saved.askType).toBe("illness");
      expect(saved.guashen).toBe(false); // 盲派预设的真实覆盖值
    });

    first.unmount();
    render(<LiuYaoNativeBoard chart={CHART} />);
    expect(await screen.findByLabelText("六爻流派预设")).toHaveAttribute("data-value", "mangpai");
    expect(screen.getByLabelText("六爻占测事项")).toHaveAttribute("data-value", "illness");
    expect(screen.getByLabelText("六爻卦身")).not.toBeChecked();
  });

  it("坏 JSON 回退默认不抛错，修改后自动写回有效 JSON", async () => {
    localStorage.setItem(LS_KEY, "{not-valid-json");
    render(<LiuYaoNativeBoard chart={CHART} />);

    const school = (await screen.findByLabelText("六爻流派预设"));
    expect(school).toHaveAttribute("data-value", "default");
    expect(screen.getByLabelText("六爻占测事项")).toHaveAttribute("data-value", "self");
    // 首次挂载只读不写，坏原文不会被顺手覆盖。
    expect(localStorage.getItem(LS_KEY)).toBe("{not-valid-json");

    chooseSelectElementValue(school, "mangpai");
    await waitFor(() => {
      const raw = localStorage.getItem(LS_KEY);
      expect(raw).toBeTruthy();
      expect(JSON.parse(raw as string).school).toBe("mangpai");
    });
  });

  it("旧存档只有部分键时补默认，不丢已有选择", async () => {
    localStorage.setItem(LS_KEY, JSON.stringify({ school: "mangpai" }));
    render(<LiuYaoNativeBoard chart={CHART} />);

    expect(await screen.findByLabelText("六爻流派预设")).toHaveAttribute("data-value", "mangpai");
    expect(screen.getByLabelText("六爻占测事项")).toHaveAttribute("data-value", "self");
    expect(screen.getByLabelText("六爻显示六神")).toBeChecked();
    expect(screen.getByLabelText("六爻启用神煞")).toBeChecked();
  });

  it("旧存档的隐藏流派 bushi 仍能显示并保持选中", async () => {
    localStorage.setItem(LS_KEY, JSON.stringify({ school: "bushi" }));
    render(<LiuYaoNativeBoard chart={CHART} />);

    const school = (await screen.findByLabelText("六爻流派预设"));
    expect(school).toHaveAttribute("data-value", "bushi");
    expect(school).toHaveTextContent("卜筮正宗");
  });
});

describe("六爻结果导出", () => {
  it("无结果时按钮禁用且不创建下载，状态明确「未取数」", async () => {
    const capture = installExportCapture();
    render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params: {} }} />);

    const button = await screen.findByRole("button", { name: "导出六爻结果（TXT）" });
    expect(button).toBeDisabled();
    expect(screen.getByTestId("liuyao-export-status")).toHaveTextContent(/暂无数据/);

    fireEvent.click(button);
    expect(capture.createObjectURL).not.toHaveBeenCalled();
  });

  it("有结果时导出真实卦名/动爻/六爻装卦/断诀/应期，缺项不补造", async () => {
    const capture = installExportCapture();
    const computed = computeLiuyaoCase(SAME_INPUT);
    expect(computed.ok).toBe(true);

    render(<LiuYaoNativeBoard chart={CHART} />);
    const button = await screen.findByRole("button", { name: "导出六爻结果（TXT）" });
    expect(button).toBeEnabled();
    fireEvent.click(button);

    expect(capture.createObjectURL).toHaveBeenCalledTimes(1);
    expect(capture.click).toHaveBeenCalledTimes(1);
    expect(capture.fileName()).toContain("六爻_地天泰");
    expect(screen.getByTestId("liuyao-export-status")).toHaveTextContent(/已生成/);

    const text = capture.text();
    const result = computed.analysis!;
    expect(text).toContain(`本卦：${result.gua!.name}`);
    expect(text).toContain(`变卦：${result.dongBian!.bianGua!.name}`);
    expect(text).toContain(`动爻：${computed.cast?.moving?.join("、")}`);
    expect(text).toContain("【本卦六爻】");
    expect(text).toContain("【日辰月建】");
    expect(text).toContain("【断诀】");
    expect(text).toContain("【应期】");
    expect(text).toContain("六神");
    expect(text).toContain("纳甲");
    expect(text).toContain("六亲");
    expect(text).toContain("世应");
    // 默认开关下断诀/应期确有实算内容，不是空占位
    expect(text).not.toContain("【断诀】\n暂无数据");
    expect(text).not.toContain("【应期】\n暂无数据");
    expect(text).toContain("暗动：");
    expect(text).toContain("｜日 ");
    expect(text).toContain("｜月 ");

    // 逐爻真值：纳甲、六亲、六神与引擎同源
    const godByPos = new Map<number, string>((result.liuShen || []).map((x: any) => [Number(x.pos), x.liushen]));
    result.yaos!.forEach((yao: any, index: number) => {
      const najia = `${result.gans?.[index] || ""}${yao.zhi || ""}${yao.wuxing || ""}`;
      if (najia) expect(text).toContain(najia);
      if (yao.liuqin) expect(text).toContain(`六亲 ${yao.liuqin}`);
      const god = godByPos.get(Number(yao.pos));
      if (god) expect(text).toContain(`六神 ${god}`);
    });
    const shiYao = result.yaos!.find((y: any) => y.shiYing === "世")!;
    expect(text).toContain(`世应 ${shiYao.shiYing}`);

    // 实算内容，不是示例/兜底盘，也不把 JS 空值泄漏给用户
    expect(text).not.toMatch(/示例|示意/);
    expect(text).not.toContain("undefined");
    expect(text).not.toContain("null");
  });

  it("关闭六神/断诀/应期后导出如实标示状态", async () => {
    localStorage.setItem(LS_KEY, JSON.stringify({ sixGods: false, doctrine: false, yingqi: false }));
    const capture = installExportCapture();
    render(<LiuYaoNativeBoard chart={CHART} />);

    const button = await screen.findByRole("button", { name: "导出六爻结果（TXT）" });
    expect(button).toBeEnabled();
    fireEvent.click(button);

    const text = capture.text();
    expect(text).toContain("六神 暂无数据");
    expect(text).toContain("【断诀】\n断诀命中已关闭。");
    expect(text).toContain("【应期】\n暂无数据");
    expect(text).toContain(`本卦：`);
    expect(text).not.toMatch(/示例|示意/);
  });
});

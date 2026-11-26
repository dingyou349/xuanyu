import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot, saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { FeiGongNativePanel } from "../src/renderers/FeiGongNativePanel";
import { GuiceCompleteSourcePanel } from "../src/renderers/GuiceCompleteSourcePanel";
import { OtherDivinationSourcePanel } from "../src/renderers/OtherDivinationSourcePanel";
import { XiaoChengTuPanel } from "../src/renderers/XiaoChengTuPanel";
import { invokeCnyibuNativeResult } from "../src/renderers/cnyibuNativeRpc";
import { chooseSelectValue } from "./helpers/select";

vi.mock("../src/renderers/cnyibuNativeRpc", () => ({ invokeCnyibuNativeResult: vi.fn() }));
const rpc = vi.mocked(invokeCnyibuNativeResult);
beforeEach(() => { localStorage.clear(); __resetTechniqueSnapshots(); rpc.mockReset().mockResolvedValue({}); });
afterEach(cleanup);

it("小成图起卦失败后，上一卦不再供 AI 使用", () => {
  saveTechniqueSnapshot("xiaochengtu", "上一卦");
  render(<XiaoChengTuPanel />);
  chooseSelectValue("起卦法", "number");
  fireEvent.click(screen.getByRole("button", { name: "起卦" }));
  expect(screen.getByText(/请录上下两数/)).toBeTruthy();
  expect(resolveTechniqueSnapshot("xiaochengtu")).toBeNull();
});

it("小六壬输入失败后清除旧快照", () => {
  saveTechniqueSnapshot("xiaoliuren", "上一课");
  render(<OtherDivinationSourcePanel />);
  fireEvent.change(screen.getByLabelText("第一数"), { target: { value: "0" } });
  fireEvent.click(screen.getByRole("button", { name: "Rust 起课与判读" }));
  expect(screen.getByRole("status")).toHaveTextContent("请输入有效三数");
  expect(resolveTechniqueSnapshot("xiaoliuren")).toBeNull();
});

it("皇极轨策未能起卦时清除旧快照", () => {
  saveTechniqueSnapshot("guice", "上一卦");
  render(<GuiceCompleteSourcePanel />);
  fireEvent.change(screen.getByLabelText("四位配卦系统"), { target: { value: "jiuchou" } });
  fireEvent.click(screen.getByRole("button", { name: "起卦 → 演数 → 大定" }));
  expect(screen.getByRole("status")).toHaveTextContent("大定四柱");
  expect(resolveTechniqueSnapshot("guice")).toBeNull();
});

it("飞宫输入失败后清空上一盘及 AI 快照", () => {
  const rec = { frozenZhi: "子", ju: { tianGan: { zhongGong: [] } }, pan: {}, details: [], snapshot: "上一盘" };
  localStorage.setItem("horosa.feigong.original.frozen.case.v1", JSON.stringify(rec));
  const mounted = render(<FeiGongNativePanel />);
  expect(screen.getByLabelText("飞宫小奇门整盘结果")).toBeTruthy();
  expect(resolveTechniqueSnapshot("feigong")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("飞宫起局方法"), { target: { value: "manualNum" } });
  fireEvent.change(screen.getByLabelText("飞宫抓数"), { target: { value: "0" } });
  fireEvent.click(screen.getByRole("button", { name: "起局与排全盘" }));
  expect(screen.queryByLabelText("飞宫小奇门整盘结果")).toBeNull();
  expect(resolveTechniqueSnapshot("feigong")).toBeNull();
  mounted.unmount();
  render(<FeiGongNativePanel />);
  expect(screen.queryByLabelText("飞宫小奇门整盘结果")).toBeNull();
  expect(resolveTechniqueSnapshot("feigong")).toBeNull();
});

it("飞宫较早的请求在新输入失败后返回，也不能恢复旧盘", async () => {
  let finish!: (value: unknown) => void;
  rpc.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  render(<FeiGongNativePanel />);
  fireEvent.click(screen.getByRole("button", { name: "起局与排全盘" }));
  fireEvent.change(screen.getByLabelText("飞宫起局方法"), { target: { value: "manualNum" } });
  fireEvent.change(screen.getByLabelText("飞宫抓数"), { target: { value: "0" } });
  fireEvent.click(screen.getByRole("button", { name: "起局与排全盘" }));
  finish("子");
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("大于零"));
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(screen.queryByLabelText("飞宫小奇门整盘结果")).toBeNull();
  expect(resolveTechniqueSnapshot("feigong")).toBeNull();
});

it("小六壬旧请求迟到不能覆盖新输入的失败状态", async () => {
  let finish!: (value: unknown) => void;
  rpc.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
    .mockResolvedValueOnce({}).mockResolvedValueOnce({});
  render(<OtherDivinationSourcePanel />);
  fireEvent.click(screen.getByRole("button", { name: "Rust 起课与判读" }));
  fireEvent.change(screen.getByLabelText("第一数"), { target: { value: "0" } });
  fireEvent.click(screen.getByRole("button", { name: "Rust 起课与判读" }));
  finish({ chuan: ["大安", "留连", "速喜"] });
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("请输入有效三数"));
  expect(resolveTechniqueSnapshot("xiaoliuren")).toBeNull();
});

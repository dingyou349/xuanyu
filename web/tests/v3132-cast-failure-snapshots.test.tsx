import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot, saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { XiaoChengTuPanel } from "../src/renderers/divination/XiaoChengTuPanel";
import { invokeCnyibuNativeResult } from "../src/renderers/cnyibuNativeRpc";
import { chooseSelectValue } from "./helpers/select";

vi.mock("../src/renderers/cnyibuNativeRpc", () => ({ invokeCnyibuNativeResult: vi.fn() }));
const rpc = vi.mocked(invokeCnyibuNativeResult);
beforeEach(() => { localStorage.clear(); __resetTechniqueSnapshots(); rpc.mockReset().mockResolvedValue({}); });

it("小成图起卦失败后，上一卦不再供 AI 使用", () => {
  saveTechniqueSnapshot("xiaochengtu", "上一卦");
  render(<XiaoChengTuPanel />);
  chooseSelectValue("起卦法", "number");
  fireEvent.click(screen.getByRole("button", { name: "起卦" }));
  expect(screen.getByText(/请录上下两数/)).toBeTruthy();
  expect(resolveTechniqueSnapshot("xiaochengtu")).toBeNull();
});

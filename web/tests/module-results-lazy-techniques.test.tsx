import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ModuleResults } from "../src/ModuleResults";
import { WorkspaceChunk } from "../src/components/WorkspaceChunk";

const loads = vi.hoisted(() => ({ taiyi: 0, fengshui: 0 }));
vi.mock("../src/renderers/taiyi/TaiYiNativeBoard", () => {
  loads.taiyi++;
  return { TaiYiNativeBoard: () => <div data-testid="taiyi-result" /> };
});
vi.mock("../src/renderers/luopan/LuoPanDial", () => {
  loads.fengshui++;
  return { LuoPanDial: () => <div data-testid="fengshui-result" /> };
});

it("loads only the selected result technique and loads another when switched", async () => {
  const chart = (kind: string) => ({ kind, params: {}, result: {} }) as any;
  expect(loads).toEqual({ taiyi: 0, fengshui: 0 });
  const { rerender } = render(<WorkspaceChunk label="盘面"><ModuleResults chart={chart("taiyi")} /></WorkspaceChunk>);
  expect(await screen.findByTestId("taiyi-result")).toBeInTheDocument();
  expect(loads).toEqual({ taiyi: 1, fengshui: 0 });
  rerender(<WorkspaceChunk label="盘面"><ModuleResults chart={chart("fengshui")} /></WorkspaceChunk>);
  expect(await screen.findByTestId("fengshui-result")).toBeInTheDocument();
  expect(loads).toEqual({ taiyi: 1, fengshui: 1 });
});

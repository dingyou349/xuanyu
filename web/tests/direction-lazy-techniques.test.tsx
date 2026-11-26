import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AstroDirectBoard } from "../src/direction/AstroDirectBoard";
import { WorkspaceChunk } from "../src/components/WorkspaceChunk";

const loads = vi.hoisted(() => ({ michon: 0, declination: 0, givenyear: 0 }));
const renders = vi.hoisted(() => ({ givenyear: vi.fn() }));
const deferred = vi.hoisted(() => ({ resolve: undefined as (() => void) | undefined }));
vi.mock("../src/direction/AstroMichonPanel", () => {
  loads.michon++;
  return { AstroMichonPanel: () => <div data-testid="michon" /> };
});
vi.mock("../src/direction/AstroDeclinationOriginalPanel", () => {
  loads.declination++;
  return { AstroDeclinationOriginalPanel: () => <div data-testid="declination" /> };
});
vi.mock("../src/direction/AstroGivenYearOriginalPanel", () => {
  loads.givenyear++;
  return { AstroGivenYearOriginalPanel: ({ chart }: { chart: { name: string } }) => {
    renders.givenyear();
    return <input aria-label="流年日期草稿" defaultValue={chart.name} />;
  } };
});
vi.mock("../src/direction/AstroPrimaryDirectionTable", () => ({
  AstroPrimaryDirectionTable: () => <div>主限事件表</div>,
}));
vi.mock("../src/direction/AstroSolarArcOriginalPanel", async () => {
  await new Promise<void>(resolve => { deferred.resolve = resolve; });
  return { AstroSolarArcOriginalPanel: () => <div>太阳弧盘面</div> };
});

const chart = { kind: "astrology", name: "第一份本命", params: {}, result: {} };
const radix = { status: "ready", chart, params: {}, profileKey: "fixture", requestId: 1 } as any;
const panel = (currentTab: string, source = radix) => <WorkspaceChunk label="星运工作台">
  <AstroDirectBoard radix={source} currentTab={currentTab} onActiveTechniqueChange={() => {}} />
</WorkspaceChunk>;

it("loads the chosen direction panel on first visit", async () => {
  expect(loads).toMatchObject({ michon: 0, declination: 0 });
  const { rerender } = render(panel("michon"));
  expect(await screen.findByTestId("michon")).toBeInTheDocument();
  expect(loads).toMatchObject({ michon: 1, declination: 0 });
  rerender(panel("jaynesprog"));
  expect(await screen.findByTestId("declination")).toBeInTheDocument();
  expect(loads).toMatchObject({ michon: 1, declination: 1 });
});

it("prepares a technique on pointer press without mounting or calculating it", async () => {
  const { rerender } = render(panel("primarydirect"));
  await screen.findByText("主限事件表");
  fireEvent.pointerDown(screen.getByRole("tab", { name: "流年法" }));
  await waitFor(() => expect(loads.givenyear).toBe(1));
  expect(renders.givenyear).not.toHaveBeenCalled();
  expect(screen.getByText("主限事件表")).toBeVisible();
  rerender(panel("givenyear"));
  expect(screen.getByRole("textbox", { name: "流年日期草稿" })).toBeVisible();
});

it("a delayed import cannot replace the technique selected during a rapid switch", async () => {
  const { rerender } = render(panel("primarydirect"));
  await screen.findByText("主限事件表");
  fireEvent.pointerDown(screen.getByRole("tab", { name: "太阳弧" }));
  rerender(panel("solararc"));
  await waitFor(() => expect(deferred.resolve).toBeDefined());
  rerender(panel("primarydirect"));
  expect(screen.getByText("主限事件表")).toBeVisible();
  await act(async () => { deferred.resolve?.(); });
  expect(screen.getByRole("tab", { name: "主限法" })).toHaveAttribute("aria-selected", "true");
  expect(screen.queryByText("太阳弧盘面")).toBeNull();
  rerender(panel("solararc"));
  expect(await screen.findByText("太阳弧盘面")).toBeVisible();
});

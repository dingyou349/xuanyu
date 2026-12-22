import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "../src/App";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";

const loads = vi.hoisted(() => ({ ai: 0, techniques: 0, profile: 0, member: 0, planetarium: 0, astrodata: 0, dianji: 0, xuanshi: 0 }));
vi.mock("../src/AIPanel", () => { loads.ai++; return { AIPanel: () => <div data-testid="section-ai" /> }; });
vi.mock("../src/pages/technique/WanxiangPage", () => { loads.techniques++; return { WanxiangPage: () => <div data-testid="section-techniques" /> }; });
vi.mock("../src/profile/ProfileCenter", () => { loads.profile++; return { ProfileCenter: () => <div data-testid="section-profile" /> }; });
vi.mock("../src/Membership", () => { loads.member++; return { Membership: () => <div data-testid="section-member" /> }; });
vi.mock("../src/pages/planetarium/PlanetariumPage", () => { loads.planetarium++; return { PlanetariumPage: () => <div data-testid="section-planetarium" /> }; });
vi.mock("../src/database/AstrodataView", () => { loads.astrodata++; return { AstrodataView: () => <div data-testid="section-astrodata" /> }; });
vi.mock("../src/dianji/DianJiWorkspace", () => { loads.dianji++; return { DianJiWorkspace: () => <div data-testid="section-dianji" /> }; });
vi.mock("../src/xuanshi/XuanShiView", () => { loads.xuanshi++; return { XuanShiView: () => <div data-testid="section-xuanshi" /> }; });

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear();
  history.replaceState(null, "", "/home");
  vi.stubGlobal("fetch", async (input: string) => String(input).endsWith("/modules")
    ? Response.json(COMPLETE_MODULE_DIRECTORY) : Response.json([]));
});
afterEach(() => vi.unstubAllGlobals());

it("only loads each secondary section when it is first opened", async () => {
  render(<App />);
  expect(await screen.findByRole("region", { name: "灵枢智能体工作舱" })).toBeVisible();
  expect({ ...loads, ai: 0 }).toEqual({ ai: 0, techniques: 0, profile: 0, member: 0, planetarium: 0, astrodata: 0, dianji: 0, xuanshi: 0 });

  for (const [name, targetPath] of [
    ["ai", "/ai"],
    ["techniques", "/techniques"],
    ["profile", "/profile"],
    ["member", "/member"],
    ["planetarium", "/lidian/planetarium"],
    ["astrodata", "/lidian/astrodata"],
    ["dianji", "/dianji"],
    ["xuanshi", "/xuanshi/events"],
  ] as const) {
    act(() => {
      history.pushState(null, "", targetPath);
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(await screen.findByTestId(`section-${name}`)).toBeInTheDocument();
    expect(loads[name]).toBe(1);
  }
});

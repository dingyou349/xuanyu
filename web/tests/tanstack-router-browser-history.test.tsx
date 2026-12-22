import { createMemoryHistory } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import {
  isPlanetariumRoute,
  isPushStackRoute,
  parseRouteFromLocation,
  routeToRouterPath,
} from "../src/routes/appRoute";
import { createAppRouter } from "../src/routes/router";
import { resolveAppAssetUrl, resolveAppBasePath, resolveRouterBasepath } from "../src/platform/appBaseUrl";

describe("TanStack Router Browser History & pure canonical routes", () => {
  it("parses and formats canonical Browser History paths without hash or legacy aliases", () => {
    expect(parseRouteFromLocation("/home")).toEqual({ page: "home", step: "input" });
    expect(parseRouteFromLocation("/")).toEqual({ page: "home", step: "input" });
    expect(parseRouteFromLocation("/chart/direction")).toEqual({
      page: "chart",
      step: "input",
      mode: "direction",
      menu: "direction",
    });
    expect(parseRouteFromLocation("/chart/local/abc-1")).toEqual({
      page: "chart",
      step: "result",
      localId: "abc-1",
    });
    expect(parseRouteFromLocation("/chart/input/auxchart/horary")).toEqual({
      page: "chart",
      step: "input",
      menu: "auxchart",
      subtab: "horary",
    });
    expect(parseRouteFromLocation("/lidian/astrodata")).toEqual({
      page: "lidian",
      step: "input",
      subtab: "astrodata",
    });
    expect(parseRouteFromLocation("/lidian/planetarium")).toEqual({
      page: "lidian",
      step: "input",
      subtab: "planetarium",
    });
    expect(parseRouteFromLocation("/lidian/verify")).toEqual({
      page: "lidian",
      step: "input",
      subtab: "verify",
    });
    expect(parseRouteFromLocation("/dianji")).toEqual({
      page: "dianji",
      step: "input",
    });
    expect(parseRouteFromLocation("/xuanshi")).toEqual({
      page: "xuanshi",
      step: "input",
    });
    expect(parseRouteFromLocation("/xuanshi/events")).toEqual({
      page: "xuanshi",
      step: "input",
      subtab: "events",
    });
    expect(parseRouteFromLocation("/profile", "?tab=charts")).toEqual({
      page: "profile",
      step: "input",
      tab: "charts",
    });
    expect(parseRouteFromLocation("/community/post/p-42")).toEqual({
      page: "community",
      step: "input",
      communityPostId: "p-42",
    });

    // Legacy aliases are no longer supported and resolve directly to /home
    for (const removed of [
      "/direction",
      "/database",
      "/horary",
      "/election",
      "/mundane",
      "/babylon",
      "/history",
      "/dianshi",
      "/dianshi/dianji",
      "/astrodata",
      "/planetarium",
      "/verify",
    ]) {
      expect(parseRouteFromLocation(removed)).toEqual({ page: "home", step: "input" });
    }

    expect(routeToRouterPath({ page: "profile", step: "input", tab: "charts" })).toBe("/profile?tab=charts");
    expect(routeToRouterPath({ page: "profile", step: "input", tab: "profiles" })).toBe("/profile");
    expect(routeToRouterPath({ page: "lidian", step: "input", subtab: "verify" })).toBe("/lidian/verify");
    expect(routeToRouterPath({ page: "dianji", step: "input" })).toBe("/dianji");
    expect(routeToRouterPath({ page: "xuanshi", step: "input", subtab: "events" })).toBe("/xuanshi/events");
  });

  it("strips /app basepath for production routes and resolves static assets against app root", () => {
    expect(resolveAppBasePath("/app/chart/direction")).toBe("/app/");
    expect(resolveRouterBasepath("/app/lidian/astrodata")).toBe("/app");
    expect(parseRouteFromLocation("/app/chart/direction")).toEqual({
      page: "chart",
      step: "input",
      mode: "direction",
      menu: "direction",
    });
    expect(resolveAppAssetUrl("engine/core.wasm")).toMatch(/\/engine\/core\.wasm$/);
  });

  it("marks /chart and /lidian knowledge subtabs as push-stack routes", () => {
    expect(isPushStackRoute({ page: "chart", step: "result" })).toBe(true);
    expect(isPushStackRoute({ page: "lidian", step: "input", subtab: "astrodata" })).toBe(true);
    expect(isPushStackRoute({ page: "lidian", step: "input", subtab: "planetarium" })).toBe(true);
    expect(isPushStackRoute({ page: "lidian", step: "input", subtab: "verify" })).toBe(true);
    expect(isPushStackRoute({ page: "lidian", step: "input", subtab: "calendar" })).toBe(false);
    expect(isPushStackRoute({ page: "dianji", step: "input" })).toBe(false);
    expect(isPushStackRoute({ page: "xuanshi", step: "input", subtab: "events" })).toBe(false);
    expect(isPlanetariumRoute({ page: "lidian", subtab: "planetarium" })).toBe(true);
  });

  it("silently redirects unknown paths and `/` to `/home` and validates `/profile?tab=` via Valibot", async () => {
    const unknownRouter = createAppRouter({
      history: createMemoryHistory({ initialEntries: ["/direction"] }),
    });
    await unknownRouter.load();
    expect(unknownRouter.state.location.pathname).toBe("/home");

    const rootRouter = createAppRouter({
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });
    await rootRouter.load();
    expect(rootRouter.state.location.pathname).toBe("/home");

    const profileRouter = createAppRouter({
      history: createMemoryHistory({ initialEntries: ["/profile?tab=charts&modal=auth"] }),
    });
    await profileRouter.load();
    expect(profileRouter.state.matches[0]?.search).toMatchObject({ modal: "auth", tab: "charts" });
    expect(profileRouter.state.matches.at(-1)?.search).toMatchObject({ tab: "charts" });

    const invalidTabRouter = createAppRouter({
      history: createMemoryHistory({ initialEntries: ["/profile?tab=bogus"] }),
    });
    await invalidTabRouter.load();
    expect((invalidTabRouter.state.matches.at(-1)?.search as { tab?: string } | undefined)?.tab).toBeUndefined();
  });
});

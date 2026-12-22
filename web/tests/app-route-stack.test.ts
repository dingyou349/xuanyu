import { describe, expect, it } from "vitest";
import { bottomTabForPage, isPushStackRoute, readRouteFromWindow, routeToRouterPath } from "../src/routes/appRoute";

describe("appRoute 一二级推栈与历典路由", () => {
  it("解析并序列化 /lidian 与子栏目深链", () => {
    window.history.replaceState(null, "", "/lidian");
    expect(readRouteFromWindow()).toEqual({ page: "lidian", step: "input" });
    window.history.replaceState(null, "", "/lidian/calendar");
    expect(readRouteFromWindow()).toEqual({ page: "lidian", step: "input", subtab: "calendar" });
    expect(routeToRouterPath({ page: "lidian", step: "input", subtab: "astrodata" })).toBe("/lidian/astrodata");
    window.history.replaceState(null, "", "/");
  });

  it("将六大主域正确映射到五栏底部导航", () => {
    expect(bottomTabForPage("home")).toBe("home");
    expect(bottomTabForPage("techniques")).toBe("technique");
    expect(bottomTabForPage("chart")).toBe("technique");
    expect(bottomTabForPage("ai")).toBe("ai");
    expect(bottomTabForPage("lidian")).toBe("lidian");
    expect(bottomTabForPage("dianji")).toBe("lidian");
    expect(bottomTabForPage("xuanshi")).toBe("lidian");
    expect(bottomTabForPage("profile")).toBe("profile");
    expect(bottomTabForPage("member")).toBe("profile");
  });

  it("二级沉浸页（排盘工作台及历典内嵌天文馆/名人星盘/验证）隐藏一级根底栏", () => {
    expect(isPushStackRoute({ page: "home", step: "input" })).toBe(false);
    expect(isPushStackRoute({ page: "techniques", step: "input" })).toBe(false);
    expect(isPushStackRoute({ page: "lidian", step: "input" })).toBe(false);
    expect(isPushStackRoute({ page: "dianji", step: "input" })).toBe(false);
    expect(isPushStackRoute({ page: "xuanshi", step: "input", subtab: "events" })).toBe(false);
    expect(isPushStackRoute({ page: "ai", step: "input" })).toBe(false);
    expect(isPushStackRoute({ page: "profile", step: "input" })).toBe(false);
    expect(isPushStackRoute({ page: "chart", step: "input" })).toBe(true);
    expect(isPushStackRoute({ page: "chart", step: "result" })).toBe(true);
    expect(isPushStackRoute({ page: "lidian", step: "input", subtab: "planetarium" })).toBe(true);
    expect(isPushStackRoute({ page: "lidian", step: "input", subtab: "astrodata" })).toBe(true);
    expect(isPushStackRoute({ page: "lidian", step: "input", subtab: "verify" })).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { bottomTabForPage, isPushStackRoute, readRoute, routeHash } from "../src/routes/appRoute";

describe("appRoute 一二级推栈与历典路由", () => {
  it("解析并序列化 #lidian 与子栏目深链", () => {
    window.location.hash = "#lidian";
    expect(readRoute()).toEqual({ page: "lidian", step: "input" });
    window.location.hash = "#lidian/xuanshi";
    expect(readRoute()).toEqual({ page: "lidian", step: "input", subtab: "xuanshi" });
    expect(routeHash({ page: "lidian", step: "input", subtab: "astrodata" })).toBe("#lidian/astrodata");
  });

  it("保持历史深链兼容并正确映射到五栏底部导航", () => {
    expect(bottomTabForPage("home")).toBe("home");
    expect(bottomTabForPage("techniques")).toBe("technique");
    expect(bottomTabForPage("chart")).toBe("technique");
    expect(bottomTabForPage("ai")).toBe("ai");
    expect(bottomTabForPage("lidian")).toBe("lidian");
    expect(bottomTabForPage("astrodata")).toBe("lidian");
    expect(bottomTabForPage("xuanshi")).toBe("lidian");
    expect(bottomTabForPage("planetarium")).toBe("lidian");
    expect(bottomTabForPage("profile")).toBe("profile");
    expect(bottomTabForPage("history")).toBe("profile");
    expect(bottomTabForPage("member")).toBe("profile");
  });

  it("二级沉浸页（排盘工作台、天文馆、玄学史、名人星盘）隐藏一级根底栏", () => {
    expect(isPushStackRoute({ page: "home", step: "input" })).toBe(false);
    expect(isPushStackRoute({ page: "techniques", step: "input" })).toBe(false);
    expect(isPushStackRoute({ page: "lidian", step: "input" })).toBe(false);
    expect(isPushStackRoute({ page: "ai", step: "input" })).toBe(false);
    expect(isPushStackRoute({ page: "profile", step: "input" })).toBe(false);
    expect(isPushStackRoute({ page: "chart", step: "input" })).toBe(true);
    expect(isPushStackRoute({ page: "chart", step: "result" })).toBe(true);
    expect(isPushStackRoute({ page: "planetarium", step: "result" })).toBe(true);
    expect(isPushStackRoute({ page: "xuanshi", step: "input" })).toBe(true);
    expect(isPushStackRoute({ page: "astrodata", step: "input" })).toBe(true);
  });
});

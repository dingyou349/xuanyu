import { afterEach, describe, expect, it } from "vitest";
import { createV316PiTools } from "../src/ai/v316AgentTools";
import { GLOBAL_SETUP_STORAGE_KEY, writeGlobalSettings } from "../src/shell/globalSettings";

afterEach(() => localStorage.removeItem(GLOBAL_SETUP_STORAGE_KEY));

describe("local app settings reads", () => {
  it("exports only supported values from the settings owner and keeps unknown keys separate", async () => {
    localStorage.setItem(GLOBAL_SETUP_STORAGE_KEY, JSON.stringify({ apiKey: "secret-sentinel" }));
    writeGlobalSettings({
      dayBoundary: "after24", lateZiHourMode: "today",
      zeriSnapshotMaxRows: 41, zeriSnapshotExplainRows: 2,
    });
    const tools = createV316PiTools("analysis");
    const get = tools.find((tool) => tool.name === "get_settings")!;
    const describeSettings = tools.find((tool) => tool.name === "describe_settings")!;
    const read = async (tool: typeof get, args: Record<string, unknown>) =>
      JSON.parse((await tool.prepare(args, new AbortController().signal, "settings-test", 1)).content);
    expect(await read(get, { facet: "app" })).toEqual({
      ok: true, data: { facet: "app", values: {
        dayBoundary: "after24", lateZiHourMode: "today",
        zeriSnapshotMaxRows: 41, zeriSnapshotExplainRows: 2,
      } }, summary: "设置面 全局显示 当前值",
    });
    const selected = await read(describeSettings, { facet: "app", keys: ["dayBoundary", "apiKey", "apiKey"] });
    expect(selected.data).toEqual({
      facet: "app", unknownKeys: ["apiKey"], items: [{
        key: "dayBoundary", label: "日界点", type: "select", group: "全局显示偏好", current: "after24", settable: true,
        options: [{ value: "after23", label: "23 点换日" }, { value: "after24", label: "24 点换日" }],
      }],
    });
    expect(JSON.stringify(selected)).not.toContain("secret-sentinel");
    expect((await read(get, { facet: "mount", technique: "indiachart" })).ok).toBe(false);
    expect(createV316PiTools("reference").some((tool) => tool.name === "get_settings")).toBe(false);
  });
});

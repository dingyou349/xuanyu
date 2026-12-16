import { readGlobalSettings } from "../shell/globalSettings";
import { DAY_BOUNDARY_AFTER23, DAY_BOUNDARY_AFTER24, LATE_ZI_HOUR_NEXT_DAY, LATE_ZI_HOUR_TODAY } from "../platform/yizhangjing/dayBoundary.js";
import type { PiTool } from "./piAgentRuntime";
import { arraySchema, enumSchema, hasOnlyKeys, isRecord, objectSchema, textSchema } from "./readOnlyToolHelpers";

const items = [
  { key: "dayBoundary", label: "日界点", type: "select", options: [{ value: DAY_BOUNDARY_AFTER23, label: "23 点换日" }, { value: DAY_BOUNDARY_AFTER24, label: "24 点换日" }] },
  { key: "lateZiHourMode", label: "晚子时时柱", type: "select", options: [{ value: LATE_ZI_HOUR_NEXT_DAY, label: "次日日干起子时" }, { value: LATE_ZI_HOUR_TODAY, label: "今日日干起子时" }] },
  { key: "zeriSnapshotMaxRows", label: "择日快照命中清单上限(行)", type: "number", options: [] },
  { key: "zeriSnapshotExplainRows", label: "择日快照附判读树行数", type: "number", options: [] },
] as const;

const scope = "仅支持 facet=app 的四项本机设置：日界点、晚子时时柱、择日快照命中清单上限与附判读树行数。可在全局设置中修改。";
const baseProps = { facet: enumSchema("app"), technique: textSchema(40) };

export const appSettingsReadTools: PiTool[] = [true, false].map((describe) => ({
  name: describe ? "describe_settings" : "get_settings",
  label: describe ? "读取设置项" : "读取设置",
  description: (describe ? "读取设置项、选项与当前值，keys 可筛选。" : "读取当前设置值。") + scope,
  parameters: objectSchema(describe ? { ...baseProps, keys: arraySchema(textSchema(80), 80) } : baseProps, ["facet"]),
  async prepare(raw) {
    if (!isRecord(raw)) throw Error("设置参数须为对象。");
    if (!hasOnlyKeys(raw, describe ? ["facet", "technique", "keys"] : ["facet", "technique"]) ||
        (raw.technique !== undefined && (typeof raw.technique !== "string" || raw.technique.length > 40))) {
      throw Error("设置工具参数无效。");
    }
    const keys = raw.keys;
    if (keys !== undefined && (!Array.isArray(keys) || keys.length > 80 ||
        keys.some((key) => typeof key !== "string" || key.length > 80))) throw Error("设置键列表无效。");
    const label = describe ? "读取设置项" : "读取设置";
    if (raw.facet !== "app") {
      return { label, content: JSON.stringify({ ok: false, code: "E_SETTING_FACET_UNKNOWN", message: scope }) };
    }
    const current = readGlobalSettings();
    if (!describe) {
      const values = Object.fromEntries(items.map(({ key }) => [key, current[key]]));
      return { label, content: JSON.stringify({ ok: true, data: { facet: "app", values }, summary: "设置面 全局显示 当前值" }) };
    }
    const want = new Set<string>(Array.isArray(keys) ? keys : []);
    const selected = items.filter(({ key }) => !want.size || want.has(key));
    const unknownKeys = [...want].filter((key) => !selected.some((item) => item.key === key));
    const result = selected.map((item) => ({ ...item, group: "全局显示偏好", current: current[item.key], settable: true }));
    return {
      label,
      content: JSON.stringify({
        ok: true,
        data: { facet: "app", items: result, ...(unknownKeys.length ? { unknownKeys } : {}) },
        summary: `设置面 全局显示 ${result.length} 项`,
      }),
    };
  },
}));

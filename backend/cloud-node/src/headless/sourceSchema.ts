// Horosa Web v3.15.0, utils/aiTools/tools/_shared.js.
export const RECORD_ID_PATTERN = "^(local-|adb-[0-9]+$)";

export const SOURCE_SCHEMA = {
  type: "object", additionalProperties: false, required: ["kind"],
  properties: {
    kind: { type: "string", enum: ["record", "timepoint", "natal"], description: "已存档案、临时起课时间或临时出生资料" },
    cid: { type: "string", pattern: RECORD_ID_PATTERN, description: "kind=record 必填" },
    divTime: { type: "string", maxLength: 60, description: "kind=timepoint 的起课时刻，缺省取当前时刻" },
    birth: { type: "string", maxLength: 60, description: "kind=natal 必填" },
    calendar: { type: "string", enum: ["solar", "lunar"] },
    name: { type: "string", maxLength: 60 },
    place: { type: "string", maxLength: 80 },
    pos: { type: "string", maxLength: 80, description: "提供经纬度时使用的地点名称" },
    gpsLat: { type: "number", minimum: -90, maximum: 90 },
    gpsLon: { type: "number", minimum: -180, maximum: 180 },
    zone: { type: "string", pattern: "^[+-]\\d{2}:\\d{2}(:\\d{2})?$" },
    gender: { type: "string", enum: ["male", "female", "unknown"] },
  },
  allOf: [
    { if: { properties: { kind: { const: "record" } } }, then: { required: ["cid"] } },
    { if: { properties: { kind: { const: "natal" } } }, then: { required: ["birth"] } },
  ],
};

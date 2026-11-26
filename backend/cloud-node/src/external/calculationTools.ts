import { directory, ENTROPY_SEED_PATTERN, type ModuleField, type PublicModule } from "../catalog/modules.js";

type Schema = Record<string, unknown>;
const object = (properties: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });
function optionSchema(field: ModuleField): Schema {
  if (field.type === "castSeed") {
    return { description: field.label, oneOf: [
      { type: "integer", minimum: field.min, maximum: field.max },
      { type: "string", pattern: ENTROPY_SEED_PATTERN.source },
    ] };
  }
  const schema: Schema = { type: field.type === "boolean" ? "boolean" : field.type === "integer" ? "integer" : field.type === "number" ? "number" : "string", description: field.label };
  if (field.choices) {
    schema.enum = field.choices.map((choice) => choice.value);
    if (field.choices.every((choice) => typeof choice.value === "number")) schema.type = "integer";
  }
  if (field.default !== undefined) schema.default = field.default;
  if (field.min !== undefined) schema.minimum = field.min;
  if (field.max !== undefined) schema.maximum = field.max;
  if (field.maxLength !== undefined) schema.maxLength = field.maxLength;
  if (field.type === "date") { schema.pattern = "^-?\\d{4,5}-\\d{2}-\\d{2}$"; schema.maxLength = 12; }
  if (field.type === "time") schema.pattern = "^\\d{2}:\\d{2}:\\d{2}$";
  if (field.type === "zone") schema.pattern = "^[+-]\\d{2}:\\d{2}$";
  return schema;
}
function paramsSchema(module: PublicModule) {
  return object({ date: { type: "string", pattern: "^-?\\d{4,5}-\\d{2}-\\d{2}$", maxLength: 12 }, time: { type: "string", pattern: "^\\d{2}:\\d{2}:\\d{2}$" }, zone: { type: "string", pattern: "^[+-]\\d{2}:\\d{2}$" },
    latitude: { type: "number", minimum: -90, maximum: 90 }, longitude: { type: "number", minimum: -180, maximum: 180 }, gender: { type: "string", enum: ["male", "female"] },
    hsys: { type: "integer", minimum: 0, maximum: 12 }, zodiacal: { type: "integer", minimum: 0, maximum: 1 },
    options: object(Object.fromEntries(module.optionFields.map((field) => [field.key, optionSchema(field)])), module.optionFields.filter((field) => field.required).map((field) => field.key)),
  }, ["date", "time", "zone", "latitude", "longitude", "gender", ...(module.optionFields.some((field) => field.required) ? ["options"] : [])]);
}
function calculationSchema(module: PublicModule, generic: boolean) {
  return object({ ...(generic ? { kind: { type: "string", const: module.kind } } : {}), name: { type: "string", maxLength: 80 }, params: paramsSchema(module) }, ["params", ...(generic ? ["kind"] : [])]);
}
const modules = directory();
export const CALCULATION_TOOLS = [
  { name: "get_module_catalog", title: "读取当前服务全部真实计算模块及参数目录", method: "GET" as const, path: "/modules", inputSchema: object({}), fixedKind: undefined },
  { name: "calculate_chart", title: "按模块目录计算命盘（不保存档案）", method: "POST" as const, path: "/charts/calculate", inputSchema: { type: "object", oneOf: modules.map((module) => calculationSchema(module, true)) }, fixedKind: undefined },
  ...modules.map((module) => ({ name: `calculate_${module.kind.replace(/-/g, "_")}`, title: `${module.label}：${module.description}（不保存档案）`, method: "POST" as const, path: "/charts/calculate", fixedKind: module.kind, inputSchema: calculationSchema(module, false) })),
];

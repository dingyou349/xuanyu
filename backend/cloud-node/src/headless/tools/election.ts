import { RECORD_ID_PATTERN, SOURCE_SCHEMA } from "../sourceSchema.js";
import type { LocalTool } from "../toolTypes.js";

const riziEvents = ["marriage", "start", "move", "bed", "trade", "travel", "pray", "burial"];
const fengshuiSchools = ["bazhai", "xuankong", "sanhe", "jinsuo", "qiankun", "zibai", "fuxing", "jingyin", "dagua", "xingshi", "zeri",
  "liufa", "mingli", "luopan", "daxuankong", "shuilong", "huasha", "zhaiduan"];
const object = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

export const electionTools: LocalTool[] = [
  {
    name: "search_rizi", title: "日子馆个性化择日", level: "read", timeoutMs: 60000,
    description: "按事项在通书全年候选中结合当事人八字评分。冲任一当事人本命年的日期会排除。本人和配偶同在时另给合婚资料。",
    inputSchema: { type: "object", additionalProperties: false, required: ["event", "year", "persons"], properties: {
      event: { type: "string", enum: riziEvents, description: "marriage 婚嫁、start 起基、move 新居入伙、bed 安床、trade 交易立券、travel 出行、pray 祭祀祈福、burial 安葬" },
      year: { type: "integer", minimum: 1, maximum: 9999 },
      persons: { type: "array", minItems: 1, maxItems: 6, items: { type: "object", additionalProperties: false, properties: {
        role: { type: "string", enum: ["self", "spouse", "family"], description: "本人、配偶、家人。缺省为第一位本人，其余家人" },
        recordId: { type: "string", pattern: RECORD_ID_PATTERN, description: "已存命盘，与 birth 二选一" },
        birth: { type: "string", maxLength: 60, description: "出生时间，如 1990-01-01 08:00，与 recordId 二选一" },
        calendar: { type: "string", enum: ["solar", "lunar"] },
        zone: { type: "string", pattern: "^[+-]\\d{2}:\\d{2}$" },
        gender: { type: "string", enum: ["male", "female", "unknown"] },
        name: { type: "string", maxLength: 40 },
      } } },
      topN: { type: "integer", minimum: 1, maximum: 60, default: 15 },
      strongOnly: { type: "boolean", default: false, description: "只取综合分 8 分以上的强吉日" },
    } },
    outputSchema: { type: "object", required: ["content", "count"], properties: {
      content: { type: "string" }, count: { type: "integer" }, dates: { type: "array", items: { type: "object" } },
    } },
    private: args => Array.isArray(args.persons) && args.persons.some(person => Boolean(object(person).recordId)),
    run: (args, ctx) => ctx.web("searchRizi", args),
  },
  {
    name: "scan_election_moments", title: "择日盘逐时或逐日择优", level: "read", timeoutMs: 180000,
    description: "对当日 6–22 时或起点后 14 日的同一时刻逐个排盘评分。支持流派、用事类型、命盘合参和危象日参数。",
    inputSchema: { type: "object", additionalProperties: false, required: ["source"], properties: {
      source: { ...SOURCE_SCHEMA, description: "已存择日盘或临时起课时间与地点" },
      mode: { type: "string", enum: ["hours", "days"], default: "hours" },
      options: { type: "object", additionalProperties: true, description: "用事类型、流派与判读口径，与 cast_technique 的 election 选项一致" },
      limit: { type: "integer", minimum: 1, maximum: 17, default: 5 },
    } },
    outputSchema: { type: "object", required: ["ranked", "total"], properties: {
      ranked: { type: "array", items: { type: "object", required: ["time", "score"] } }, total: { type: "integer" },
      failed: { type: "integer" }, recommendation: { type: "string" }, mode: { type: "string" },
    } },
    private: args => object(args.source).kind === "record" || Boolean(object(args.options).natalRecordId),
    run: (args, ctx) => ctx.web("scanElectionMoments", args),
  },
  {
    name: "cast_fengshui", title: "风水理气起局", level: "read", timeoutMs: 30000,
    description: "按所选理气流派起局并输出工作台正文。showDefaults 返回该派接受的参数和初值。",
    inputSchema: { type: "object", additionalProperties: false, required: ["school"], properties: {
      school: { type: "string", enum: fengshuiSchools, description: "八宅、玄空飞星、三合水法、金锁玉关、乾坤国宝、紫白、辅星、净阴净阳、玄空大卦、形势、择日、六法、命理、罗经、大玄空、水龙、化煞、阳宅判断" },
      params: { type: "object", description: "与各派工作台参数同形，例如玄空 {yun:9,xiangShan:'午',year:2026}" },
      showDefaults: { type: "boolean", default: false },
      maxChars: { type: "integer", minimum: 200, maximum: 60000 },
    } },
    outputSchema: { type: "object", required: ["content"], properties: {
      content: { type: "string" }, school: { type: "string" }, available: { type: "boolean" }, defaults: { type: "object" },
      ignoredParams: { type: "array", items: { type: "string" } },
    } },
    run: (args, ctx) => ctx.web("castFengshui", args),
  },
];

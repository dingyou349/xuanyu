import { SOURCE_SCHEMA } from '../sourceSchema.js';
import type { LocalTool, ToolArgs } from '../toolTypes.js';

const bodies = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn',
  'Uranus', 'Neptune', 'Pluto', 'North Node', 'South Node'];
const place = { type: 'string', maxLength: 80 };
const latitude = { type: 'number', minimum: -90, maximum: 90 };
const longitude = { type: 'number', minimum: -180, maximum: 180 };
const content = { type: 'string' };
const readsRecord = (args: ToolArgs) => (args.source as { kind?: unknown } | undefined)?.kind === 'record';

export const astrologyTools: LocalTool[] = [
  {
    name: 'sky_at',
    title: '天象取数',
    description: '查询指定时地的行星方位、高度、赤经赤纬、升中落及月相，可同时查询恒星。缺省时刻取观测地的现在。',
    level: 'read',
    timeoutMs: 30000,
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: {
        divTime: { type: 'string', maxLength: 60 },
        calendar: { type: 'string', enum: ['solar', 'lunar'] },
        place, gpsLat: latitude, gpsLon: longitude,
        zone: { type: 'string', pattern: '^[+-]\\d{2}:\\d{2}$' },
        bodies: { type: 'array', items: { type: 'string', enum: bodies }, maxItems: 12 },
        fixedStars: { type: 'boolean', default: false },
        brightestStars: { type: 'integer', minimum: 0, maximum: 60, default: 0 },
        visibleOnly: { type: 'boolean', default: false },
      },
    },
    outputSchema: {
      type: 'object', required: ['content'],
      properties: { content, divTime: { type: 'string' }, zone: { type: 'string' } },
    },
    run: (args, ctx) => ctx.web('skyAt', args),
  },
  {
    name: 'cast_acg',
    title: '占星地图',
    description: '按本命盘计算世界各地的行星角化线，可按地名或经纬度查询某地附近的行星线。',
    level: 'read',
    private: readsRecord,
    timeoutMs: 60000,
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['source'],
      properties: {
        source: SOURCE_SCHEMA,
        point: { type: 'object', additionalProperties: false, properties: { place, lat: latitude, lon: longitude } },
        orb: { type: 'number', minimum: 0.5, maximum: 10 },
        maxChars: { type: 'integer', minimum: 500, maximum: 60000, default: 12000 },
      },
    },
    outputSchema: { type: 'object', required: ['content'], properties: { content, point: { type: 'object' } } },
    run: (args, ctx) => ctx.web('castAcg', args),
  },
  {
    name: 'rectify_india',
    title: '印占校时',
    description: '扫描出生时刻附近的 Lagna 子主区段，按 RP 和 Pranapada 等判据给出候选及证据。',
    level: 'read',
    private: readsRecord,
    timeoutMs: 60000,
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['source'],
      properties: {
        source: SOURCE_SCHEMA,
        windowMinutes: { type: 'integer', minimum: 1, maximum: 240, default: 30 },
        stepSeconds: { type: 'integer', minimum: 1, maximum: 600, default: 60 },
        rpSource: { type: 'string', enum: ['anchor', 'candidate'], default: 'anchor' },
      },
    },
    outputSchema: {
      type: 'object', required: ['content'], properties: { content, candidates: { type: 'array', items: { type: 'object' } } },
    },
    run: (args, ctx) => ctx.web('rectifyIndia', args),
  },
];

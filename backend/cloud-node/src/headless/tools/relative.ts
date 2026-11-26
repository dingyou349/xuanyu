import { RECORD_ID_PATTERN } from '../sourceSchema.js';
import type { LocalTool, ToolArgs } from '../toolTypes.js';

const person = {
  type: 'object', additionalProperties: false, required: ['kind'],
  properties: {
    kind: { type: 'string', enum: ['record', 'natal'] },
    cid: { type: 'string', pattern: RECORD_ID_PATTERN },
    birth: { type: 'string', maxLength: 60 },
    calendar: { type: 'string', enum: ['solar', 'lunar'] },
    name: { type: 'string', maxLength: 60 },
    place: { type: 'string', maxLength: 80 },
    gpsLat: { type: 'number', minimum: -90, maximum: 90 },
    gpsLon: { type: 'number', minimum: -180, maximum: 180 },
    zone: { type: 'string', pattern: '^[+-]\\d{2}:\\d{2}$' },
    gender: { type: 'string', enum: ['male', 'female', 'unknown'] },
  },
  allOf: [
    { if: { properties: { kind: { const: 'record' } } }, then: { required: ['cid'] } },
    { if: { properties: { kind: { const: 'natal' } } }, then: { required: ['birth'] } },
  ],
};
const readsRecord = (value: unknown) => (value as { kind?: unknown } | undefined)?.kind === 'record';
const titles = { type: 'array', items: { type: 'string' } };

export const castRelativeTool: LocalTool = {
  name: 'cast_relative',
  title: '无头合盘取数',
  description: '计算两张命盘的西洋合盘、八字合婚对照或紫微合盘对照。可按段名读取正文和使用已存命盘。',
  level: 'read',
  private: (args: ToolArgs) => readsRecord(args.a) || readsRecord(args.b),
  timeoutMs: 120000,
  inputSchema: {
    type: 'object', additionalProperties: false, required: ['a', 'b'],
    properties: {
      a: { ...person, description: '本人' },
      b: { ...person, description: '对方' },
      modes: { type: 'array', items: { type: 'string', enum: ['western', 'bazi', 'ziwei'] }, minItems: 1, maxItems: 3, default: ['western'] },
      maxChars: { type: 'integer', minimum: 500, maximum: 60000, default: 12000 },
      sections: { ...titles, maxItems: 12 },
      westernExtras: { type: 'array', items: { type: 'string', enum: ['timespace', 'marks'] }, maxItems: 2 },
    },
  },
  outputSchema: {
    type: 'object', required: ['sections', 'content', 'truncated', 'totalChars'],
    properties: {
      sections: { type: 'array', items: { type: 'object', required: ['mode', 'title', 'chars'],
        properties: { mode: { type: 'string' }, title: { type: 'string' }, chars: { type: 'integer' } } } },
      missing: titles, content: { type: 'string' }, truncated: { type: 'boolean' }, totalChars: { type: 'integer' },
      sectionTitles: titles, pickedSections: titles, omittedSections: titles,
    },
  },
  run: (args, ctx) => ctx.web('castRelative', args),
};

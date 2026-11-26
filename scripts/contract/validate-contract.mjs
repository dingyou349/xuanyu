#!/usr/bin/env node
// Validate the maintained API snapshot without needing the retired service.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'head', 'options']);
const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
const rowKey = (row) => `${row.controller}|${row.path}|${row.status}`;

export function validateContract(spec, ledger) {
  const errors = [];
  if (!object(spec) || !object(spec.paths)) return ['缺少 paths 对象'];
  if (!/^3\.1\./.test(spec.openapi ?? '')) errors.push('OpenAPI 版本必须为 3.1.x');
  if (!spec.info?.version || !Array.isArray(spec.servers) || !spec.servers[0]?.url) errors.push('缺少版本或服务器地址');
  const ids = new Set();
  let operations = 0;
  for (const [path, item] of Object.entries(spec.paths)) {
    if (!path.startsWith('/api/v1/')) errors.push(`非法路径 ${path}`);
    if (!object(item)) { errors.push(`路径 ${path} 的内容不是对象`); continue; }
    const names = [...path.matchAll(/\{([^{}]+)\}/g)].map((match) => match[1]);
    for (const [method, op] of Object.entries(item)) {
      const where = `${method.toUpperCase()} ${path}`;
      if (!METHODS.has(method) || !object(op)) { errors.push(`${where} 方法或内容非法`); continue; }
      operations++;
      if (typeof op.operationId !== 'string' || !op.operationId.trim()) errors.push(`${where} 缺少 operationId`);
      else if (ids.has(op.operationId)) errors.push(`${where} operationId 重复: ${op.operationId}`);
      else ids.add(op.operationId);
      if (op['x-shape'] !== 'opaque') errors.push(`${where} 缺少 opaque 形状标记`);
      const params = Array.isArray(op.parameters) ? op.parameters : [];
      const keys = new Set();
      for (const param of params) {
        const key = `${param?.in}:${param?.name}`;
        if (keys.has(key)) errors.push(`${where} 参数重复 ${key}`);
        keys.add(key);
        if (param?.in === 'path' && (!names.includes(param.name) || param.required !== true)) errors.push(`${where} path 参数 ${param.name} 不匹配或非必填`);
      }
      for (const name of names) {
        if (!params.some((param) => param?.in === 'path' && param.name === name && param.required === true)) errors.push(`${where} 缺少必填 path 参数 ${name}`);
      }
      if (method === 'get' && op.requestBody) errors.push(`${where} 不应带请求体`);
      if (op.requestBody && !Object.keys(op.requestBody.content ?? {}).length) errors.push(`${where} 请求体缺少 content`);
      const responses = object(op.responses) ? op.responses : {};
      if (!Object.keys(responses).some((code) => /^2\d\d$/.test(code))) errors.push(`${where} 缺少 2xx 响应`);
      for (const code of ['400', '500']) {
        if (!responses[code]?.content?.['application/json']) errors.push(`${where} 缺少 ${code} JSON 响应`);
      }
    }
  }
  const counts = spec['x-contract']?.counts ?? {};
  const surface = spec['x-pc-source-surface'];
  const proxyRoutes = spec['x-proxy-routes'];
  if (counts.operations !== operations) errors.push('operations 计数不一致');
  if (counts.paths !== Object.keys(spec.paths).length) errors.push('paths 计数不一致');
  if (!Array.isArray(proxyRoutes) || counts.proxyRoutes !== proxyRoutes.length) errors.push('proxyRoutes 计数不一致');
  if (!object(surface) || !Array.isArray(surface.entries) || !Array.isArray(ledger?.rows)) errors.push('缺少冻结面或台账');
  else {
    if (counts.baselineEndpoints !== surface.entries.length || surface.observedEndpoints !== surface.entries.length || surface.baselineEndpoints !== surface.entries.length) errors.push('冻结面条数不一致');
    if (counts.frozenSurfaceTotal !== operations + surface.entries.length) errors.push('冻结面总数不一致');
    if (JSON.stringify(surface.entries.map(rowKey).sort()) !== JSON.stringify(ledger.rows.map(rowKey).sort())) errors.push('冻结面与入库台账不一致');
    const statusCounts = surface.entries.reduce((acc, row) => { acc[row.status] = (acc[row.status] ?? 0) + 1; return acc; }, {});
    for (const status of new Set([...Object.keys(statusCounts), ...Object.keys(surface.statusCounts ?? {})])) {
      if (statusCounts[status] !== surface.statusCounts?.[status] || statusCounts[status] !== ledger.counts?.[status]) errors.push(`台账状态计数不一致: ${status}`);
    }
  }
  return errors;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const spec = JSON.parse(readFileSync(join(ROOT, 'docs/contract/openapi.v1.json'), 'utf8'));
    const ledger = JSON.parse(readFileSync(join(ROOT, 'docs/contract/endpoint-ledger.v1.json'), 'utf8'));
    const errors = validateContract(spec, ledger);
    if (errors.length) {
      for (const error of errors) console.error(`[contract] ${error}`);
      process.exitCode = 1;
    } else console.log(`[contract] OK: ${spec['x-contract'].counts.operations} operations / ${Object.keys(spec.paths).length} paths; frozen ledger ${ledger.rows.length}`);
  } catch (error) {
    console.error(`[contract] ${error.message}`);
    process.exitCode = 1;
  }
}

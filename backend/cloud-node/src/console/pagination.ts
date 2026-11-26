import { createHash } from 'node:crypto';
import { isoInstant } from '../memberships/resolver.js';
import { ConsoleError } from './http.js';

export interface PageInput {
  limit: number; search: string; status: string; userId: string;
  membershipStatus: string; createdFrom: string; createdThrough: string;
  cursor: { createdAt: string; id: string } | null; scope: string;
}

function invalid(): never { throw new ConsoleError(400, 'INVALID_INPUT', '分页或筛选参数无效'); }
function optionalString(value: unknown, max: number): string {
  if (value === undefined || value === '') return '';
  if (typeof value !== 'string' || value.length > max || /[\x00-\x1f]/.test(value)) return invalid();
  return value.trim();
}
function optionalDate(value: unknown): string {
  const date = optionalString(value, 10);
  if (!date) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000') ||
      !Number.isFinite(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) return invalid();
  return date;
}

/** Cursors retain the original PostgreSQL microseconds in normalized UTC. */
export function pageInput(params: Record<string, unknown>, kind: string, statuses: readonly string[]): PageInput {
  const allowed = ['limit', 'cursor', 'search', 'status', 'userId', ...(kind === 'users' ? ['membershipStatus', 'createdFrom', 'createdThrough'] : [])];
  if (Object.keys(params).some(key => !allowed.includes(key))) return invalid();
  const search = optionalString(params.search, 200), status = optionalString(params.status, 40), userId = optionalString(params.userId, 255);
  const membershipStatus = optionalString(params.membershipStatus, 40), createdFrom = optionalDate(params.createdFrom), createdThrough = optionalDate(params.createdThrough);
  if (status && !statuses.includes(status)) return invalid();
  if (membershipStatus && !['ACTIVE', 'SCHEDULED', 'EXPIRED', 'NO_ACTIVE'].includes(membershipStatus)) return invalid();
  if (createdFrom && createdThrough && createdFrom > createdThrough) return invalid();
  const rawLimit = params.limit;
  const limit = rawLimit === undefined || rawLimit === '' ? 30 : Number(rawLimit);
  if ((typeof rawLimit !== 'undefined' && typeof rawLimit !== 'string' && typeof rawLimit !== 'number') ||
      (typeof rawLimit === 'string' && rawLimit !== '' && !/^[1-9][0-9]*$/.test(rawLimit)) || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) return invalid();
  const scope = createHash('sha256').update(JSON.stringify({ kind, search, status, userId,
    ...(membershipStatus ? { membershipStatus } : {}), ...(createdFrom ? { createdFrom } : {}), ...(createdThrough ? { createdThrough } : {}) })).digest('hex');
  let cursor: PageInput['cursor'] = null;
  if (params.cursor !== undefined && params.cursor !== '') {
    const encoded = params.cursor;
    if (typeof encoded !== 'string' || encoded.length > 2048 || !/^[A-Za-z0-9_-]+$/.test(encoded)) return invalid();
    try {
      const decoded = Buffer.from(encoded, 'base64url');
      if (decoded.toString('base64url') !== encoded) return invalid();
      const value = JSON.parse(decoded.toString('utf8')) as Record<string, unknown>;
      if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join(',') !== 'createdAt,id,scope,v' ||
        value.v !== 1 || value.scope !== scope || typeof value.createdAt !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}(?:\d{3})?Z$/.test(value.createdAt) ||
        !Number.isFinite(Date.parse(value.createdAt)) || new Date(value.createdAt).toISOString() !== value.createdAt.replace(/(\.\d{3})\d{3}Z$/, '$1Z') ||
        typeof value.id !== 'string' || !value.id || value.id.length > 520 || /[\x00-\x1f]/.test(value.id)) return invalid();
      cursor = { createdAt: value.createdAt, id: value.id };
    } catch (error) { if (error instanceof ConsoleError) throw error; return invalid(); }
  }
  return { limit, search, status, userId, membershipStatus, createdFrom, createdThrough, cursor, scope };
}

export function pageResult<T>(rows: readonly Record<string, unknown>[], input: PageInput, map: (row: Record<string, unknown>) => T): { items: T[]; nextCursor: string | null } {
  const visible = rows.slice(0, input.limit);
  const last = visible[visible.length - 1];
  let nextCursor: string | null = null;
  if (rows.length > input.limit && last) {
    if (last.created_at === null || last.created_at === undefined) throw new ConsoleError(503, 'INCOMPLETE_DATA', '历史记录缺少创建时间，无法完整分页');
    if (typeof last.created_at !== 'string' || typeof last.id !== 'string') throw new Error('Invalid pagination columns');
    nextCursor = Buffer.from(JSON.stringify({ v: 1, scope: input.scope, createdAt: isoInstant(last.created_at, 'page.created_at'), id: last.id })).toString('base64url');
  }
  return { items: visible.map(map), nextCursor };
}

/** Escape LIKE wildcards so the search string is always literal. */
export function likePattern(value: string): string { return `%${value.replace(/[\\%_]/g, character => `\\${character}`)}%`; }

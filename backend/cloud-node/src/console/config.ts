import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PoolConfig } from 'pg';
import { resolveAiDatabaseConfig } from '../ai/database.js';

export function resolveConsoleProjectRoot(env: NodeJS.ProcessEnv, projectParent: string): string {
  if (env.HOROSA_ADMIN_ROOT) return resolve(env.HOROSA_ADMIN_ROOT);
  const current = resolve(projectParent, 'xuanyu-admin');
  return existsSync(current) ? current : resolve(projectParent, 'horosa-admin');
}

/** Local HTTP is permitted only for an explicitly configured loopback SSH tunnel. */
export function resolveConsoleOrigins(env: NodeJS.ProcessEnv): string[] {
  const production = env.NODE_ENV === 'production';
  const origins = (env.HOROSA_ADMIN_ORIGINS ?? (!production ? 'http://127.0.0.1:5199,http://localhost:5199' : ''))
    .split(',').map(value => value.trim()).filter(Boolean);
  if (origins.length === 0 || origins.some(origin => {
    try {
      const parsed = new URL(origin);
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== origin) return true;
      if (!production || parsed.protocol === 'https:') return false;
      return env.HOROSA_ADMIN_TRUST_LOOPBACK_TUNNEL !== '1' || parsed.protocol !== 'http:' || parsed.hostname !== '127.0.0.1';
    } catch { return true; }
  })) throw new Error('Management requires explicit HTTPS origins or an explicitly trusted loopback tunnel');
  return origins;
}

/** The admin and the client share business tables; the override is test-only. */
export function resolveConsoleDatabaseConfig(env: NodeJS.ProcessEnv): PoolConfig {
  const testAddress = env.HOROSA_ADMIN_TEST_DATABASE_URL?.trim();
  let test: PoolConfig | undefined;
  if (testAddress) {
    if (env.NODE_ENV === 'production') throw new Error('Production management cannot use the test database override');
    let parsed: URL;
    try { parsed = new URL(testAddress); } catch { throw new Error('Invalid local management test database configuration'); }
    const host = parsed.hostname.replace(/^\[|\]$/g, '');
    let user: string;
    try { user = decodeURIComponent(parsed.username); } catch { throw new Error('Invalid local management test database configuration'); }
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol) || !['localhost', '127.0.0.1', '::1'].includes(host) ||
        !/^\/horosa_test(?:_[a-z0-9_]+)?$/.test(parsed.pathname) || !/^[A-Za-z_][A-Za-z0-9_.-]{0,127}$/.test(user) ||
        parsed.password || parsed.search || parsed.hash) throw new Error('Invalid local management test database configuration');
    test = { host, port: Number(parsed.port || 5432), database: parsed.pathname.slice(1), user, password: '', ssl: false,
      max: 8, connectionTimeoutMillis: 3000, idleTimeoutMillis: 30000 };
  }
  return resolveAiDatabaseConfig(env) ?? test ?? (() => { throw new Error('Configure the shared business PostgreSQL before using management'); })();
}

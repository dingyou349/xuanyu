import { describe, expect, it } from 'vitest';
import { resolveConsoleDatabaseConfig, resolveConsoleOrigins } from '../src/console/config.js';

describe('management database configuration', () => {
  it('uses the same authenticated business database configuration', () => {
    const config = resolveConsoleDatabaseConfig({ HOROSA_AI_DATABASE_URL: 'postgresql://db.example.test/business',
      HOROSA_AI_DATABASE_USER: 'fixture', HOROSA_AI_DATABASE_PASSWORD: 'synthetic-secret' });
    expect(config).toMatchObject({ host: 'db.example.test', database: 'business', user: 'fixture', password: 'synthetic-secret', ssl: { rejectUnauthorized: true } });
  });
  it('accepts only an explicitly named loopback synthetic database outside production', () => {
    expect(resolveConsoleDatabaseConfig({ HOROSA_ADMIN_TEST_DATABASE_URL: 'postgresql://horosa_test@127.0.0.1:55433/horosa_test_console' }))
      .toMatchObject({ host: '127.0.0.1', port: 55433, database: 'horosa_test_console', user: 'horosa_test', ssl: false });
    expect(resolveConsoleDatabaseConfig({ HOROSA_ADMIN_TEST_DATABASE_URL: 'postgresql://horosa_test@[::1]:55433/horosa_test' })?.host).toBe('::1');
  });
  it('rejects production overrides, nonlocal databases, credentials in URLs, parameters and missing settings without echoing them', () => {
    const bad = [
      { NODE_ENV: 'production', HOROSA_ADMIN_TEST_DATABASE_URL: 'postgresql://horosa_test@127.0.0.1/horosa_test' },
      { HOROSA_ADMIN_TEST_DATABASE_URL: 'postgresql://horosa_test@db.example.test/horosa_test' },
      { HOROSA_ADMIN_TEST_DATABASE_URL: 'postgresql://horosa_test@127.0.0.1/real_business' },
      { HOROSA_ADMIN_TEST_DATABASE_URL: 'postgresql://horosa_test:secret-value@127.0.0.1/horosa_test' },
      { HOROSA_ADMIN_TEST_DATABASE_URL: 'postgresql://horosa_test@127.0.0.1/horosa_test?sslmode=disable' },
      { HOROSA_ADMIN_TEST_DATABASE_URL: 'postgresql://horosa_test@127.0.0.1/horosa_test#secret-value' },
      { HOROSA_ADMIN_TEST_DATABASE_URL: 'not-a-url-secret-value' }, {},
    ];
    for (const env of bad) {
      try { resolveConsoleDatabaseConfig(env); throw Error('accepted invalid database'); }
      catch (error) { expect((error as Error).message).not.toMatch(/secret-value|accepted invalid/); }
    }
  });
});

describe('management browser origins', () => {
  it('requires HTTPS in production unless an explicit loopback tunnel is enabled', () => {
    expect(() => resolveConsoleOrigins({ NODE_ENV: 'production', HOROSA_ADMIN_ORIGINS: 'http://127.0.0.1:5199' })).toThrow();
    expect(resolveConsoleOrigins({ NODE_ENV: 'production', HOROSA_ADMIN_ORIGINS: 'https://admin.example.test' }))
      .toEqual(['https://admin.example.test']);
    expect(resolveConsoleOrigins({ NODE_ENV: 'production', HOROSA_ADMIN_TRUST_LOOPBACK_TUNNEL: '1',
      HOROSA_ADMIN_ORIGINS: 'http://127.0.0.1:5199' })).toEqual(['http://127.0.0.1:5199']);
  });
  it('does not allow remote HTTP origins, credentials, paths, or deceptive loopback names with the tunnel enabled', () => {
    for (const origin of ['http://admin.example.test', 'http://127.0.0.1.example.test', 'http://localhost:5199',
      'http://127.0.0.1:5199/path', 'http://user@127.0.0.1:5199', 'https://admin.example.test/path']) {
      expect(() => resolveConsoleOrigins({ NODE_ENV: 'production', HOROSA_ADMIN_TRUST_LOOPBACK_TUNNEL: '1',
        HOROSA_ADMIN_ORIGINS: origin })).toThrow();
    }
  });
});

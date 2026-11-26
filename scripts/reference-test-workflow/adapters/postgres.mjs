import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runVitestCommand } from './vitest.mjs';

const countKeys = ['collected', 'passed', 'failed', 'skipped', 'todo', 'cancelled'];
const blocked = reason => ({ status: 'blocked', reason, counts: null, cases: [], process: null });
const urlKey = /^HOROSA_[A-Z0-9_]*PG_URL$/;
// These four existing tests deliberately contain fixed synthetic endpoints.
// Their exact bytes must match this audit before an adapter may enable them;
// any source change forces a fresh review instead of guessing its target.
const fixedFixtures = {
  'backend/cloud-node/test/ai-chat-quota-pg.integration.test.ts': {
    sha256: '760860606014fc0668d796b5f5bb740d92fad9efac80f0181bdd3a3b6bebc661', toggle: 'HOROSA_TEST_QUOTA_DB',
    url: 'postgresql://horosa_test:synthetic-test-only@127.0.0.1:15432/horosa_quota_test',
  },
  'backend/cloud-node/test/ai-conversation-limits-pg.integration.test.ts': {
    sha256: 'afa0116719cd97b513f838858de8ed9d6203dc2c53f8f8ed8e797bb435e6dfee', toggle: 'HOROSA_TEST_QUOTA_DB',
    url: 'postgresql://horosa_test:synthetic-test-only@127.0.0.1:15432/horosa_quota_test',
  },
  'backend/cloud-node/test/auth-throttle-pg.integration.test.ts': {
    sha256: '3420401e3cd600a7a06b34554b5124d74cceb9d5002eeb6abdd5af9d245ecf16', toggle: 'HOROSA_TEST_QUOTA_DB',
    url: 'postgresql://horosa_test:synthetic-test-only@127.0.0.1:15432/horosa_quota_test',
  },
  'backend/cloud-node/test/ai-trial-pg.integration.test.ts': {
    sha256: 'e26669313e3694a1df0d763c07f499383678dc6ac7d65554505d4cd6834ff908', toggle: 'HOROSA_TEST_TRIAL_DB',
    url: 'postgresql://horosa_trial_test:synthetic-trial-test-only@127.0.0.1:15433/horosa_trial_test',
  },
};

function validatePlanShape({ optIn, config, files, expectedEnvironment }) {
  const issues = [], addresses = [];
  if (optIn !== true) issues.push('未显式允许重置专用测试库');
  if (config?.version !== 1 || !/^[0-9a-f]{64}$/.test(config.containerId ?? '') ||
      !/^sha256:[0-9a-f]{64}$/.test(config.imageId ?? '') || !/^[0-9a-f]{32,64}$/.test(config.fixtureToken ?? '') ||
      typeof config.createdAt !== 'string' || !Number.isFinite(Date.parse(config.createdAt)) || !config.files || typeof config.files !== 'object') {
    issues.push('专用容器身份配置无效'); return { issues, addresses };
  }
  if (!Array.isArray(files) || !files.length || new Set(files).size !== files.length ||
      files.some(file => !/^backend\/cloud-node\/test\/.+\.integration\.test\.ts$/.test(file) || file.split('/').includes('..'))) {
    issues.push('数据库测试范围无效'); return { issues, addresses };
  }
  if (Object.keys(config.files).sort().join('\0') !== [...files].sort().join('\0')) issues.push('数据库测试文件配置不完整或含多余文件');
  for (const file of files) {
    const env = config.files[file];
    const required = expectedEnvironment?.[file];
    if (required?.fixed === true) {
      const fixture = fixedFixtures[file];
      if (!fixture || required.sourceSha256 !== fixture.sha256 || !env || typeof env !== 'object' || Array.isArray(env) ||
          Object.keys(env).length !== 1 || env[fixture.toggle] !== '1') {
        issues.push(`固定测试库配置或源码指纹无效：${file}`); continue;
      }
      const target = new URL(fixture.url);
      addresses.push({ file, key: fixture.toggle, value: fixture.url, port: Number(target.port),
        database: target.pathname.slice(1), role: target.username });
      continue;
    }
    if (!env || typeof env !== 'object' || Array.isArray(env) || !Array.isArray(required) || !required.length ||
        required.some(key => !urlKey.test(key) || !Object.hasOwn(env, key)) || Object.keys(env).some(key => !urlKey.test(key))) {
      issues.push(`测试库地址配置不完整：${file}`); continue;
    }
    for (const [key, value] of Object.entries(env)) {
      try {
        const url = new URL(value);
        if (url.protocol !== 'postgresql:' || url.hostname !== '127.0.0.1' || !['55433', '55435'].includes(url.port) ||
            url.username !== 'horosa_test' || url.password || url.search || url.hash || !/^\/horosa_test_[a-z0-9_]+$/.test(url.pathname)) throw new Error('unsafe');
        addresses.push({ file, key, value, port: Number(url.port), database: url.pathname.slice(1), role: url.username });
      } catch { issues.push(`测试库地址无效：${file} / ${key}`); }
    }
  }
  return { issues, addresses };
}

export function validatePostgresIsolation({ optIn, config, inspected, files, expectedEnvironment }) {
  const { issues, addresses } = validatePlanShape({ optIn, config, files, expectedEnvironment });
  if (!inspected || inspected.id !== config?.containerId || inspected.createdAt !== config?.createdAt || inspected.imageId !== config?.imageId ||
      inspected.fixtureToken !== config?.fixtureToken || inspected.running !== true || inspected.tmpfsData !== true || inspected.persistentDataMount !== false) {
    issues.push('容器身份或临时数据库存储未确认');
  }
  if (!Array.isArray(inspected?.ports) || addresses.some(address => !inspected.ports.some(port => port.host === '127.0.0.1' && port.port === address.port))) {
    issues.push('测试端口未绑定到专用容器的回环接口');
  }
  return { ok: issues.length === 0, issues, addresses };
}

export async function executePostgresPlan({ optIn, config, files, expectedEnvironment, services }) {
  const preliminary = validatePlanShape({ optIn, config, files, expectedEnvironment });
  if (preliminary.issues.length) return blocked(preliminary.issues.join('；'));
  const results = [], isolation = [];
  let clusterId = null;
  for (const file of files) {
    for (const phase of ['before', 'after']) {
      let inspected, probe;
      try {
        inspected = await services.inspect(config);
        const checked = validatePostgresIsolation({ optIn, config, inspected, files, expectedEnvironment });
        if (!checked.ok) return { ...blocked(checked.issues.join('；')), completedFiles: results, isolation };
        probe = await services.probe(config, checked.addresses.filter(item => item.file === file));
        if (!probe?.ok || typeof probe.clusterId !== 'string' || !probe.clusterId || (clusterId !== null && clusterId !== probe.clusterId)) {
          return { ...blocked('测试库与专用容器的数据库集群身份不一致'), completedFiles: results, isolation };
        }
        clusterId = probe.clusterId;
        isolation.push({ file, phase, containerId: inspected.id, createdAt: inspected.createdAt, imageId: inspected.imageId, clusterId });
      } catch { return { ...blocked('无法确认专用容器和测试库身份'), completedFiles: results, isolation }; }
      if (phase === 'before') {
        try { results.push({ file, ...await services.executeFile(file, { ...config.files[file], HOROSA_RUN_PG_TESTS: '1' }) }); }
        catch (error) { results.push({ file, status: 'invalid', reason: error.message, counts: null, cases: [], process: null }); }
      }
    }
  }
  const counts = Object.fromEntries(countKeys.map(key => [key, results.reduce((sum, item) => sum + (item.counts?.[key] ?? 0), 0)]));
  const bad = results.find(item => item.status !== 'passed');
  return { status: bad?.status ?? 'passed', counts, cases: results.flatMap(item => item.cases ?? []),
    process: (bad ?? results.at(-1))?.process ?? null, files: results, isolation };
}

function inspectContainer(config) {
  const result = spawnSync('docker', ['inspect', '--type', 'container', config.containerId],
    { encoding: 'utf8', timeout: 15000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
  if (result.status !== 0) throw new Error('Docker 容器不可检查');
  let container;
  try { [container] = JSON.parse(result.stdout); } catch { throw new Error('Docker 身份结果无效'); }
  const dataDir = (container.Config?.Env ?? []).find(item => item.startsWith('PGDATA='))?.slice(7) || '/var/lib/postgresql/data';
  const coversData = path => dataDir === path || dataDir.startsWith(`${path}/`);
  const tmpfsData = Object.keys(container.HostConfig?.Tmpfs ?? {}).some(coversData);
  const persistentDataMount = (container.Mounts ?? []).some(item => item.Type !== 'tmpfs' &&
    (coversData(item.Destination) || item.Destination?.startsWith(`${dataDir}/`)));
  const ports = (container.NetworkSettings?.Ports?.['5432/tcp'] ?? []).map(item => ({ host: item.HostIp, port: Number(item.HostPort) }));
  const nonHostNetwork = container.HostConfig?.NetworkMode !== 'host' && container.HostConfig?.Privileged !== true;
  return { id: container.Id, createdAt: container.Created, imageId: container.Image, running: container.State?.Running === true,
    fixtureToken: container.Config?.Labels?.['org.horosa.reference-test-fixture'], tmpfsData: tmpfsData && nonHostNetwork,
    persistentDataMount, ports };
}

async function probeContainerDatabases(root, config, addresses) {
  if (!addresses.length) return { ok: false };
  const module = await import(pathToFileURL(join(root, 'backend/cloud-node/node_modules/pg/lib/index.js')).href);
  const pg = module.default ?? module;
  const sql = 'SELECT current_database() AS db, current_user AS role, inet_server_port() AS port, (pg_control_system()).system_identifier::text AS cluster_id';
  let clusterId = null;
  for (const address of addresses) {
    // Verify from inside the already validated container first; only then make
    // the corresponding read-only loopback connection for a cluster match.
    const internal = spawnSync('docker', ['exec', config.containerId, 'psql', '-XAt', '-F', '|', '-v', 'ON_ERROR_STOP=1',
      '-U', address.role, '-d', address.database, '-c', sql], { encoding: 'utf8', timeout: 15000, windowsHide: true });
    if (internal.status !== 0) return { ok: false };
    const parts = internal.stdout.trim().split('|');
    if (parts.length !== 4 || parts[0] !== address.database || parts[1] !== address.role || parts[2] !== '5432' || !/^\d+$/.test(parts[3])) return { ok: false };
    const client = new pg.Client({ connectionString: address.value, connectionTimeoutMillis: 5000, statement_timeout: 5000 });
    try {
      await client.connect();
      const rows = (await client.query(sql)).rows;
      if (rows.length !== 1 || rows[0].db !== parts[0] || rows[0].role !== parts[1] || String(rows[0].port) !== parts[2] ||
          String(rows[0].cluster_id) !== parts[3] || (clusterId !== null && clusterId !== parts[3])) return { ok: false };
      clusterId = parts[3];
    } finally { await client.end().catch(() => {}); }
  }
  return { ok: true, clusterId };
}

export async function runPostgresSuite({ root, outputDir, files, timeoutMs, optIn, config }) {
  if (optIn !== true || !config) return blocked('需要显式允许重置和完整专用 tmpfs PostgreSQL 容器配置；不会连接默认数据库');
  const expectedEnvironment = {};
  for (const file of files) {
    if (!/^backend\/cloud-node\/test\/.+\.integration\.test\.ts$/.test(file) || file.split('/').includes('..')) throw new Error('数据库测试路径无效');
    const bytes = readFileSync(resolve(root, file)), source = bytes.toString('utf8'), fixed = fixedFixtures[file];
    if (fixed) {
      expectedEnvironment[file] = { fixed: true, sourceSha256: createHash('sha256').update(bytes).digest('hex') };
    } else {
      expectedEnvironment[file] = [...new Set([...source.matchAll(/process\.env\.(HOROSA_[A-Z0-9_]*PG_URL)\b/g)].map(match => match[1]))];
    }
  }
  let index = 0;
  return executePostgresPlan({ optIn, config, files, expectedEnvironment, services: {
    inspect: async current => inspectContainer(current),
    probe: async (current, addresses) => probeContainerDatabases(root, current, addresses),
    executeFile: async (file, testEnv) => {
      const directory = join(outputDir, String(++index)); mkdirSync(directory);
      const cwd = join(root, 'backend/cloud-node'), report = join(directory, 'vitest.json');
      const env = { ...process.env };
      for (const key of Object.keys(env)) if (/^(?:PG|DATABASE_URL$|HOROSA_.*(?:PG_URL|DATABASE_URL|PG_USER|PG_PASSWORD)$|HOROSA_TEST_(?:QUOTA|TRIAL)_DB$)/.test(key)) delete env[key];
      Object.assign(env, testEnv, { HOROSA_TEST_PG_USER: 'horosa_test', HOROSA_TEST_PG_PASSWORD: '' });
      const command = { executable: process.execPath, cwd, env, args: [join(cwd, 'node_modules/vitest/vitest.mjs'), 'run',
        '--reporter=dot', '--reporter=json', `--outputFile.json=${report}`, '--update=none', '--no-allowOnly', file.slice('backend/cloud-node/'.length)] };
      return runVitestCommand({ root, command, outputDir: directory, files: [file], timeoutMs });
    },
  } });
}

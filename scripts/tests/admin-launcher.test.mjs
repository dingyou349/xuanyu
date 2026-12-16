import test from "node:test";
import assert from "node:assert/strict";
import {
  buildAdminBackendEnv,
  isLoopbackAdminSessionEnabled,
  parseAdminCliArgs,
} from "../admin-launcher.mjs";

test("parseAdminCliArgs parses default and custom admin console options", () => {
  const prevCi = process.env.CI;
  const prevNoOpen = process.env.XUANYU_NO_OPEN;
  delete process.env.CI;
  delete process.env.XUANYU_NO_OPEN;
  try {
    const defaults = parseAdminCliArgs([]);
    assert.equal(defaults.adminPort, 5199);
    assert.equal(defaults.backendPort, 8093);
    assert.equal(defaults.backendUrl, null);
    assert.equal(defaults.openBrowser, true);
    assert.equal(defaults.watchBackend, true);
    assert.equal(defaults.status, false);

    const custom = parseAdminCliArgs([
      "--status",
      "--json",
      "--no-open",
      "--no-watch",
      "--port",
      "5201",
      "--backend-port",
      "8095",
      "--backend-url",
      "http://127.0.0.1:18090/some/path",
      "--standalone",
      "--new",
    ]);
    assert.equal(custom.status, true);
    assert.equal(custom.statusJson, true);
    assert.equal(custom.openBrowser, false);
    assert.equal(custom.watchBackend, false);
    assert.equal(custom.adminPort, 5201);
    assert.equal(custom.backendPort, 8095);
    assert.equal(custom.backendUrl, "http://127.0.0.1:18090");
    assert.equal(custom.forceStandalone, true);
    assert.equal(custom.allowDuplicate, true);

    assert.throws(() => parseAdminCliArgs(["--port", "80"]), /Invalid --port/);
    assert.throws(() => parseAdminCliArgs(["--backend-url", "ftp://127.0.0.1:8091"]), /http:\/\/ or https:\/\//);
  } finally {
    if (prevCi !== undefined) process.env.CI = prevCi;
    if (prevNoOpen !== undefined) process.env.XUANYU_NO_OPEN = prevNoOpen;
  }
});

test("isLoopbackAdminSessionEnabled distinguishes 200/401 enabled from 404 disabled", () => {
  assert.equal(isLoopbackAdminSessionEnabled({ status: 401 }), true);
  assert.equal(isLoopbackAdminSessionEnabled({ status: 200 }), true);
  assert.equal(isLoopbackAdminSessionEnabled({ status: 404 }), false);
  assert.equal(isLoopbackAdminSessionEnabled({ status: 502 }), false);
  assert.equal(isLoopbackAdminSessionEnabled(null), false);
});

test("buildAdminBackendEnv enables loopback admin and merges admin origins cleanly", () => {
  const env = buildAdminBackendEnv({
    stackEnv: {
      XUANYU_JWT_SECRET: "stack-secret-1234567890123456789012",
      XUANYU_ADMIN_ORIGINS: "http://127.0.0.1:5199",
    },
    overrideEnv: {},
    processEnv: {},
    backendPort: 8093,
    adminPort: 5205,
    standalone: false,
  });
  assert.equal(env.XUANYU_ENABLE_LOOPBACK_ADMIN, "1");
  assert.equal(env.XUANYU_ADMIN_TRUST_LOOPBACK_TUNNEL, "1");
  assert.equal(env.XUANYU_PORT, "8093");
  assert.match(env.XUANYU_ADMIN_ORIGINS, /http:\/\/127\.0\.0\.1:5199/);
  assert.match(env.XUANYU_ADMIN_ORIGINS, /http:\/\/127\.0\.0\.1:5205/);
  assert.match(env.XUANYU_ADMIN_ORIGINS, /http:\/\/localhost:5205/);
  assert.match(env.XUANYU_CORS_ALLOWED_ORIGINS, /http:\/\/127\.0\.0\.1:5205/);
});

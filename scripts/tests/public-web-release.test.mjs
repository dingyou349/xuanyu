import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { mkdir, mkdtemp, readFile, readdir, rm, unlink, writeFile } from "node:fs/promises";
import { writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { astrodataControlPaths, describeReleaseFile, publicAssetPath, releaseVersion, validateReleaseManifest } from "../../web/scripts/public-web-manifest.mjs";
import { packageManagerCommand, validateProductionWebEnv } from "../../deploy/public-web/build-release.mjs";
import { verifyPublicApi } from "../../deploy/public-web/verify-api-boundary.mjs";
import { PUBLIC_SITE_ORIGIN, SITE_RELEASE_MANIFEST } from "../../deploy/public-web/site-release.mjs";
import { checkReleaseEntrypoints, verifyPublicRelease, verifyReleaseFiles, writeSiteRelease } from "../../deploy/public-web/verify-release.mjs";
import { INDEXABLE_PAGES, PAGE_PATHS } from "../../site/src/routes.ts";
import { webReleaseStamp } from "../../web/src/platform/webRelease.ts";

const source = "source/xuanyu-0123456789ab-source.tar.gz";
const formalSource = "source/xuanyu-" + "a".repeat(40) + "-source.tar.gz";
const colorCss = ":root{--xy-control-primary:#175b4d}";
const script = "globalThis.astrodataReady = true;";
const cssName = "controls-" + describeReleaseFile(colorCss).sha256.slice(0, 24) + ".css";
const jsName = "controls-" + describeReleaseFile(script).sha256.slice(0, 24) + ".js";
const databaseHtml = '<link rel="stylesheet" href="' + cssName + '"><script src="' + jsName + '"></script>';

test("boots directly on the Baseline 2024+ runtime without legacy core-js shims and preserves cancellation semantics", () => {
  const result = spawnSync(process.execPath, ["--input-type=module", "--eval", String.raw`
    import assert from "node:assert/strict";
    import { readFileSync } from "node:fs";
    const entry = new URL("./web/src/main.tsx", import.meta.url);
    const entrySource = readFileSync(entry, "utf8");

    assert.doesNotMatch(entrySource, /webViewCompatibility|core-js/,
      "Baseline 2024+ entry must not ship legacy Chromium 83 core-js shims");
    assert.match(entrySource, /^\s*import "\.\/startApplication";\s*$/m,
      "application entry should load ./startApplication directly without a dynamic waterfall");

    const { ASTRO_SIDEREAL_AYANAMSA_OPTIONS: options } =
      await import(new URL("./renderers/astroSettings/astroOriginalSettingsOptions.ts", entry));
    assert.deepEqual(options[0], { value: "fagan_bradley", label: "fagan bradley" });

    const { throwIfAborted } = await import(new URL("./platform/abort.ts", entry));
    const basicAbort = new AbortController();
    throwIfAborted(basicAbort.signal);
    basicAbort.abort();
    assert.throws(() => throwIfAborted(basicAbort.signal), { name: "AbortError" });
    const customAbort = new AbortController();
    const customReason = new Error("Cancelled");
    customAbort.abort(customReason);
    assert.throws(() => throwIfAborted(customAbort.signal), reason => reason === customReason);
  `], { cwd: new URL("../../", import.meta.url), encoding: "utf8", timeout: 15000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
});

test("a database-only change invalidates the release while enumeration order does not", () => {
  const main = describeReleaseFile("same web application");
  const first = releaseVersion({ "index.html": main, "astrodata/index.html": describeReleaseFile(databaseHtml) }, source, "worker");
  const reordered = releaseVersion({ "astrodata/index.html": describeReleaseFile(databaseHtml), "index.html": main }, source, "worker");
  const second = releaseVersion({ "index.html": main, "astrodata/index.html": describeReleaseFile(databaseHtml + "<p>Updated</p>") }, source, "worker");
  assert.equal(first, reordered);
  assert.notEqual(first, second);
});

test("starts either native pnpm or its Node entry without going through a shell", () => {
  const binary = path.resolve("Program Files", "pnpm.exe");
  const script = path.resolve("pnpm", "pnpm.cjs");
  assert.deepEqual(packageManagerCommand(binary, "node"), [binary]);
  assert.deepEqual(packageManagerCommand(script, "node"), ["node", script]);
  assert.throws(() => packageManagerCommand(path.resolve("pnpm.cmd"), "node"), /pnpm release:build/);
});

test("formal build does not take its calculation inputs from machine-local overrides", async () => {
  const { formalReleaseEnvironment } = await import("../../deploy/public-web/build-release.mjs");
  const env = {
    PATH: "tools", EMSDK: "toolchain", cargo_home: "cache",
    VITE_API_BASE_URL: "local", XUANYU_BROWSER_SOURCE_URL: "local", CARGO_TARGET_DIR: "local",
    XUANYU_EPHE_DIR: "local", xuanyu_ephe_path: "local",
  };
  assert.deepEqual(formalReleaseEnvironment(env), { PATH: "tools", EMSDK: "toolchain", cargo_home: "cache" });
});

test("release engine comparison checks the built WASM and every packaged ephemeris group", async t => {
  const { readPackagedCalculation } = await import("../../web/scripts/browser-calculation.mjs");
  const { root: workspace } = await webFixture(t);
  const web = JSON.parse(await readFile(path.join(workspace, "release-manifest.json")));
  const placeholder = "engine/" + "0".repeat(24) + "-xuanyu.wasm";
  delete web.files[placeholder];
  await unlink(path.join(workspace, placeholder));
  const wasm = Buffer.from("linked wasm");
  const basic = Buffer.from("core ephemeris");
  const historical = Buffer.from("old moons and planets");
  const checksum = data => describeReleaseFile(data).sha256;
  const wasmUrl = "engine/" + checksum(wasm).slice(0, 24) + "-xuanyu.wasm";
  const epheUrl = "engine/" + checksum(basic).slice(0, 24) + "-semo_18.se1";
  const histUrl = "engine/" + checksum(historical).slice(0, 24) + "-extended-ephemeris-0.bin";
  Object.assign(web.files, {
    [wasmUrl]: describeReleaseFile(wasm), [epheUrl]: describeReleaseFile(basic), [histUrl]: describeReleaseFile(historical),
  });
  const assets = {
    wasm: { url: wasmUrl, ...web.files[wasmUrl] },
    ephemeris: [{ url: epheUrl, name: "semo_18.se1", ...web.files[epheUrl] }],
    extendedEphemeris: { bundles: [{ url: histUrl, ...web.files[histUrl], files: [{ name: "semo_00.se1", offset: 4, size: 5 }] }] },
  };
  await writeFiles(workspace, { [wasmUrl]: wasm, [epheUrl]: basic, [histUrl]: historical,
    "release-manifest.json": JSON.stringify(web) });
  const actual = await readPackagedCalculation(workspace, assets);
  assert.deepEqual(actual.evidence, {
    webRelease: web.version, wasmSha256: checksum(wasm), ephemerisFiles: 2,
    manifestSha256: checksum(JSON.stringify(web)),
  });
  assert.deepEqual(actual.wasm, wasm);
  assert.deepEqual(actual.ephemeris, [{ name: "semo_18.se1", bytes: basic }]);
  assert.deepEqual(actual.historical, new Map([["semo_00.se1", historical.subarray(4, 9)]]));
  await assert.rejects(readPackagedCalculation(workspace, { ...assets, wasm: { ...assets.wasm, sha256: "0".repeat(64) } }), /xuanyu\.wasm/);
  await writeFile(path.join(workspace, histUrl), "changed historical data");
  await assert.rejects(readPackagedCalculation(workspace, assets), /extended-ephemeris/);
  delete web.files[histUrl];
  await writeFile(path.join(workspace, "release-manifest.json"), JSON.stringify(web));
  await assert.rejects(readPackagedCalculation(workspace, assets), /extended-ephemeris/);
});

test("validates and packages incremental WASM binary deltas with round-trip verification", async t => {
  const { readPackagedCalculation } = await import("../../web/scripts/browser-calculation.mjs");
  const { createWasmDeltaSync } = await import("../../scripts/abi/wasm-delta.mjs");
  const { root: workspace } = await webFixture(t);
  const web = JSON.parse(await readFile(path.join(workspace, "release-manifest.json")));
  const placeholder = "engine/" + "0".repeat(24) + "-xuanyu.wasm";
  delete web.files[placeholder];
  await unlink(path.join(workspace, placeholder));

  const oldWasm = Buffer.alloc(65536);
  for (let i = 0; i < oldWasm.length; i++) oldWasm[i] = (i * 73 + (i >> 5)) & 0xff;
  const newWasm = Buffer.concat([oldWasm.subarray(0, 32000), Buffer.from("DELTA_INSERT_SEGMENT"), oldWasm.subarray(32000)]);
  const delta = createWasmDeltaSync(oldWasm, newWasm);
  assert.ok(delta && delta.size < 2000);

  const checksum = value => describeReleaseFile(value).sha256;
  const wasmUrl = "engine/" + checksum(newWasm).slice(0, 24) + "-xuanyu.wasm";
  const basic = Buffer.from("core ephemeris");
  const epheUrl = "engine/" + checksum(basic).slice(0, 24) + "-semo_18.se1";
  const { bytes: deltaBytes, ...deltaMeta } = delta;
  Object.assign(web.files, {
    [wasmUrl]: describeReleaseFile(newWasm),
    [deltaMeta.url]: describeReleaseFile(deltaBytes),
    [epheUrl]: describeReleaseFile(basic),
  });
  const assets = {
    wasm: { url: wasmUrl, ...web.files[wasmUrl], deltas: [deltaMeta] },
    ephemeris: [{ url: epheUrl, name: "semo_18.se1", ...web.files[epheUrl] }],
  };
  await writeFiles(workspace, {
    [wasmUrl]: newWasm,
    [deltaMeta.url]: deltaBytes,
    [epheUrl]: basic,
    "release-manifest.json": JSON.stringify(web),
  });
  const packed = await readPackagedCalculation(workspace, assets);
  assert.deepEqual(packed.wasm, newWasm);

  await writeFile(path.join(workspace, deltaMeta.url), "corrupted delta bytes");
  await assert.rejects(readPackagedCalculation(workspace, assets), /xydelta/);
});

test("promotes only a valid WebAssembly candidate after linking or the known Binaryen rejection", async t => {
  const { linkStandaloneWasm } = await import("../../scripts/abi/build-wasm.mjs");
  const workspace = await mkdtemp(path.join(tmpdir(), "xuanyu-wasm-link-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const compiler = path.join(workspace, "SDK with spaces", "emcc.bat");
  const script = path.join(path.dirname(compiler), "emcc.py");
  const python = path.join(workspace, "Python with spaces", "python.exe");
  const staticLibrary = path.join(workspace, "core fixture.a");
  const wasm = path.join(workspace, "engine.wasm");
  await mkdir(path.dirname(compiler));
  await writeFile(script, "# emscripten fixture");
  await writeFile(wasm, "previous release");
  const valid = Buffer.from("0061736d010000000104016000000302010005030100010710020372756e0000066d656d6f727902000a040102000b", "hex");
  const missingApi = valid.subarray(0, 8);
  const knownFailure = "Unknown option '--enable-bulk-memory-opt'\nemcc: error: 'wasm-opt --enable-bulk-memory-opt' failed (returned 1)";
  function link(bytes, status, stderr = "") {
    return linkStandaloneWasm({ compiler, staticLibrary, wasm, cwd: workspace, platform: "win32", requiredFunctions: ["run"],
      env: { EMSDK_PYTHON: python, _PYTHON_SYSCONFIGDATA_NAME: "cross-compile-fixture" },
      run(executable, args, options) {
        assert.equal(executable, python);
        assert.deepEqual(args.slice(0, 2), ["-E", script]);
        assert.ok(args.includes(staticLibrary));
        assert.equal(options.shell, false);
        assert.equal(options.env._PYTHON_SYSCONFIGDATA_NAME, undefined);
        const candidate = args[args.indexOf("-o") + 1];
        assert.notEqual(candidate, wasm);
        assert.ok(candidate.endsWith(".wasm"));
        if (bytes) writeFileSync(candidate, bytes);
        return { status, stderr };
      },
      reportDiagnostic() {},
    });
  }
  assert.throws(() => link(valid, 1, "invalid linker invocation"), /链接失败/);
  assert.throws(() => link(Buffer.from("incomplete"), 1, knownFailure), /无效 WebAssembly/);
  assert.throws(() => link(missingApi, 0), /缺少导出/);
  assert.throws(() => link(null, 0), /缺少 WebAssembly/);
  assert.equal(await readFile(wasm, "utf8"), "previous release");
  assert.equal(link(valid, 0).unoptimized, false);
  assert.equal(link(valid, 1, knownFailure).unoptimized, true);
  assert.deepEqual(await readFile(wasm), valid);
  assert.deepEqual((await readdir(workspace)).sort(), ["SDK with spaces", "engine.wasm"].sort());
});

test("publishes only explicit public Web settings and omits rejected values from errors", () => {
  const config = "VITE_CLOUD_API_BASE_URL=https://api.xuanyu.app\nVITE_CLOUD_ARCHIVES_ENABLED=true\n";
  assert.doesNotThrow(() => validateProductionWebEnv(config));
  for (const raw of [config + "VITE_PRIVATE_TOKEN=fixture-private-string\n", config + "# fixture-private-string\n",
    config.replace("true", "fixture-private-string"), config + "VITE_CLOUD_ARCHIVES_ENABLED=false\n"]) {
    assert.throws(() => validateProductionWebEnv(raw),
      error => /公开配置/.test(error.message) && !error.message.includes("fixture-private-string"));
  }
});

const apiWebOrigin = "https://xuanyu.app";
const apiClientOrigins = [
  apiWebOrigin, "tauri://localhost", "http://tauri.localhost", "https://tauri.localhost",
  "https://appassets.androidplatform.net", "https://xuanyu.local",
];

const rejectedPreflights = [
  ["/api/v1/admin/users", "GET"],
  ["/api/v2/admin/console/users", "GET"],
  ["/api/v2/ai/mode", "POST"],
  ["/api/v1/auth/oauth/github/start", "GET"],
];

function apiResponseFixture(url, options) {
  const origin = options.headers.Origin;
  const preflight = options.method === "OPTIONS";
  const requestedMethod = options.headers["Access-Control-Request-Method"];
  const blocked = preflight && rejectedPreflights.some(([route, method]) => url.pathname === route && requestedMethod === method);
  const headers = new Headers({
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
  });
  if (!blocked && apiClientOrigins.includes(origin)) {
    headers.set("access-control-allow-origin", origin);
    if (preflight) {
      headers.set("access-control-allow-methods", requestedMethod);
      headers.set("access-control-allow-headers", "Authorization, Content-Type");
    }
  }
  const status = blocked ? 404 : preflight ? 204 : {
    "/api/v1/health": 200,
    "/api/v1/auth/oauth/providers": 200,
    "/api/v1/me": 401,
    "/api/v1/charts/summaries": 401,
    "/api/v1/ai/conversations": 401,
  }[url.pathname] ?? 404;
  return { status, headers };
}

test("the live API verifier reads supported origins, private data boundaries and credentialed OAuth without writes", async () => {
  const compose = await readFile(new URL("../../deploy/cloud-account/compose.yaml", import.meta.url), "utf8");
  const configuredOrigins = /^\s*XUANYU_CORS_ALLOWED_ORIGINS: "([^"]+)"\s*$/m.exec(compose)?.[1];
  assert.deepEqual(configuredOrigins?.split(",").sort(), [...apiClientOrigins].sort());
  const readScopes = [];
  const count = await verifyPublicApi(async (url, options) => {
    assert.equal(url.origin, "https://api.xuanyu.app");
    assert.equal(options.redirect, "manual");
    assert.equal(options.cache, "no-store");
    assert.equal(options.body, undefined);
    assert.ok(["GET", "OPTIONS"].includes(options.method));
    assert.ok(Object.keys(options.headers).every(header => header === "Origin" || header.startsWith("Access-Control-Request-")));
    readScopes.push([options.method, url.pathname, options.headers.Origin, options.headers["Access-Control-Request-Method"]]);
    return new Response(null, apiResponseFixture(url, options));
  });
  const expectedScopes = [
    ...[...apiClientOrigins, "null", "https://untrusted.example"].map(origin => ["OPTIONS", "/api/v1/auth/login", origin, "POST"]),
    ...["start", "approve", "finish"].map(action => ["OPTIONS", "/api/v1/auth/oauth/github/" + action, apiWebOrigin, "POST"]),
    ["OPTIONS", "/api/v1/auth/oauth/github/start", "http://tauri.localhost", "POST"],
    ...["/api/v1/charts/summaries", "/api/v2/ai/mode"].map(route => ["OPTIONS", route, apiWebOrigin, "GET"]),
    ...rejectedPreflights.map(([route, method]) => ["OPTIONS", route, apiWebOrigin, method]),
    ["GET", "/api/v1/auth/oauth/github/start", apiWebOrigin, undefined],
    ...["/api/v1/health", "/api/v1/auth/oauth/providers", "/api/v1/me", "/api/v1/charts/summaries", "/api/v1/ai/conversations"]
      .map(route => ["GET", route, apiWebOrigin, undefined]),
    ...["/api/v1/admin/users", "/api/v2/admin/console/users", "/healthz"].map(route => ["GET", route, undefined, undefined]),
  ];
  assert.equal(count, expectedScopes.length);
  assert.deepEqual(readScopes.map(scope => JSON.stringify(scope)).sort(), expectedScopes.map(scope => JSON.stringify(scope)).sort());
});

test("the live API verifier reports missing privacy, incorrect CORS and anonymous data access together", async () => {
  await assert.rejects(verifyPublicApi(async (url, options) => {
    const response = apiResponseFixture(url, options);
    if (url.pathname === "/healthz") response.headers.delete("referrer-policy");
    if (url.pathname === "/api/v1/health") response.headers.set("cache-control", "no-store=false");
    if (url.pathname === "/api/v1/charts/summaries") response.status = 200;
    if (options.headers.Origin === "null") response.headers.set("access-control-allow-origin", "null");
    if (options.headers.Origin === "https://xuanyu.local") response.headers.set("access-control-allow-methods", "GET");
    if (url.pathname === "/api/v2/ai/mode" && options.headers["Access-Control-Request-Method"] === "GET") {
      response.headers.set("access-control-allow-methods", "GET, POST");
    }
    if (url.pathname.endsWith("/finish")) response.headers.set("access-control-allow-credentials", "true");
    if (url.pathname.endsWith("/start") && options.headers.Origin === "http://tauri.localhost") {
      response.headers.set("access-control-allow-credentials", "true");
    }
    if (url.pathname === "/api/v2/admin/console/users" && options.method === "OPTIONS") {
      response.status = 204;
      response.headers.set("access-control-allow-origin", apiWebOrigin);
    }
    return new Response(null, response);
  }), error => [
    /内部探针.*隐私/, /云档案.*HTTP 200/, /不透明来源.*来源/, /鸿蒙.*POST/,
    /网页 OAuth.*凭据/, /安装版 OAuth.*凭据/,
    /V2 模型模式读取预检.*额外方法/,
    /公开健康接口.*禁止缓存/, /V2 管理入口预检.*HTTP 204.*来源/,
  ].every(pattern => pattern.test(error.message)));
});

test("the runtime scan uses distinct Compose digests and keeps scan findings distinct from scanner failures", async () => {
  const { verifyRuntimeImages } = await import("../../deploy/public-web/verify-runtime-images.mjs");
  const nginx = "nginx@sha256:" + "a".repeat(64);
  const node = "node:26.15.1-alpine@sha256:" + "b".repeat(64);
  const dockerCalls = [];
  const run = args => {
    dockerCalls.push(args);
    if (args[0] === "compose") {
      return { status: 0, stdout: args.includes("deploy/public-web/compose.yaml") ? nginx + "\n" : [node, nginx, node].join("\r\n") };
    }
    return { status: 1 };
  };
  assert.equal(verifyRuntimeImages("linux/amd64", run), 1);
  assert.equal(dockerCalls.length, 3);
  assert.ok(dockerCalls[1].includes("deploy/cloud-account/compose.admin.yaml"));
  const scan = dockerCalls[2];
  assert.deepEqual(scan.slice(-3), ["linux/amd64", nginx, node]);
  assert.ok(scan.includes("--rm"));
  assert.ok(!scan.some(argument => /docker\.sock|--mount|--volume/.test(argument)));
  assert.equal(verifyRuntimeImages("linux/arm64", args => args[0] === "run" ? { status: 125 } : run(args)), 2);
  assert.throws(() => verifyRuntimeImages("linux/example", run), /架构/);
  assert.throws(() => verifyRuntimeImages("linux/amd64", () => ({ status: 0, stdout: "nginx:latest\n" })), /摘要/);
});

test("the published API and console share a pinned runtime within the workspace Node range", async () => {
  const [api, console, rootPackage, web] = await Promise.all([
    "../../deploy/cloud-account/compose.yaml",
    "../../deploy/cloud-account/compose.admin.yaml",
    "../../package.json",
    "../../deploy/public-web/compose.yaml",
  ].map(relative => readFile(new URL(relative, import.meta.url), "utf8")));
  const nodeImages = [...(api + "\n" + console).matchAll(/^\s*image: (node:([\d.]+)-alpine@sha256:[a-f0-9]{64})\s*$/gm)];
  const [min, upperMajor] = JSON.parse(rootPackage).engines.node.match(/[\d.]+/g);
  assert.equal(nodeImages.length, 2);
  assert.equal(nodeImages[0][1], nodeImages[1][1]);
  const version = nodeImages[0][2];
  assert.ok(version.localeCompare(min, "en", { numeric: true }) >= 0);
  assert.ok(Number(version.split(".")[0]) < Number(upperMajor));
  const nginxImages = [...(api + "\n" + web).matchAll(/^\s*image: (nginx:[^\s]+@sha256:[a-f0-9]{64})\s*$/gm)];
  assert.equal(nginxImages.length, 3);
  assert.equal(new Set(nginxImages.map(match => match[1])).size, 1);
});

test("only allows public paths and rejects restricted data or ambiguous URL and disk paths", () => {
  assert.ok(publicAssetPath("assets/-00EG4fE.js"));
  assert.ok(publicAssetPath("astrodata/vendor/sql-wasm.wasm"));
  for (const file of ["astrodata/astrodata-aa.sqlite.gz", "astrodata/astrodata-aa.sqlite-journal", ".env", "../index.html",
    "assets/../index.html", "assets//index.html", "assets\\data.json", "assets/chunk.js.", "assets/%2eenv", "assets/a.js?auth=value"]) {
    assert.equal(publicAssetPath(file), false, file);
  }
});

test("detects a published file that kept the same URL with stale bytes", async () => {
  const name = "astrodata/" + cssName;
  const files = { [name]: describeReleaseFile(colorCss) };
  assert.equal(await verifyReleaseFiles(files, async () => Buffer.from(colorCss)), 1);
  await assert.rejects(verifyReleaseFiles(files, async () => Buffer.from("old css")), /不一致.*controls-/);
  await assert.rejects(verifyReleaseFiles(files, async () => { throw new Error("HTTP 404"); }), /HTTP 404/);
});

test("binds a formal release version to the corresponding source archive digest", () => {
  const names = ["index.html", "sw.js", "version.json", "astrodata/index.html", "astrodata/vendor/sql-wasm.wasm",
    "engine/" + "0".repeat(24) + "-xuanyu.wasm", "assets/main.js", "assets/main.css"];
  const files = Object.fromEntries(names.map(name => [name, describeReleaseFile(name)]));
  const sourceFile = describeReleaseFile("source archive");
  const version = releaseVersion(files, { url: formalSource, file: sourceFile }, "worker");
  const manifest = { schema: 1, source: formalSource, sourceFile, version, files };
  assert.deepEqual(validateReleaseManifest(manifest), manifest);
  assert.throws(() => validateReleaseManifest({ ...manifest, source }), /格式/);
  assert.throws(() => validateReleaseManifest({ ...manifest, sourceFile: { ...sourceFile, sha256: "stale" } }), /格式/);
  assert.notEqual(releaseVersion(files, { url: formalSource, file: describeReleaseFile("different archive") }, "worker"), version);
});

test("requires stamped HTML, the referenced build resources and a coherent database entry", () => {
  const version = "0123456789abcdef01234567";
  const buildFiles = {
    "assets/-00EG4fE.js": describeReleaseFile("js"),
    ["astrodata/" + cssName]: describeReleaseFile(colorCss),
    ["astrodata/" + jsName]: describeReleaseFile(script),
  };
  const html = webReleaseStamp(version) + '<script type="module" src="./assets/-00EG4fE.js"></script>';
  const worker = 'const cacheName = prefix + "' + version + '";';
  assert.deepEqual(astrodataControlPaths(databaseHtml), ["astrodata/" + jsName, "astrodata/" + cssName]);
  assert.deepEqual(checkReleaseEntrypoints({ version, files: buildFiles }, { version }, html, worker, databaseHtml),
    ["assets/-00EG4fE.js", "astrodata/" + jsName, "astrodata/" + cssName]);
  assert.throws(() => checkReleaseEntrypoints({ version, files: buildFiles }, { version: "other" }, html, worker, databaseHtml), /版本/);
  assert.throws(() => checkReleaseEntrypoints({ version, files: {} }, { version }, html, worker, databaseHtml), /缺少.*assets/);
  assert.throws(() => checkReleaseEntrypoints({ version, files: buildFiles }, { version }, html, worker, databaseHtml.replace(cssName, "controls.css")),
    /唯一/);

  const djDbBytes = "sqlite-dianji-fixture";
  const djDbDesc = describeReleaseFile(djDbBytes);
  const djDbName = "dianji/" + djDbDesc.sha256.slice(0, 24) + "-dianji.sqlite";
  const djWorkerDesc = describeReleaseFile("worker-fixture");
  const djSqlDesc = describeReleaseFile("sql-wasm-fixture");
  const filesWithDianji = {
    ...buildFiles,
    [djDbName]: djDbDesc,
    "dianji/dianji-worker.js": djWorkerDesc,
    "astrodata/vendor/sql-wasm.wasm": djSqlDesc,
  };
  const validDianjiVersion = {
    version,
    dianji: {
      booksVersion: djDbDesc.sha256.slice(0, 16),
      db: { url: djDbName, ...djDbDesc },
      worker: { url: "dianji/dianji-worker.js", ...djWorkerDesc },
      runtime: [{ url: "astrodata/vendor/sql-wasm.wasm", ...djSqlDesc }],
      totalBytes: djDbDesc.size + djWorkerDesc.size + djSqlDesc.size,
    },
  };
  assert.ok(
    checkReleaseEntrypoints({ version, files: filesWithDianji }, validDianjiVersion, html, worker, databaseHtml).includes(djDbName),
  );
  assert.throws(
    () => checkReleaseEntrypoints(
      { version, files: filesWithDianji },
      { ...validDianjiVersion, dianji: { ...validDianjiVersion.dianji, db: { ...validDianjiVersion.dianji.db, sha256: "f".repeat(64) } } },
      html, worker, databaseHtml,
    ),
    /摘要与发布清单不一致/,
  );
});

async function writeFiles(root, files) {
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
  }
}

async function webFixture(t) {
  const workspace = await mkdtemp(path.join(tmpdir(), "xuanyu-release-"));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const root = path.join(workspace, "app");
  const version = "0123456789abcdef01234567";
  const files = {
    "index.html": webReleaseStamp(version) + '<script type="module" src="./assets/main.js"></script>',
    "version.json": JSON.stringify({ version }),
    "sw.js": 'const cacheName = prefix + "' + version + '";',
    "assets/main.js": script,
    "assets/main.css": colorCss,
    "astrodata/index.html": databaseHtml,
    "astrodata/vendor/sql-wasm.js": script,
    "astrodata/vendor/sql-wasm.wasm": "small wasm fixture",
    "astrodata/vendor/fflate.min.js": script,
    "astrodata/astrodata-zh-vocab.json": "{}",
    ["astrodata/" + cssName]: colorCss,
    ["astrodata/" + jsName]: script,
    ["engine/" + "0".repeat(24) + "-xuanyu.wasm"]: "small wasm fixture",
  };
  const manifest = {
    schema: 1, version, source,
    files: Object.fromEntries(Object.entries(files).map(([name, content]) => [name, describeReleaseFile(content)])),
  };
  await writeFiles(root, { ...files, "release-manifest.json": JSON.stringify(manifest) });
  return { root, siteRoot: path.join(workspace, "site"), candidate: true };
}

test("the formal source option requires the same full revision as the archive", async t => {
  const { root } = await webFixture(t);
  const manifest = JSON.parse(await readFile(path.join(root, "release-manifest.json"), "utf8"));
  const archive = gzipSync("This is not the corresponding source.");
  manifest.source = formalSource;
  manifest.sourceFile = describeReleaseFile(archive);
  await writeFiles(root, { [manifest.source]: archive, "release-manifest.json": JSON.stringify(manifest) });
  await assert.rejects(verifyPublicRelease({ root, sourceRevision: "0".repeat(40) }), /完整 Git 发布提交/);
  const result = await verifyPublicRelease({ root });
  assert.equal(result.sourceFiles, undefined, "byte readback does not claim Git-source verification");
});

test("requires a paired website when the caller requests complete release verification", async t => {
  const options = await webFixture(t);
  assert.equal((await verifyPublicRelease({ root: options.root, candidate: true })).count, 13);
  await writeFiles(options.siteRoot, { "index.html": "<h1>Old website</h1>" });
  await assert.rejects(verifyPublicRelease(options), /site-release-manifest\.json/);
});

const siteScript = "assets/mainfixt.js";
const siteStyle = "assets/sitefixt.css";

function websiteFixture() {
  const routes = INDEXABLE_PAGES.flatMap(page => Object.values(PAGE_PATHS[page])).map(path => ({
    path, canonical: PUBLIC_SITE_ORIGIN + path,
  }));
  const entry = '<script src="/' + siteScript + '"></script><link href="/' + siteStyle + '"><a href="/app/">Open</a>';
  return {
    [siteScript]: script, [siteStyle]: colorCss,
    ...Object.fromEntries(routes.map(({ path, canonical }) => [
      path.slice(1) + "index.html", '<link rel="canonical" href="' + canonical + '">' + entry,
    ])),
    "404.html": entry,
    "theme-init.js": script,
    "favicon.svg": "<svg/>", "favicon-light.svg": "<svg/>", "og-image.png": "image",
    "robots.txt": "Sitemap: " + PUBLIC_SITE_ORIGIN + "/sitemap.xml\n",
    "sitemap.xml": "<urlset>" + routes.map(({ canonical }) => "<url><loc>" + canonical + "</loc></url>").join("") + "</urlset>",
    "prerender-manifest.json": JSON.stringify({ origin: PUBLIC_SITE_ORIGIN, routes }),
  };
}

test("rejects mixed Web and site builds, stale route bytes and unpublished files", async t => {
  const options = await webFixture(t);
  const site = websiteFixture();
  await writeFiles(options.siteRoot, site);
  await writeSiteRelease(options);
  assert.deepEqual((await verifyPublicRelease(options)).site, {
    count: Object.keys(site).length, routes: INDEXABLE_PAGES.length * 2, deployed: 0,
  });

  const webManifest = path.join(options.root, "release-manifest.json");
  const original = await readFile(webManifest, "utf8");
  await writeFile(webManifest, original + "\n");
  await assert.rejects(verifyPublicRelease(options), /同批 release-manifest\.json/);
  await writeFile(webManifest, original);

  const enDownload = PAGE_PATHS.download.en.slice(1) + "index.html";
  await writeFiles(options.siteRoot, { [enDownload]: site[enDownload].replace("Open", "Old!") });
  await assert.rejects(verifyPublicRelease(options), /与清单不一致 en\/download\/index\.html/);
  await writeFiles(options.siteRoot, { [enDownload]: site[enDownload], "support.log": "test" });
  await assert.rejects(verifyPublicRelease(options), /非预期文件 support\.log/);
});

test("refuses to stamp a website with a missing route, sitemap entry or build asset", async t => {
  const options = await webFixture(t);
  const site = websiteFixture();
  await writeFiles(options.siteRoot, site);
  const guide = PAGE_PATHS.guide.zh.slice(1) + "index.html";
  await unlink(path.join(options.siteRoot, guide));
  await assert.rejects(writeSiteRelease(options), /缺少 guide\/index\.html/);

  await writeFiles(options.siteRoot, { [guide]: site[guide], "sitemap.xml": "<urlset />" });
  await assert.rejects(writeSiteRelease(options), /站点地图.*不一致/);
  await writeFiles(options.siteRoot, { "sitemap.xml": site["sitemap.xml"] });
  await unlink(path.join(options.siteRoot, siteStyle));
  await assert.rejects(writeSiteRelease(options), /页面缺少对应 JS 或 CSS/);
});

async function deployedFixture(t) {
  const options = { ...await webFixture(t), url: "http://127.0.0.1/app/", all: true };
  const site = websiteFixture();
  await writeFiles(options.siteRoot, site);
  await writeSiteRelease(options);
  return { options, site };
}

async function deployedResponse(options, url, { cacheControl = "no-store, max-age=0", notFoundStatus = 404, change = false } = {}) {
  const mime = { html: "text/html", js: "application/javascript", css: "text/css", json: "application/json",
    wasm: "application/wasm", svg: "image/svg+xml", png: "image/png", txt: "text/plain", xml: "application/xml" };
  const isApp = url.pathname.startsWith("/app/");
  const isMissing = url.pathname === "/__xuanyu_release_missing__";
  const relative = url.pathname.slice(isApp ? "/app/".length : 1);
  const name = isMissing ? "404.html" : url.pathname.endsWith("/") ? relative + "index.html" : relative;
  const content = await readFile(path.join(isApp ? options.root : options.siteRoot, name));
  if (change) content[0] ^= 1;
  return new Response(content, {
    status: isMissing ? notFoundStatus : 200,
    headers: {
      "content-type": mime[name.split(".").at(-1)],
      "cache-control": name === SITE_RELEASE_MANIFEST ? cacheControl : "no-store",
    },
  });
}

test("checks deployed website directory routes, real 404, and uncached metadata with the Web build", async t => {
  const { options, site } = await deployedFixture(t);
  const visited = new Set();
  let cacheControl = "no-store, max-age=0";
  let notFoundStatus = 404;

  t.mock.method(globalThis, "fetch", async url => {
    visited.add(url.pathname);
    return deployedResponse(options, url, { cacheControl, notFoundStatus });
  });

  const result = await verifyPublicRelease(options);
  assert.equal(result.deployed, result.count);
  assert.equal(result.site.deployed, Object.keys(site).length);
  assert.deepEqual(result.readback, { url: options.url, scope: "all", staticOrigin: false });
  assert.deepEqual(result.manifestSha256, {
    web: describeReleaseFile(await readFile(path.join(options.root, "release-manifest.json"))).sha256,
    site: describeReleaseFile(await readFile(path.join(options.siteRoot, SITE_RELEASE_MANIFEST))).sha256,
  });
  assert.ok(visited.has("/en/download/"));
  assert.ok(visited.has("/__xuanyu_release_missing__"));
  assert.equal(visited.has("/en/download/index.html"), false);

  cacheControl = "public, max-age=300";
  await assert.rejects(verifyPublicRelease(options), /禁止缓存 site-release-manifest\.json/);
  cacheControl = "x-no-store, max-age=0";
  await assert.rejects(verifyPublicRelease(options), /禁止缓存 site-release-manifest\.json/);
  cacheControl = "no-store";
  notFoundStatus = 200;
  await assert.rejects(verifyPublicRelease(options), /HTTP 200 404\.html/);
});

test("rejects a version or entrypoint that changes after its first read while asset checks are running", async t => {
  const { options } = await deployedFixture(t);
  const engine = "/app/engine/" + "0".repeat(24) + "-xuanyu.wasm";
  let switchPath;
  let changed;
  t.mock.method(globalThis, "fetch", async url => {
    const response = await deployedResponse(options, url, { change: changed && url.pathname === switchPath });
    if (url.pathname === engine) changed = true;
    return response;
  });
  for (switchPath of ["/app/version.json", "/app/release-manifest.json", "/site-release-manifest.json", "/app/", "/app/sw.js",
    "/app/astrodata/index.html", "/app/astrodata/vendor/sql-wasm.js", "/", "/en/", "/theme-init.js"]) {
    changed = false;
    await assert.rejects(verifyPublicRelease(options), /回读结束时.*不一致/, switchPath);
    assert.equal(changed, true, switchPath);
  }
});

test("checks both manifests after the Web and website entrypoints have been read again", async t => {
  const { options } = await deployedFixture(t);
  let workerReads = 0;
  t.mock.method(globalThis, "fetch", async url => {
    if (url.pathname === "/app/sw.js") workerReads++;
    return deployedResponse(options, url, { change: workerReads === 2 && url.pathname === "/site-release-manifest.json" });
  });
  await assert.rejects(verifyPublicRelease(options), /回读结束时.*site-release-manifest/);
});

test("uses the fixed website Host only for an explicitly selected HTTP loopback origin", async t => {
  const { options } = await deployedFixture(t);
  const hosts = new Set();
  const server = createServer(async (request, response) => {
    hosts.add(request.headers.host);
    if (request.headers.host !== "xuanyu.app") {
      response.writeHead(421).end();
      return;
    }
    try {
      const fixture = await deployedResponse(options, new URL(request.url, options.url));
      response.writeHead(fixture.status, Object.fromEntries(fixture.headers));
      response.end(Buffer.from(await fixture.arrayBuffer()));
    } catch {
      response.writeHead(500).end();
    }
  });
  await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/app/`;
  const result = await verifyPublicRelease({ ...options, url, staticOrigin: true });
  assert.equal(result.deployed, 13);
  assert.deepEqual(result.readback, { url, scope: "all", staticOrigin: true });
  assert.deepEqual([...hosts], ["xuanyu.app"]);
  for (const url of ["https://xuanyu.app/app/", "https://127.0.0.1/app/", "http://192.0.2.10/app/"]) {
    await assert.rejects(verifyPublicRelease({ ...options, url, staticOrigin: true }), /静态源站.*回环 HTTP/);
  }
});

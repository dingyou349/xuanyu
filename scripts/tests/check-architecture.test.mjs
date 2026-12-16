import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { auditArchitecture, DEFAULT_MAX_LINES } from "../audit/check-architecture.mjs";

function makeTempRepo(files, baseline) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xuanyu-arch-test-"));
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, "utf8");
  }
  const basePath = path.join(dir, "scripts/audit/arch-baseline.json");
  fs.mkdirSync(path.dirname(basePath), { recursive: true });
  fs.writeFileSync(basePath, JSON.stringify(baseline ?? { defaultMaxLines: DEFAULT_MAX_LINES, sizeRatchet: {}, boundaryExceptions: [] }), "utf8");
  return dir;
}

test("check-architecture enforces new-file size cap and existing ratchet", () => {
  const repo = makeTempRepo(
    {
      "web/src/newBig.ts": `${"export const x = 1;\n".repeat(460)}`,
      "web/src/ratcheted.ts": `${"export const y = 1;\n".repeat(520)}`,
      "web/src/small.ts": "export const ok = true;\n",
    },
    {
      defaultMaxLines: 450,
      sizeRatchet: { "web/src/ratcheted.ts": 510 },
      boundaryExceptions: [],
    },
  );
  try {
    const res = auditArchitecture({ repoRoot: repo });
    assert.equal(res.sizeErrors.length, 2);
    assert.equal(res.sizeErrors.find((e) => e.file === "web/src/newBig.ts")?.isNew, true);
    assert.equal(res.sizeErrors.find((e) => e.file === "web/src/ratcheted.ts")?.isNew, false);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("check-architecture blocks hexagonal dependency and slice encapsulation violations", () => {
  const repo = makeTempRepo({
    "web/src/platform/foo.ts": 'import { useState } from "react";\nexport const a = useState;\n',
    "web/src/hooks/useBad.ts": 'import { X } from "../renderers/bazi/X";\nexport const b = X;\n',
    "web/src/pages/Home.tsx": 'import { Y } from "../dianji/reader/DianjiTocRail";\nexport const c = Y;\n',
    "web/src/dianji/DianJiReader.tsx": 'import { Y } from "./reader/DianjiTocRail";\nexport const d = Y;\n',
  });
  try {
    const res = auditArchitecture({ repoRoot: repo });
    assert.equal(res.boundaryErrors.length, 3);
    const kinds = res.boundaryErrors.map((e) => e.kind).sort();
    assert.deepEqual(kinds, ["hooks-no-feature", "platform-no-ui", "slice-encapsulation"]);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("check-architecture enforces CSS !important ratchet and ignores comments", () => {
  const repo = makeTempRepo(
    {
      "web/src/clean.css": "/* no !important allowed */\n.a { color: red; }\n",
      "web/src/bad.css": ".b { color: red !important; }\n",
      "web/src/legacy.css": ".c { color: red !important; margin: 0 !important; }\n",
    },
    {
      defaultMaxLines: 450,
      sizeRatchet: {},
      boundaryExceptions: [],
      cssImportantRatchet: { "web/src/legacy.css": 1 },
    },
  );
  try {
    const res = auditArchitecture({ repoRoot: repo });
    assert.equal(res.cssImportantErrors.length, 2);
    assert.deepEqual(
      res.cssImportantErrors.map((e) => [e.file, e.count, e.limit]).sort(),
      [
        ["web/src/bad.css", 1, 0],
        ["web/src/legacy.css", 2, 1],
      ],
    );
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("check-architecture blocks legacy polyfills, forbidden CSS prefixes, and non-kebab technique naming", () => {
  const repo = makeTempRepo(
    {
      "package.json": JSON.stringify({ dependencies: { "core-js": "^3.0.0" } }),
      "web/src/polyfill.ts": 'import "regenerator-runtime/runtime";\nexport const p = 1;\n',
      "web/src/bad-prefix.css": ".xq-card { color: red; }\n.ios26-pill { padding: 4px; }\n",
      "web/src/legacy-ok.css": ".xq-legacy { color: blue; }\n",
      "web/src/renderers/badCamel/Panel.tsx": "export const Panel = () => null;\n",
      "web/src/renderers/allowedLegacy/Panel.tsx": "export const Ok = () => null;\n",
      "web/src/styles/modules/bazi/BadCase.css": ".bazi-ok { color: red; }\n",
      "web/src/styles/modules/bazi/bazi-ok.css": ".bazi-ok { color: red; }\n",
    },
    {
      defaultMaxLines: 450,
      sizeRatchet: {},
      boundaryExceptions: [],
      cssImportantRatchet: {},
      cssLegacyPrefixRatchet: { "web/src/legacy-ok.css": 1 },
      rendererDirExceptions: ["allowedLegacy"],
    },
  );
  try {
    const res = auditArchitecture({ repoRoot: repo });
    assert.deepEqual(
      res.boundaryErrors.map((e) => [e.kind, e.file, e.specifier]).sort(),
      [
        ["no-legacy-polyfill", "package.json", "core-js"],
        ["no-legacy-polyfill", "web/src/polyfill.ts", "regenerator-runtime/runtime"],
      ],
    );
    assert.deepEqual(
      res.cssLegacyPrefixErrors.map((e) => [e.file, e.count, e.limit]),
      [["web/src/bad-prefix.css", 2, 0]],
    );
    assert.deepEqual(
      res.namingErrors.map((e) => e.file).sort(),
      ["web/src/renderers/badCamel/", "web/src/styles/modules/bazi/BadCase.css"],
    );
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("check-architecture enforces CSS raw hex ratchet and blocks explicit @layer overrides", () => {
  const repo = makeTempRepo(
    {
      "web/src/styles/v2/tokens.css": ":root { --xy-bg: #f5f1e8; }\n",
      "web/src/components/new-card.css": ".xy-card { background: var(--xy-surface, #f5f1e8); color: #1f2328; }\n",
      "web/src/components/hijack.css": "@layer overrides { .xy-btn { height: 28px; } }\n",
      "web/src/components/legacy-hex.css": ".old { color: #111; border-color: #222; }\n",
      "web/src/components/clean-card.css": "/* #f5f1e8 comment ignored */\n.xy-card { background: var(--xy-surface); color: var(--xy-text); }\n",
    },
    {
      defaultMaxLines: 450,
      sizeRatchet: {},
      boundaryExceptions: [],
      cssImportantRatchet: {},
      cssLegacyPrefixRatchet: {},
      cssRawHexRatchet: { "web/src/components/legacy-hex.css": 1 },
      rendererDirExceptions: [],
    },
  );
  try {
    const res = auditArchitecture({ repoRoot: repo });
    assert.deepEqual(
      res.cssRawHexErrors.map((e) => [e.file, e.count, e.limit]).sort(),
      [
        ["web/src/components/legacy-hex.css", 2, 1],
        ["web/src/components/new-card.css", 2, 0],
      ],
    );
    assert.deepEqual(
      res.cssOverrideLayerErrors.map((e) => e.file),
      ["web/src/components/hijack.css"],
    );
    assert.ok(res.cssUnlayeredErrors.some((e) => e.file === "web/src/components/clean-card.css"));
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

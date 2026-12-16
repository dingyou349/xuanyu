import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  auditArchitecture,
  checkCascadeLayerParity,
  countRawHexColorsAst,
  DEFAULT_MAX_LINES,
  DATA_DOC_MAX_LINES,
  FORBIDDEN_USER_COPY_TERMS,
} from "../audit/check-architecture.mjs";
import {
  auditUiSharing,
  collectUiCandidates,
  GLOBAL_CSS_MAX_LINES,
  CSS_MODULE_MAX_LINES,
} from "../audit/check-ui-sharing.mjs";

const CANONICAL_BREAKPOINTS = JSON.parse(
  fs.readFileSync(new URL("../../shared/design/breakpoints.json", import.meta.url), "utf8"),
);

function makeTempRepo(files, { archBaseline, uiSharingBaseline } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "xuanyu-guardrails-test-"));
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, "utf8");
  }
  if (archBaseline !== undefined) {
    const basePath = path.join(dir, "scripts/audit/arch-baseline.json");
    fs.mkdirSync(path.dirname(basePath), { recursive: true });
    fs.writeFileSync(basePath, JSON.stringify(archBaseline, null, 2), "utf8");
  }
  if (uiSharingBaseline !== undefined) {
    const basePath = path.join(dir, "scripts/audit/ui-sharing-baseline.json");
    fs.mkdirSync(path.dirname(basePath), { recursive: true });
    fs.writeFileSync(basePath, JSON.stringify(uiSharingBaseline, null, 2), "utf8");
  }
  return dir;
}

test("cascade layer parity catches missing overrides or reordered layers in web/index.html", () => {
  const tailwind = "@layer theme, tokens, base, legacy, components, domain, overrides, utilities;\n";
  const goodHtml = "<html><head><style>@layer theme, tokens, base, legacy, components, domain, overrides, utilities;</style></head></html>";
  const missingOverridesHtml = "<html><head><style>@layer theme, tokens, base, legacy, components, domain, utilities;</style></head></html>";
  const reorderedHtml = "<html><head><style>@layer theme, tokens, base, legacy, components, domain, utilities, overrides;</style></head></html>";
  const noInlineLayerHtml = "<html><head><style>body { margin: 0; }</style></head></html>";

  assert.equal(checkCascadeLayerParity(goodHtml, tailwind).length, 0);
  assert.equal(checkCascadeLayerParity(noInlineLayerHtml, tailwind).length, 0);

  const missingErrs = checkCascadeLayerParity(missingOverridesHtml, tailwind);
  assert.equal(missingErrs.length, 1);
  assert.match(missingErrs[0].message, /overrides/);

  const orderErrs = checkCascadeLayerParity(reorderedHtml, tailwind);
  assert.equal(orderErrs.length, 1);

  // Full repo integration check
  const repo = makeTempRepo(
    {
      "web/index.html": missingOverridesHtml,
      "web/src/styles/tailwind.css": tailwind,
    },
    { archBaseline: { defaultMaxLines: DEFAULT_MAX_LINES } },
  );
  try {
    const res = auditArchitecture({ repoRoot: repo });
    assert.equal(res.layerParityErrors.length, 1);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("PostCSS AST color check ignores mask-image, url(), content, selectors, and token files", () => {
  const maskCss = `
    #abc {
      mask-image: linear-gradient(to right, #000, transparent);
      -webkit-mask-image: linear-gradient(90deg, #fff 85%, transparent);
      clip-path: url(#def);
      content: "#123456";
      /* #deadbe comment */
      color: var(--xy-text);
    }
  `;
  assert.equal(countRawHexColorsAst(maskCss, "web/src/components/rail.css"), 0);
  assert.equal(countRawHexColorsAst(".x { color: #123456; }", "web/src/styles/v2/bazi-tokens.css"), 0);
  assert.equal(countRawHexColorsAst(".x { color: #123456; }", "shared/design/palette.css"), 0);
  assert.equal(
    countRawHexColorsAst(".x { color: #112233; background: var(--xy-bg, #fff); }", "web/src/components/card.css"),
    2,
  );
});

test("undefined var(--*) validator catches undefined/dead vars across CSS & TSX while allowing defined and dynamic vars", () => {
  const repo = makeTempRepo(
    {
      "web/src/styles/v2/tokens.css": ":root { --xy-bg: #0b0a08; --xy-text: #f0e9dd; }\n",
      "web/src/ai/scoped-only.css": ".ai-only { --horosa-cinnabar: #963a2f; color: var(--horosa-cinnabar); }\n",
      "web/src/components/valid.css": `
        .ok {
          background: var(--xy-bg);
          color: var(--xy-text);
          padding-bottom: var(--xy-kb-inset, 0px);
          top: var(--xy-nav-height, 44px);
          width: var(--xy-tab-width, 80px);
          accent-color: var(--xy-term-accent, currentColor);
          max-height: var(--available-height);
          height: var(--custom-js-height);
        }
      `,
      "web/src/components/broken.css": `
        .bad {
          background: var(--bg-secondary, #eee);
          border-color: var(--border-color, #ccc);
          color: var(--vd-graha-mars, #f00);
          outline-color: var(--xy-info);
        }
      `,
      "web/src/components/JsSetter.tsx": `
        export function setHeight(el: HTMLElement, aspect: number) {
          el.style.setProperty("--custom-js-height", "40px");
          const cls = "[--peek:1rem] top-[calc(var(--peek)*var(--nested-drawers))]";
          return cls + \`var(--xy-natal-aspect-\${aspect})\`;
        }
      `,
      "web/src/components/BrokenInline.tsx": `
        export const Bad = () => (
          <div style={{ color: "var(--color-danger)", background: "var(--surface, #fff)", borderColor: "var(--horosa-cinnabar)" }}>
            <svg><line stroke="var(--fs-grid, #999)" /></svg>
          </div>
        );
      `,
    },
    { archBaseline: { defaultMaxLines: DEFAULT_MAX_LINES } },
  );
  try {
    const res = auditArchitecture({ repoRoot: repo });
    const byFile = new Map(res.undefinedCssVarErrors.map((e) => [e.file, e]));
    assert.equal(byFile.has("web/src/components/valid.css"), false);
    assert.equal(byFile.has("web/src/ai/scoped-only.css"), false);
    assert.equal(byFile.has("web/src/components/JsSetter.tsx"), false);
    assert.equal(byFile.get("web/src/components/broken.css")?.count, 4);
    assert.equal(byFile.get("web/src/components/BrokenInline.tsx")?.count, 4);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("HIG & Modern-Web CSS guardrails catch silver theme, allow-discrete shorthand, missing reduced-motion, and unguarded hover", () => {
  const repo = makeTempRepo(
    {
      "web/src/styles/v2/tokens.css": ":root { --xy-text: #111; --xy-accent: #09f; }\n",
      "web/src/components/good-motion.css": `
        .btn {
          transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms;
          transition-behavior: allow-discrete;
        }
        @media (hover: hover) and (pointer: fine) {
          .btn:hover { color: var(--xy-accent); }
        }
        @media (prefers-reduced-motion: reduce) {
          .btn { transition: opacity 140ms ease; }
        }
      `,
      "web/src/components/color-only.css": `
        .chip {
          transition: color 180ms cubic-bezier(0.22, 1, 0.36, 1), border-color 180ms ease;
        }
      `,
      "web/src/components/bad-hig.css": `
        [data-theme="silver"] .card { color: var(--xy-text); }
        .card:hover { opacity: 0.9; }
        .popover { transition: opacity 200ms, display 200ms allow-discrete; }
        @keyframes pulse { from { opacity: 0; } to { opacity: 1; } }
      `,
    },
    { archBaseline: { defaultMaxLines: DEFAULT_MAX_LINES } },
  );
  try {
    const res = auditArchitecture({ repoRoot: repo });
    assert.deepEqual(res.cssSilverThemeErrors.map((e) => [e.file, e.count]), [
      ["web/src/components/bad-hig.css", 1],
    ]);
    assert.deepEqual(res.cssAllowDiscreteErrors.map((e) => [e.file, e.count]), [
      ["web/src/components/bad-hig.css", 1],
    ]);
    assert.deepEqual(res.cssReducedMotionErrors.map((e) => e.file), [
      "web/src/components/bad-hig.css",
    ]);
    assert.deepEqual(res.cssUnguardedHoverErrors.map((e) => [e.file, e.count]), [
      ["web/src/components/bad-hig.css", 1],
    ]);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("TS/TSX size budget splits interactive UI components (<=450) from static data/help docs (<=1500)", () => {
  const lines600 = "export const row = 1;\n".repeat(600);
  const repo = makeTempRepo(
    {
      "web/src/components/HeavyWidget.tsx": lines600,
      "web/src/renderers/help/DemoHelpDoc.tsx": lines600,
      "web/src/data/regions.ts": lines600,
      "web/src/renderers/tarot/tarotMajorArcana.ts": lines600,
      "web/src/renderers/vedic/demoConstants.ts": lines600,
      "web/src/data/tooHuge.ts": "export const row = 1;\n".repeat(DATA_DOC_MAX_LINES + 10),
    },
    { archBaseline: { defaultMaxLines: DEFAULT_MAX_LINES } },
  );
  try {
    const res = auditArchitecture({ repoRoot: repo });
    assert.deepEqual(
      res.sizeErrors.map((e) => [e.file, e.limit]).sort(),
      [
        ["web/src/components/HeavyWidget.tsx", DEFAULT_MAX_LINES],
        ["web/src/data/tooHuge.ts", DATA_DOC_MAX_LINES],
      ],
    );
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("AGENTS.md end-user copy guardrail catches forbidden UI copy and excludes comments, types, logs, and tests", () => {
  const repo = makeTempRepo(
    {
      "web/src/components/Clean.tsx": `
        // 注释里的：请您检查接口凭据、未取数、PC端、PC 宿主、原版引擎、本仓、源码工作台、退化方案
        type InternalNote = "接口" | "凭据" | "原版引擎";
        export function Clean() {
          console.warn("PC端 退化方案 仅用于开发日志");
          return <button className="xy-btn" data-testid="btn">你可以直接开始排盘</button>;
        }
      `,
      "web/src/components/Clean.test.tsx": `
        export const sample = "请您检查接口凭据与原版引擎";
      `,
      "web/src/components/BadCopy.tsx": `
        export function BadCopy() {
          const tip = "请填写接口地址与凭据";
          return <p title="暂未取数">欢迎您体验 PC端 源码工作台</p>;
        }
      `,
    },
    { archBaseline: { defaultMaxLines: DEFAULT_MAX_LINES } },
  );
  try {
    assert.equal(FORBIDDEN_USER_COPY_TERMS.length, 12);
    const res = auditArchitecture({ repoRoot: repo });
    assert.equal(res.userCopyErrors.length, 1);
    assert.equal(res.userCopyErrors[0].file, "web/src/components/BadCopy.tsx");
    assert.equal(res.userCopyErrors[0].count, 6);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("check-ui-sharing allows position:absolute and local z-index<=10, flags position:fixed, z-index>10, and raw Tailwind z-50/z-[...]", () => {
  const okCss = `
    .badge { position: absolute; top: 4px; right: 4px; z-index: 5; }
    .underlay { position: absolute; z-index: -1; }
    .local-top { z-index: 10; }
    .modal-shell { z-index: var(--xy-z-modal); }
    @container xy-studio (max-width: 560px) { .badge { inset: 0; } }
    @media (max-width: 767px) { .badge { inset: 2px; } }
  `;
  assert.deepEqual(collectUiCandidates("web/src/components/card.css", okCss), []);

  const badCss = `
    .overlay { position: fixed; z-index: 9999; }
    .floating { z-index: 11; }
  `;
  assert.deepEqual(
    collectUiCandidates("web/src/components/overlay.css", badCss).map((c) => c.kind).sort(),
    ["floating-layer", "floating-layer", "floating-position"],
  );

  const okTsx = `
    const q = "@container (max-width: 560px)";
    export const Ok = () => (
      <>
        <div className="absolute z-10 sm:z-[5] z-[var(--xy-z-modal)] z-(--xy-z-notification)" style={{ zIndex: 5 }}>{q}</div>
        <div popover="auto" className="z-50">原生顶层弹层</div>
      </>
    );
  `;
  assert.deepEqual(collectUiCandidates("web/src/components/Ok.tsx", okTsx), []);

  const badTsx = `
    export const Bad = () => (
      <div className="fixed inset-0 z-50 sm:z-[999]" style={{ zIndex: 200 }}>遮罩</div>
    );
  `;
  assert.deepEqual(
    collectUiCandidates("web/src/components/Bad.tsx", badTsx).map((c) => c.kind),
    ["floating-layer", "floating-layer", "floating-layer"],
  );
});

test("check-ui-sharing relaxes CSS Modules to 1000L and ratchets unscoped global CSS > 500L", () => {
  const lines800 = Array.from({ length: 800 }, (_, i) => `.c${i} { display: block; }`).join("\n");
  const lines1005 = Array.from({ length: CSS_MODULE_MAX_LINES + 5 }, (_, i) => `.c${i} { display: block; }`).join("\n");
  const lines510 = Array.from({ length: GLOBAL_CSS_MAX_LINES + 10 }, (_, i) => `.g${i} { display: block; }`).join("\n");

  assert.deepEqual(collectUiCandidates("web/src/renderers/Board.module.css", lines800), []);
  assert.deepEqual(
    collectUiCandidates("web/src/renderers/Board.module.css", lines1005).map((c) => c.kind),
    ["css-module-budget"],
  );
  assert.deepEqual(
    collectUiCandidates("web/src/styles/modules/new-giant.css", lines510).map((c) => c.kind),
    ["global-css-budget"],
  );

  const repo = makeTempRepo(
    {
      "shared/design/breakpoints.json": JSON.stringify(CANONICAL_BREAKPOINTS),
      "web/src/styles/v2/shell.css": "@media (min-width: 1024px) {} @media (max-width: 1023px) {}\n",
      "web/src/styles/v2/components.css": "@media (max-width: 767px) {}\n",
      "web/src/styles/modules/legacy-giant.css": Array.from({ length: 620 }, (_, i) => `.l${i} {}`).join("\n"),
      "web/src/styles/modules/new-giant.css": lines510,
      "web/src/renderers/Scoped.module.css": lines800,
    },
    {
      uiSharingBaseline: {
        version: 2,
        globalCssMaxLines: GLOBAL_CSS_MAX_LINES,
        globalCssLineRatchet: { "web/src/styles/modules/legacy-giant.css": 610 },
        counts: {},
      },
    },
  );
  try {
    const res = auditUiSharing({ repoRoot: repo });
    assert.deepEqual(
      res.added.map((a) => [a.file, a.kind, a.limit]).sort(),
      [
        ["web/src/styles/modules/legacy-giant.css", "global-css-budget", 610],
        ["web/src/styles/modules/new-giant.css", "global-css-budget", GLOBAL_CSS_MAX_LINES],
      ],
    );
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("shared/design/breakpoints.json strictly uses 4 canonical viewport tiers (640/768/1024/1440) while preserving TS keys", () => {
  const allowedWidths = new Set(["639", "640", "767", "768", "1023", "1024", "1439", "1440"]);
  for (const [key, query] of Object.entries(CANONICAL_BREAKPOINTS)) {
    const match = query.match(/^\(\s*(?:min|max)-width\s*:\s*(\d+)px\s*\)$/);
    assert.ok(match, `Breakpoint ${key} has unexpected query: ${query}`);
    assert.ok(allowedWidths.has(match[1]), `Breakpoint ${key} uses non-canonical width ${match[1]}px`);
  }
  for (const requiredKey of [
    "shellDesktop",
    "shellCompact",
    "workbenchPhone",
    "taskSheet",
    "smallTools",
    "techniqueTabs",
    "liurenWide",
    "progressionDesktop",
    "progressionCompact",
    "astrodataCompact",
    "tarotCardsNarrow",
    "qizhengDense",
    "studioWide",
  ]) {
    assert.equal(typeof CANONICAL_BREAKPOINTS[requiredKey], "string", `Missing RESPONSIVE_QUERIES key: ${requiredKey}`);
  }
});

test("both audits flag stale/ghost baseline entries and prune them on writeBaseline", () => {
  const repo = makeTempRepo(
    {
      "shared/design/breakpoints.json": JSON.stringify(CANONICAL_BREAKPOINTS),
      "web/src/styles/v2/shell.css": "@media (min-width: 1024px) {} @media (max-width: 1023px) {}\n",
      "web/src/styles/v2/components.css": "@media (max-width: 767px) {}\n",
      "web/src/ok.ts": "export const ok = 1;\n",
    },
    {
      archBaseline: {
        defaultMaxLines: DEFAULT_MAX_LINES,
        sizeRatchet: { "web/src/deleted-ghost.ts": 500 },
        cssRawHexRatchet: { "web/src/deleted-ghost.css": 3 },
      },
      uiSharingBaseline: {
        version: 2,
        globalCssLineRatchet: { "web/src/deleted-giant.css": 900 },
        counts: { "web/src/deleted-ui.tsx|unstyled|deadbeef": 2 },
      },
    },
  );
  try {
    const archRes = auditArchitecture({ repoRoot: repo });
    assert.deepEqual(
      archRes.staleBaselineErrors.map((e) => e.file),
      ["web/src/deleted-ghost.css", "web/src/deleted-ghost.ts"],
    );

    const shareRes = auditUiSharing({ repoRoot: repo });
    assert.deepEqual(shareRes.staleBaselineFiles, [
      "web/src/deleted-giant.css",
      "web/src/deleted-ui.tsx",
    ]);

    auditArchitecture({ repoRoot: repo, writeBaseline: true });
    auditUiSharing({ repoRoot: repo, writeBaseline: true });

    assert.deepEqual(auditArchitecture({ repoRoot: repo }).staleBaselineErrors, []);
    assert.deepEqual(auditUiSharing({ repoRoot: repo }).staleBaselineFiles, []);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("Rules 18-21 guard against legacy-css-layer, raw controls/retired wrappers, CSS debt regression, and explicit any", () => {
  const repo = makeTempRepo(
    {
      "web/scripts/legacy-css-layer.ts": "export const legacyCssLayerPlugin = () => ({});\n",
      "web/vite.config.ts": 'import { legacyCssLayerPlugin } from "./scripts/legacy-css-layer";\nexport default { plugins: [legacyCssLayerPlugin()] };\n',
      "web/src/components/ui/BadUi.tsx": "export function BadUi(x: any) { return <div><input type='text' />{String(x)}</div>; }\n",
      "web/src/pages/BadPage.tsx": `
        import { AppModal } from "../components/shared/AppModal";
        export function BadPage(v: any) {
          return (
            <div>
              <AppModal open onClose={() => {}} title="x" />
              <select><option>a</option></select>
              <textarea />
              <input type="search" />
              <input type="file" />
              <table><tbody><tr><td>{String(v)}</td></tr></tbody></table>
            </div>
          );
        }
      `,
      "web/src/pages/LegacyAny.ts": "export const a: any = 1; export const b: any = 2;\n",
    },
    {
      archBaseline: {
        defaultMaxLines: DEFAULT_MAX_LINES,
        enforceZeroCssDebt: true,
        cssImportantRatchet: { "web/src/pages/BadPage.tsx": 1 },
        explicitAnyRatchet: { "web/src/pages/LegacyAny.ts": 1 },
      },
    },
  );
  try {
    const res = auditArchitecture({ repoRoot: repo });
    const kinds = res.boundaryErrors.map((e) => e.kind);
    assert.ok(kinds.filter((k) => k === "no-legacy-css-layer").length === 2);
    assert.ok(kinds.includes("retired-ui-wrapper"));
    // BadPage has select + textarea + search input + table = 4 (file input allowed; BadUi under components/ui skipped)
    assert.equal(kinds.filter((k) => k === "unified-ui-primitives-guardrail").length, 4);
    assert.equal(res.zeroCssDebtErrors.length, 1);
    assert.deepEqual(
      res.explicitAnyErrors.map((e) => [e.file, e.count, e.limit, e.hardZero]).sort(),
      [
        ["web/src/components/ui/BadUi.tsx", 1, 0, true],
        ["web/src/pages/BadPage.tsx", 1, 0, false],
        ["web/src/pages/LegacyAny.ts", 2, 1, false],
      ],
    );
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

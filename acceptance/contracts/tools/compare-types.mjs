#!/usr/bin/env node
/**
 * Compare draft contracts with the existing implementation surfaces:
 *   - Oracle golden response keys (wire truth, when available)
 *   - Rust typed struct fields (source scan; may be internal)
 *   - TS interface fields (source scan)
 *
 * This is a *diagnostic*, not a pass/fail gate. `--strict` fails when a contract
 * field is absent from every implementation surface.
 *
 * Run: node acceptance/contracts/tools/compare-types.mjs [--strict]
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const CONTRACT_DIR = path.join(ROOT, "acceptance/contracts");
const GOLDEN_DIR = path.join(ROOT, "rust/server-rs/tests/goldens");
const STRICT = process.argv.includes("--strict");

const SPECS = {
  bazi: {
    contract: "bazi.contract.json",
    golden: "bazi.json.gz",
    goldenPath: (r) => (r && r.bazi) || null,
    rustFiles: [
      "rust/horosa-contract/src/kinds/a-java-native/bazi.rs",
      "rust/horosa-contract/src/bazi_ziwei.rs",
      "rust/horosa-bazi/src/bazi_columns.rs",
    ],
    rustStruct: null,
    ts: [],
    contractPath: (c) => c.outputs?.Result?.fields?.bazi?.fields || {},
    surfaceLabel: "Result.bazi",
  },
  qimen: {
    contract: "qimen.contract.json",
    golden: "qimen.json.gz",
    goldenPath: (r) => r,
    rustFiles: [
      "rust/horosa-contract/src/kinds/b-vendor-python/qimen.rs",
      "rust/horosa-contract/src/qimen.rs",
      "rust/horosa-qimen/src/lib.rs",
    ],
    rustStruct: null,
    ts: [{ file: "web/src/platform/qimen/corePan.ts", interface: "QimenCorePan", label: "QimenCorePan (derived view)" }],
    contractPath: (c) => c.outputs?.Result?.fields || {},
    surfaceLabel: "Result",
  },
  liuyao: {
    contract: "liuyao.contract.json",
    golden: null,
    goldenPath: () => null,
    rustFiles: ["rust/horosa-contract/src/domains/divination/liuyao.rs"],
    rustStruct: "LiuYaoResult",
    ts: [{ file: "web/src/platform/liuyao/compute.ts", interface: "LiuyaoComputeResult", label: "LiuyaoComputeResult" }],
    contractPath: (c) => c.outputs?.analysis?.fields || {},
    surfaceLabel: "analysis",
  },
};

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function goldenKeys(spec) {
  if (!spec.golden) return null;
  const file = path.join(GOLDEN_DIR, spec.golden);
  if (!fs.existsSync(file)) return null;
  const data = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString("utf8"));
  const result = data?.cases?.[0]?.response?.result;
  return spec.goldenPath(result);
}

function extractRustStruct(file, name) {
  if (!file || !fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, "utf8");
  const re = new RegExp(`pub struct ${name}\\s*\\{([\\s\\S]*?)\\n\\}`);
  const m = re.exec(text);
  if (!m) return null;
  return [...new Set([...m[1].matchAll(/pub\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g)].map((x) => x[1]))];
}

function extractRustPublicFields(files) {
  const fields = new Set();
  for (const rel of files) {
    const file = path.join(ROOT, rel);
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, "utf8");
    for (const m of text.matchAll(/pub\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g)) fields.add(m[1]);
  }
  return [...fields];
}

function extractTsInterface(file, name) {
  if (!file || !fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, "utf8");
  const start = text.search(new RegExp(`(?:export\\s+)?interface\\s+${name}\\s*\\{`));
  if (start < 0) return null;
  const brace = text.indexOf("{", start);
  const lines = text.slice(brace + 1).split(/\r?\n/);
  const keys = [];
  let depth = 0;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (depth === 0) {
      const m = /^([A-Za-z_][A-Za-z0-9_]*)\??\s*:/.exec(trimmed);
      if (m) keys.push(m[1]);
    }
    const opens = (line.match(/\{/g) || []).length;
    const closes = (line.match(/\}/g) || []).length;
    depth += opens - closes;
    if (depth < 0) break; // closing brace of the interface itself
  }
  return [...new Set(keys)];
}

function camel(s) {
  return s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
}

function diff(contractKeys, surfaceKeys, normalize = (x) => x) {
  const c = new Set(contractKeys);
  const s = new Set((surfaceKeys || []).map(normalize));
  return {
    match: [...c].filter((x) => s.has(x)),
    contractOnly: [...c].filter((x) => !s.has(x)),
    surfaceOnly: [...s].filter((x) => !c.has(x)),
  };
}

const report = [];
let strictFailures = 0;

for (const [technique, spec] of Object.entries(SPECS)) {
  const contract = readJson(path.join(CONTRACT_DIR, spec.contract));
  const contractKeys = Object.keys(spec.contractPath(contract));
  const golden = goldenKeys(spec);
  const goldenKeysList = golden ? Object.keys(golden) : null;
  const rustFields = spec.rustStruct
    ? extractRustStruct(path.join(ROOT, spec.rustFiles[0]), spec.rustStruct)
    : extractRustPublicFields(spec.rustFiles);
  const ts = spec.ts.map((t) => ({
    label: t.label,
    keys: extractTsInterface(path.join(ROOT, t.file), t.interface),
  }));

  const rows = [];
  for (const key of contractKeys) {
    const inGolden = goldenKeysList ? goldenKeysList.includes(key) : null;
    const inRust = rustFields ? rustFields.map(camel).includes(key) : null;
    const inTs = ts.map((t) => (t.keys ? t.keys.includes(key) : null));
    const missingEverywhere = inGolden !== true && inRust !== true && inTs.every((v) => v !== true);
    if (missingEverywhere && (inGolden !== null || inRust !== null || inTs.some((v) => v !== null))) strictFailures++;
    rows.push({
      field: key,
      contract: true,
      golden: inGolden,
      rust: inRust,
      ts: inTs,
      verdict: missingEverywhere ? "MISSING_ON_ALL_SURFACES" : "present",
    });
  }

  const extra = {
    goldenOnly: goldenKeysList ? goldenKeysList.filter((k) => !contractKeys.includes(k)) : [],
    rustOnly: rustFields ? rustFields.map(camel).filter((k) => !contractKeys.includes(k)) : [],
    tsOnly: ts.map((t) => ({
      label: t.label,
      keys: t.keys ? t.keys.filter((k) => !contractKeys.includes(k)) : null,
    })),
  };

  report.push({
    technique,
    surface: spec.surfaceLabel,
    contractKeys,
    goldenKeys: goldenKeysList,
    rustFields,
    ts,
    rows,
    extra,
  });
}

function bool(v) {
  return v === null ? "n/a" : v ? "yes" : "no";
}

let md = `# Contract ↔ Implementation Type Diff (draft v1)\n\n`;
md += `> Generated by \`node acceptance/contracts/tools/compare-types.mjs\`. Diagnostic only; not a parity gate.\n\n`;
md += `## Summary\n\n`;
md += `| Technique | Surface | Contract fields | Golden | Rust typed | TS typed | Missing everywhere |\n`;
md += `| --- | --- | ---: | --- | --- | --- | ---: |\n`;
for (const r of report) {
  const missing = r.rows.filter((x) => x.verdict === "MISSING_ON_ALL_SURFACES").length;
  md += `| ${r.technique} | ${r.surface} | ${r.contractKeys.length} | ${r.goldenKeys ? `${r.goldenKeys.length} keys` : "none"} | ${r.rustFields ? `${r.rustFields.length} fields` : "none"} | ${r.ts.length ? r.ts.map((t) => `${t.label}: ${t.keys ? `${t.keys.length} fields` : "not found"}`).join("<br>") : "none"} | ${missing} |\n`;
}
md += `\n## Per-technique detail\n\n`;
for (const r of report) {
  md += `### ${r.technique} (${r.surface})\n\n`;
  md += `| Contract field | Golden | Rust | ${r.ts.map((t) => t.label).join(" | ") || "TS"} | Verdict |\n`;
  md += `| --- | --- | --- | ${r.ts.map(() => "---").join(" | ") || "---"} | --- |\n`;
  for (const row of r.rows) {
    md += `| \`${row.field}\` | ${bool(row.golden)} | ${bool(row.rust)} | ${row.ts.map(bool).join(" | ") || "n/a"} | ${row.verdict} |\n`;
  }
  md += `\n**Surface-only keys**\n\n`;
  md += `- Golden only: ${r.extra.goldenOnly.length ? r.extra.goldenOnly.map((x) => `\`${x}\``).join(", ") : "—"}\n`;
  md += `- Rust only: ${r.extra.rustOnly.length ? r.extra.rustOnly.map((x) => `\`${x}\``).join(", ") : "—"}\n`;
  for (const t of r.extra.tsOnly) {
    md += `- ${t.label} only: ${t.keys && t.keys.length ? t.keys.map((x) => `\`${x}\``).join(", ") : "—"}\n`;
  }
  md += `\n`;
}

md += `## Interpretation\n\n`;
md += `- **Golden** is the wire shape recorded from the Oracle; it is the strongest evidence for bazi/qimen.\n`;
md += `- **Rust typed** is a source scan. It may include internal structs that are not the wire response. A missing typed struct means the implementation returns an untyped \`Value\`; the golden remains the wire truth.\n`;
md += `- **TS typed** may be a *derived view* (e.g. \`QimenCorePan\` is normalized from \`selected/allRaw\`, not the wire response). Do not treat it as the response contract.\n`;
md += `- **MISSING_ON_ALL_SURFACES** means the contract field has no evidence in any scanned surface. Either the contract is ahead of the implementation, or the field is conceptual and must be marked \`N/A\`/removed.\n`;
md += `- \`analysis\` in \`LiuyaoComputeResult\` is typed \`any\`; the full analysis key set is not statically represented. The contract currently uses the original facade's key list.\n`;
md += `\n## Recommended actions\n\n`;
md += `1. Bazi: add a typed wire struct (or generate one from the golden) so the contract and Rust response share one schema.\n`;
md += `2. Qimen: split \`QimenCorePan\` (derived render view) from the wire contract; do not compare them as if they were the same object.\n`;
md += `3. Liuyao: the Rust \`liuyao/pan\` model is a reduced subset; either promote the full analysis to the Rust contract or mark the Rust model explicitly as \`subset\` and keep the full contract on the TS/oracle side.\n`;
md += `4. Add the contract field list to the Oracle recorder so future diffs use recorded response keys, not source scans.\n`;

fs.writeFileSync(path.join(CONTRACT_DIR, "TYPE-DIFF.md"), md, "utf8");
fs.writeFileSync(path.join(CONTRACT_DIR, "type-diff.json"), JSON.stringify({ schemaVersion: 1, generatedAt: new Date().toISOString(), strict: STRICT, report }, null, 2) + "\n", "utf8");

for (const r of report) {
  const missing = r.rows.filter((x) => x.verdict === "MISSING_ON_ALL_SURFACES").length;
  console.log(`${r.technique}: contract=${r.contractKeys.length} golden=${r.goldenKeys ? r.goldenKeys.length : "none"} rust=${r.rustFields ? r.rustFields.length : "none"} missingEverywhere=${missing}`);
}
console.log(`wrote acceptance/contracts/TYPE-DIFF.md and type-diff.json`);
if (STRICT && strictFailures > 0) {
  console.error(`compare-types: strict mode failed (${strictFailures} contract fields missing on all surfaces)`);
  process.exit(1);
}

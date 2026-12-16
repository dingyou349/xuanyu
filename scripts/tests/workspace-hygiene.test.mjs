import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const HEAVY_DEV_CRATES = [
  "xuanyu",
  "xuanyu-contract",
  "xuanyu-western",
  "xuanyu-service",
  "xuanyu-india",
  "xuanyu-qimen",
  "xuanyu-bazi",
];

function extractTomlSection(toml, header) {
  const escaped = header.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = toml.match(new RegExp(`^\\[${escaped}\\]\\s*$([\\s\\S]*?)(?=^\\[|\\Z)`, "m"));
  return match ? match[1] : null;
}

test("Cargo.toml keeps low-footprint dev/test profile guards", () => {
  const cargoToml = fs.readFileSync(path.join(ROOT, "Cargo.toml"), "utf8");

  const testSection = extractTomlSection(cargoToml, "profile.test");
  assert.ok(testSection, "Cargo.toml must define [profile.test]");
  assert.match(testSection, /^\s*debug\s*=\s*0\s*$/m, "[profile.test] must keep debug = 0");
  assert.match(testSection, /^\s*incremental\s*=\s*false\s*$/m, "[profile.test] must keep incremental = false");

  for (const crate of HEAVY_DEV_CRATES) {
    const pkgSection = extractTomlSection(cargoToml, `profile.dev.package.${crate}`);
    assert.ok(pkgSection, `Cargo.toml must define [profile.dev.package.${crate}]`);
    assert.match(pkgSection, /^\s*incremental\s*=\s*false\s*$/m, `[profile.dev.package.${crate}] must disable incremental`);
  }
});

test("Git tracked tree excludes user data, build outputs, PDBs, and dated build copies", () => {
  const tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" })
    .split(/\r?\n/)
    .filter(Boolean);

  const forbidden = tracked.filter(
    (file) =>
      file.startsWith(".data/") ||
      file.startsWith("target/") ||
      file.startsWith("web/dist/") ||
      file.startsWith("site/dist/") ||
      file.startsWith("site/.ssr/") ||
      /\.pdb$/i.test(file) ||
      /(?:^|\/)(?:dist|build|target)[-_]20\d{2}/i.test(file),
  );
  assert.deepEqual(forbidden, [], `Unexpected tracked build/user artifacts: ${forbidden.join(", ")}`);
});

test("AGENTS.md contains zero broken local Markdown links", () => {
  const agentsPath = path.join(ROOT, "AGENTS.md");
  if (!fs.existsSync(agentsPath)) return;
  const content = fs.readFileSync(agentsPath, "utf8");
  const broken = [];
  for (const match of content.matchAll(/\[[^\]]+\]\(([^)#]+)(?:#[^)]+)?\)/g)) {
    const target = match[1].trim();
    if (/^(?:https?:|mailto:|#)/i.test(target)) continue;
    const resolved = path.resolve(ROOT, target);
    if (!fs.existsSync(resolved)) broken.push(target);
  }
  assert.deepEqual(broken, [], `Broken relative links in AGENTS.md: ${broken.join(", ")}`);
});

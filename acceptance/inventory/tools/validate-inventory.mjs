#!/usr/bin/env node
/**
 * Validate behavior inventories. No external dependencies. Exit 1 on error.
 *
 * Run: node acceptance/inventory/tools/validate-inventory.mjs [--coverage]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const DIR = path.join(ROOT, "acceptance/inventory/techniques");
const SHOW_COVERAGE = process.argv.includes("--coverage");
const ID_RE = /^HB\.[A-Z0-9_]+\.[A-Z0-9_]+(\.[A-Z0-9_]+){0,3}$/;
const ASPECTS = new Set(["INPUT", "OUTPUT", "BRANCH", "ERROR", "SIDE_EFFECT", "PERSISTENCE", "PERFORMANCE"]);
const STATUSES = new Set(["unverified", "in-progress", "verified", "excepted", "deprecated", "not-applicable"]);
const PRECISIONS = new Set(["C0", "C1", "C2", "C3", "C4", "C5", "C6", "N/A"]);
const errors = [];
const seen = new Map();
let total = 0;
let covered = 0;
let excepted = 0;
let na = 0;

const files = fs.existsSync(DIR)
  ? fs.readdirSync(DIR).filter((f) => f.endsWith(".json")).sort()
  : [];

if (!files.length) {
  console.error("validate-inventory: no inventory files found");
  process.exit(1);
}

for (const file of files) {
  const abs = path.join(DIR, file);
  let doc;
  try {
    doc = JSON.parse(fs.readFileSync(abs, "utf8"));
  } catch (e) {
    errors.push(`${file}: JSON parse failed: ${e.message}`);
    continue;
  }
  const technique = path.basename(file, ".json");
  if (doc.schemaVersion !== 1) errors.push(`${file}: schemaVersion must be 1`);
  if (doc.technique !== technique) errors.push(`${file}: technique mismatch`);
  if (!doc.oracleTarget || !doc.oracleTarget.product || !doc.oracleTarget.version) {
    errors.push(`${file}: oracleTarget missing product/version`);
  }
  if (!Array.isArray(doc.items) || doc.items.length === 0) {
    errors.push(`${file}: items must be a non-empty array`);
    continue;
  }

  const counts = {};
  for (const item of doc.items) {
    total++;
    counts[item.aspect] = (counts[item.aspect] || 0) + 1;
    if (!ID_RE.test(item.id || "")) errors.push(`${file}: bad id ${item.id}`);
    if (seen.has(item.id)) errors.push(`${file}: duplicate id ${item.id} (also in ${seen.get(item.id)})`);
    else seen.set(item.id, file);
    if (!item.domain) errors.push(`${file}: ${item.id}: missing domain`);
    if (!item.technique) errors.push(`${file}: ${item.id}: missing technique`);
    if (!ASPECTS.has(item.aspect)) errors.push(`${file}: ${item.id}: invalid aspect ${item.aspect}`);
    if (!item.description) errors.push(`${file}: ${item.id}: missing description`);
    if (!item.sourceRef) errors.push(`${file}: ${item.id}: missing sourceRef`);
    if (!item.contractRef) errors.push(`${file}: ${item.id}: missing contractRef`);
    if (!PRECISIONS.has(item.precisionClass)) errors.push(`${file}: ${item.id}: invalid precisionClass`);
    if (!STATUSES.has(item.status)) errors.push(`${file}: ${item.id}: invalid status ${item.status}`);
    if (!item.owner) errors.push(`${file}: ${item.id}: missing owner`);
    if (!Array.isArray(item.oracleCaseIds)) errors.push(`${file}: ${item.id}: oracleCaseIds must be array`);
    if (!Array.isArray(item.evidence)) errors.push(`${file}: ${item.id}: evidence must be array`);
    if (item.status === "verified") {
      covered++;
      if (!item.oracleCaseIds.length) errors.push(`${file}: ${item.id}: verified without oracleCaseIds`);
      if (!item.evidence.length) errors.push(`${file}: ${item.id}: verified without evidence`);
    } else if (item.status === "excepted") {
      excepted++;
      if ((item.notes || "").length < 12) errors.push(`${file}: ${item.id}: excepted requires a documented reason in notes`);
    } else if (item.status === "not-applicable") {
      na++;
    }
  }
  const totalItems = doc.items.length;
  const verified = doc.items.filter((x) => x.status === "verified").length;
  const exc = doc.items.filter((x) => x.status === "excepted").length;
  const notApp = doc.items.filter((x) => x.status === "not-applicable").length;
  const denom = totalItems - notApp;
  const pct = denom ? (((verified + exc) / denom) * 100).toFixed(1) : "0.0";
  console.log(`${technique}: items=${totalItems} ${JSON.stringify(counts)} verified=${verified} excepted=${exc} N/A=${notApp} coverage=${pct}%`);
  if (SHOW_COVERAGE) {
    for (const item of doc.items) {
      if (item.status !== "verified") console.log(`  ${item.status.padEnd(13)} ${item.id}`);
    }
  }
}

if (errors.length) {
  for (const e of errors) console.error(`ERROR ${e}`);
  console.error(`validate-inventory: ${errors.length} error(s)`);
  process.exit(1);
}
const denom = total - na;
const pct = denom ? (((covered + excepted) / denom) * 100).toFixed(1) : "0.0";
console.log(`validate-inventory: PASS total=${total} verified=${covered} excepted=${excepted} N/A=${na} coverage=${pct}%`);

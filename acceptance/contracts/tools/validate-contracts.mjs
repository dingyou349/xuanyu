#!/usr/bin/env node
/**
 * Structural + inventory cross-check for draft behavior contracts.
 * No external dependencies. Exit 1 on any error.
 *
 * Run: node acceptance/contracts/tools/validate-contracts.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const CONTRACT_DIR = path.join(ROOT, "acceptance/contracts");
const INVENTORY_DIR = path.join(ROOT, "acceptance/inventory/techniques");
const PRECISIONS = new Set(["C0", "C1", "C2", "C3", "C4", "C5", "C6", "N/A"]);
const TECHNIQUES = ["bazi", "qimen", "liuyao", "astrology", "synastry", "composite", "harmonic", "draconic", "relocation", "secondary", "solarreturn", "lunarreturn", "profection", "solararc", "planetaryarc", "zodiacalrelease", "germany", "analysis", "india", "chart3d", "taiyi", "jinkou", "wangji", "wuzhao", "geomancy", "taixuan", "jingjue", "shenyishu", "shaozi", "tieban", "fendjing", "beiji", "nanji", "chunzi", "xianqin", "qizhengkin", "liureng-gods", "ziwei", "nongli", "calendar", "lingqijing", "tarot", "fengshui", "sanshi", "yizhangjing", "xiaochengtu", "tongshefa", "guice", "xiaoliuren", "feigong", "cetian", "suzhan", "relative-extra", "heluo", "zhengchuan", "dice", "babylon", "aux-derived", "horary", "bazi-pithy", "mundane", "guasym", "gong12", "fenzhi", "election", "zeri", "canping", "acg", "direction", "planetarium", "content-pages"];
const errors = [];
const warnings = [];

function fail(msg) {
  errors.push(msg);
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function validateField(where, field) {
  if (!field || typeof field !== "object" || Array.isArray(field)) {
    fail(`${where}: field must be an object`);
    return;
  }
  if (typeof field.type !== "string" || !field.type) fail(`${where}: missing type`);
  if (!PRECISIONS.has(field.precision)) fail(`${where}: invalid precision ${field.precision}`);
  if (field.fields) {
    for (const [name, child] of Object.entries(field.fields)) validateField(`${where}.${name}`, child);
  }
}

for (const technique of TECHNIQUES) {
  const contractFile = path.join(CONTRACT_DIR, `${technique}.contract.json`);
  const inventoryFile = path.join(INVENTORY_DIR, `${technique}.json`);
  if (!fs.existsSync(contractFile)) {
    fail(`${technique}: missing contract ${path.relative(ROOT, contractFile)}`);
    continue;
  }
  if (!fs.existsSync(inventoryFile)) {
    fail(`${technique}: missing inventory ${path.relative(ROOT, inventoryFile)}`);
    continue;
  }

  const c = readJson(contractFile);
  const inv = readJson(inventoryFile);

  for (const key of ["contractVersion", "technique", "status", "oracleTarget", "inputs", "outputs", "branches", "errors", "sideEffects"]) {
    if (c[key] === undefined) fail(`${technique}: missing contract key ${key}`);
  }
  if (c.contractVersion !== 1) fail(`${technique}: contractVersion must be 1`);
  if (c.technique !== technique) fail(`${technique}: technique mismatch (${c.technique})`);
  if (!["draft", "active", "frozen"].includes(c.status)) fail(`${technique}: invalid status ${c.status}`);

  for (const [name, field] of Object.entries(c.inputs || {})) validateField(`${technique}.inputs.${name}`, field);
  for (const [name, field] of Object.entries(c.outputs || {})) validateField(`${technique}.outputs.${name}`, field);

  const branchIds = new Set();
  for (const group of c.branches || []) {
    if (!/^BR\.[A-Z0-9_]+\.[A-Z0-9_]+$/.test(group.id || "")) fail(`${technique}: invalid branch id ${group.id}`);
    if (branchIds.has(group.id)) fail(`${technique}: duplicate branch id ${group.id}`);
    branchIds.add(group.id);
    if (!group.option) fail(`${technique}: branch ${group.id} missing option`);
    if (!Array.isArray(group.values) || group.values.length === 0) fail(`${technique}: branch ${group.id} has no values`);
    if (new Set(group.values).size !== group.values.length) fail(`${technique}: branch ${group.id} has duplicate values`);
    if (!PRECISIONS.has(group.precision)) fail(`${technique}: branch ${group.id} invalid precision`);
  }

  const errorCodes = new Set();
  for (const e of c.errors || []) {
    if (!e.code || !e.when) fail(`${technique}: error entry missing code/when`);
    if (errorCodes.has(e.code)) fail(`${technique}: duplicate error code ${e.code}`);
    errorCodes.add(e.code);
    if (e.precision !== "C6") fail(`${technique}: error ${e.code} precision must be C6`);
  }

  const se = c.sideEffects || {};
  if (!Array.isArray(se.storage) || !Array.isArray(se.network) || typeof se.random !== "boolean") {
    fail(`${technique}: sideEffects must have storage[] network[] random:boolean`);
  }

  // Inventory ↔ contract branch cross-check.
  const invBranches = new Set();
  for (const item of inv.items || []) {
    if (item.aspect !== "BRANCH") continue;
    const m = /option=([^;]+);\s*value=([^;]+)/.exec(item.notes || "");
    if (!m) {
      fail(`${technique}: branch inventory ${item.id} has no option/value notes`);
      continue;
    }
    invBranches.add(`${m[1].trim()}\u0000${m[2].trim()}`);
  }
  const cBranches = new Set();
  for (const group of c.branches || []) {
    for (const value of group.values || []) cBranches.add(`${group.option}\u0000${value}`);
  }
  for (const key of invBranches) {
    if (!cBranches.has(key)) {
      const [option, value] = key.split("\u0000");
      fail(`${technique}: inventory branch ${option}=${value} missing from contract`);
    }
  }
  for (const key of cBranches) {
    if (!invBranches.has(key)) {
      const [option, value] = key.split("\u0000");
      warnings.push(`${technique}: contract branch ${option}=${value} has no inventory item yet`);
    }
  }

  const counts = (inv.items || []).reduce((m, it) => ((m[it.aspect] = (m[it.aspect] || 0) + 1), m), {});
  console.log(
    `${technique}: inputs=${Object.keys(c.inputs || {}).length} outputs=${Object.keys(c.outputs || {}).length} branchGroups=${(c.branches || []).length} branchValues=${cBranches.size} errors=${(c.errors || []).length} inventory=${(inv.items || []).length} ${JSON.stringify(counts)}`,
  );
}

for (const w of warnings) console.warn(`WARN ${w}`);
if (errors.length) {
  for (const e of errors) console.error(`ERROR ${e}`);
  console.error(`validate-contracts: ${errors.length} error(s)`);
  process.exit(1);
}
console.log(`validate-contracts: PASS (${warnings.length} warning(s))`);

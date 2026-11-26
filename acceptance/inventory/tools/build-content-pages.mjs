#!/usr/bin/env node
/**
 * Content pages (AI分析 / 玄学史 / 数据库).
 * These are not deterministic divination techniques: no calculation Oracle exists.
 * They are recorded as not-applicable so the module audit's denominator stays honest
 * instead of pretending they were ported computations.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const items = [
  ["AI", "ai", "AI 分析（大模型解读/生成，非确定性计算）"],
  ["XUANSHI", "xuanshi", "玄学史（编辑内容/知识库阅读）"],
  ["ASTRODATA", "astrodata", "数据库（服务端数据浏览）"],
].map(([key, page, description]) => ({
  id: `HB.CONTENT.PAGES.${key}`, domain: "CONTENT", technique: "content-pages", subTechnique: null, tab: null,
  aspect: "OUTPUT", description, sourceRef: `web/src/pages/${page}`, uiRef: null,
  contractRef: "acceptance/contracts/content-pages.contract.json", precisionClass: "N/A",
  status: "not-applicable", owner: "TBD", oracleCaseIds: [], evidence: [],
  notes: `页面/内容模块（${page}），无确定性计算契约；不属于技法移植验收分母。`,
}));
const inventory = { schemaVersion: 1, technique: "content-pages", displayName: "内容与管理页面",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", environment: "no deterministic computation", oraclePackId: null },
  generatedAt: new Date().toISOString(), generatedBy: "acceptance/inventory/tools/build-content-pages.mjs", sourceRoots: ["web/src/pages"], items };
const contract = { contractVersion: 1, technique: "content-pages", displayName: "内容与管理页面", status: "draft",
  generatedBy: "acceptance/inventory/tools/build-content-pages.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: null },
  inputs: {}, outputs: {}, branches: [], errors: [],
  sideEffects: { storage: [], network: [], files: [], random: false, aiSnapshot: false } };
fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/content-pages.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/content-pages.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote content-pages inventory=${items.length} (N/A)`);

#!/usr/bin/env node
/**
 * P5 · 删除 v2 下永远不会匹配的旧主题选择器。
 *
 * v2 只有 data-theme="ink"|"paper"（design/tokens.ts normalizeThemeId）。
 * 旧主题（moonlit/celadon/amethyst/ios26/xingqiong/suxue/alabaster/obsidian/synastry）
 * 只可能来自旧存档、组件默认值或独立 iframe；本脚本只处理 src 内 CSS：
 *   - 只删除“选择器上下文”中的旧主题标记，不裸匹配 ios26/synastry 等普通 token/技法名；
 *   - 同一规则列表里普通选择器保留（例如 variables.css 的 :root）；
 *   - 全部选择器都命中则删规则；递归处理 @media/@supports/@layer，删除空块；
 *   - 不碰 public/astrodata（独立页面有自己的旧主题调色板）。
 *
 * 用法：node scripts/p5-strip-legacy-theme-css.mjs [--write] <files...>
 */
import fs from "node:fs";
import postcss from "postcss";

const LEGACY_IDS = "moonlit|celadon|amethyst|ios26|xingqiong|suxue|alabaster|obsidian|synastry";
const LEGACY_ATTR = new RegExp(`\\[\\s*data-theme\\s*=\\s*["']?(${LEGACY_IDS})["']?\\s*\\]`, "i");
const LEGACY_CLASS = new RegExp(`\\.theme-(${LEGACY_IDS})\\b`, "i");

function isLegacySelector(part) {
  return LEGACY_ATTR.test(part) || LEGACY_CLASS.test(part);
}

/** Split a selector list on top-level commas only. */
function splitSelectors(selector) {
  const parts = [];
  let depth = 0;
  let quote = "";
  let start = 0;
  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i];
    if (quote) {
      if (ch === "\\") i += 1;
      else if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "[" || ch === "(") depth += 1;
    else if (ch === "]" || ch === ")") depth = Math.max(0, depth - 1);
    else if (ch === "," && depth === 0) {
      parts.push(selector.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(selector.slice(start).trim());
  return parts.filter(Boolean);
}

function stripContainer(container) {
  let removedRules = 0;
  let trimmedRules = 0;
  container.each((node) => {
    if (node.type === "rule") {
      const parts = splitSelectors(node.selector);
      const keep = parts.filter((part) => !isLegacySelector(part));
      if (keep.length === 0) {
        node.remove();
        removedRules += 1;
      } else if (keep.length !== parts.length) {
        node.selector = keep.join(", ");
        trimmedRules += 1;
      }
      return;
    }
    if (node.type === "atrule" && node.nodes) {
      // @keyframes 的“选择器”是 0%/to，不含主题标记；递归也无害。
      const stats = stripContainer(node);
      removedRules += stats.removedRules;
      trimmedRules += stats.trimmedRules;
      if (node.nodes.length === 0 && /^(media|supports|layer|container)$/i.test(node.name)) {
        node.remove();
      }
    }
  });
  return { removedRules, trimmedRules };
}

const args = process.argv.slice(2);
const write = args.includes("--write");
const files = args.filter((arg) => arg !== "--write");
if (files.length === 0) {
  console.error("usage: node scripts/p5-strip-legacy-theme-css.mjs [--write] <files...>");
  process.exit(1);
}

let totalRemoved = 0;
let totalTrimmed = 0;
for (const file of files) {
  const css = fs.readFileSync(file, "utf8");
  const root = postcss.parse(css, { from: file });
  const { removedRules, trimmedRules } = stripContainer(root);
  totalRemoved += removedRules;
  totalTrimmed += trimmedRules;
  const out = root.toString();
  console.log(`${write ? "write" : "dry"} ${file}: -${removedRules} rules, ${trimmedRules} trimmed`);
  if (write && out !== css) fs.writeFileSync(file, out, "utf8");
}
console.log(`total: -${totalRemoved} rules, ${totalTrimmed} trimmed`);

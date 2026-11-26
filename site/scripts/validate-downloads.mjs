import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const file = path.join(root, "src", "content", "downloads.json");
const changelogFile = path.join(root, "src", "content", "changelog.json");
const data = JSON.parse(await readFile(file, "utf8"));
const changelog = JSON.parse(await readFile(changelogFile, "utf8"));
const errors = [];
const validStatuses = new Set(["pending", "available"]);
const sha256Pattern = /^[a-f0-9]{64}$/;
const versionPattern = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

function fail(message) {
  errors.push(message);
}

function isIsoDate(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value)) && /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value);
}

if (data.schemaVersion !== 1) fail("schemaVersion must be 1");
if (!versionPattern.test(String(data.version || ""))) fail(`version is invalid: ${data.version}`);
if (!["unpublished", "published"].includes(data.releaseState)) fail(`releaseState is invalid: ${data.releaseState}`);
if (!Array.isArray(data.platforms) || data.platforms.length === 0) fail("platforms must be a non-empty array");
if (data.releaseState === "published" && !isIsoDate(data.publishedAt)) {
  fail("publishedAt must be an ISO date when releaseState is published");
}
if (data.releaseState === "unpublished" && data.publishedAt !== null) {
  fail("publishedAt must be null when releaseState is unpublished");
}

const ids = new Set();
let available = 0;
let pending = 0;
const platforms = Array.isArray(data.platforms) ? data.platforms : [];

for (const [index, platform] of platforms.entries()) {
  const where = `platforms[${index}]`;
  if (!platform || typeof platform !== "object") {
    fail(`${where} must be an object`);
    continue;
  }
  if (!platform.id || ids.has(platform.id)) fail(`${where}.id is missing or duplicated`);
  ids.add(platform.id);
  if (!platform.labelZh || !platform.labelEn) fail(`${where} requires labelZh and labelEn`);
  if (!validStatuses.has(platform.status)) fail(`${where}.status is invalid`);
  if (!platform.requirementsZh || !platform.requirementsEn) fail(`${where} requires bilingual requirements`);
  if (!platform.installZh || !platform.installEn) fail(`${where} requires bilingual install notes`);
  if (!platform.notesZh || !platform.notesEn) fail(`${where} requires bilingual release notes`);

  const artifactFields = ["file", "url", "mirror", "size", "sha256", "version", "publishedAt"];

  if (platform.status === "pending") {
    pending += 1;
    for (const field of artifactFields) {
      if (platform[field] !== undefined && platform[field] !== null) {
        fail(`${where} is pending and must not declare artifact field "${field}"`);
      }
    }
    continue;
  }

  available += 1;
  if (!platform.file) fail(`${where} is available but has no file`);
  if (!platform.url && !platform.mirror) fail(`${where} is available but has neither url nor mirror`);
  if (platform.url) {
    try {
      const parsed = new URL(platform.url);
      if (parsed.protocol !== "https:") fail(`${where}.url must use https`);
      if (/(?:example\.(?:com|org|net)|placeholder|localhost|127\.0\.0\.1)/i.test(platform.url)) {
        fail(`${where}.url looks like a placeholder or loopback address`);
      }
    } catch {
      fail(`${where}.url is not a valid URL`);
    }
  }
  if (platform.mirror && !platform.mirror.startsWith("/downloads/")) {
    fail(`${where}.mirror must be under /downloads/`);
  }
  if (!Number.isInteger(platform.size) || platform.size <= 0) fail(`${where}.size must be a positive integer`);
  if (!sha256Pattern.test(String(platform.sha256 || ""))) fail(`${where}.sha256 must be 64 lowercase hex characters`);
  if (platform.version && !versionPattern.test(platform.version)) fail(`${where}.version is invalid`);
  if (platform.publishedAt && !isIsoDate(platform.publishedAt)) fail(`${where}.publishedAt is not an ISO date`);
}

if (available > 0 && data.releaseState !== "published") {
  fail("releaseState must be published when at least one platform is available");
}
if (available === 0 && data.releaseState !== "unpublished") {
  fail("releaseState must be unpublished when no platform is available");
}

if (data.releaseState === "published" && available === 0) {
  fail("a published release must contain at least one available platform");
}

if (!Array.isArray(data.history)) fail("history must be an array");
if (changelog.currentVersion !== data.version) {
  fail(`downloads.json version ${data.version} does not match changelog currentVersion ${changelog.currentVersion}`);
}
if (changelog.releaseState !== data.releaseState) {
  fail(`downloads.json releaseState ${data.releaseState} does not match changelog releaseState ${changelog.releaseState}`);
}

if (errors.length) {
  console.error("downloads.json validation failed:");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

if (available > 0) {
  const urls = platforms.map((platform) => platform.url).filter(Boolean);
  for (const url of urls) {
    try {
      const response = await fetch(url, {
        method: "HEAD",
        redirect: "follow",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) fail(`URL did not respond successfully (${response.status}): ${url}`);
    } catch (error) {
      fail(`URL reachability check failed for ${url}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (errors.length) {
    console.error("downloads.json reachability validation failed:");
    for (const error of errors) console.error(`- ${error}`);
    process.exit(1);
  }
}

console.log(
  `downloads.json valid: ${available} available, ${pending} pending, releaseState=${data.releaseState}, no placeholder artifact fields`,
);

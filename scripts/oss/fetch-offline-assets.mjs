#!/usr/bin/env node
/**
 * Download, verify, or pack large offline data assets hosted outside Git history
 * (GitHub Releases `assets-data` tag) so open-source developers can clone lightly
 * and build full offline Web/Desktop/Android packages with verified SHA-256 hashes.
 *
 * Usage:
 *   node scripts/oss/fetch-offline-assets.mjs                 # download missing/stale assets
 *   node scripts/oss/fetch-offline-assets.mjs --verify        # verify local assets match manifest
 *   node scripts/oss/fetch-offline-assets.mjs --pack --out <dir>  # pack local assets + refresh manifest
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const MANIFEST_PATH = path.join(ROOT, "scripts/oss/offline-assets-manifest.json");

function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("error", reject);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

function parseArgs(argv) {
  const opts = {
    mode: "fetch",
    outDir: "",
    baseUrl: "",
    mirrorPrefix: "",
  };
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--verify") opts.mode = "verify";
    else if (arg === "--pack") opts.mode = "pack";
    else if (arg === "--out" && argv[i + 1]) opts.outDir = path.resolve(argv[++i]);
    else if (arg === "--base-url" && argv[i + 1]) opts.baseUrl = argv[++i].replace(/\/+$/, "");
    else if (arg === "--mirror" && argv[i + 1]) opts.mirrorPrefix = argv[++i].replace(/\/+$/, "");
  }
  return opts;
}

async function verifyAsset(asset) {
  const target = path.join(ROOT, asset.repoPath);
  if (!fs.existsSync(target)) {
    return { ok: false, reason: "missing", target };
  }
  const stat = fs.statSync(target);
  if (asset.size && stat.size !== asset.size) {
    return { ok: false, reason: `size mismatch (${stat.size} != ${asset.size})`, target };
  }
  const digest = await sha256File(target);
  if (asset.sha256 && digest !== asset.sha256) {
    return { ok: false, reason: `sha256 mismatch (${digest.slice(0, 12)}...)`, target };
  }
  return { ok: true, size: stat.size, sha256: digest, target };
}

async function downloadFile(url, destination, expectedSize, expectedSha256) {
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok || !response.body) {
    throw new Error(`HTTP ${response.status} from ${url}`);
  }
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  const tempPath = `${destination}.part`;
  const writer = fs.createWriteStream(tempPath);
  const hash = crypto.createHash("sha256");
  let bytes = 0;

  try {
    for await (const chunk of response.body) {
      const buf = Buffer.from(chunk);
      bytes += buf.length;
      if (expectedSize && bytes > expectedSize) {
        throw new Error(`download exceeded expected size (${expectedSize})`);
      }
      hash.update(buf);
      if (!writer.write(buf)) {
        await new Promise((res) => writer.once("drain", res));
      }
    }
    await new Promise((res, rej) => {
      writer.end((err) => (err ? rej(err) : res()));
    });
    const actualSha = hash.digest("hex");
    if (expectedSize && bytes !== expectedSize) {
      throw new Error(`size mismatch (${bytes} != ${expectedSize})`);
    }
    if (expectedSha256 && actualSha !== expectedSha256) {
      throw new Error(`SHA-256 mismatch (${actualSha} != ${expectedSha256})`);
    }
    fs.renameSync(tempPath, destination);
  } catch (error) {
    writer.destroy();
    fs.rmSync(tempPath, { force: true });
    throw error;
  }
}

async function main() {
  const opts = parseArgs(process.argv);
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));

  if (opts.mode === "pack") {
    if (!opts.outDir) {
      console.error("Usage: node scripts/oss/fetch-offline-assets.mjs --pack --out <dir>");
      process.exit(2);
    }
    fs.mkdirSync(opts.outDir, { recursive: true });
    const updatedAssets = [];
    for (const asset of manifest.assets) {
      const src = path.join(ROOT, asset.repoPath);
      if (!fs.existsSync(src)) {
        throw new Error(`missing source asset: ${asset.repoPath}`);
      }
      const stat = fs.statSync(src);
      const digest = await sha256File(src);
      const dest = path.join(opts.outDir, asset.releaseAssetName);
      fs.copyFileSync(src, dest);
      updatedAssets.push({
        ...asset,
        size: stat.size,
        sha256: digest,
      });
      console.log(`PACKED ${asset.releaseAssetName} (${(stat.size / (1024 * 1024)).toFixed(2)} MB) sha256=${digest}`);
    }
    const nextManifest = { ...manifest, assets: updatedAssets };
    fs.writeFileSync(path.join(opts.outDir, "offline-assets-manifest.json"), `${JSON.stringify(nextManifest, null, 2)}\n`);
    return;
  }

  if (opts.mode === "verify") {
    let failed = 0;
    for (const asset of manifest.assets) {
      const res = await verifyAsset(asset);
      if (res.ok) {
        console.log(`OK   ${asset.repoPath} (${(res.size / (1024 * 1024)).toFixed(2)} MB)`);
      } else {
        failed += 1;
        console.error(`FAIL ${asset.repoPath}: ${res.reason}`);
      }
    }
    if (failed > 0) process.exit(1);
    return;
  }

  const baseUrl = opts.baseUrl || manifest.defaultBaseUrl;
  const mirrors = [
    ...(opts.mirrorPrefix ? [`${opts.mirrorPrefix}/${baseUrl}`] : []),
    baseUrl,
    ...(manifest.mirrorBaseUrls || []),
  ];

  for (const asset of manifest.assets) {
    const check = await verifyAsset(asset);
    if (check.ok) {
      console.log(`SKIP ${asset.repoPath} (already verified)`);
      continue;
    }
    let lastError = null;
    for (const base of mirrors) {
      const url = `${base.replace(/\/+$/, "")}/${asset.releaseAssetName}`;
      try {
        console.log(`GET  ${url}`);
        await downloadFile(url, check.target, asset.size, asset.sha256);
        console.log(`OK   ${asset.repoPath}`);
        lastError = null;
        break;
      } catch (err) {
        lastError = err;
        console.warn(`WARN failed from ${url}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    if (lastError) {
      throw new Error(`Unable to fetch ${asset.repoPath}: ${lastError instanceof Error ? lastError.message : String(lastError)}`);
    }
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});

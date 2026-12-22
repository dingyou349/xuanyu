// External browser Data Pack manifests for standalone WASM builds (Phase 2).
// Each pack concatenates static data tables stripped from wasm32 into a single
// content-hashed binary asset (`engine/<sha24>-datapack-<id>.bin`) with exact
// `{ name, offset, size }` byte ranges, mirroring `extendedEphemeris.bundles`.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO = resolve(HERE, "../..");

export const DATA_PACK_SPECS = [
  {
    id: "bazi-history",
    entries: [
      { name: "sxtwl-historical-lunar.bin", source: "rust/xuanyu-bazi/data/sxtwl-historical-lunar.bin" },
      { name: "kin-pyephem-historical-terms.bin", source: "rust/xuanyu-bazi/data/kin-pyephem-historical-terms.bin" },
      { name: "sxtwl-historical-terms.bin", source: "rust/xuanyu-bazi/data/sxtwl-historical-terms.bin" },
    ],
  },
  {
    id: "tarot",
    entries: [
      { name: "tarot_continental_source.json", source: "rust/xuanyu-tarot/src/tarot_continental_source.json" },
      { name: "tarot_core78_original.json", source: "rust/xuanyu-tarot/src/tarot_core78_original.json" },
      { name: "tarot_current_display_facts.json", source: "rust/xuanyu-tarot/src/tarot_current_display_facts.json" },
      { name: "tarot_degree_rules_original.json", source: "rust/xuanyu-tarot/src/tarot_degree_rules_original.json" },
      { name: "tarot_etteilla_source.json", source: "rust/xuanyu-tarot/src/tarot_etteilla_source.json" },
      { name: "tarot_historical_source.json", source: "rust/xuanyu-tarot/src/tarot_historical_source.json" },
      { name: "tarot_oracle36_source.json", source: "rust/xuanyu-tarot/src/tarot_oracle36_source.json" },
      { name: "tarot_oracle52_source.json", source: "rust/xuanyu-tarot/src/tarot_oracle52_source.json" },
      { name: "tarot_pair_rules_original.json", source: "rust/xuanyu-tarot/src/tarot_pair_rules_original.json" },
      { name: "tarot_reading_envelope_original.json", source: "rust/xuanyu-tarot/src/tarot_reading_envelope_original.json" },
      { name: "tarot_report_verdict_rules_original.json", source: "rust/xuanyu-tarot/src/tarot_report_verdict_rules_original.json" },
      { name: "tarot_spreads_original.json", source: "rust/xuanyu-tarot/src/tarot_spreads_original.json" },
      { name: "tarot_timing_rules_original.json", source: "rust/xuanyu-tarot/src/tarot_timing_rules_original.json" },
    ],
  },
  {
    id: "shusuan",
    entries: [
      { name: "tiaowen_full_12000.json", source: "rust/kintieban/data/tiaowen_full_12000.json" },
      { name: "verses.json", source: "rust/kintieban/data/verses.json" },
      { name: "chunzi_verse.json", source: "rust/xuanyu-contract/src/shusuan_kinastro/data/chunzi_verse.json" },
      { name: "suanpan_tiaowen_full.json", source: "rust/xuanyu-contract/src/kinds/b-vendor-python/suanpan_tiaowen_full.json" },
      { name: "backend-cetian-sxtwl-positive-domain.bin", source: "rust/xuanyu-cnyibu/resources/backend-cetian-sxtwl-positive-domain.bin" },
      { name: "cetian-yiyu-original-source-tables.json", source: "rust/xuanyu-cnyibu/resources/cetian-yiyu-original-source-tables.json" },
      { name: "cetian-yiyu-texts-original.json", source: "rust/xuanyu-cnyibu/resources/cetian-yiyu-texts-original.json" },
    ],
  },
  {
    id: "taiyi-wangji",
    entries: [
      { name: "kintaiyi_tables.json", source: "rust/kintaiyi/data/tables.json" },
      { name: "huangji_jingshi_shu.md", source: "rust/xuanyu-contract/src/data/reference-catalogues/wangji/huangji_jingshi_shu.md" },
      { name: "xinyi_fawei.md", source: "rust/xuanyu-contract/src/data/reference-catalogues/wangji/xinyi_fawei.md" },
      { name: "guanwu_yanyi.md", source: "rust/xuanyu-contract/src/data/reference-catalogues/wangji/guanwu_yanyi.md" },
      { name: "lingqi_gua_source.json", source: "rust/xuanyu-qimen/src/lingqi_gua_source.json" },
      { name: "kinwuzhao_tables.json", source: "rust/kinwuzhao/data/tables.json" },
    ],
  },
  {
    id: "planetarium",
    entries: [
      { name: "bsc5-horosa.json", source: "web/public/data/planetarium/bsc5-horosa.json" },
      { name: "fixstars.cat", source: "web/src-tauri/resources/ephe/fixstars.cat" },
    ],
  },
];

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

export function dataPackSourcePaths() {
  return [...new Set(DATA_PACK_SPECS.flatMap(pack => pack.entries.map(entry => entry.source)))];
}

export function loadDataPackBundles({ repoRoot = DEFAULT_REPO, optional = false } = {}) {
  const bundles = [];
  for (const spec of DATA_PACK_SPECS) {
    const resolved = spec.entries.map(entry => ({ ...entry, fullPath: resolve(repoRoot, entry.source) }));
    const missing = resolved.filter(entry => !existsSync(entry.fullPath));
    if (missing.length > 0) {
      if (optional) continue;
      throw new Error(`缺少数据包源文件 (${spec.id}): ${missing.map(entry => entry.source).join(", ")}`);
    }
    const chunks = [];
    const files = [];
    let offset = 0;
    for (const entry of resolved) {
      const data = readFileSync(entry.fullPath);
      chunks.push(data);
      files.push({ name: entry.name, offset, size: data.length });
      offset += data.length;
    }
    const bytes = Buffer.concat(chunks, offset);
    bundles.push({
      id: spec.id,
      bytes,
      size: bytes.length,
      sha256: sha256(bytes),
      files,
      sources: resolved.map(entry => entry.fullPath),
    });
  }
  return bundles;
}

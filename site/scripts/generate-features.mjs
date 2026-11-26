import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { assertAvailabilityMatchesCapability, featureNote } from "./feature-availability.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.resolve(here, "..");
const repoRoot = path.resolve(siteRoot, "..");
const menuPath = path.join(repoRoot, "web", "src", "design", "techniqueMenu.ts");
const capabilitiesPath = path.join(repoRoot, "web", "src", "platform", "nativeCapabilities.ts");
const metaPath = path.join(siteRoot, "src", "content", "feature-meta.json");
const outputPath = path.join(siteRoot, "src", "content", "features.json");

const STATUSES = new Set(["ready", "partial", "needs-backend", "upcoming"]);

const [{ TECHNIQUE_MENU }, { KIND_CAPABILITIES }, menuSource, capabilitySource, meta] = await Promise.all([
  import(pathToFileURL(menuPath).href),
  import(pathToFileURL(capabilitiesPath).href),
  readFile(menuPath, "utf8"),
  readFile(capabilitiesPath, "utf8"),
  readFile(metaPath, "utf8").then(JSON.parse),
]);

const capabilityByKind = new Map(KIND_CAPABILITIES.map((row) => [row.kind, row]));
const metaById = meta.items || {};
if (typeof meta.reviewedOn !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(meta.reviewedOn) ||
    !Number.isFinite(Date.parse(`${meta.reviewedOn}T00:00:00Z`)) ||
    new Date(`${meta.reviewedOn}T00:00:00Z`).toISOString().slice(0, 10) !== meta.reviewedOn) {
  throw new Error("feature-meta must contain a valid reviewedOn date");
}
const itemIds = new Set(TECHNIQUE_MENU.map((item) => item.id));
const unknownMeta = Object.keys(metaById).filter((id) => !itemIds.has(id));
if (unknownMeta.length) throw new Error(`feature-meta contains unknown menu ids: ${unknownMeta.join(", ")}`);

function assertStatus(value, where) {
  if (!STATUSES.has(value)) throw new Error(`${where} has invalid status "${value}"`);
}

function englishLabel(item, subtab) {
  const mapped = metaById[item.id]?.subtabs?.[subtab.id]?.labelEn;
  if (!mapped) throw new Error(`Missing English label for ${item.id}/${subtab.id}`);
  return mapped;
}

let subtabCount = 0;
const items = TECHNIQUE_MENU.map((item) => {
  const content = metaById[item.id];
  if (!content) throw new Error(`Missing feature-meta for menu id ${item.id}`);
  const subtabIds = new Set((item.subtabs || []).map((subtab) => subtab.id));
  const unknownSubtabs = Object.keys(content.subtabs || {}).filter((id) => !subtabIds.has(id));
  if (unknownSubtabs.length) throw new Error(`feature-meta contains unknown subtabs for ${item.id}: ${unknownSubtabs.join(", ")}`);
  const status = content.status;
  assertStatus(status, item.id);

  const subtabs = (item.subtabs || []).map((subtab) => {
    subtabCount += 1;
    const mapped = content.subtabs?.[subtab.id];
    if (!mapped) throw new Error(`Missing subtab metadata for ${item.id}/${subtab.id}`);
    const row = subtab.kind ? capabilityByKind.get(subtab.kind) : undefined;
    const autoStatus = row?.nativeEntry === "none" ? "needs-backend" : "ready";
    const subStatus = mapped.status || autoStatus;
    assertStatus(subStatus, `${item.id}/${subtab.id}`);
    assertAvailabilityMatchesCapability(subStatus, row, `${item.id}/${subtab.id}`);
    const note = featureNote(mapped, `${item.id}/${subtab.id}`, row);
    return {
      id: subtab.id,
      label: subtab.label,
      labelEn: englishLabel(item, subtab),
      kind: subtab.kind || null,
      status: subStatus,
      note: note.zh,
      noteEn: note.en,
    };
  });

  const pendingSubtabs = subtabs.filter((subtab) => subtab.status !== "ready");
  if (status === "ready" && pendingSubtabs.length) {
    throw new Error(`${item.id} is marked ready but has non-ready subtabs: ${pendingSubtabs.map((s) => s.id).join(", ")}`);
  }

  const capabilityRow = item.kind ? capabilityByKind.get(item.kind) : undefined;
  assertAvailabilityMatchesCapability(status, capabilityRow, item.id);
  return {
    id: item.id,
    name: content.nameZh || item.label,
    nameEn: content.nameEn,
    group: item.group,
    kind: item.kind || null,
    summary: content.summaryZh,
    summaryEn: content.summaryEn,
    capabilities: content.capabilitiesZh,
    capabilitiesEn: content.capabilitiesEn,
    status,
    statusNote: content.statusNoteZh,
    statusNoteEn: content.statusNoteEn,
    sourceCapability: capabilityRow?.nativeEntry || "page",
    subtabs,
  };
});

const groups = [...new Set(TECHNIQUE_MENU.map((item) => item.group))].map((id) => ({
  id,
  menuCount: items.filter((item) => item.group === id).length,
  subtabCount: items.filter((item) => item.group === id).reduce((total, item) => total + item.subtabs.length, 0),
}));

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const data = {
  reviewedOn: meta.reviewedOn,
  source: {
    menu: "web/src/design/techniqueMenu.ts",
    menuSha256: sha256(menuSource),
    capabilities: "web/src/platform/nativeCapabilities.ts",
    capabilitiesSha256: sha256(capabilitySource),
    meta: "site/src/content/feature-meta.json",
  },
  counts: {
    menus: items.length,
    subtabs: subtabCount,
    groups: groups.length,
    byStatus: Object.fromEntries(
      [...STATUSES].map((status) => [status, items.filter((item) => item.status === status).length]),
    ),
  },
  groups,
  items,
};

await writeFile(outputPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
console.log(
  `features.json: ${data.counts.menus} menus, ${data.counts.subtabs} subtabs, statuses ${JSON.stringify(data.counts.byStatus)}`,
);

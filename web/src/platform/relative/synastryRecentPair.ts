const RECENT_PAIR_KEY = "xuanyu.relative.recentPair.v1";

export interface SavedSynastryRecentPair {
  primaryName: string;
  secondName: string;
  pairParams: Record<string, unknown>;
  synDraft: Record<string, string>;
  updatedAt: number;
}

type RecentPairStore = Record<string, SavedSynastryRecentPair>;

function readStore(): RecentPairStore {
  try {
    const raw = localStorage.getItem(RECENT_PAIR_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as RecentPairStore) : {};
  } catch {
    return {};
  }
}

function writeStore(store: RecentPairStore) {
  try {
    localStorage.setItem(RECENT_PAIR_KEY, JSON.stringify(store));
  } catch {
    /* ignore storage quota failures */
  }
}

function validPairParams(params: unknown): params is Record<string, unknown> {
  if (!params || typeof params !== "object") return false;
  const p = params as Record<string, unknown>;
  const opts = p.options && typeof p.options === "object" ? (p.options as Record<string, unknown>) : {};
  const secondDate = opts.secondDate ?? p.secondDate;
  const secondTime = opts.secondTime ?? p.secondTime;
  return Boolean(p.date && p.time && secondDate && secondTime);
}

/** Load the most recently used A×B synastry pair for the given active profile identity. */
export function loadRecentSynastryPair(profileIdentity: string): SavedSynastryRecentPair | null {
  if (!profileIdentity) return null;
  const entry = readStore()[profileIdentity];
  if (!entry || !validPairParams(entry.pairParams)) return null;
  return entry;
}

/** Remember the latest successful or launched A×B synastry pair for direct re-entry. */
export function saveRecentSynastryPair(
  profileIdentity: string,
  primaryName: string,
  pairParams: Record<string, unknown>,
  synDraft?: Record<string, string>,
): void {
  if (!profileIdentity || !validPairParams(pairParams)) return;
  const opts = pairParams.options && typeof pairParams.options === "object"
    ? (pairParams.options as Record<string, unknown>)
    : {};
  const secondName = String(opts.secondName ?? pairParams.secondName ?? "星盘B").trim() || "星盘B";
  const resolvedDraft: Record<string, string> = synDraft ?? {
    "option.secondName": secondName,
    "option.secondCityName": String(opts.secondCityName ?? pairParams.secondCityName ?? ""),
    "option.secondDate": String(opts.secondDate ?? pairParams.secondDate ?? ""),
    "option.secondTime": String(opts.secondTime ?? pairParams.secondTime ?? "").slice(0, 5),
    "option.secondZone": String(opts.secondZone ?? pairParams.secondZone ?? "+08:00"),
    "option.secondLatitude": String(opts.secondLatitude ?? pairParams.secondLatitude ?? ""),
    "option.secondLongitude": String(opts.secondLongitude ?? pairParams.secondLongitude ?? ""),
    "option.secondGender": String(opts.secondGender ?? pairParams.secondGender ?? "female"),
  };
  const store = readStore();
  store[profileIdentity] = {
    primaryName: primaryName || String(pairParams.name ?? "星盘A"),
    secondName,
    pairParams,
    synDraft: resolvedDraft,
    updatedAt: Date.now(),
  };
  writeStore(store);
}

export function clearRecentSynastryPair(profileIdentity?: string): void {
  if (!profileIdentity) {
    try { localStorage.removeItem(RECENT_PAIR_KEY); } catch { /* ignore */ }
    return;
  }
  const store = readStore();
  if (!(profileIdentity in store)) return;
  delete store[profileIdentity];
  writeStore(store);
}

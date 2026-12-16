import {
  buildDuplicateProfile,
  DEFAULT_PROFILES,
  formatProfilesBackup,
  getZodiacSign,
  isSampleProfile,
  mergeImportedProfiles,
  parseProfilesBackupList,
  profileValue,
  SAMPLE_PROFILE_TOOLTIP,
  type ProfileImportSummary,
  type UserProfile,
} from "./profileManagerHelpers";

export {
  DEFAULT_PROFILES,
  getZodiacSign,
  isSampleProfile,
  SAMPLE_PROFILE_TOOLTIP,
  type ProfileImportSummary,
  type UserProfile,
};

const PROFILES_STORAGE_KEY = "xuanyu.user_profiles";
const ACTIVE_PROFILE_ID_KEY = "xuanyu.active_profile_id";
let persistenceHook: ((profiles: UserProfile[], savedLocally: boolean) => void) | null = null;
let volatileProfiles: UserProfile[] | null = null;

/** Serialize profile edits and SQLite reconciliation across same-origin tabs. */
function supportsProfileStorageLock(): boolean {
  return typeof navigator !== "undefined" && Boolean(navigator.locks?.request);
}
export async function withProfileStorageLock<T>(work: () => T | Promise<T>, requireLock = false): Promise<T> {
  if (supportsProfileStorageLock()) return navigator.locks.request("xuanyu-profile-storage", work);
  if (requireLock) throw new Error("当前浏览器不支持跨标签页安全同步，资料仍保留在浏览器");
  return work();
}

/** Synchronization must distinguish a fresh browser from corrupted data. */
export function getProfilesForSync(): { profiles: UserProfile[]; hasStored: boolean } {
  if (volatileProfiles) return { profiles: volatileProfiles.map((p) => ({ ...p })), hasStored: true };
  if (typeof window === "undefined") throw new Error("浏览器资料不可用，未进行同步");
  let raw: string | null;
  try { raw = localStorage.getItem(PROFILES_STORAGE_KEY); }
  catch { throw new Error("浏览器资料无法读取，未进行同步"); }
  if (raw === null) return { profiles: DEFAULT_PROFILES.map((p) => ({ ...p })), hasStored: false };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.length) throw new Error();
    const ids = new Set<string>();
    for (const profile of parsed) {
      if (!profile || typeof profile !== "object") throw new Error();
      const id = (profile as { id?: unknown }).id;
      if (typeof id !== "string" || !id || ids.has(id)) throw new Error();
      ids.add(id);
    }
    return { profiles: parsed as UserProfile[], hasStored: true };
  } catch { throw new Error("浏览器资料格式无效，已保留原记录并停止同步"); }
}

/** Registered by the SQLite profile sync; kept as a hook so profileManager
 * remains usable when the Rust service is absent. */
export function setProfilePersistenceHook(hook: ((profiles: UserProfile[], savedLocally: boolean) => void) | null): void {
  persistenceHook = hook;
}

export function getStoredProfiles(): UserProfile[] {
  if (typeof window === "undefined") return DEFAULT_PROFILES;
  if (volatileProfiles) return volatileProfiles.map((profile) => ({ ...profile }));
  try {
    const raw = localStorage.getItem(PROFILES_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as UserProfile[];
      }
    }
  } catch {}
  return DEFAULT_PROFILES;
}

export function saveStoredProfiles(profiles: UserProfile[]): boolean {
  if (typeof window === "undefined") return false;
  let savedLocally = false;
  try {
    localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(profiles));
    volatileProfiles = null;
    savedLocally = true;
  } catch {
    // Keep the current edit usable in this session and make the failure visible.
    volatileProfiles = profiles.map((profile) => ({ ...profile }));
    try {
      window.dispatchEvent(new CustomEvent("xuanyu:profile-storage", {
        detail: { error: "浏览器存储不可用，资料仅保留在当前页面，请先导出或恢复存储" },
      }));
    } catch {}
  }
  persistenceHook?.(profiles, savedLocally);
  return savedLocally;
}

export function getActiveProfileId(): string {
  if (typeof window === "undefined") return DEFAULT_PROFILES[0].id;
  try {
    const id = localStorage.getItem(ACTIVE_PROFILE_ID_KEY);
    if (id) return id;
  } catch {}
  return DEFAULT_PROFILES[0].id;
}

export function setActiveProfileId(id: string): void {
  if (typeof window === "undefined") return;
  try {
    const current = localStorage.getItem(ACTIVE_PROFILE_ID_KEY);
    if (current === id) return;
    localStorage.setItem(ACTIVE_PROFILE_ID_KEY, id);
    window.dispatchEvent(new CustomEvent("xuanyu:active_profile_changed", { detail: { profileId: id } }));
  } catch {}
}

export function hasCustomUserProfiles(): boolean {
  if (typeof window === "undefined") return false;
  if (volatileProfiles) {
    return volatileProfiles.some(
      (profile) =>
        profile.id !== "profile-friend" &&
        profile.id !== "profile-elder" &&
        !isSampleProfile(profile),
    );
  }
  try {
    const raw = localStorage.getItem(PROFILES_STORAGE_KEY);
    if (!raw) return false;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return false;
    return parsed.some((profile) => {
      if (!profile || typeof profile !== "object") return false;
      const candidate = profile as UserProfile;
      if (candidate.id === "profile-friend" || candidate.id === "profile-elder") return false;
      return !isSampleProfile(candidate);
    });
  } catch {
    return false;
  }
}

export function getActiveProfile(): UserProfile {
  const profiles = getStoredProfiles();
  const activeId = getActiveProfileId();
  const found = profiles.find((p) => p.id === activeId);
  return found ?? profiles[0] ?? DEFAULT_PROFILES[0];
}

/** `expected` is the version the editor displayed. Passing null requires a
 * new id; omitting it preserves compatibility for callers without an editor. */
export async function saveProfile(profile: UserProfile, expected?: UserProfile | null): Promise<boolean> {
  return withProfileStorageLock(() => {
    const { profiles } = getProfilesForSync();
    const index = profiles.findIndex((p) => p.id === profile.id);
    if (expected !== undefined && profileValue(index < 0 ? undefined : profiles[index]) !== profileValue(expected ?? undefined)) {
      throw new Error("该档案已在其他页面更改，请刷新后核对，当前编辑未覆盖原资料");
    }
    const now = Date.now();
    const normalized: UserProfile = {
      ...profile,
      isSample: profile.isSample === true ? true : false,
    };
    if (index >= 0) profiles[index] = { ...normalized, updatedAt: now };
    else profiles.push({ ...normalized, createdAt: now, updatedAt: now });
    const saved = saveStoredProfiles(profiles);
    if (typeof window !== "undefined") {
      try {
        window.dispatchEvent(new CustomEvent("xuanyu:profiles_changed"));
        window.dispatchEvent(new CustomEvent("xuanyu:active_profile_changed", { detail: { profileId: profile.id } }));
      } catch {}
    }
    return saved;
  });
}

export async function deleteProfile(id: string, expected?: UserProfile): Promise<boolean> {
  return withProfileStorageLock(() => {
    const { profiles: current } = getProfilesForSync();
    const selected = current.find((p) => p.id === id);
    if (!selected || (expected && profileValue(selected) !== profileValue(expected))) {
      throw new Error("该档案已在其他页面更改，请刷新后核对，未删除原资料");
    }
    if (current.length <= 1) throw new Error("请至少保留一份排盘档案");
    const profiles = current.filter((p) => p.id !== id);
    const saved = saveStoredProfiles(profiles);
    if (getActiveProfileId() === id) setActiveProfileId(profiles[0].id);
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("xuanyu:profiles_changed"));
    return saved;
  });
}

export async function renameProfilesCategory(oldCategory: string, nextCategory: string): Promise<number> {
  if (!oldCategory || oldCategory === nextCategory) return 0;
  return withProfileStorageLock(() => {
    const { profiles } = getProfilesForSync();
    let changed = 0;
    const now = Date.now();
    for (let i = 0; i < profiles.length; i++) {
      if (profiles[i].category === oldCategory) {
        profiles[i] = { ...profiles[i], category: nextCategory, updatedAt: now };
        changed += 1;
      }
    }
    if (changed > 0) {
      saveStoredProfiles(profiles);
      if (typeof window !== "undefined") {
        try { window.dispatchEvent(new CustomEvent("xuanyu:profiles_changed")); } catch {}
      }
    }
    return changed;
  });
}

export async function clearProfilesCategory(category: string): Promise<number> {
  if (!category) return 0;
  return withProfileStorageLock(() => {
    const { profiles } = getProfilesForSync();
    let changed = 0;
    const now = Date.now();
    for (let i = 0; i < profiles.length; i++) {
      if (profiles[i].category === category) {
        const nextProfile = { ...profiles[i], updatedAt: now };
        delete nextProfile.category;
        profiles[i] = nextProfile;
        changed += 1;
      }
    }
    if (changed > 0) {
      saveStoredProfiles(profiles);
      if (typeof window !== "undefined") {
        try { window.dispatchEvent(new CustomEvent("xuanyu:profiles_changed")); } catch {}
      }
    }
    return changed;
  });
}

export async function toggleProfilePin(id: string): Promise<UserProfile | null> {
  return withProfileStorageLock(() => {
    const { profiles } = getProfilesForSync();
    const index = profiles.findIndex((p) => p.id === id);
    if (index < 0) return null;
    const next: UserProfile = {
      ...profiles[index],
      pinned: !profiles[index].pinned,
      updatedAt: Date.now(),
    };
    profiles[index] = next;
    saveStoredProfiles(profiles);
    if (typeof window !== "undefined") {
      try { window.dispatchEvent(new CustomEvent("xuanyu:profiles_changed")); } catch {}
    }
    return next;
  });
}

export async function duplicateProfile(source: UserProfile): Promise<UserProfile> {
  const clone = buildDuplicateProfile(source, getStoredProfiles());
  await saveProfile(clone, null);
  return clone;
}

export async function touchProfileLastUsed(id: string): Promise<void> {
  try {
    await withProfileStorageLock(() => {
      const { profiles } = getProfilesForSync();
      const index = profiles.findIndex((p) => p.id === id);
      if (index < 0) return;
      const now = Date.now();
      const prev = profiles[index].lastUsedAt ?? 0;
      if (now - prev < 5000) return;
      profiles[index] = { ...profiles[index], lastUsedAt: now };
      saveStoredProfiles(profiles);
      if (typeof window !== "undefined") {
        try { window.dispatchEvent(new CustomEvent("xuanyu:profiles_changed")); } catch {}
      }
    });
  } catch {
    // Non-blocking telemetry update
  }
}

export function exportProfilesBackup(profiles: UserProfile[] = getStoredProfiles()): string {
  return formatProfilesBackup(profiles);
}

export async function importProfilesBackup(jsonText: string): Promise<ProfileImportSummary> {
  const list = parseProfilesBackupList(jsonText);
  return withProfileStorageLock(() => {
    const { profiles: current } = getProfilesForSync();
    const summary = mergeImportedProfiles(current, list);
    if (summary.imported > 0) {
      saveStoredProfiles(current);
      if (typeof window !== "undefined") {
        try { window.dispatchEvent(new CustomEvent("xuanyu:profiles_changed")); } catch {}
      }
    }
    return summary;
  });
}

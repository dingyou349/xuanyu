export interface UserProfile {
  id: string;
  name: string;
  gender: "male" | "female";
  category?: string; // e.g. "自己" | "朋友" | "家人" | "客户" | "案例" | "长辈"
  date: string; // "YYYY-MM-DD"
  time: string; // "HH:MM:SS"
  zone: string; // "+08:00"
  longitude: number;
  latitude: number;
  cityName?: string;
  isDst?: boolean;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export const DEFAULT_PROFILES: UserProfile[] = [
  {
    id: "profile-self",
    name: "我的命盘",
    gender: "male",
    category: "自己",
    date: "1990-01-01",
    time: "12:00:00",
    zone: "+08:00",
    longitude: 120.0,
    latitude: 30.0,
    cityName: "杭州",
    isDst: false,
    notes: "本人常用默认排盘档案",
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  },
  {
    id: "profile-friend",
    name: "好友-坤造",
    gender: "female",
    category: "朋友",
    date: "1998-08-18",
    time: "09:15:00",
    zone: "+08:00",
    longitude: 121.47,
    latitude: 31.23,
    cityName: "上海",
    isDst: false,
    notes: "合盘与命理案例档案",
    createdAt: 1700000000001,
    updatedAt: 1700000000001,
  },
  {
    id: "profile-elder",
    name: "长辈-乾造",
    gender: "male",
    date: "1972-11-05",
    time: "06:30:00",
    zone: "+08:00",
    longitude: 113.26,
    latitude: 23.13,
    cityName: "广州",
    notes: "四柱八字与紫微斗数推运案例",
    createdAt: 1700000000002,
    updatedAt: 1700000000002,
  },
];

const PROFILES_STORAGE_KEY = "horosa.user_profiles";
const ACTIVE_PROFILE_ID_KEY = "horosa.active_profile_id";
let persistenceHook: ((profiles: UserProfile[], savedLocally: boolean) => void) | null = null;
let volatileProfiles: UserProfile[] | null = null;

/** Serialize profile edits and SQLite reconciliation across same-origin tabs. */
export function supportsProfileStorageLock(): boolean {
  return typeof navigator !== "undefined" && Boolean(navigator.locks?.request);
}
export async function withProfileStorageLock<T>(work: () => T | Promise<T>, requireLock = false): Promise<T> {
  if (supportsProfileStorageLock()) return navigator.locks.request("horosa-profile-storage", work);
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
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.length) throw new Error();
    const ids = new Set<string>();
    for (const profile of parsed) {
      if (!profile || typeof profile !== "object" || typeof profile.id !== "string" || !profile.id || ids.has(profile.id)) throw new Error();
      ids.add(profile.id);
    }
    return { profiles: parsed, hasStored: true };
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
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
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
      window.dispatchEvent(new CustomEvent("horosa:profile-storage", {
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
    window.dispatchEvent(new CustomEvent("horosa:active_profile_changed", { detail: { profileId: id } }));
  } catch {}
}

export function getActiveProfile(): UserProfile {
  const profiles = getStoredProfiles();
  const activeId = getActiveProfileId();
  const found = profiles.find((p) => p.id === activeId);
  return found ?? profiles[0] ?? DEFAULT_PROFILES[0];
}

function profileValue(profile: UserProfile | undefined): string | null {
  if (!profile) return null;
  return JSON.stringify(Object.keys(profile).sort().map((key) => [key, (profile as any)[key]]));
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
    if (index >= 0) profiles[index] = { ...profile, updatedAt: now };
    else profiles.push({ ...profile, createdAt: now, updatedAt: now });
    const saved = saveStoredProfiles(profiles);
    if (typeof window !== "undefined") {
      try {
        window.dispatchEvent(new CustomEvent("horosa:profiles_changed"));
        window.dispatchEvent(new CustomEvent("horosa:active_profile_changed", { detail: { profileId: profile.id } }));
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
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("horosa:profiles_changed"));
    return saved;
  });
}

export function getZodiacSign(dateStr: string): string {
  try {
    const parts = dateStr.split("-");
    const m = parseInt(parts[1], 10);
    const d = parseInt(parts[2], 10);
    if ((m === 3 && d >= 21) || (m === 4 && d <= 19)) return "白羊座";
    if ((m === 4 && d >= 20) || (m === 5 && d <= 20)) return "金牛座";
    if ((m === 5 && d >= 21) || (m === 6 && d <= 21)) return "双子座";
    if ((m === 6 && d >= 22) || (m === 7 && d <= 22)) return "巨蟹座";
    if ((m === 7 && d >= 23) || (m === 8 && d <= 22)) return "狮子座";
    if ((m === 8 && d >= 23) || (m === 9 && d <= 22)) return "处女座";
    if ((m === 9 && d >= 23) || (m === 10 && d <= 23)) return "天秤座";
    if ((m === 10 && d >= 24) || (m === 11 && d <= 22)) return "天蝎座";
    if ((m === 11 && d >= 23) || (m === 12 && d <= 21)) return "射手座";
    if ((m === 12 && d >= 22) || (m === 1 && d <= 19)) return "摩羯座";
    if ((m === 1 && d >= 20) || (m === 2 && d <= 18)) return "水瓶座";
    return "双鱼座";
  } catch {
    return "双鱼座";
  }
}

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
  pinned?: boolean;
  isSample?: boolean;
  lastUsedAt?: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface ProfileImportSummary {
  total: number;
  imported: number;
  skipped: number;
  invalid: number;
}

export const SAMPLE_PROFILE_TOOLTIP = "当前为示例命盘，点此填写你的生辰";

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
    isSample: true,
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

export function isSampleProfile(
  profile?: Pick<UserProfile, "id" | "name" | "date" | "time" | "isSample"> | null,
): boolean {
  if (!profile) return false;
  if (profile.isSample === false) return false;
  if (profile.isSample === true) return true;
  const hhmm = (profile.time || "").slice(0, 5);
  return (
    profile.id === "profile-self" &&
    profile.name === "我的命盘" &&
    profile.date === "1990-01-01" &&
    hhmm === "12:00"
  );
}

export function profileValue(profile: UserProfile | undefined): string | null {
  if (!profile) return null;
  const entries = Object.entries(profile).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return JSON.stringify(entries);
}

export function buildDuplicateProfile(source: UserProfile, existing: UserProfile[], now = Date.now()): UserProfile {
  const baseName = source.name.replace(/（副本\d*）$/, "").trim() || source.name;
  let candidate = `${baseName}（副本）`;
  let seq = 2;
  while (existing.some((p) => p.name === candidate)) {
    candidate = `${baseName}（副本${seq}）`;
    seq += 1;
  }
  return {
    ...source,
    id: `profile-${globalThis.crypto?.randomUUID?.() ?? `${now}-${Math.random().toString(36).slice(2, 8)}`}`,
    name: candidate.slice(0, 80),
    pinned: false,
    lastUsedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function formatProfilesBackup(profiles: UserProfile[]): string {
  return JSON.stringify(
    {
      format: "xuanyu-profiles-v1",
      exportedAt: new Date().toISOString(),
      profiles,
    },
    null,
    2,
  );
}

export function isValidImportProfile(raw: unknown): raw is UserProfile {
  if (!raw || typeof raw !== "object") return false;
  const p = raw as Record<string, unknown>;
  return (
    typeof p.name === "string" &&
    p.name.trim().length > 0 &&
    (p.gender === "male" || p.gender === "female") &&
    typeof p.date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(p.date) &&
    typeof p.time === "string" &&
    /^\d{2}:\d{2}(?::\d{2})?$/.test(p.time) &&
    typeof p.zone === "string" &&
    /^[+-]\d{2}:\d{2}$/.test(p.zone) &&
    typeof p.latitude === "number" &&
    Number.isFinite(p.latitude) &&
    p.latitude >= -90 &&
    p.latitude <= 90 &&
    typeof p.longitude === "number" &&
    Number.isFinite(p.longitude) &&
    p.longitude >= -180 &&
    p.longitude <= 180
  );
}

export function parseProfilesBackupList(jsonText: string): unknown[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error("无法读取该文件，请确认它是从玄语导出的档案备份文件。");
  }
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { profiles?: unknown }).profiles)
      ? (parsed as { profiles: unknown[] }).profiles
      : null;
  if (!list) throw new Error("文件中未找到有效的生辰档案，请检查是否选错了文件。");
  return list;
}

export function mergeImportedProfiles(current: UserProfile[], list: unknown[], now = Date.now()): ProfileImportSummary {
  const idSet = new Set(current.map((p) => p.id));
  const sigSet = new Set(current.map((p) => `${p.name}|${p.gender}|${p.date}|${p.time}|${p.cityName ?? ""}`));
  let imported = 0;
  let skipped = 0;
  let invalid = 0;
  for (const item of list) {
    if (!isValidImportProfile(item)) {
      invalid += 1;
      continue;
    }
    const normalizedTime = item.time.length === 5 ? `${item.time}:00` : item.time;
    const sig = `${item.name.trim()}|${item.gender}|${item.date}|${normalizedTime}|${item.cityName ?? ""}`;
    if ((typeof item.id === "string" && idSet.has(item.id)) || sigSet.has(sig)) {
      skipped += 1;
      continue;
    }
    const id =
      typeof item.id === "string" && item.id.trim().length > 0 && !idSet.has(item.id)
        ? item.id.trim().slice(0, 80)
        : `profile-${globalThis.crypto?.randomUUID?.() ?? `${now}-${imported}-${Math.random().toString(36).slice(2, 7)}`}`;
    const record: UserProfile = {
      id,
      name: item.name.trim().slice(0, 80),
      gender: item.gender,
      category: typeof item.category === "string" ? item.category.trim().slice(0, 80) : undefined,
      date: item.date,
      time: normalizedTime,
      zone: item.zone,
      latitude: item.latitude,
      longitude: item.longitude,
      cityName: typeof item.cityName === "string" ? item.cityName.trim().slice(0, 80) : undefined,
      isDst: Boolean(item.isDst),
      notes: typeof item.notes === "string" ? item.notes.slice(0, 20000) : undefined,
      pinned: Boolean(item.pinned),
      lastUsedAt: typeof item.lastUsedAt === "number" && Number.isFinite(item.lastUsedAt) ? item.lastUsedAt : null,
      createdAt: typeof item.createdAt === "number" && Number.isFinite(item.createdAt) ? item.createdAt : now,
      updatedAt: typeof item.updatedAt === "number" && Number.isFinite(item.updatedAt) ? item.updatedAt : now,
    };
    current.push(record);
    idSet.add(id);
    sigSet.add(sig);
    imported += 1;
  }
  return { total: list.length, imported, skipped, invalid };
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

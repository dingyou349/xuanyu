import {
  deleteProfile,
  getStoredProfiles,
  saveProfile,
  type UserProfile,
} from "./profileManager";
import { sageToUserProfile, type SageCase } from "./sageCaseData";

export interface ProfileFormValues {
  name: string;
  gender: "male" | "female";
  category: string;
  date: string;
  time: string;
  cityName: string;
  longitude: number;
  latitude: number;
  zone: string;
  isDst: boolean;
  pinned: boolean;
  notes: string;
}

export function buildValidatedProfile(
  fields: ProfileFormValues,
  editingProfile: UserProfile | null,
): { ok: true; profile: UserProfile } | { ok: false; error: string } {
  const lngNum = Number(fields.longitude);
  const latNum = Number(fields.latitude);
  if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
    return { ok: false, error: "经度需在 -180° 至 180° 之间" };
  }
  if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
    return { ok: false, error: "纬度需在 -90° 至 90° 之间" };
  }
  if (!/^[+-]\d{2}:\d{2}$/.test(fields.zone.trim())) {
    return { ok: false, error: "时区格式应为 ±HH:MM（如 +08:00）" };
  }
  const profile: UserProfile = {
    id: editingProfile?.id ?? `profile-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`}`,
    name: fields.name.trim() || "未命名档案",
    gender: fields.gender,
    category: fields.category,
    date: fields.date,
    time: fields.time.length === 5 ? `${fields.time}:00` : fields.time,
    zone: fields.zone.trim(),
    latitude: Number(latNum.toFixed(4)),
    longitude: Number(lngNum.toFixed(4)),
    cityName: fields.cityName.trim() || undefined,
    isDst: fields.isDst,
    notes: fields.notes.trim() || undefined,
    pinned: fields.pinned,
    lastUsedAt: editingProfile?.lastUsedAt,
    createdAt: editingProfile?.createdAt ?? Date.now(),
    updatedAt: Date.now(),
  };
  return { ok: true, profile };
}

export async function saveProfileAndReload(
  profile: UserProfile,
  editingProfile: UserProfile | null,
): Promise<{ profiles: UserProfile[]; saved: UserProfile }> {
  if (!(await saveProfile(profile, editingProfile))) {
    throw new Error("浏览器存储不可用，资料仅保留在当前页面；请保留本页内容");
  }
  const profiles = getStoredProfiles();
  const saved = profiles.find((item) => item.id === profile.id) ?? profile;
  return { profiles, saved };
}

export async function importSageAndReload(sage: SageCase): Promise<UserProfile[]> {
  const p = sageToUserProfile(sage);
  const expected = getStoredProfiles().find((item) => item.id === p.id) ?? null;
  if (!(await saveProfile(p, expected))) {
    throw new Error("浏览器存储不可用，资料仅保留在当前页面");
  }
  return getStoredProfiles();
}

export async function deleteProfileAndReload(id: string, profiles: UserProfile[]): Promise<UserProfile[]> {
  const expected = profiles.find((p) => p.id === id);
  if (!expected) throw new Error("档案已改变，请刷新后重试");
  if (!(await deleteProfile(id, expected))) {
    throw new Error("浏览器存储不可用，此更改仅保留在当前页面");
  }
  return getStoredProfiles();
}

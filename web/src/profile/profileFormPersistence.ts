import { birthProfileSchema } from "../components/shared/form/schemas";
import { validateWithSchema } from "../components/shared/form/xuanyuForm";
import { deleteProfile, getStoredProfiles, saveProfile, type UserProfile } from "./profileManager";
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
  const check = validateWithSchema(birthProfileSchema, {
    date: fields.date,
    time: fields.time,
    zone: fields.zone,
    longitude: lngNum,
    latitude: latNum,
  });
  if (!check.ok) {
    return { ok: false, error: check.firstMessage };
  }
  const profile: UserProfile = {
    id: editingProfile?.id ?? `profile-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`}`,
    name: fields.name.trim() || "未命名档案",
    gender: fields.gender,
    category: fields.category,
    date: check.output.date,
    time: check.output.time.length === 5 ? `${check.output.time}:00` : check.output.time,
    zone: check.output.zone,
    latitude: Number(check.output.latitude.toFixed(4)),
    longitude: Number(check.output.longitude.toFixed(4)),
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

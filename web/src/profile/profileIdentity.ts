import type {UserProfile} from './profileManager';

/** Identity of the selected profile, including fields that affect its chart. */
export function directionProfileKey(profile: UserProfile): string {
  return JSON.stringify([profile.id, profile.date, profile.time, profile.zone, profile.latitude,
    profile.longitude, profile.gender, profile.cityName, profile.name, profile.isDst]);
}

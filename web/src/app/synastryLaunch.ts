import type { UserProfile } from "../profile/profileManager";
import type { Chart } from "../types";

export function buildSynastryLaunchFromProfile(
  chart: Chart | null,
  activeProfile: UserProfile,
  secondaryProfile: UserProfile,
): { primaryName: string; pairParams: Record<string, unknown>; synDraft: Record<string, string> } {
  const baseParams = chart?.kind === "astrology" ? chart.params : activeProfile;
  const primaryName = chart?.kind === "astrology" && chart.name ? chart.name : activeProfile.name;
  const primaryTime = String(baseParams.time).length === 5 ? `${baseParams.time}:00` : String(baseParams.time);
  const secondTime = secondaryProfile.time.length === 5 ? `${secondaryProfile.time}:00` : secondaryProfile.time;
  const primaryPlace = baseParams.cityName ?? (baseParams as { place?: string }).place ?? "";

  const pairParams: Record<string, unknown> = {
    date: baseParams.date,
    time: primaryTime,
    zone: baseParams.zone,
    latitude: Number(baseParams.latitude),
    longitude: Number(baseParams.longitude),
    cityName: primaryPlace,
    place: primaryPlace,
    gender: baseParams.gender ?? activeProfile.gender,
    hsys: (baseParams as { hsys?: number }).hsys ?? 1,
    zodiacal: (baseParams as { zodiacal?: number }).zodiacal ?? 0,
    name: primaryName,
    secondName: secondaryProfile.name,
    secondCityName: secondaryProfile.cityName ?? "",
    options: {
      secondName: secondaryProfile.name,
      secondCityName: secondaryProfile.cityName ?? "",
      secondDate: secondaryProfile.date,
      secondTime,
      secondZone: secondaryProfile.zone,
      secondLatitude: secondaryProfile.latitude,
      secondLongitude: secondaryProfile.longitude,
      secondGender: secondaryProfile.gender,
    },
  };

  const synDraft: Record<string, string> = {
    "option.secondName": secondaryProfile.name,
    "option.secondCityName": secondaryProfile.cityName ?? "",
    "option.secondDate": secondaryProfile.date,
    "option.secondTime": secondaryProfile.time,
    "option.secondZone": secondaryProfile.zone,
    "option.secondLatitude": String(secondaryProfile.latitude),
    "option.secondLongitude": String(secondaryProfile.longitude),
    "option.secondGender": secondaryProfile.gender,
  };

  return { primaryName, pairParams, synDraft };
}

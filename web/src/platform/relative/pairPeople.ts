import { partnerFromChartParams, type RelativePartnerBirth } from "./relativeMobile";

export type RelativePerson = RelativePartnerBirth & { name: string; gender?: "male" | "female"; cityName: string };
export type RelativePeople = [RelativePerson | null, RelativePerson | null];

export function relativePersonFrom(params: unknown, name: string): RelativePerson | null {
  if (!params || typeof params !== "object") return null;
  const source = params as Record<string, unknown>;
  const fields = { ...(source.options && typeof source.options === "object" ? source.options : {}), ...source };
  const birth = partnerFromChartParams(fields);
  if (!birth) return null;
  const genderValue = String(fields.gender ?? "").toLowerCase();
  const gender = ["male", "1", "男", "乾造"].includes(genderValue) ? "male" :
    ["female", "0", "女", "坤造"].includes(genderValue) ? "female" : undefined;
  const [hour, minute, second = "00"] = birth.time.split(":");
  return {
    ...birth,
    time: `${hour.padStart(2, "0")}:${minute}:${second}`,
    name,
    ...(gender ? { gender } : {}),
    cityName: String(fields.cityName || fields.place || ""),
  };
}

export function relativePeopleFrom(params: Record<string, unknown> = {}, name = "星盘A"): RelativePeople {
  const fields = { ...(params.options && typeof params.options === "object" ? params.options : {}), ...params };
  return [
    relativePersonFrom(fields, String(fields.name || name)),
    relativePersonFrom({
      date: fields.secondDate, time: fields.secondTime, zone: fields.secondZone,
      latitude: fields.secondLatitude ?? fields.secondLat, longitude: fields.secondLongitude ?? fields.secondLon,
      gender: fields.secondGender, ad: fields.secondAd, cityName: fields.secondCityName,
      birth: fields.secondBirth,
    }, String(fields.secondName || "星盘B")),
  ];
}

export function relativeSecondFields(person: RelativePerson) {
  return {
    secondName: person.name, secondDate: person.date, secondTime: person.time, secondZone: person.zone,
    secondLatitude: person.latitude, secondLongitude: person.longitude,
    ...(person.gender ? { secondGender: person.gender } : {}),
    secondCityName: person.cityName,
  };
}

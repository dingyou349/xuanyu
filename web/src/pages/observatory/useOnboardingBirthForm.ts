import { useCallback, useMemo, useState, type FormEvent } from "react";
import { birthProfileSchema } from "../../components/shared/form/schemas";
import { validateWithSchema } from "../../components/shared/form/xuanyuForm";
import { computeProfileAstroPreview } from "../../profile/profileAstroPreview";
import { saveProfile, setActiveProfileId, type UserProfile } from "../../profile/profileManager";
import { parseSmartProfileText } from "../../profile/profileSmartParse";
import {
  getLunarLeapDays,
  getLunarMonthDays,
  getLunarMonthsInYear,
  lunarToSolar,
  solarToLunar,
} from "../../utils/lunarSolarUtils";
import {
  DEFAULT_CITY,
  DEFAULT_SAMPLE_DATE,
  findOnboardingCities,
  pad2,
  type CityCandidate,
} from "./onboardingCityHelper";

export function useOnboardingBirthForm(onSaved: () => void) {
  // Step 2 form state (aligned with DEFAULT_PROFILES[0]: 1990-01-01 示例命盘)
  const [smartText, setSmartText] = useState("");
  const [smartHint, setSmartHint] = useState("");
  const [formName, setFormName] = useState("我的命盘");
  const [calendarMode, setCalendarMode] = useState<"solar" | "lunar">("solar");
  const [formDate, setFormDate] = useState(DEFAULT_SAMPLE_DATE);
  const [lunarYear, setLunarYear] = useState(1989);
  const [lunarMonth, setLunarMonth] = useState(12);
  const [lunarDay, setLunarDay] = useState(5);
  const [lunarIsLeap, setLunarIsLeap] = useState(false);
  const [formTime, setFormTime] = useState("12:00");
  const [formGender, setFormGender] = useState<"male" | "female">("female");
  const [formCityName, setFormCityName] = useState(DEFAULT_CITY.title);
  const [confirmedCity, setConfirmedCity] = useState<CityCandidate | null>(DEFAULT_CITY);
  const [citySuggestionsOpen, setCitySuggestionsOpen] = useState(false);
  const [formIsDst, setFormIsDst] = useState(false);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const formLng = confirmedCity?.lng ?? DEFAULT_CITY.lng;
  const formLat = confirmedCity?.lat ?? DEFAULT_CITY.lat;
  const formZone = confirmedCity?.zone ?? DEFAULT_CITY.zone;

  const clearFormError = useCallback(() => setFormError(""), []);

  const syncLunarFromSolar = useCallback((solarDate: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(solarDate.trim());
    if (!m) return;
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (y < 1900 || y > 2050) return;
    const l = solarToLunar(y, mo, d);
    setLunarYear(l.lunarYear);
    setLunarMonth(l.lunarMonth);
    setLunarDay(l.lunarDay);
    setLunarIsLeap(l.isLeap);
  }, []);

  const applyLunarDate = (nextYear: number, nextMonth: number, nextDay: number, nextIsLeap: boolean) => {
    const maxDays = nextIsLeap ? getLunarLeapDays(nextYear) : getLunarMonthDays(nextYear, nextMonth);
    const safeDay = Math.min(Math.max(1, nextDay), maxDays);
    setLunarYear(nextYear);
    setLunarMonth(nextMonth);
    setLunarDay(safeDay);
    setLunarIsLeap(nextIsLeap);
    const solar = lunarToSolar(nextYear, nextMonth, safeDay, nextIsLeap);
    setFormDate(`${solar.solarYear}-${pad2(solar.solarMonth)}-${pad2(solar.solarDay)}`);
    setFormError("");
  };

  const handleSwitchCalendar = (next: "solar" | "lunar") => {
    if (next === "lunar") syncLunarFromSolar(formDate);
    setCalendarMode(next);
  };

  const lunarMonths = useMemo(() => getLunarMonthsInYear(lunarYear), [lunarYear]);
  const lunarMaxDays = useMemo(
    () => (lunarIsLeap ? getLunarLeapDays(lunarYear) : getLunarMonthDays(lunarYear, lunarMonth)),
    [lunarYear, lunarMonth, lunarIsLeap],
  );
  const citySuggestions = useMemo(() => findOnboardingCities(formCityName, formDate), [formCityName, formDate]);
  const livePreview = useMemo(
    () =>
      computeProfileAstroPreview({
        date: formDate,
        time: formTime.length === 5 ? `${formTime}:00` : formTime,
        longitude: formLng,
        zone: formZone,
        isDst: formIsDst,
      }),
    [formDate, formTime, formLng, formZone, formIsDst],
  );

  const handleSmartParse = () => {
    const parsed = parseSmartProfileText(smartText);
    if (parsed.matchedFields.length === 0) {
      setSmartHint("未识别到日期或地点，可直接填写下方生辰或试试「1995年3月15日 14:20 女 北京」");
      return;
    }
    if (parsed.name) setFormName(parsed.name);
    if (parsed.gender) setFormGender(parsed.gender);
    if (parsed.date) {
      setCalendarMode("solar");
      setFormDate(parsed.date);
      syncLunarFromSolar(parsed.date);
    }
    if (parsed.time) setFormTime(parsed.time.slice(0, 5));
    if (parsed.cityName && parsed.longitude !== undefined && parsed.latitude !== undefined) {
      const nextCity: CityCandidate = {
        title: parsed.cityName,
        subtitle: "智能识别",
        lng: Number(parsed.longitude.toFixed(4)),
        lat: Number(parsed.latitude.toFixed(4)),
        zone: parsed.zone || "+08:00",
      };
      setFormCityName(nextCity.title);
      setConfirmedCity(nextCity);
      setCitySuggestionsOpen(false);
    }
    if (parsed.isDst !== undefined) setFormIsDst(parsed.isDst);
    setFormError("");
    setSmartHint(`已识别：${parsed.matchedFields.join("、")}${parsed.shichenNote ? `（${parsed.shichenNote}）` : ""}`);
  };

  const handleCityInputChange = (nextCity: string) => {
    setFormCityName(nextCity);
    setCitySuggestionsOpen(true);
    if (!confirmedCity || nextCity.trim() !== confirmedCity.title) {
      setConfirmedCity(null);
    }
  };

  const handleConfirmCity = (city: CityCandidate) => {
    setConfirmedCity(city);
    setFormCityName(city.title);
    setCitySuggestionsOpen(false);
    setFormError("");
  };

  const handleSaveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const cleanDate = formDate.trim();
    const cleanTime = formTime.trim();
    const resolvedCity =
      confirmedCity ?? (formCityName.trim() ? (findOnboardingCities(formCityName, cleanDate)[0] ?? null) : null);
    if (!resolvedCity) {
      setCitySuggestionsOpen(true);
      setFormError("请从下方候选列表中点选出生地点，以准确校准经纬度与时区");
      return;
    }
    const check = validateWithSchema(birthProfileSchema, {
      date: cleanDate,
      time: cleanTime,
      zone: resolvedCity.zone,
      longitude: resolvedCity.lng,
      latitude: resolvedCity.lat,
    });
    if (!check.ok) {
      setFormError(check.firstMessage);
      return;
    }
    const normalizedTime = check.output.time.length === 5 ? `${check.output.time}:00` : check.output.time;
    const now = Date.now();
    const id = `profile-${globalThis.crypto?.randomUUID?.() ?? `${now}-${Math.random().toString(36).slice(2, 7)}`}`;
    const newProfile: UserProfile = {
      id,
      name: formName.trim() || "我的命盘",
      gender: formGender,
      category: "自己",
      date: check.output.date,
      time: normalizedTime,
      zone: check.output.zone,
      longitude: check.output.longitude,
      latitude: check.output.latitude,
      cityName: resolvedCity.title,
      isDst: formIsDst,
      isSample: false,
      createdAt: now,
      updatedAt: now,
    };

    setSaving(true);
    setFormError("");
    try {
      await saveProfile(newProfile, null);
      setActiveProfileId(newProfile.id);
      onSaved();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "档案保存失败，请重试");
    } finally {
      setSaving(false);
    }
  };

  return {
    smartText,
    setSmartText,
    smartHint,
    formName,
    setFormName,
    calendarMode,
    formDate,
    setFormDate,
    lunarYear,
    lunarMonth,
    lunarDay,
    lunarIsLeap,
    lunarMonths,
    lunarMaxDays,
    formTime,
    setFormTime,
    formGender,
    setFormGender,
    formCityName,
    confirmedCity,
    citySuggestionsOpen,
    setCitySuggestionsOpen,
    citySuggestions,
    livePreview,
    formError,
    saving,
    clearFormError,
    applyLunarDate,
    handleSwitchCalendar,
    handleSmartParse,
    handleCityInputChange,
    handleConfirmCity,
    handleSaveProfile,
  };
}

export type OnboardingBirthFormState = ReturnType<typeof useOnboardingBirthForm>;

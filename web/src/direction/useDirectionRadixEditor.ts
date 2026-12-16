import { useEffect, useRef, useState } from "react";
import { parseCivilInputDate } from "../platform/calendar/civilCalendar";
import { useBodyScrollLock } from "../hooks/useBodyScrollLock";
import { ASTRO_FULL_HOUSE_SYSTEMS } from "../renderers/astroSettings/astroOriginalSettingsOptions";
import {
  ayanamsaParamOf,
  canonicalAyanamsa,
  validateSiderealAyanamsa,
} from "../renderers/astroSettings/astroCustomAyanamsa";
import { zodiacalCode } from "../renderers/astro/astroOriginalRadixParams";
import { directionCoordinateDegrees } from "./directionRadixParams";
import type { DirectionRadixController } from "./useDirectionRadix";
import type { DirectionRadixModalProps } from "./DirectionRadixModal";
import { asRecord, type DirectionParamsLike, type UnknownRecord } from "./directionTypes";

function zodiacalEditorValue(value: unknown): string {
  return String(zodiacalCode(value) ?? value ?? 0);
}

function ayanamsaEditorValue(params: DirectionParamsLike): string {
  return canonicalAyanamsa(ayanamsaParamOf(asRecord(params)) ?? "lahiri");
}

function radixEditorDate(params: UnknownRecord): string {
  const birthDate = String(params.birth || "").trim().split(/[ T]/)[0];
  const date = String(params.date || birthDate || "").trim().replace(/\//g, "-");
  return date && !date.startsWith("-") && Number(params.ad ?? asRecord(params.options).ad) < 0
    ? `-${date.replace(/^\+/, "")}`
    : date;
}

function radixNativeDateSupported(date: string): boolean {
  const civil = parseCivilInputDate(date);
  return (
    /^\d{4,6}-\d{2}-\d{2}$/.test(date) &&
    !!civil &&
    (civil.year > 1582 ||
      (civil.year === 1582 && (civil.month > 10 || (civil.month === 10 && civil.day >= 15))))
  );
}

function houseValue(h: unknown): string {
  const n = Number(h);
  if (h !== "" && Number.isInteger(n) && n >= 0 && n < ASTRO_FULL_HOUSE_SYSTEMS.length) return String(n);
  const name = String(h || "").toLowerCase().replace(/[^a-z]/g, "");
  const idx = ASTRO_FULL_HOUSE_SYSTEMS.findIndex(
    (it) => it.label.toLowerCase().replace(/[^a-z]/g, "").startsWith(name) && !!name,
  );
  return String(idx < 0 ? 1 : idx);
}

export function useDirectionRadixEditor({
  radix,
  source,
  returnEdited,
  autoLoading,
  autoFailed,
  compactViewport,
}: {
  radix: DirectionRadixController;
  source: UnknownRecord;
  returnEdited: UnknownRecord;
  autoLoading: boolean;
  autoFailed: boolean;
  compactViewport: boolean;
}) {
  const sourceOpts = asRecord(source.options);
  const originalBirth = String(source.birth || "").trim().split(/[ T]/);
  const [radixDate, setRadixDate] = useState(radixEditorDate(source));
  const [manualRadixDate, setManualRadixDate] = useState(!radixNativeDateSupported(radixEditorDate(source)));
  const [radixTime, setRadixTime] = useState(String(source.time || originalBirth[1] || ""));
  const [radixZone, setRadixZone] = useState(String(source.zone || ""));
  const [radixLat, setRadixLat] = useState(String(source.lat ?? source.latitude ?? ""));
  const [radixLon, setRadixLon] = useState(String(source.lon ?? source.longitude ?? ""));
  const [radixCityName, setRadixCityName] = useState(String(source.cityName ?? source.place ?? ""));
  const [radixHsys, setRadixHsys] = useState(houseValue(source.hsys ?? sourceOpts.hsys ?? 1));
  const [radixZodiacal, setRadixZodiacal] = useState(zodiacalEditorValue(source.zodiacal ?? sourceOpts.zodiacal));
  const [radixAyanamsa, setRadixAyanamsa] = useState(ayanamsaEditorValue(source));
  const [radixAyanT0, setRadixAyanT0] = useState(String(source.userAyanT0 ?? sourceOpts.userAyanT0 ?? ""));
  const [radixAyanDeg, setRadixAyanDeg] = useState(String(source.userAyanDeg ?? sourceOpts.userAyanDeg ?? ""));
  const [open, setOpen] = useState(false);
  const [radixError, setRadixError] = useState("");
  const radixDialogRef = useRef<HTMLDivElement>(null);
  useBodyScrollLock(open);

  useEffect(() => {
    setRadixError("");
    setOpen(false);
  }, [radix.profileKey]);

  const openEditor = () => {
    const p = source;
    const opts = asRecord(p.options);
    const b = String(p.birth || "").trim().split(/[ T]/);
    const date = radixEditorDate(p);
    setRadixDate(date);
    setManualRadixDate(!radixNativeDateSupported(date));
    setRadixTime(String(p.time || b[1] || ""));
    setRadixZone(String(p.zone || ""));
    setRadixLat(String(p.lat ?? p.latitude ?? ""));
    setRadixLon(String(p.lon ?? p.longitude ?? ""));
    setRadixCityName(String(p.cityName ?? p.place ?? ""));
    setRadixHsys(houseValue(p.hsys ?? opts.hsys ?? 1));
    setRadixZodiacal(zodiacalEditorValue(p.zodiacal ?? opts.zodiacal));
    setRadixAyanamsa(ayanamsaEditorValue(p));
    setRadixAyanT0(String(p.userAyanT0 ?? opts.userAyanT0 ?? ""));
    setRadixAyanDeg(String(p.userAyanDeg ?? opts.userAyanDeg ?? ""));
    setRadixError("");
    setOpen(true);
  };

  const saveRadix = async () => {
    if (autoLoading) return;
    setRadixError("");
    const zoneMatch = /^([+-])(\d{2}):(\d{2})$/.exec(radixZone.trim());
    const latitude = directionCoordinateDegrees(radixLat, true);
    const longitude = directionCoordinateDegrees(radixLon, false);
    const parsedRadixDate = parseCivilInputDate(radixDate);
    if (
      !parsedRadixDate ||
      !/^\d{2}:\d{2}(?::\d{2})?$/.test(radixTime) ||
      !zoneMatch ||
      Number(zoneMatch[2]) > 14 ||
      Number(zoneMatch[3]) > 59 ||
      (Number(zoneMatch[2]) === 14 && Number(zoneMatch[3]) !== 0) ||
      latitude === null ||
      longitude === null
    ) {
      setRadixError("请输入完整有效的出生日期、时间、±HH:MM 时区及经纬度；不以默认值代替。");
      return;
    }
    let userAyan: ReturnType<typeof validateSiderealAyanamsa>;
    try {
      userAyan = validateSiderealAyanamsa(radixZodiacal, radixAyanamsa, radixAyanT0, radixAyanDeg);
    } catch (error) {
      setRadixError(error instanceof Error ? error.message : String(error));
      return;
    }
    const normalizedDate = `${parsedRadixDate.year}/${String(parsedRadixDate.month).padStart(2, "0")}/${String(parsedRadixDate.day).padStart(2, "0")}`;
    const updated: UnknownRecord = {
      ...asRecord(source.options),
      ...source,
      ...returnEdited,
      date: normalizedDate,
      ad: parsedRadixDate.year < 0 ? -1 : 1,
      time: radixTime,
      zone: radixZone,
      lat: radixLat,
      latitude,
      lon: radixLon,
      longitude,
      ...(radixCityName.trim() ? { cityName: radixCityName.trim(), place: radixCityName.trim() } : {}),
      hsys: Number(radixHsys),
      zodiacal: Number(radixZodiacal),
      siderealAyanamsa: radixAyanamsa,
      ...(userAyan || {}),
      birth: `${normalizedDate.replaceAll("/", "-")} ${radixTime}`,
    };
    const { options: oldOptions, ...flattened } = updated;
    const input = { ...updated, options: { ...asRecord(oldOptions), ...flattened } };
    if (await radix.recalculate(input)) setOpen(false);
  };

  const modalProps: DirectionRadixModalProps = {
    open,
    compactViewport,
    rebuildingRadix: autoLoading,
    radixDialogRef,
    radixDate,
    setRadixDate,
    manualRadixDate,
    setManualRadixDate,
    radixNativeDateSupported,
    radixTime,
    setRadixTime,
    radixZone,
    setRadixZone,
    radixLat,
    setRadixLat,
    radixLon,
    setRadixLon,
    radixCityName,
    setRadixCityName,
    radixHsys,
    setRadixHsys,
    radixZodiacal,
    setRadixZodiacal,
    radixAyanamsa,
    setRadixAyanamsa,
    radixAyanT0,
    setRadixAyanT0,
    radixAyanDeg,
    setRadixAyanDeg,
    errorText: radixError || (autoFailed && radix.error ? radix.error : ""),
    onClose: () => setOpen(false),
    onSave: saveRadix,
  };

  return { openEditor, modalProps };
}

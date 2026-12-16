import type { MutableRefObject } from "react";
import { formatCivilDate } from "../../platform/calendar/civilCalendar";
import { momentKey, normalizeDateText, normalizeTimeText } from "../../platform/election";
import type { ElectionGeo } from "../../platform/election/electionNative";
import {
  MUNDANE_CAPITALS,
  allRegions,
  currentYear,
  fetchPreciseJieqiSeed,
  regionCandidates,
  saveUserRegion,
} from "../../platform/mundane/index";
import {
  coordinateValue,
  type MundaneCapital,
  type MundaneGeo,
  type MundaneLoadedEvent,
  type MundaneRegionCandidate,
  type MundaneRegionRecord,
} from "./mundaneTypes";

export interface MundaneRegionActionsCtx {
  geo: MundaneGeo;
  yearNow: number;
  ingressTerm: string;
  zodiacal: number;
  houseSystem: number;
  ayanamsa: string;
  tradition: number;
  eventDate: string;
  eventTime: string;
  eventZone: string;
  eventLat: string;
  eventLon: string;
  eventGpsLat: number | null;
  eventGpsLon: number | null;
  regions: Record<string, MundaneRegionRecord>;
  regionName: string;
  eventSequence: MutableRefObject<number>;
  tropicalBackup: MutableRefObject<{ hsys: number; ayanamsa: string; tradition: number } | null>;
  loadedEvent: MutableRefObject<MundaneLoadedEvent | null>;
  currentEventMatchesInput: () => boolean;
  loadEventMoment: (moment: string, nextGeo?: ElectionGeo, existingToken?: number, syncInput?: boolean) => Promise<boolean>;
  invalidateIngressAndPatterns: () => void;
  invalidateSolarAndSecondary: () => void;
  setEventBusy: (v: boolean) => void;
  setEventError: (v: string) => void;
  setIngressMoment: (v: string) => void;
  setZodiacal: (v: number) => void;
  setHouseSystem: (v: number) => void;
  setAyanamsa: (v: string) => void;
  setTradition: (v: number) => void;
  setRegionKey: (v: string) => void;
  setRegionCandidate: (v: string) => void;
  setRegionError: (v: string) => void;
  setFoundingYear: (v: number | null) => void;
  setRegionTargetYear: (v: number) => void;
  setEventZone: (v: string) => void;
  setEventLat: (v: string) => void;
  setEventLon: (v: string) => void;
  setEventGpsLat: (v: number | null) => void;
  setEventGpsLon: (v: number | null) => void;
  setCityName: (v: string) => void;
  setType: (v: string) => void;
  setTab: (v: string) => void;
  setRegionName: (v: string) => void;
  setRegions: (v: Record<string, MundaneRegionRecord>) => void;
  setRegionAddOpen: (v: boolean) => void;
}

export function createMundaneRegionActions(ctx: MundaneRegionActionsCtx) {
  const castIngress = async () => {
    const token = ++ctx.eventSequence.current, term = ctx.ingressTerm;
    const backup = ctx.zodiacal === 1 ? ctx.tropicalBackup.current : null;
    const nextGeo = backup ? { ...ctx.geo, zodiacal: 0, siderealAyanamsa: "", hsys: backup.hsys, tradition: backup.tradition } : ctx.geo;
    ctx.invalidateIngressAndPatterns(); ctx.setEventBusy(true); ctx.setEventError("");
    try {
      const seed = await fetchPreciseJieqiSeed({ year: ctx.yearNow, zone: ctx.geo.zone, lat: "23n26", gpsLat: 23.43, lon: ctx.geo.lon, gpsLon: ctx.geo.gpsLon, timeAlg: 0, jieqis: [term] });
      if (token !== ctx.eventSequence.current) return;
      const moment = seed?.[term]?.time;
      if (!moment) throw new Error("未取到入宫时刻。");
      if (await ctx.loadEventMoment(moment, nextGeo as ElectionGeo, token, true)) {
        if (backup) { ctx.setZodiacal(0); ctx.setHouseSystem(backup.hsys); ctx.setAyanamsa(backup.ayanamsa); ctx.setTradition(backup.tradition); }
        ctx.setIngressMoment(moment);
      }
    } catch (reason) {
      if (token === ctx.eventSequence.current) { ctx.setEventBusy(false); ctx.setEventError(reason instanceof Error ? reason.message : String(reason)); }
    }
  };

  const applyRegion = (key: string, candidateKey?: string) => {
    const rec = ctx.regions[key];
    if (!rec) return;
    const candidates = (regionCandidates(key) || []) as MundaneRegionCandidate[];
    const candidate = candidates.find(item => item.key === candidateKey) || candidates[0];
    const selectedTime = candidate?.time || rec.time || "12:00:00";
    const nextGeo = { ...ctx.geo, zone: rec.zone, lat: rec.lat, lon: rec.lon, gpsLat: rec.gpsLat, gpsLon: rec.gpsLon } as ElectionGeo;
    ctx.setRegionKey(key); ctx.setRegionCandidate(candidate?.key || ""); ctx.setRegionError("");
    ctx.setFoundingYear(null); ctx.invalidateSolarAndSecondary();
    ctx.setEventZone(String(rec.zone)); ctx.setEventLat(String(rec.lat)); ctx.setEventLon(String(rec.lon));
    ctx.setEventGpsLat(coordinateValue(rec.gpsLat ?? rec.lat, "lat")); ctx.setEventGpsLon(coordinateValue(rec.gpsLon ?? rec.lon, "lon")); ctx.setCityName(String(rec.cn || ""));
    void ctx.loadEventMoment(`${rec.date} ${selectedTime}`, nextGeo, undefined, true).then(ok => {
      if (ok) { const parsedYear = Number(String(rec.date).match(/^-?\d+/)?.[0]); ctx.setFoundingYear(Number.isFinite(parsedYear) && parsedYear !== 0 ? parsedYear : null); }
    });
  };

  const castCycleEvent = (row: { year: number; month: number; day: number; hour: number }) => {
    const hours = Math.floor(row.hour), minutes = Math.floor((row.hour - hours) * 60);
    const seconds = Math.max(0, Math.min(59, Math.floor(((row.hour - hours) * 60 - minutes) * 60)));
    const time = [hours, minutes, seconds].map(n => String(n).padStart(2, "0")).join(":");
    const moment = `${formatCivilDate(row.year, row.month, row.day)} ${time}`;
    ctx.setEventZone("+00:00"); ctx.setType("region"); ctx.setTab("judge"); ctx.setRegionKey(""); ctx.setRegionCandidate("");
    ctx.setFoundingYear(row.year); ctx.setRegionTargetYear(currentYear());
    void ctx.loadEventMoment(moment, { ...ctx.geo, zone: "+00:00" } as ElectionGeo, undefined, true);
  };

  const applyCapital = (name: string) => {
    const capital = (MUNDANE_CAPITALS as MundaneCapital[]).find(item => item.cn === name);
    if (!capital) return;
    ctx.setEventLat(capital.lat); ctx.setEventLon(capital.lon); ctx.setEventGpsLat(capital.gpsLat); ctx.setEventGpsLon(capital.gpsLon); ctx.setCityName(capital.cn);
    if (!ctx.regionName.trim()) ctx.setRegionName(capital.cn);
    void ctx.loadEventMoment(`${ctx.eventDate} ${ctx.eventTime}`, { ...ctx.geo, lat: capital.lat, lon: capital.lon, gpsLat: capital.gpsLat, gpsLon: capital.gpsLon } as ElectionGeo);
  };

  const saveCurrentRegion = () => {
    const name = ctx.regionName.trim();
    if (!name || [...name].length > 80) { ctx.setRegionError("请填写 1 至 80 字的地区或事件名称。"); return; }
    const loaded = ctx.loadedEvent.current, date = normalizeDateText(ctx.eventDate), time = normalizeTimeText(ctx.eventTime);
    const latValue = coordinateValue(ctx.eventLat, "lat"), lonValue = coordinateValue(ctx.eventLon, "lon");
    if (!ctx.currentEventMatchesInput() || !loaded || loaded.moment !== momentKey(date, time) || loaded.zone !== ctx.eventZone || loaded.lat !== ctx.eventLat || loaded.lon !== ctx.eventLon || latValue === null || lonValue === null) {
      ctx.setRegionError("请先按当前时间和地点起盘，再保存地区盘。"); return;
    }
    const baseKey = `user_${name}_${date}`.replace(/\s+/g, "");
    let key = baseKey, i = 2;
    const current = allRegions() as Record<string, MundaneRegionRecord>;
    while (current[key]) key = `${baseKey}_${i++}`;
    const rec: MundaneRegionRecord = { cn: name, date, time, zone: ctx.eventZone, lon: ctx.eventLon, lat: ctx.eventLat, gpsLon: ctx.eventGpsLon ?? lonValue, gpsLat: ctx.eventGpsLat ?? latValue, note: "用户自定义" };
    saveUserRegion(key, rec);
    const persisted = allRegions() as Record<string, MundaneRegionRecord>;
    if (JSON.stringify(persisted[key]) !== JSON.stringify(rec)) { ctx.setRegionError("保存失败，请检查浏览器存储空间或权限。"); return; }
    ctx.setRegions(persisted); ctx.setRegionKey(key); ctx.setRegionCandidate(""); ctx.setRegionError(""); ctx.setRegionName(""); ctx.setRegionAddOpen(false);
    const parsedYear = Number(date.match(/^-?\d+/)?.[0]); ctx.setFoundingYear(Number.isFinite(parsedYear) && parsedYear !== 0 ? parsedYear : null);
    ctx.invalidateSolarAndSecondary();
  };

  return { castIngress, applyRegion, castCycleEvent, applyCapital, saveCurrentRegion };
}

import type { ArchiveSummary } from "../../types/archiveTypes";
import { astroYear, parseCivilInputDate } from "../calendar/civilCalendar.js";
import { birthToYearGan } from "./DunJiaCalc";

/** A case retains this snapshot even if the source person is renamed or removed. */
export interface QimenRelatedPerson {
  cid: string;
  name: string;
  yearGan: string;
}

const GAN = "甲乙丙丁戊己庚辛壬癸";

export function normalizeQimenRelatedPeople(value: unknown): QimenRelatedPerson[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: QimenRelatedPerson[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    const cid = typeof raw.cid === "string" || typeof raw.cid === "number" ? String(raw.cid).trim() : "";
    if (!cid || seen.has(cid)) continue;
    const name = typeof raw.name === "string" ? raw.name : "";
    const yearGan = typeof raw.yearGan === "string" && GAN.includes(raw.yearGan) && Array.from(raw.yearGan).length === 1 ? raw.yearGan : "";
    result.push({ cid, name, yearGan });
    seen.add(cid);
  }
  return result;
}

/** Reuse the reference Li-Chun year-stem calculator; an absent time is not invented. */
export function relatedPersonFromArchive(row: ArchiveSummary): QimenRelatedPerson | null {
  if (row.recordType !== "chart" || !row.chart) return null;
  const params = (row.chart.params || {}) as Record<string, unknown>;
  const options = params.options && typeof params.options === "object" ? (params.options as Record<string, unknown>) : undefined;
  const rawBirth = typeof params.birth === "string" ? params.birth.trim() : "";
  const match = /^([+-]?\d{1,6}[-/]\d{1,2}[-/]\d{1,2})[ T](\d{1,2}:\d{2}(?::\d{2})?)/.exec(rawBirth);
  const rawDate = String(params.date || match?.[1] || "").trim();
  const rawTime = String(params.time || match?.[2] || "").trim();
  const era = Number(params.ad ?? options?.ad);
  const effectiveDate = era < 0 && rawDate && !rawDate.startsWith("-") ? `-${rawDate.replace(/^\+/, "")}` : rawDate;
  const date = parseCivilInputDate(effectiveDate);
  const time = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(rawTime);
  let yearGan = "";
  if (date && time && Number(time[1]) <= 23 && Number(time[2]) <= 59 && Number(time[3] || 0) <= 59) {
    const birth = `${astroYear(date.year)}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")} ${rawTime}`;
    const calculated = birthToYearGan(birth);
    if (typeof calculated === "string" && Array.from(calculated).length === 1 && GAN.includes(calculated)) yearGan = calculated;
  }
  return { cid: row.id, name: row.name || "未命名", yearGan };
}

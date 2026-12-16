import { invokeUniversalBackendRpc } from "../tauriBridge";
import type { Chart } from "../../types";
import { buildBackendQimenParams } from "./route";
import { parseZoneHours } from "../zeri/beijingTimeShift.js";
import { isDiurnalLocal } from "../zeri/liurengLocal.js";
import { computeQimenFull } from "./qimenAdapter";
import { qimenMoment, qimenTimeOptions, type ComputeQimenParams, type QimenCalendarResult, type QimenCalendarSource } from "./qimenFormat";

export { computeQimenFull };

/** The original workspace uses the same calendar for both JavaScript and service charts. */
export async function resolveQimenCalendar(params: ComputeQimenParams): Promise<QimenCalendarSource> {
  const date = params.date ?? "";
  const { timeAlg, ...boundaries } = qimenTimeOptions(params);
  const calendarInput = {
    date, time: params.time ?? "", zone: params.zone ?? "+08:00",
    lat: Number(params.latitude ?? params.lat ?? 0), lon: Number(params.longitude ?? params.lon ?? 0),
    ad: Number(params.ad ?? (date.startsWith("-") ? 0 : 1)),
    gender: params.gender === "female" ? 0 : 1,
    ...boundaries,
    jieQiType: 1, yearGanZhiType: 2, monthGanZhiType: 1, dayGanZhiType: 1,
  };
  const readCalendar = (basis: 0 | 1) => invokeUniversalBackendRpc<{ Result?: QimenCalendarResult }>(
    "nongli/time", { ...calendarInput, timeAlg: basis },
  );
  const mainCalendar = readCalendar(timeAlg);
  const displayCalendar = timeAlg === 0 ? mainCalendar : readCalendar(0).catch(() => null);
  const { Result: nongli } = await mainCalendar;
  if (typeof nongli?.birth !== "string" || !nongli.birth) throw new Error("奇门历法未返回起盘时刻");
  const displaySolarTime = (await displayCalendar)?.Result?.birth ?? "";
  return { nongli, displaySolarTime };
}

export async function requestQimenWorkspacePan(params: ComputeQimenParams, calendar: QimenCalendarSource) {
  const { params: core } = buildBackendQimenParams(params);
  const { timeAlg, ...boundaries } = qimenTimeOptions(params);
  const workingTime = qimenMoment(timeAlg === 0 ? calendar.nongli.birth : `${core.date} ${core.time}`);
  const { Result: backendPan } = await invokeUniversalBackendRpc<{ Result?: Record<string, unknown> }>("qimen/pan", {
    ...workingTime, zone: core.zone, ...core.options,
    date: core.date, time: core.time,
    realSunTime: calendar.displaySolarTime, jiedelta: calendar.nongli.jiedelta ?? "", ...boundaries,
  });
  if (!backendPan?.selected) throw new Error("奇门内核未返回排盘结果");
  return { core, pan: backendPan };
}

export async function calculateQimenWorkspace(name: string, params: ComputeQimenParams, calendar: QimenCalendarSource): Promise<Chart> {
  const { core, pan: backendPan } = await requestQimenWorkspacePan(params, calendar);
  const { timeAlg, ...boundaries } = qimenTimeOptions(params);
  const resolved = { ...params, ...core, gender: params.gender === "female" ? "female" : "male",
    options: { ...params.options, ...core.options, timeAlg, ...boundaries } };
  const result = JSON.parse(JSON.stringify(computeQimenFull(resolved, { ...calendar, backendPan })));
  return { kind: "qimen", name, params: resolved, result, coreVersion: "xuanyu-reference-qimen", calculatedAt: new Date().toISOString() };
}

/** The selected election chart uses its own location and time to mark the day/night spirits. */
export async function calculateQimenZeriSelectedChart(params: ComputeQimenParams): Promise<Chart> {
  const calendar = await resolveQimenCalendar(params);
  const { date, time, zone } = params;
  const isDiurnal = isDiurnalLocal(date, time, params.latitude ?? params.lat, params.longitude ?? params.lon, parseZoneHours(zone));
  return calculateQimenWorkspace("奇门择日", params, { ...calendar, nongli: { ...calendar.nongli, isDiurnal } });
}

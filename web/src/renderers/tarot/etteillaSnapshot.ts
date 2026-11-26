/**
 * Versioned persistence for Grand Etteilla native readings.
 *
 * A stored report is not evidence of a new native calculation: consumers must
 * recompute the exact request through Rust and compare before showing the text.
 */
import {
  ETTEILLA_SPREADS,
  parseEtteillaNativeReport,
  type EtteillaRequest,
  type EtteillaNativeReport,
} from "./etteillaNative";
import { isEntropySeed, TAROT_ENTROPY_BYTES } from "../../platform/castRandom";

export const ETTEILLA_SNAPSHOT_KEY = "horosa_etteilla_native_snapshot_v1";

export interface EtteillaSnapshot {
  version: 1;
  savedAt: string;
  request: EtteillaRequest;
  result: EtteillaNativeReport;
}

export function makeEtteillaSnapshot(
  request: EtteillaRequest,
  result: EtteillaNativeReport,
): EtteillaSnapshot {
  parseEtteillaNativeReport({ ResultCode: 0, Result: result }, request);
  return { version: 1, savedAt: new Date().toISOString(), request, result };
}

export function parseEtteillaSnapshot(input: unknown): EtteillaSnapshot {
  const data = input as Partial<EtteillaSnapshot> | null;
  const request = data?.request;
  const settings = request?.settings;
  if (!data || data.version !== 1 ||
    typeof data.savedAt !== "string" || !Number.isFinite(Date.parse(data.savedAt)) ||
    request?.deckId !== "etteilla" ||
    !ETTEILLA_SPREADS.some(s => s.value === request.spreadType) ||
    typeof request.seed !== "string" || !request.seed ||
    request.seed.length > (isEntropySeed(request.seed) ? 4 + 2 * TAROT_ENTROPY_BYTES : 256) ||
    !settings || typeof settings.question !== "string" ||
    typeof settings.reversals !== "boolean" ||
    !["shuffle","fingers3","all"].includes(settings.reversalGen) ||
    typeof settings.showBottomCard !== "boolean" ||
    typeof settings.showCutCard !== "boolean" ||
    typeof settings.majorsOverlay !== "boolean" ||
    !["suit_unit","major_number","major_zodiac","decan_full","ace_hunt"].includes(settings.timingMethod) ||
    !settings.sig || !["none","etteilla"].includes(settings.sig.mode) ||
    (settings.sig.mode === "etteilla" &&
      !["male","female"].includes(settings.sig.gender ?? "")) ||
    typeof request.reportOptions?.clarifier !== "boolean") {
    throw new Error("埃蒂拉快照版本或参数无效，已拒绝恢复");
  }
  parseEtteillaNativeReport({ ResultCode: 0, Result: data.result }, request);
  return data as EtteillaSnapshot;
}

/** Compare report and its reading fields; no saved text is trusted without Rust recalculation. */
export function compareEtteillaSnapshotWithNative(
  snapshot: EtteillaSnapshot,
  actual: EtteillaNativeReport,
): void {
  parseEtteillaNativeReport({ ResultCode: 0, Result: actual }, snapshot.request);
  if (actual.reportPreview !== snapshot.result.reportPreview ||
    JSON.stringify(actual.reading) !== JSON.stringify(snapshot.result.reading)) {
    throw new Error("历史埃蒂拉快照与当前 Rust 推算不一致，已拒绝展示旧报告");
  }
}

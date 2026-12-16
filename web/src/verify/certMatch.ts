import { compileClaim, fingerprint, recheckStatements, type StatementHint, type StatementResult } from "./verifyKernel";
import { parseWallClock } from "./verifyClaimFile";
import {
  isRecord,
  type VerifyCasesSpec,
  type VerifyCertificateCellStat,
  type VerifyCertificatePayload,
  type VerifyClaimSpec,
} from "./verifyClaimTypes";

const same = (a: unknown, b: unknown) =>
  fingerprint(a === undefined ? null : a) === fingerprint(b === undefined ? null : b);

const baseName = (p: unknown) => `${p || ""}`.split(/[\\/]/).pop() || "";

function offsetMinutesOf(zone: string | null): number | null {
  if (!zone) return null;
  if (zone === "Z") return 0;
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(zone);
  if (!m) return null;
  return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}

function wallPartsInZone(iso: string, tz: string, offsetMin: number | null) {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: offsetMin === null ? tz : "UTC",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const p: Record<string, number> = {};
  for (const part of f.formatToParts(new Date(offsetMin === null ? ms : ms + offsetMin * 60000))) {
    p[part.type] = Number(part.value);
  }
  return { year: p.year, month: p.month, day: p.day, hour: p.hour % 24, minute: p.minute, second: p.second };
}

function clockMatches(
  certClock: { now?: string; tz?: string } | null | undefined,
  appClock: { now?: string; tz?: string } | null | undefined,
): boolean {
  if (!certClock?.now || !appClock || typeof appClock.now !== "string") return false;
  const tz = appClock.tz || "Asia/Shanghai";
  if (certClock.tz !== tz) return false;
  const a = parseWallClock(appClock.now.trim());
  if (a.error) return false;
  let w;
  try {
    w = wallPartsInZone(certClock.now, tz, offsetMinutesOf(a.zone));
  } catch {
    return false;
  }
  return Boolean(
    w && w.year === a.y && w.month === a.mo && w.day === a.d && w.hour === a.h && w.minute === a.mi && w.second === a.sec,
  );
}

function casesMatch(
  cc: VerifyCasesSpec | undefined,
  ac: VerifyCasesSpec | undefined,
  mineFile?: string,
): boolean {
  const c = cc || {};
  const a = ac || {};
  if (a.mine) return Boolean(c.file) && baseName(c.file) === mineFile && c.limit === undefined && c.offset === undefined;
  if (c.limit !== a.limit || c.offset !== a.offset) return false;
  if ((c.kind || "natal") !== (a.kind || "natal")) return false;
  if (a.celebrities) {
    const cel = a.celebrities === true ? {} : a.celebrities;
    const want = {
      ...(cel.rodden ? { rodden: cel.rodden.map((x: unknown) => `${x}`.trim().toUpperCase()) } : {}),
      ...(cel.withTime !== undefined ? { withTime: cel.withTime } : {}),
    };
    return Boolean(c.celebrities) && same(c.celebrities, want);
  }
  if (a.file) {
    return Boolean(c.file) && baseName(c.file) === baseName(a.file) && same(c.format, a.format) && same(c.map, a.map);
  }
  return false;
}

export function certificateMatchesClaim(cert: unknown, claim: VerifyClaimSpec | null | undefined, mineFile?: string): boolean {
  if (!isRecord(cert)) return false;
  const certObj = cert as VerifyCertificatePayload;
  if (!certObj.claim || !certObj.fingerprints || !claim) return false;
  if (fingerprint(certObj.claim) !== certObj.fingerprints.claim) return false;
  const cc = certObj.claim;
  let compiled;
  try {
    compiled = compileClaim({ define: claim.define, statements: claim.statements, correction: claim.correction });
  } catch {
    return false;
  }
  if (!same(cc.define || {}, claim.define || {}) || !same(cc.statements, claim.statements)) return false;
  if (cc.correction !== compiled.correction) return false;
  if (!same(cc.options || {}, claim.options || {}) || !same(cc.sections, claim.sections)) return false;
  const techs = Array.from(new Set([...compiled.techniques, ...(Array.isArray(claim.techniques) ? claim.techniques : [])])).sort();
  if (!same(cc.techniques, techs)) return false;
  if (!casesMatch(cc.cases, claim.cases, mineFile)) return false;
  return clockMatches(cc.clock, claim.clock);
}

/**
 * Verifies a CLI-produced `certificate.json` by checking:
 * 1. Format header (`horosa-verify-certificate/*`)
 * 2. Three-layer SHA-256 fingerprints (`claim`, `statements`, `definitions`)
 * 3. Full BigInt exact recalculation of every statement via `recheckStatements`
 * Returns "" when intact, or a descriptive Chinese error string.
 */
export function certificateIntegrity(cert: unknown): string {
  if (!isRecord(cert)) {
    return "这不是有效的校验证明文件";
  }
  const certObj = cert as VerifyCertificatePayload;
  if (!certObj.claim || !certObj.fingerprints || !Array.isArray(certObj.statements)) {
    return "这不是有效的校验证明文件";
  }
  if (typeof certObj.format !== "string" || !certObj.format.startsWith("horosa-verify-certificate/")) {
    return "校验证明格式标记不正确";
  }
  try {
    if (fingerprint(certObj.claim) !== certObj.fingerprints.claim) return "验证记录里的命题与签名信息不匹配（文件可能被修改）";
    if (fingerprint(certObj.statements) !== certObj.fingerprints.statements) return "验证记录里的判定（计数 / 检验值 / 裁决）与签名信息不匹配（文件可能被修改）";
    if (certObj.fingerprints.definitions !== undefined && fingerprint(certObj.definitions) !== certObj.fingerprints.definitions) {
      return "验证记录里的判据计数与签名信息不匹配（文件可能被修改）";
    }
  } catch {
    return "验证记录里存在无法计算签名的值（数值超出范围或层级过深）";
  }
  const bad = recheckStatements(certObj.statements, (certObj.claim && certObj.claim.correction) || "bonferroni");
  if (bad.length) {
    const b = bad[0];
    return `验证记录里${b.id ? `命题 ${b.id} 的` : ""}${b.field === "counts" || b.field === "params" ? "计数或参数写法不对" : `「${b.field}」与它自己的计数对不上`}（按同一套检验重算不一致，文件可能被修改）`;
  }
  return "";
}

export interface VerifyRunRecord {
  at: number;
  mode: "app" | "trial" | "certificate";
  trial?: boolean;
  aborted?: boolean;
  capped?: { want: number | "all"; ran: number } | null;
  claimFp: string;
  cases: number;
  statements: StatementResult[];
  definitions: Array<{ name: string; yes: number; no: number; unknown: number }>;
  examples?: Array<{
    name: string;
    yes: Array<{ key: string; name?: unknown; hit?: string }>;
    no: Array<{ key: string; name?: unknown }>;
    unknown: Array<{ key: string; name?: unknown }>;
  }>;
  strata?: Array<{ decade: string; a: number; b: number; c: number; d: number }>;
  names?: Record<string, string>;
  cellStats?: Record<string, { ok: number; failed: number; truncated: number; codes: Record<string, number> }>;
  hints?: Record<string, StatementHint> | null;
  correction: string;
  certificate?: { fingerprints: Record<string, string>; engine?: unknown; clock?: unknown };
  note?: string;
}

export function runFromCertificate(cert: unknown, claimFp: string, at?: number): VerifyRunRecord {
  const certObj = (isRecord(cert) ? cert : {}) as VerifyCertificatePayload;
  const cells: Record<string, VerifyCertificateCellStat> = (certObj.run && certObj.run.cells) || {};
  const cellStats: VerifyRunRecord["cellStats"] = {};
  for (const t of Object.keys(cells)) {
    const x = cells[t] || {};
    cellStats[t] = { ok: Number(x.ok) || 0, failed: Number(x.failed) || 0, truncated: Number(x.truncated) || 0, codes: {} };
  }
  return {
    at: typeof at === "number" && Number.isFinite(at) && at > 0 && at <= Date.now() ? at : Date.now(),
    mode: "certificate",
    claimFp,
    cases: Number(certObj.cases?.count) || 0,
    statements: Array.isArray(certObj.statements) ? certObj.statements : [],
    definitions: Array.isArray(certObj.definitions) ? certObj.definitions : [],
    names: {},
    cellStats,
    hints: certObj.display && typeof certObj.display === "object" ? certObj.display : null,
    correction: certObj.claim?.correction || "",
    certificate: {
      fingerprints: certObj.fingerprints || {},
      engine: certObj.engine || null,
      clock: certObj.claim?.clock || null,
    },
    note: "校验证明各层签名与重算检验完全一致。",
  };
}

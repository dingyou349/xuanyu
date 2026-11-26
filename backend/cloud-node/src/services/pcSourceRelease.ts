// PcSourceRelease 的 TS 移植（backend/src/main/java/com/horosa/mobile/PcSourceRelease.java）。
// 用途：GET /api/v1/pc-source/release 把"同源发布身份"（7 个字段的自校验清单）暴露给前端；
// 校验失败一律 503（未配置 / 身份无效），字段顺序与文件一致，fingerprint 由 6 字段规范化后自校验。
import { lstatSync, readFileSync } from "node:fs";

import { apiErrors } from "../errors.js";
import { isJsonObject, parseJsonBody } from "../lib/jsonRaw.js";
import { isIntegralNumber, isTextual } from "../lib/jsonTree.js";
import { sha256Hex } from "../lib/javaTime.js";
import { canonicalText } from "../lib/canonical.js";

export const MANIFEST_MAX_BYTES = 16 * 1024;
export const ADAPTER_VERSION = "pc-workspace-1";

export const RELEASE_FIELDS = [
  "version", "releaseFingerprint", "uiFingerprint", "coreFingerprint", "pcGitHead", "adapterVersion", "manifestSha256",
] as const;

const FINGERPRINT_PATTERN = /^[0-9a-f]{64}$/;
const GIT_HEAD_PATTERN = /^[0-9a-f]{40}$/;

export interface PcSourceReleaseOptions {
  /** horosa.pc-source.release-file（env HOROSA_PC_SOURCE_RELEASE_FILE） */
  readonly releaseFile: string | undefined;
  /** horosa.core.version（必须等于清单里的 coreFingerprint） */
  readonly coreVersion: () => string;
}

export interface PcSourceRelease {
  /** 7 字段身份；任何失败抛 ApiError（503），成功返回按文件顺序的深拷贝。 */
  identity(): Record<string, unknown>;
}

function unavailable(): never { throw apiErrors.pcSourceNotConfigured(); }
function invalid(): never { throw apiErrors.pcSourceReleaseInvalid(); }

export function createPcSourceRelease(options: PcSourceReleaseOptions): PcSourceRelease {
  return {
    identity(): Record<string, unknown> {
      const configured = (options.releaseFile ?? "").trim();
      if (configured.length === 0) unavailable();
      let stats;
      try {
        stats = lstatSync(configured);
      } catch {
        return unavailable();
      }
      if (!stats.isFile() || stats.isSymbolicLink()) return invalid();
      let bytes: Buffer;
      try {
        bytes = readFileSync(configured);
      } catch {
        return invalid();
      }
      if (bytes.length > MANIFEST_MAX_BYTES) invalid();
      let parsed: unknown;
      try {
        parsed = parseJsonBody(bytes.toString("utf8"));
      } catch {
        return invalid();
      }
      if (!isJsonObject(parsed)) invalid();
      const tree = parsed as Record<string, unknown>;
      const keys = Object.keys(tree);
      if (keys.length !== RELEASE_FIELDS.length) invalid();
      for (const key of keys) {
        if (!(RELEASE_FIELDS as readonly string[]).includes(key)) invalid();
      }
      for (const key of RELEASE_FIELDS) {
        if (!Object.prototype.hasOwnProperty.call(tree, key)) invalid();
      }
      const version = tree.version;
      if (!isIntegralNumber(version) || version.raw !== "1") invalid();
      const adapterVersion = tree.adapterVersion;
      if (!isTextual(adapterVersion) || adapterVersion !== ADAPTER_VERSION) invalid();
      for (const key of ["releaseFingerprint", "uiFingerprint", "coreFingerprint", "manifestSha256"]) {
        const value = tree[key];
        if (!isTextual(value) || !FINGERPRINT_PATTERN.test(value)) invalid();
      }
      const gitHead = tree.pcGitHead;
      if (!isTextual(gitHead) || !GIT_HEAD_PATTERN.test(gitHead)) invalid();
      const other: Record<string, unknown> = {};
      for (const key of keys) {
        if (key !== "releaseFingerprint") other[key] = tree[key];
      }
      if (sha256Hex(canonicalText(other)) !== tree.releaseFingerprint) invalid();
      if (options.coreVersion() !== tree.coreFingerprint) invalid();
      const out: Record<string, unknown> = {};
      for (const key of keys) out[key] = tree[key];
      return out;
    },
  };
}

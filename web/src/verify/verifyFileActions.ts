import { certificateIntegrity, certificateMatchesClaim, runFromCertificate } from "./certMatch";
import { claimFileError } from "./verifyClaimFile";
import { fingerprint, type VerifyCaseRecord } from "./verifyKernel";
import { parseUploadedCaseFile } from "./verifyRunner";
import {
  VerifyStorageError,
  createClaimEntry,
  listClaims,
  mergeClaimEntries,
  recordClaimRun,
  updateClaimEntry,
  type VerifyClaimEntry,
} from "./verifyStore";

export interface VerifyFileActionResult {
  ok: boolean;
  tone: "ok" | "info" | "error";
  text: string;
  selectId?: string;
  uploadedCases?: VerifyCaseRecord[];
  uploadedFileName?: string;
}

export function downloadVerifyJson(filename: string, obj: unknown): void {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importClaimOrBundleFile(file: File): Promise<VerifyFileActionResult> {
  try {
    const parsed = JSON.parse(await file.text());
    if (parsed && parsed.format === "xuanyu-verify-entry/1" && parsed.entry) {
      const incoming = parsed.entry as VerifyClaimEntry;
      const existing = listClaims(true).find((x) => x.id === incoming.id);
      if (existing) {
        const merged = mergeClaimEntries(existing, incoming);
        if (!updateClaimEntry(existing.id, merged)) throw new VerifyStorageError("命题已不在断语库中。");
        return { ok: true, tone: "ok", text: `已按并集规则合并断语「${merged.title}」。`, selectId: existing.id };
      }
      const created = createClaimEntry(incoming);
      return { ok: true, tone: "ok", text: `已导入断语包「${incoming.title}」。`, selectId: created.id };
    }
    const err = claimFileError(parsed, { app: true });
    if (err) return { ok: false, tone: "error", text: `导入失败：${err}` };
    const created = createClaimEntry({
      title: parsed.title || file.name.replace(/\.json$/i, ""),
      claim: parsed,
    });
    return { ok: true, tone: "ok", text: `已导入命题文件「${created.title}」。`, selectId: created.id };
  } catch (error) {
    return {
      ok: false,
      tone: "error",
      text: error instanceof VerifyStorageError ? error.message : "无法读取所选命题文件，请确认文件格式正确。",
    };
  }
}

export async function importCertificateForEntry(
  file: File,
  selected: VerifyClaimEntry,
): Promise<VerifyFileActionResult> {
  try {
    const cert = JSON.parse(await file.text());
    const integrityErr = certificateIntegrity(cert);
    if (integrityErr) return { ok: false, tone: "error", text: `校验证明核验不通过：${integrityErr}` };
    const matches = certificateMatchesClaim(cert, selected.claim);
    const fp = selected.locked?.fp || fingerprint(selected.claim);
    const run = runFromCertificate(cert, fp, file.lastModified);
    if (!recordClaimRun(selected.id, run)) throw new VerifyStorageError("命题已不在断语库中。");
    return {
      ok: true,
      tone: matches ? "ok" : "info",
      text: matches
        ? "校验证明核验通过（防篡改签名与重算检验全部吻合）且与当前命题一致。"
        : "校验证明完整无篡改，但其中命题内容与当前选中断语略有差异，已载入记录。",
      selectId: selected.id,
    };
  } catch (error) {
    return {
      ok: false,
      tone: "error",
      text: error instanceof VerifyStorageError ? error.message : "校验证明文件无法读取。",
    };
  }
}

export async function loadSampleUploadFile(file: File): Promise<VerifyFileActionResult> {
  try {
    const ext = file.name.split(".").pop()?.toLowerCase();
    const fmt = ext === "tsv" ? "tsv" : ext === "jsonl" ? "jsonl" : ext === "json" ? "json" : "csv";
    const rows = parseUploadedCaseFile(await file.text(), fmt);
    return {
      ok: true,
      tone: "ok",
      text: `已载入外部样本文件 ${file.name}（共 ${rows.length} 行）。`,
      uploadedCases: rows,
      uploadedFileName: file.name,
    };
  } catch {
    return { ok: false, tone: "error", text: "样本文件解析失败，请确认文件格式正确。" };
  }
}

import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { useEffect, useRef, useState } from "react";
import { GlassFormDialog } from "../components/GlassFormDialog";
import { XQToastNotice } from "../components/xq-ui";
import {
  api,
  ApiError,
  getSession,
  getSessionGeneration,
  isSessionCurrent,
} from "../api";
import type { SavedCalculation, ResultProvenance } from "../types";
import { archiveRepository } from "./repository";
import { readCloudArchive, toCloudSave, type CloudSaveDto } from "./cloudDto";
import { cloudArchivesEnabled } from "../cloudCapabilities";
import "./archive-redesign.css";
import {
  calculationFields,
  cloneJson,
  newLocalId,
  resolvedMetadata,
  sameJson,
  validateCalculation,
  type RecordType,
} from "./types";

/** Translate foundation diagnostics at the UI boundary without showing stack traces. */
export function archiveError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "CLOUD_CHART_STORAGE_UNAVAILABLE") return "云端档案服务暂不可用，请稍后重试。";
    if (error.code === "CLOUD_CHART_LIMIT_REACHED") return "云端档案已达账号容量上限，请整理云端档案后重试。";
    if (error.code === "CLOUD_CHART_CAPACITY_REACHED") return "云端存储空间暂不足，请保留本地副本。";
    if (error.status === 413) return "档案超过云端单条大小限制，请保存到本机。";
  }
  const message = error instanceof Error ? error.message : "";
  if (/QuotaExceeded|quota|full/i.test(message))
    return "设备空间不足，请导出备份并清理空间后重试。";
  if (/blocked/i.test(message))
    return "本地档案被其他页面占用，请关闭其他玄语页面后重试。";
  if (/1000|50 MiB/.test(message))
    return "备份超过 1,000 条或 50 MiB 的支持范围，请保留原文件并减少记录后重试。";
  if (/Local archive|IndexedDB/i.test(message))
    return "本地存储不可用，请检查浏览器存储权限后重试。";
  if (/notes.*Unicode/.test(message))
    return "备注最多 20,000 个字符，请缩短后重试。";
  if (/name.*Unicode/.test(message))
    return "名称最多 80 个字符，请缩短后重试。";
  if (/settings/.test(message))
    return "设置必须是有效 JSON 对象且不超过 256 KiB。";
  if (error instanceof ApiError && error.code === "SAVE_CONFLICT")
    return "此保存操作与云端记录冲突，请修改内容后另存一份。";
  if (/Cloud result must be a nonempty object/.test(message))
    return "结果不符合云端格式（需要非空 JSON 对象），请保留本地档案并下载 JSON 备份。";
  if (
    /chart\.|formatVersion|records|archive must|JSON|timestamp|UUID|recordType/i.test(
      message,
    )
  )
    return "档案数据无效，请检查文件格式和记录字段后重试。";
  return /[\u3400-\u9fff]/.test(message)
    ? message
    : "档案操作失败，请检查数据格式、字段和网络后重试。";
}
export interface SaveOperation {
  dto: CloudSaveDto;
  id: string;
  localId?: string;
  cloudOrigin?: { userId: string; generation: number };
  inFlight?: boolean;
}
export function SavePanel({
  chart,
  generation,
  operations,
  provenance,
  onLogin,
  onClose,
}: {
  chart: SavedCalculation;
  generation: number;
  operations: SaveOperation[];
  provenance: ResultProvenance;
  onLogin: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(chart.name);
  const [recordType, setRecordType] = useState<RecordType>(
    chart.recordType ?? "chart",
  );
  const [notes, setNotes] = useState(chart.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [localNotice, setLocalNotice] = useState("");
  const [cloudNotice, setCloudNotice] = useState("");
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    setCloudNotice("");
  }, [generation]);
  async function save(target: "local" | "cloud" | "both") {
    if (inFlight.current) return;
    if (target !== "local" && !cloudArchivesEnabled()) {
      setError("云端档案尚未启用，请保存到本机。");
      return;
    }
    const identity = getSession()?.user.id;
    const origin = getSessionGeneration();
    setError("");
    if (
      provenance.origin === "cloud" &&
      (!isSessionCurrent(provenance.generation) ||
        provenance.userId !== identity)
    ) {
      setError("账号已变更，请重新读取云端档案。");
      return;
    }
    if (target === "cloud" && !identity) {
      setCloudNotice("登录后请再次点击保存到云端，确认上传本次结果。");
      onLogin();
      return;
    }
    let op: SaveOperation;
    try {
      validateCalculation(chart);
      // Local validity is independent of cloud's stricter result format.
      const dto = cloneJson({
        ...calculationFields(chart),
        ...resolvedMetadata(chart, { name, recordType, notes }),
      });
      const existing = operations.find((attempt) => sameJson(attempt.dto, dto));
      op = existing ?? {
        dto,
        id: newLocalId(),
        ...(provenance.origin === "cloud"
          ? {
              cloudOrigin: {
                userId: provenance.userId,
                generation: provenance.generation,
              },
            }
          : {}),
      };
      if (!existing) operations.push(op);
    } catch (failure) {
      setError(archiveError(failure));
      return;
    }
    if (op.inFlight) {
      setError("此内容正在保存，请等待完成后再操作。");
      return;
    }
    op.inFlight = true;
    inFlight.current = true;
    setBusy(true);
    setCloudNotice("");
    if (target === "local") setLocalNotice("");
    try {
      if (target !== "cloud") {
        try {
          const retained =
            target === "both" && op.localId
              ? await archiveRepository.getLocal(op.localId)
              : undefined;
          if (target === "local" || !retained) {
            const record = await archiveRepository.saveLocal(op.dto, {
              name: op.dto.name,
              recordType: op.dto.recordType,
              notes: op.dto.notes,
              settings: op.dto.settings,
            });
            op.localId = record.id;
          }
          if (alive.current)
            setLocalNotice(`本地已保存：${op.dto.name}（仅在此设备）`);
        } catch (failure) {
          if (alive.current)
            setLocalNotice(`本地保存失败：${archiveError(failure)}`);
        }
      }
      if (target !== "local") {
        let cloudDto: CloudSaveDto;
        try {
          cloudDto = toCloudSave(op.dto, {}, op.id);
        } catch (failure) {
          if (alive.current)
            setCloudNotice(`云端保存失败：${archiveError(failure)}`);
          return;
        }
        if (!identity && !getSession()) {
          if (alive.current) {
            setCloudNotice("登录后请再次点击保存到云端，确认上传本次结果。");
            onLogin();
          }
          return;
        }
        // A local commit is independent; an upload must still belong to the explicitly selected account.
        if (!isSessionCurrent(origin) || getSession()?.user.id !== identity) {
          if (alive.current)
            setCloudNotice(
              "账号已变更，本次未上传。请确认当前账号后再次保存。",
            );
          return;
        }
        try {
          readCloudArchive(await api("/charts", "POST", cloudDto));
          if (
            alive.current &&
            isSessionCurrent(origin) &&
            getSession()?.user.id === identity
          )
            setCloudNotice(`云端已保存：${op.dto.name}`);
        } catch (failure) {
          if (
            alive.current &&
            isSessionCurrent(origin) &&
            getSession()?.user.id === identity
          )
            setCloudNotice(`云端保存失败：${archiveError(failure)}`);
        }
      }
    } finally {
      op.inFlight = false;
      inFlight.current = false;
      if (alive.current) setBusy(false);
    }
  }
  return (
    <GlassFormDialog className="auth-modal save-modal xy-save-dialog" titleId="save-title" onClose={onClose}>
        <ShadcnButton unstyled type="button" className="close quiet" aria-label="关闭保存" onClick={onClose}>
          ×
        </ShadcnButton>
        <h2 id="save-title">保存档案</h2>
        <p className="help">
          {cloudArchivesEnabled() ? "本地保存只留在此设备；云端保存为可选操作，需要登录和网络。" : "本地保存只留在此设备；云端档案尚未启用。"}
        </p>
        <label>
          保存名称
          <ShadcnInput unstyled
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={busy}
          />
        </label>
        <label>
          记录类型
          <ShadcnNativeSelect unstyled
            value={recordType}
            onChange={(e) => setRecordType(e.target.value as RecordType)}
            disabled={busy}
          >
            <option value="chart">命盘</option>
            <option value="case">案例</option>
          </ShadcnNativeSelect>
        </label>
        <label>
          保存备注
          <ShadcnTextarea unstyled
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={busy}
          />
        </label>
        <small>名称最多 80 字；备注最多 20,000 字（含表情）。</small>
        {error && (
          <p role="alert" className="danger">
            {error}
          </p>
        )}
        <XQToastNotice message={[localNotice, cloudNotice].filter(Boolean).join("；")}
          tone={/失败|未上传/.test(`${localNotice}${cloudNotice}`) ? "danger" : "info"}
          onConsumed={() => { setLocalNotice(""); setCloudNotice(""); }} />
        <div className="actions">
          <ShadcnButton unstyled type="button" disabled={busy} onClick={() => save("local")}>
            保存到本地
          </ShadcnButton>
          {cloudArchivesEnabled() && <ShadcnButton unstyled type="button" disabled={busy} onClick={() => save("cloud")}>
            保存到云端
          </ShadcnButton>}
          {cloudArchivesEnabled() && <ShadcnButton unstyled type="button" disabled={busy} onClick={() => save("both")}>
            同时保存
          </ShadcnButton>}
        </div>
    </GlassFormDialog>
  );
}

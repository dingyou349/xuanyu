import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Download, KeyRound, Lock, ShieldCheck, ShieldOff, Unlock, Upload } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";
import {
  disableAndWipeE2eeVault,
  fetchE2eeVaultStatus,
  getE2eeLockSnapshot,
  lockE2eeVault,
  setupE2eeVault,
  subscribeE2eeLock,
  unlockE2eeVaultWithPassphrase,
  unlockE2eeVaultWithRecoveryKey,
  updateE2eeVaultPassphrase,
  type E2eeVaultStatus,
} from "./e2eeVaultClient";
import { E2eeVaultForms, type VaultPanelMode } from "./E2eeVaultForms";
import { pullLocalSecretsFromE2eeVault, pushLocalSecretsToE2eeVault } from "./e2eeVaultSync";
import { getNativeVaultStatus, type NativeVaultStatus } from "./nativeVaultBridge";
import type { Session } from "../types";

export interface E2eeVaultSettingsPanelProps {
  session: Session | null;
  cloudEnabled: boolean;
  onNotice?: (message: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function E2eeVaultSettingsPanel({
  session,
  cloudEnabled,
  onNotice,
}: E2eeVaultSettingsPanelProps) {
  const [nativeStatus, setNativeStatus] = useState<NativeVaultStatus | null>(null);
  const [vaultStatus, setVaultStatus] = useState<E2eeVaultStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lockSnap, setLockSnap] = useState(() => getE2eeLockSnapshot());
  const [mode, setMode] = useState<VaultPanelMode>("idle");
  const [passphrase, setPassphrase] = useState("");
  const [confirmPassphrase, setConfirmPassphrase] = useState("");
  const [recoveryInput, setRecoveryInput] = useState("");
  const [createdRecoveryKey, setCreatedRecoveryKey] = useState("");
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [error, setError] = useState("");
  const [confirmDisable, setConfirmDisable] = useState(false);

  const userId = session?.user.id ?? "";

  useEffect(() => {
    let alive = true;
    void getNativeVaultStatus().then((status) => {
      if (alive) setNativeStatus(status);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    setLockSnap(getE2eeLockSnapshot());
    return subscribeE2eeLock(() => setLockSnap(getE2eeLockSnapshot()));
  }, [userId]);

  const reloadStatus = useCallback(async () => {
    if (!cloudEnabled || !session) {
      setVaultStatus(null);
      return;
    }
    setLoading(true);
    try {
      setVaultStatus(await fetchE2eeVaultStatus());
    } catch {
      setVaultStatus(null);
    } finally {
      setLoading(false);
    }
  }, [cloudEnabled, session]);

  useEffect(() => {
    setMode("idle");
    setError("");
    setPassphrase("");
    setConfirmPassphrase("");
    setRecoveryInput("");
    setCreatedRecoveryKey("");
    void reloadStatus();
  }, [reloadStatus, userId]);

  const resetInputs = () => {
    setPassphrase("");
    setConfirmPassphrase("");
    setRecoveryInput("");
    setError("");
  };

  const switchMode = (next: VaultPanelMode) => {
    resetInputs();
    setMode(next);
  };

  const handleSetup = async () => {
    setError("");
    if (passphrase.length < 8) return setError("加密口令至少需要 8 位字符。");
    if (passphrase !== confirmPassphrase) return setError("两次输入的加密口令不一致，请检查后重试。");
    setBusy(true);
    try {
      const { recoveryKey } = await setupE2eeVault(passphrase);
      setCreatedRecoveryKey(recoveryKey);
      switchMode("idle");
      await reloadStatus();
      onNotice?.("已开启端到端加密同步，请务必保存下方恢复密钥。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "开启加密同步失败，请稍后重试。");
    } finally {
      setBusy(false);
    }
  };

  const handleUnlock = async () => {
    if (!vaultStatus?.meta) return;
    if (!passphrase) return setError("请输入你的加密口令。");
    setError("");
    setBusy(true);
    try {
      await unlockE2eeVaultWithPassphrase(passphrase, vaultStatus.meta);
      switchMode("idle");
      onNotice?.("云端加密同步已解锁，当前会话内可安全上传或恢复配置。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "解锁失败，请核对口令后重试。");
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockByRecovery = async () => {
    if (!vaultStatus?.meta) return;
    if (!recoveryInput.trim()) return setError("请粘贴你保存的恢复密钥。");
    setError("");
    setBusy(true);
    try {
      await unlockE2eeVaultWithRecoveryKey(recoveryInput, vaultStatus.meta);
      switchMode("change-passphrase");
      onNotice?.("已通过恢复密钥解锁，建议顺手设置一个新的加密口令。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "恢复密钥无效，请核对后重试。");
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassphrase = async () => {
    setError("");
    if (passphrase.length < 8) return setError("新的加密口令至少需要 8 位字符。");
    if (passphrase !== confirmPassphrase) return setError("两次输入的新口令不一致。");
    setBusy(true);
    try {
      await updateE2eeVaultPassphrase(passphrase);
      switchMode("idle");
      await reloadStatus();
      onNotice?.("已更新端到端加密口令，既有云端密文不受影响。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "更新口令失败，请稍后重试。");
    } finally {
      setBusy(false);
    }
  };

  const handlePushSecrets = async () => {
    setError("");
    setBusy(true);
    try {
      const summary = await pushLocalSecretsToE2eeVault();
      await reloadStatus();
      if (!summary.pushedCustomProviders && !summary.pushedExternalTools) {
        onNotice?.("本机暂无需要同步的自定义模型或外部工具配置。");
      } else {
        const parts: string[] = [];
        if (summary.pushedCustomProviders) parts.push(`${summary.providerCount} 个模型配置`);
        if (summary.pushedExternalTools) parts.push("外部工具配置");
        onNotice?.(`已将 ${parts.join("与")} 本地加密并同步至云端。`);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "加密上传失败，请稍后重试。");
    } finally {
      setBusy(false);
    }
  };

  const handlePullSecrets = async () => {
    setError("");
    setBusy(true);
    try {
      const summary = await pullLocalSecretsFromE2eeVault();
      const parts: string[] = [];
      if (summary.restoredProvidersAdded > 0) parts.push(`新增 ${summary.restoredProvidersAdded} 个模型配置`);
      if (summary.restoredProvidersUpdated > 0) parts.push(`更新 ${summary.restoredProvidersUpdated} 个模型配置`);
      if (summary.restoredExternalTools) parts.push("恢复外部工具配置");
      onNotice?.(parts.length > 0 ? `已解密并${parts.join("、")}到当前设备。` : "云端暂无可恢复的加密配置。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "拉取解密失败，请稍后重试。");
    } finally {
      setBusy(false);
    }
  };

  const handleDisableVault = async () => {
    setConfirmDisable(false);
    setBusy(true);
    setError("");
    try {
      await disableAndWipeE2eeVault();
      setCreatedRecoveryKey("");
      switchMode("idle");
      await reloadStatus();
      onNotice?.("已关闭端到端加密同步，并永久清空云端密文。本机配置不受影响。");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "关闭加密同步失败，请稍后重试。");
    } finally {
      setBusy(false);
    }
  };

  const copyRecoveryKey = async () => {
    if (!createdRecoveryKey) return;
    try {
      await navigator.clipboard?.writeText(createdRecoveryKey);
      setCopiedRecovery(true);
      window.setTimeout(() => setCopiedRecovery(false), 1800);
    } catch {
      setError("自动复制失败，请手动选中上方恢复密钥复制。");
    }
  };

  return (
    <div className="xy-cgpt-row-list">
      <div className="xy-cgpt-row">
        <div className="xy-cgpt-row-copy">
          <span className="xy-cgpt-row-label">
            <ShieldCheck className="size-4 text-xy-text-secondary" aria-hidden="true" />
            <span>本机密钥保护</span>
          </span>
          <p className="xy-cgpt-row-hint">
            {nativeStatus?.available
              ? "桌面端已启用系统级安全存储，登录状态与个人模型密钥均加密保护，不以明文留存。"
              : "你在本机填写的自定义模型密钥默认仅留在当前设备，不会自动上传到云端。"}
          </p>
        </div>
        <div className="xy-cgpt-row-control">
          <span className="xy-cgpt-scope-badge">
            {nativeStatus?.available ? "系统级加密" : "默认仅本机"}
          </span>
        </div>
      </div>

      {cloudEnabled && session ? (
        <div className="xy-cgpt-row flex-col items-stretch gap-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="xy-cgpt-row-copy">
              <span className="xy-cgpt-row-label">
                <KeyRound className="size-4 text-xy-text-secondary" aria-hidden="true" />
                <span>端到端加密云端同步</span>
                <span className="xy-cgpt-scope-badge">
                  {loading ? "检查中" : !vaultStatus?.enabled ? "默认关闭" : lockSnap.unlocked ? "已解锁" : "已锁定"}
                </span>
              </span>
              <p className="xy-cgpt-row-hint">
                {!vaultStatus?.enabled
                  ? "可选开启。开启后，你的自定义模型与外部工具密钥会先在本地加密再同步到云端，服务端无法解密。"
                  : `已同步 ${vaultStatus.slots.length} 项加密数据（${formatBytes(vaultStatus.totalSizeBytes)} / ${formatBytes(vaultStatus.quotaBytes)}），仅凭你的加密口令可解。`}
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {!loading && !vaultStatus?.enabled ? (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={busy || vaultStatus?.storageReady === false}
                  onClick={() => switchMode(mode === "setup" ? "idle" : "setup")}
                >
                  <Lock className="size-3.5" aria-hidden="true" />
                  <span>{mode === "setup" ? "收起" : "开启加密同步"}</span>
                </Button>
              ) : null}

              {vaultStatus?.enabled && !lockSnap.unlocked ? (
                <Button
                  type="button"
                  variant="default"
                  size="xs"
                  disabled={busy}
                  onClick={() => switchMode(mode === "unlock" ? "idle" : "unlock")}
                >
                  <Unlock className="size-3.5" aria-hidden="true" />
                  <span>输入口令解锁</span>
                </Button>
              ) : null}

              {vaultStatus?.enabled && lockSnap.unlocked ? (
                <>
                  <Button type="button" variant="default" size="xs" disabled={busy} onClick={() => void handlePushSecrets()}>
                    <Upload className="size-3.5" aria-hidden="true" />
                    <span>加密上传</span>
                  </Button>
                  <Button type="button" variant="outline" size="xs" disabled={busy} onClick={() => void handlePullSecrets()}>
                    <Download className="size-3.5" aria-hidden="true" />
                    <span>解密恢复</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={busy}
                    onClick={() => switchMode(mode === "change-passphrase" ? "idle" : "change-passphrase")}
                  >
                    <span>修改口令</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    disabled={busy}
                    onClick={() => {
                      lockE2eeVault();
                      switchMode("idle");
                      onNotice?.("已锁定端到端加密同步，内存中的解密状态已清除。");
                    }}
                  >
                    <Lock className="size-3.5" aria-hidden="true" />
                    <span>锁定</span>
                  </Button>
                </>
              ) : null}

              {vaultStatus?.enabled ? (
                <Button type="button" variant="ghost" size="xs" disabled={busy} onClick={() => setConfirmDisable(true)}>
                  <ShieldOff className="size-3.5" aria-hidden="true" />
                  <span>关闭</span>
                </Button>
              ) : null}
            </div>
          </div>

          {createdRecoveryKey ? (
            <div className="rounded-xl border border-xy-hairline bg-xy-surface-sunken p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-xy-text">请立即保存你的恢复密钥（仅显示这一次）</strong>
                <Button type="button" variant="outline" size="xs" onClick={() => void copyRecoveryKey()}>
                  {copiedRecovery ? <Check className="size-3" aria-hidden="true" /> : <Copy className="size-3" aria-hidden="true" />}
                  <span>{copiedRecovery ? "已复制" : "复制恢复密钥"}</span>
                </Button>
              </div>
              <p className="mt-1.5 break-all rounded-lg bg-xy-surface px-2.5 py-2 font-mono text-[11px] text-xy-text select-all">
                {createdRecoveryKey}
              </p>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xy-text-muted">
                <span>若忘记加密口令且丢失恢复密钥，任何人都无法帮你找回云端密文。</span>
                <Button type="button" variant="ghost" size="xs" onClick={() => setCreatedRecoveryKey("")}>
                  我已妥善保存
                </Button>
              </div>
            </div>
          ) : null}

          <E2eeVaultForms
            mode={mode}
            busy={busy}
            hasRecoveryKey={Boolean(vaultStatus?.meta?.recoveryWrappedDek)}
            passphrase={passphrase}
            confirmPassphrase={confirmPassphrase}
            recoveryInput={recoveryInput}
            onPassphraseChange={setPassphrase}
            onConfirmPassphraseChange={setConfirmPassphrase}
            onRecoveryInputChange={setRecoveryInput}
            onModeChange={switchMode}
            onSetup={() => void handleSetup()}
            onUnlock={() => void handleUnlock()}
            onUnlockByRecovery={() => void handleUnlockByRecovery()}
            onChangePassphrase={() => void handleChangePassphrase()}
          />

          {error ? (
            <p className="m-0 text-xs text-xy-danger" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmDisable}
        title="关闭端到端加密同步"
        description="关闭后将立即删除云端保存的所有加密密文，你当前设备本地保留的配置不受影响。后续可随时重新开启。"
        confirmLabel="确认关闭并清空云端密文"
        onCancel={() => setConfirmDisable(false)}
        onConfirm={() => void handleDisableVault()}
      />
    </div>
  );
}

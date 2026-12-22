import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type VaultPanelMode = "idle" | "setup" | "unlock" | "recovery" | "change-passphrase";

export interface E2eeVaultFormsProps {
  mode: VaultPanelMode;
  busy: boolean;
  hasRecoveryKey: boolean;
  passphrase: string;
  confirmPassphrase: string;
  recoveryInput: string;
  onPassphraseChange: (value: string) => void;
  onConfirmPassphraseChange: (value: string) => void;
  onRecoveryInputChange: (value: string) => void;
  onModeChange: (mode: VaultPanelMode) => void;
  onSetup: () => void;
  onUnlock: () => void;
  onUnlockByRecovery: () => void;
  onChangePassphrase: () => void;
}

export function E2eeVaultForms({
  mode,
  busy,
  hasRecoveryKey,
  passphrase,
  confirmPassphrase,
  recoveryInput,
  onPassphraseChange,
  onConfirmPassphraseChange,
  onRecoveryInputChange,
  onModeChange,
  onSetup,
  onUnlock,
  onUnlockByRecovery,
  onChangePassphrase,
}: E2eeVaultFormsProps) {
  if (mode === "setup") {
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-xy-hairline bg-xy-surface-sunken p-3 text-xs">
        <p className="m-0 text-xy-text-secondary">
          请设置一个独立于登录密码的加密口令（至少 8 位）。该口令仅留在你脑中与本机计算，永不发送给服务器。
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Input
            type="password"
            placeholder="设置加密口令（至少 8 位）"
            aria-label="设置加密口令"
            autoComplete="new-password"
            value={passphrase}
            onChange={(e) => onPassphraseChange(e.target.value)}
          />
          <Input
            type="password"
            placeholder="再次确认加密口令"
            aria-label="再次确认加密口令"
            autoComplete="new-password"
            value={confirmPassphrase}
            onChange={(e) => onConfirmPassphraseChange(e.target.value)}
          />
        </div>
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" size="xs" onClick={() => onModeChange("idle")}>
            取消
          </Button>
          <Button type="button" variant="default" size="xs" disabled={busy} onClick={onSetup}>
            {busy ? "正在生成密钥…" : "确认开启并生成恢复密钥"}
          </Button>
        </div>
      </div>
    );
  }

  if (mode === "unlock") {
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-xy-hairline bg-xy-surface-sunken p-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="password"
            className="min-w-[200px] flex-1"
            placeholder="输入你的端到端加密口令"
            aria-label="输入加密口令"
            autoComplete="current-password"
            value={passphrase}
            onChange={(e) => onPassphraseChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onUnlock();
            }}
          />
          <Button type="button" variant="default" size="xs" disabled={busy} onClick={onUnlock}>
            {busy ? "正在解锁…" : "解锁"}
          </Button>
          {hasRecoveryKey ? (
            <Button type="button" variant="link" size="xs" onClick={() => onModeChange("recovery")}>
              忘记口令？用恢复密钥
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  if (mode === "recovery") {
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-xy-hairline bg-xy-surface-sunken p-3 text-xs">
        <p className="m-0 text-xy-text-secondary">粘贴开启时保存的恢复密钥以重新解锁云端密文。</p>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="text"
            className="min-w-[220px] flex-1 font-mono"
            placeholder="XXXX-XXXX-XXXX-..."
            aria-label="输入恢复密钥"
            value={recoveryInput}
            onChange={(e) => onRecoveryInputChange(e.target.value)}
          />
          <Button type="button" variant="default" size="xs" disabled={busy} onClick={onUnlockByRecovery}>
            {busy ? "校验中…" : "使用恢复密钥解锁"}
          </Button>
          <Button type="button" variant="ghost" size="xs" onClick={() => onModeChange("unlock")}>
            返回口令解锁
          </Button>
        </div>
      </div>
    );
  }

  if (mode === "change-passphrase") {
    return (
      <div className="flex flex-col gap-2 rounded-xl border border-xy-hairline bg-xy-surface-sunken p-3 text-xs">
        <p className="m-0 text-xy-text-secondary">设置新的加密口令（至少 8 位），已有云端加密数据无需重新上传。</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Input
            type="password"
            placeholder="输入新的加密口令"
            aria-label="输入新的加密口令"
            autoComplete="new-password"
            value={passphrase}
            onChange={(e) => onPassphraseChange(e.target.value)}
          />
          <Input
            type="password"
            placeholder="再次确认新口令"
            aria-label="再次确认新口令"
            autoComplete="new-password"
            value={confirmPassphrase}
            onChange={(e) => onConfirmPassphraseChange(e.target.value)}
          />
        </div>
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" size="xs" onClick={() => onModeChange("idle")}>
            取消
          </Button>
          <Button type="button" variant="default" size="xs" disabled={busy} onClick={onChangePassphrase}>
            {busy ? "更新中…" : "保存新口令"}
          </Button>
        </div>
      </div>
    );
  }

  return null;
}

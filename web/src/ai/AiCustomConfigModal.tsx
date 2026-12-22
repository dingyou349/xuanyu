import { ConfirmDialog } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";
import { Icon } from "@/design/icons";
import { ArrowLeft, CircleAlert, Download, RotateCcw, ShieldCheck } from "lucide-react";
import { useId } from "react";
import type { CustomApiProfile, CustomApiProfiles, CustomModelSelection } from "../aiModelService";
import { GlassFormDialog } from "../components/GlassFormDialog";
import {
  ProviderBackupPanel,
  ProviderQuickStart,
  ProviderSidebarList,
} from "./custom-config/CustomConfigOverview";
import { urlOriginOf } from "./custom-config/presets";
import { ProviderEditor } from "./custom-config/ProviderEditor";
import { useCustomConfigModalState } from "./custom-config/useCustomConfigModalState";
import "./ai-provider-management.css";

type Props = {
  initial: CustomApiProfiles;
  currentSelection?: CustomModelSelection | null;
  currentModel?: string;
  compact?: boolean;
  light?: boolean;
  onClose: () => void;
  onSave: (profiles: CustomApiProfile[], selection?: CustomModelSelection) => void;
  onRecoverCorrupted?: () => Promise<boolean>;
  onResetCorrupted?: () => void;
  error?: string;
  notice?: string;
};

export function AiCustomConfigModal({
  initial,
  currentSelection = initial.selection,
  currentModel = currentSelection?.modelId,
  compact = false,
  light = false,
  onClose,
  onSave,
  onRecoverCorrupted,
  onResetCorrupted,
  error,
  notice,
}: Props) {
  const id = useId();
  const st = useCustomConfigModalState({
    initial,
    currentSelection,
    compact,
    onSave,
    onRecoverCorrupted,
  });

  return (
    <>
      <GlassFormDialog
        titleId={`${id}-title`}
        className={`ai-config-modal${light ? " wm-sheet" : ""}`}
        overlayClassName="ai-config-overlay"
        onClose={onClose}
        overlayRef={st.setOverlay}
        header={
          <>
            <header className="ai-provider-heading">
              {compact && st.editor && (
                <Button
                  ref={st.detailBack}
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="返回供应商列表"
                  title="返回供应商列表"
                  onClick={st.backToList}
                >
                  <ArrowLeft aria-hidden="true" />
                </Button>
              )}
              {compact && st.editor ? (
                <>
                  <span id={`${id}-title`} className="sr-only">
                    管理供应商
                  </span>
                  <h2 title={st.active?.name}>{st.active?.name || "供应商详情"}</h2>
                </>
              ) : (
                <h2 id={`${id}-title`}>管理供应商</h2>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-expanded={st.backupOpen}
                aria-controls={`${id}-backup`}
                onClick={() => {
                  st.setBackupOpen((value) => !value);
                  st.setBackupError("");
                }}
              >
                <Download size={14} aria-hidden="true" />
                备份/导入
              </Button>
              <Button type="button" variant="ghost" size="icon" aria-label="关闭 API 配置" title="关闭" onClick={onClose}>
                <Icon name="close" size={17} />
              </Button>
            </header>
            {st.backupOpen && (
              <ProviderBackupPanel
                id={id}
                profilesCount={st.profiles.length}
                storedSecretsCount={st.storedSecretsCount}
                backupImportText={st.backupImportText}
                backupError={st.backupError}
                onDownloadBackup={st.downloadBackup}
                onRequestWipeSecrets={() => st.setPendingConfirm("wipeSecrets")}
                onBackupImportTextChange={(v) => {
                  st.setBackupImportText(v);
                  st.setBackupError("");
                }}
                onFileImport={(event) => void st.handleFileImport(event)}
                onApplyBackupImport={st.applyBackupImport}
              />
            )}
            {(error || st.saveError) && (
              <div id={`${id}-error`} className="ai-provider-error" role="alert">
                <CircleAlert aria-hidden="true" />
                <span className="ai-provider-error-text">{error || st.saveError}</span>
                {error && (onRecoverCorrupted || onResetCorrupted) && (
                  <div className="ai-provider-actions">
                    {onRecoverCorrupted && (
                      <Button type="button" variant="outline" size="xs" loading={st.recovering} onClick={() => void st.handleRecover()}>
                        <RotateCcw size={12} aria-hidden="true" />
                        从本机备份恢复
                      </Button>
                    )}
                    {onResetCorrupted && (
                      <Button type="button" variant="ghost" size="xs" onClick={() => st.setPendingConfirm("reset")}>
                        重置损坏配置
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}
            {(notice || st.localNotice) && (
              <p className="ai-provider-notice" role="status">
                {st.localNotice || notice}
              </p>
            )}
          </>
        }
        footer={
          <div className="ai-config-actions">
            <p className="ai-provider-current" title={st.activeProfile ? `${st.activeProfile.name} · ${currentModel}` : undefined}>
              {st.activeProfile ? (
                <>
                  当前使用{" "}
                  <span>
                    {st.activeProfile.name}
                    {currentModel ? ` · ${currentModel}` : ""}
                  </span>
                </>
              ) : (
                <>
                  <ShieldCheck size={14} aria-hidden="true" />
                  {st.durableAvailable ? "安全保存在本机" : "配置保存在本机"}
                </>
              )}
              {st.isDirty && (
                <span className="ai-provider-dirty-dot" role="status">
                  {" "}
                  · 未保存
                </span>
              )}
            </p>
            <div className="ai-provider-save">
              <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                取消
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={!!error || st.verifyingActive} onClick={() => st.save(false)}>
                保存
              </Button>
              {st.editor && (
                <Button
                  type="button"
                  size="sm"
                  loading={st.verifyingActive}
                  disabled={!!error || (!st.canVerifyAndUse && !st.canUse)}
                  onClick={st.handlePrimaryUseClick}
                >
                  {st.verifyingActive
                    ? "正在验证连接…"
                    : st.verifiedProfileId === st.active?.id && st.canUse
                      ? "保存并使用"
                      : "验证并开始使用"}
                </Button>
              )}
            </div>
          </div>
        }
      >
        <div className="ai-provider-layout">
          {st.showList && (
            <ProviderSidebarList
              profilesCount={st.profiles.length}
              foundProfiles={st.foundProfiles}
              profileQuery={st.profileQuery}
              editingId={st.editingId}
              currentSelection={currentSelection}
              editor={st.editor}
              compact={compact}
              error={error}
              addButtonRef={st.addButton}
              listRef={st.list}
              selectedRowRef={st.selectedRow}
              onAddProvider={() => st.addProvider()}
              onProfileQueryChange={st.setProfileQuery}
              onEditProvider={st.editProvider}
            />
          )}
          {st.showQuickStart && (
            <ProviderQuickStart
              error={error}
              scanningLocal={st.scanningLocal}
              localScanHint={st.localScanHint}
              quickPasteText={st.quickPasteText}
              quickPasteError={st.quickPasteError}
              onAddProvider={st.addProvider}
              onAddProtocolProvider={st.addProtocolProvider}
              onScanLocalEngines={() => void st.scanLocalEngines()}
              onOAuthError={st.setSaveError}
              onQuickPasteTextChange={(v) => {
                st.setQuickPasteText(v);
                st.setQuickPasteError("");
              }}
              onAddFromQuickPaste={st.addProviderFromQuickPaste}
            />
          )}
          {st.editor && st.active && (
            <ProviderEditor
              key={st.active.id}
              profile={st.active}
              nameRef={st.providerName}
              endpointRef={st.endpointInput}
              apiKeyRef={st.apiKeyInput}
              savedConfig={initial.profiles.find((p) => p.id === st.active!.id)?.config}
              draftTelemetry={st.draftTelemetry}
              initialOrigin={urlOriginOf(initial.profiles.find((p) => p.id === st.active!.id)?.config.endpoint ?? "")}
              currentModel={st.active.id === currentSelection?.providerId ? currentModel : undefined}
              invalidField={st.invalid?.providerId === st.active.id ? st.invalid.field : undefined}
              errorId={`${id}-error`}
              manualModel={st.manualModels.get(st.active.id) ?? ""}
              onManualModelChange={(value) =>
                st.setManualModels((current) => new Map(current).set(st.active!.id, value))
              }
              verifyActionRef={st.verifyActionRef}
              onVerifyingChange={st.setVerifyingActive}
              onVerifiedChange={(ok) => st.setVerifiedProfileId(ok ? st.active!.id : null)}
              onQuickSaveProfile={(updated) => st.save(true, updated)}
              onSkipVerifySave={() => st.save(true)}
              onChange={st.updateProvider}
              onRemove={() => {
                if (st.active) st.setPendingConfirm("remove");
              }}
            />
          )}
        </div>
      </GlassFormDialog>
      <ConfirmDialog
        open={st.pendingConfirm !== null}
        title={
          st.pendingConfirm === "reset"
            ? "重置损坏配置"
            : st.pendingConfirm === "wipeSecrets"
              ? "清空全部本机密钥"
              : "删除供应商"
        }
        description={
          st.pendingConfirm === "reset"
            ? "确认重置损坏的供应商配置并重新开始？"
            : st.pendingConfirm === "wipeSecrets"
              ? "将立即清除你在本机保存的全部个人密钥与自定义请求头，避免他人使用此设备时误用；供应商名称、地址与模型列表会保留。"
              : "确认删除此供应商及其本机密钥？点击保存后生效。"
        }
        confirmLabel={
          st.pendingConfirm === "reset"
            ? "确认重置"
            : st.pendingConfirm === "wipeSecrets"
              ? "确认清空密钥"
              : "确认删除"
        }
        onCancel={() => st.setPendingConfirm(null)}
        onConfirm={() => {
          const action = st.pendingConfirm;
          st.setPendingConfirm(null);
          if (action === "reset") onResetCorrupted?.();
          else if (action === "wipeSecrets") st.confirmWipeSecrets();
          else if (action === "remove") st.confirmRemoveProvider();
        }}
      />
    </>
  );
}

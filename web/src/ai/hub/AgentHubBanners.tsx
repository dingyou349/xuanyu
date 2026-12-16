import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToastNotice } from "@/components/shared/ToastHost";
import type { SkillPack } from "../skillPacks";
import type { SlashHelpEntry } from "./hubSlashCommands";
import type { ComputePhaseStatus } from "./useHubTechniqueComputation";
import styles from "./agent-hub.module.css";

export interface AgentHubBannersProps {
  switchNotification: string | null;
  actionFeedback: string;
  errorAlert: string;
  commandNotice?: string;
  onConsumeCommandNotice?: () => void;
  helpEntries?: SlashHelpEntry[] | null;
  onCloseHelp?: () => void;
  onPickCommand?: (cmdText: string) => void;
  unsentDraftRecovery?: string;
  onRecoverUnsentDraft?: () => void;
  retryPreview?: { modelLabel: string } | null;
  onConfirmRetry?: () => void;
  onCancelRetry?: () => void;
  initStyleDraft?: string | null;
  initServerModelNote?: string;
  onAdoptStyleDraft?: (draft: string) => void;
  onDismissStyleDraft?: () => void;
  autoCompacting?: boolean;
  onCancelAutoCompact?: () => void;
  compactNotice?: string;
  onDismissCompactNotice?: () => void;
  compactReminder?: boolean;
  compactDisabled?: boolean;
  onCompactNow?: () => void;
  onDismissCompactReminder?: () => void;
  serverModelUnavailableReason?: string;
  serverUncertainty?: string;
  onDismissServerUncertainty?: () => void;
  bundlePrompt: { name: string; text: string } | null;
  pendingSkill: { pack: SkillPack; sourceSig: string } | null;
  needsModelReselect?: boolean;
  singleStatus?: ComputePhaseStatus;
  pairStatus?: ComputePhaseStatus;
  directedError?: string;
  sourceError?: string;
  onStopSingle?: () => void;
  onRetrySingle?: () => void;
  onStopPair?: () => void;
  onRetryPair?: () => void;
  onRetryDirected?: () => void;
  onOpenSettings?: () => void;
  onDismissSwitch: () => void;
  onDismissAction: () => void;
  onDismissError: () => void;
  onClearBundle: () => void;
  onCancelSkill: () => void;
}

export function AgentHubBanners({
  switchNotification,
  actionFeedback,
  errorAlert,
  commandNotice = "",
  onConsumeCommandNotice,
  helpEntries = null,
  onCloseHelp,
  onPickCommand,
  unsentDraftRecovery = "",
  onRecoverUnsentDraft,
  retryPreview = null,
  onConfirmRetry,
  onCancelRetry,
  initStyleDraft = null,
  initServerModelNote = "",
  onAdoptStyleDraft,
  onDismissStyleDraft,
  autoCompacting = false,
  onCancelAutoCompact,
  compactNotice = "",
  onDismissCompactNotice,
  compactReminder = false,
  compactDisabled = false,
  onCompactNow,
  onDismissCompactReminder,
  serverModelUnavailableReason = "",
  serverUncertainty = "",
  onDismissServerUncertainty,
  bundlePrompt,
  pendingSkill,
  needsModelReselect = false,
  singleStatus = "idle",
  pairStatus = "idle",
  directedError = "",
  sourceError = "",
  onStopSingle,
  onRetrySingle,
  onStopPair,
  onRetryPair,
  onRetryDirected,
  onOpenSettings,
  onDismissSwitch,
  onDismissAction,
  onDismissError,
  onClearBundle,
  onCancelSkill,
}: AgentHubBannersProps) {
  return (
    <>
      {switchNotification && (
        <div className={styles.switchBanner} role="status">
          <span>{switchNotification}</span>
          <Button type="button" variant="ghost" size="icon-xs" aria-label="关闭提示" onClick={onDismissSwitch}>
            <X className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      )}

      {actionFeedback && (
        <div
          className={styles.switchBanner}
          role="status"
          aria-label={actionFeedback.includes("模型请求") ? "多技法发送预览" : undefined}
        >
          <span>{actionFeedback}</span>
          <Button type="button" variant="ghost" size="icon-xs" aria-label="关闭提示" onClick={onDismissAction}>
            <X className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      )}

      {onConsumeCommandNotice && (
        <ToastNotice message={commandNotice} tone="danger" onConsumed={onConsumeCommandNotice} />
      )}

      {helpEntries && helpEntries.length > 0 && (
        <section
          className="flex flex-col gap-1.5 rounded-lg border border-xy-hairline bg-xy-surface-raised p-3 text-xs"
          aria-label="斜杠命令帮助"
        >
          <div className="flex items-center justify-between gap-2">
            <strong className="text-xy-text">斜杠命令帮助</strong>
            {onCloseHelp && (
              <Button type="button" variant="ghost" size="icon-xs" aria-label="关闭命令帮助" onClick={onCloseHelp}>
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            )}
          </div>
          {helpEntries.map((item) => (
            <div key={item.name} className="flex flex-col gap-0.5 border-t border-xy-hairline pt-1">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="h-auto justify-start px-1 py-0.5 font-medium text-xy-text"
                onClick={() => onPickCommand?.(`/${item.name}`)}
              >
                /{item.name} · {item.label}
              </Button>
              <span className="text-xy-text-secondary">{item.help}</span>
              {!item.available && item.why && (
                <span className="text-xy-warning">{item.why}</span>
              )}
            </div>
          ))}
        </section>
      )}

      {initStyleDraft && (
        <section
          className="flex flex-col gap-2 rounded-lg border border-xy-hairline bg-xy-surface-raised p-3 text-xs"
          aria-label="个人口径草稿预览"
        >
          <div className="flex items-center justify-between gap-2">
            <strong className="text-xy-text">个人口径草稿</strong>
            {onDismissStyleDraft && (
              <Button type="button" variant="ghost" size="icon-xs" aria-label="关闭草稿" onClick={onDismissStyleDraft}>
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            )}
          </div>
          {initServerModelNote && <p className="text-xy-text-secondary">{initServerModelNote}</p>}
          <pre className="whitespace-pre-wrap text-xy-text-secondary">{initStyleDraft}</pre>
          <div className="flex items-center gap-2">
            {onAdoptStyleDraft && (
              <Button type="button" variant="default" size="xs" onClick={() => onAdoptStyleDraft(initStyleDraft)}>
                采用个人口径
              </Button>
            )}
            {onDismissStyleDraft && (
              <Button type="button" variant="ghost" size="xs" onClick={onDismissStyleDraft}>
                丢弃草稿
              </Button>
            )}
          </div>
        </section>
      )}

      {autoCompacting && (
        <div className={styles.switchBanner} role="status">
          <span>正在精简较早对话…</span>
          {onCancelAutoCompact && (
            <Button type="button" variant="ghost" size="xs" onClick={onCancelAutoCompact}>
              取消精简
            </Button>
          )}
        </div>
      )}

      {compactNotice && (
        <div className={styles.switchBanner} role="status">
          <span>{compactNotice}</span>
          {onDismissCompactNotice && (
            <Button type="button" variant="ghost" size="icon-xs" aria-label="关闭精简提示" onClick={onDismissCompactNotice}>
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>
      )}

      {compactReminder && (
        <div className={styles.switchBanner} role="status">
          <span>当前对话已较长，可压缩较早内容以节省上下文。</span>
          {onCompactNow && (
            <Button type="button" variant="ghost" size="xs" disabled={compactDisabled} onClick={onCompactNow}>
              压缩当前对话
            </Button>
          )}
          {onDismissCompactReminder && (
            <Button type="button" variant="ghost" size="xs" onClick={onDismissCompactReminder}>
              关闭压缩提醒
            </Button>
          )}
        </div>
      )}

      {serverModelUnavailableReason && (
        <div className={styles.switchBanner} role="status">
          <span>{serverModelUnavailableReason}</span>
        </div>
      )}

      {serverUncertainty && (
        <div className={styles.switchBanner} role="alert">
          <span>{serverUncertainty}</span>
          {onDismissServerUncertainty && (
            <Button type="button" variant="ghost" size="icon-xs" aria-label="关闭不确定提示" onClick={onDismissServerUncertainty}>
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          )}
        </div>
      )}

      {errorAlert && (
        <div className={styles.switchBanner}>
          <span role="alert">{errorAlert}</span>
          {errorAlert.startsWith("双盘计算失败") && pairStatus !== "stopped" && onRetryPair && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              aria-label="重试双盘计算"
              onClick={() => {
                onDismissError();
                onRetryPair();
              }}
            >
              重试双盘计算
            </Button>
          )}
          <Button type="button" variant="ghost" size="icon-xs" aria-label="关闭生成错误提示" onClick={onDismissError}>
            <X className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      )}

      {unsentDraftRecovery && onRecoverUnsentDraft && (
        <div className={styles.switchBanner} role="status">
          <span>有未发出的补充或草稿</span>
          <Button type="button" variant="outline" size="xs" onClick={onRecoverUnsentDraft}>
            放回输入框
          </Button>
        </div>
      )}

      {retryPreview && onConfirmRetry && (
        <div className={styles.switchBanner} role="status">
          <span>将使用 {retryPreview.modelLabel} 重新发送本轮（可能再次计入用量）</span>
          <div className="flex items-center gap-1.5">
            <Button type="button" variant="default" size="xs" onClick={onConfirmRetry}>
              确认重试
            </Button>
            {onCancelRetry && (
              <Button type="button" variant="ghost" size="xs" onClick={onCancelRetry}>
                取消
              </Button>
            )}
          </div>
        </div>
      )}

      {bundlePrompt && (
        <div className={styles.switchBanner} role="status">
          <span>组合指令已启用：{bundlePrompt.name}</span>
          <Button type="button" variant="ghost" size="xs" onClick={onClearBundle}>
            停用组合指令
          </Button>
        </div>
      )}

      {needsModelReselect && (
        <div className={styles.switchBanner} role="status">
          <span>当前所选自定义模型已移除，请重新选择已保存的供应商模型。</span>
          {onOpenSettings && (
            <Button type="button" variant="ghost" size="xs" onClick={onOpenSettings}>
              选择模型
            </Button>
          )}
        </div>
      )}

      {pendingSkill && (
        <div className={styles.switchBanner} role="status">
          <span>已准备技能：{pendingSkill.pack.name}（将随本轮发送）</span>
          <Button type="button" variant="ghost" size="xs" onClick={onCancelSkill}>
            取消技能
          </Button>
        </div>
      )}

      {sourceError && (
        <div className={styles.switchBanner} role="alert">
          <span>{sourceError}</span>
        </div>
      )}

      {directedError && (
        <div className={styles.switchBanner} role="alert">
          <span>{directedError}</span>
          {onRetryDirected && (
            <Button type="button" variant="ghost" size="xs" aria-label="重试星运计算" onClick={onRetryDirected}>
              重试星运计算
            </Button>
          )}
        </div>
      )}

      {singleStatus === "computing" && onStopSingle && (
        <div className={styles.switchBanner} role="status">
          <span>正在按所选命盘计算技法…</span>
          <Button type="button" variant="ghost" size="xs" aria-label="停止命盘技法计算" onClick={onStopSingle}>
            停止计算
          </Button>
        </div>
      )}

      {singleStatus === "stopped" && onRetrySingle && (
        <div className={styles.switchBanner} role="status">
          <span>已停止自动计算，可手动重试。</span>
          <Button type="button" variant="ghost" size="xs" aria-label="重试命盘技法计算" onClick={onRetrySingle}>
            重试计算
          </Button>
        </div>
      )}

      {singleStatus === "timeout" && onRetrySingle && (
        <div className={styles.switchBanner} role="status">
          <span>部分技法计算超过 30 秒，已保留当前可确认结果。</span>
          <Button type="button" variant="ghost" size="xs" aria-label="重试命盘技法计算" onClick={onRetrySingle}>
            重试计算
          </Button>
        </div>
      )}

      {pairStatus === "computing" && onStopPair && (
        <div className={styles.switchBanner} role="status">
          <span>正在按两人的生辰分别计算所选技法…</span>
          <Button type="button" variant="ghost" size="xs" aria-label="停止双盘技法计算" onClick={onStopPair}>
            停止双盘计算
          </Button>
        </div>
      )}

      {pairStatus === "stopped" && onRetryPair && (
        <div className={styles.switchBanner} role="status">
          <span>已停止双盘自动计算。</span>
          <Button type="button" variant="ghost" size="xs" aria-label="重试双盘计算" onClick={onRetryPair}>
            重试双盘计算
          </Button>
        </div>
      )}

      {pairStatus === "timeout" && onRetryPair && (
        <div className={styles.switchBanner} role="status">
          <span>双盘技法计算超过 30 秒，已保留当前可确认结果。</span>
          <Button type="button" variant="ghost" size="xs" aria-label="重试双盘计算" onClick={onRetryPair}>
            重试双盘计算
          </Button>
        </div>
      )}
    </>
  );
}

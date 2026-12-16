import { useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent, type RefObject } from "react";
import { AtSign, AudioLines, Paperclip, Send, Square, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { AiMode, CustomApiProfile, CustomModelSelection, ThinkingLevel } from "../../aiModelService";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import type { UserProfile } from "../../profile/profileManager";
import type { AskMode } from "../AiAgentModeMenu";
import {
  buildComposerMentionCandidates, findComposerMentionQuery, insertComposerMention, mentionToken,
  type ComposerMentionCandidate,
} from "../composerMentions";
import { findCommand } from "../commands";
import { parseSlashInput } from "../commandSupport";
import type { PairSourceOption } from "../pairSources";
import type { AgentTurnExecutionMode } from "../agent/types";
import { TrialChallenge } from "../TrialChallenge";
import { AiVoiceMicButton } from "../voice/AiVoiceMicButton";
import { CompanionComposerTools } from "../companion/CompanionComposerTools";
import { AgentComposerModelBar } from "./AgentComposerModelBar";
import { buildComposerSlashCandidates } from "./hubSlashCommands";
import { MobileCapsuleComposer } from "./MobileCapsuleComposer";
import styles from "./agent-hub.module.css";

export interface AttachedTextNote { name: string; content: string; }

export interface ComposerMobileExtras {
  selfProfile?: UserProfile | null; partnerProfile?: UserProfile | null; activeTechniqueCount?: number; hasLiveChart?: boolean;
  onOpenProfileModal?: () => void; onOpenTechniqueModal?: () => void; onOpenSettings?: () => void; onOpenVoiceOrb?: () => void;
}

interface AgentComposerProps {
  value: string; onChange: (value: string) => void; busy: boolean; executionMode: AgentTurnExecutionMode;
  aiMode: AiMode; activeModelLabel: string; serverModels: string[]; activeServerModel: string;
  serverProviderLabel?: string; serverCatalogMessage?: string;
  onFollowServerDefault?: () => void; onRefreshServerModels?: () => void;
  customProfiles: CustomApiProfile[]; customSelection: CustomModelSelection | null;
  activeModelId?: string; thinkingLevel?: ThinkingLevel;
  onThinkingChange?: (level: ThinkingLevel) => void;
  signedIn: boolean; trialAvailable: boolean; hasSource: boolean; mountedTechniques: string[];
  askMode?: AskMode; onAskModeChange?: (mode: AskMode) => void; onOpenCommandHelp?: () => void; onNewChat?: () => void; onOpenTaskCenter?: () => void;
  steering?: { active: boolean; pending: boolean; onSubmit: (text: string) => boolean };
  openingMinimal?: boolean;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  trialProps?: { active: boolean; requiresTurnstile: boolean; siteKey: string; dailyLimit: number; challengeVersion: number; onToken: (token: string | null) => void };
  pairChoices?: PairSourceOption[]; activeChartName?: string;
  attachment: AttachedTextNote | null; sendBlockedReason?: string; onAttachmentChange: (next: AttachedTextNote | null) => void;
  onSelectServerModel: (model: string) => void; onSelectCustomModel: (selection: CustomModelSelection) => void;
  onOpenModelConfig: () => void; onOpenAuth: () => void; onSubmit: (text?: string) => void; onStop: () => void;
  mobileExtras?: ComposerMobileExtras;
}

export function AgentComposer({
  value, onChange, busy, executionMode, aiMode, activeModelLabel, serverModels, activeServerModel,
  serverProviderLabel, serverCatalogMessage, onFollowServerDefault, onRefreshServerModels,
  customProfiles, customSelection, activeModelId = "", thinkingLevel = "default", onThinkingChange,
  signedIn, trialAvailable, hasSource, mountedTechniques, askMode, onAskModeChange, onOpenCommandHelp, onNewChat, onOpenTaskCenter, steering, openingMinimal = false, inputRef, trialProps, pairChoices = [], activeChartName, attachment, sendBlockedReason,
  onAttachmentChange, onSelectServerModel, onSelectCustomModel, onOpenModelConfig, onOpenAuth, onSubmit, onStop, mobileExtras,
}: AgentComposerProps) {
  const isPhone = useMediaQuery("(max-width: 767px)");
  const internalRef = useRef<HTMLTextAreaElement>(null);
  const textareaRef = inputRef ?? internalRef;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const composingRef = useRef(false);
  const [caret, setCaret] = useState(0);
  const [mentionIdx, setMentionIdx] = useState(0);
  const [mentionDismissed, setMentionDismissed] = useState(false);
  const [composerInteracted, setComposerInteracted] = useState(false);

  const parsedSlash = useMemo(() => parseSlashInput(value), [value]);
  const slashCommandWhileBusy = Boolean(parsedSlash && findCommand(parsedSlash.name)?.allowWhileSending) || value.trim() === "/";
  const isCommandInput = Boolean(parsedSlash) || value.trim() === "/";
  const isLocalSlash =
    isCommandInput &&
    !(
      parsedSlash &&
      /^(compact|压缩|init|口径|多模型|bestof|审阅|review|编排|orchestrate|plan|计划|tools|只读工具|流年|liunian|合盘|hepan|synastry|简报|brief)$/i.test(
        parsedSlash.name,
      )
    );

  const mentionMatch = useMemo(
    () => (mentionDismissed ? null : findComposerMentionQuery(value, caret)),
    [value, caret, mentionDismissed],
  );

  const mentionCandidates = useMemo(() => {
    if (!mentionMatch) return [];
    return buildComposerMentionCandidates(mentionMatch.query, {
      hasSource,
      selectedTechniques: mountedTechniques,
    }).items.slice(0, 12);
  }, [mentionMatch, hasSource, mountedTechniques]);

  const slashCandidates = useMemo(
    () => buildComposerSlashCandidates({ value, hasSource, pairChoices, activeChartName }),
    [activeChartName, hasSource, pairChoices, value],
  );

  const applyMention = (item: ComposerMentionCandidate) => {
    if (!mentionMatch) return;
    const token = mentionToken(item);
    const end = mentionMatch.start + 1 + mentionMatch.query.length;
    const next = insertComposerMention(value, mentionMatch.start, end, token);
    onChange(next.text);
    setCaret(next.caret);
    setMentionIdx(0);
    setMentionDismissed(true);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(next.caret, next.caret);
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (composingRef.current || event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    if (mentionMatch && mentionCandidates.length > 0) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setMentionIdx((prev) => (prev + 1) % mentionCandidates.length);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setMentionIdx((prev) => (prev - 1 + mentionCandidates.length) % mentionCandidates.length);
        return;
      }
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        const chosen = mentionCandidates[mentionIdx] ?? mentionCandidates[0];
        if (chosen) applyMention(chosen);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setMentionDismissed(true);
        return;
      }
    }

    if (event.key === "Enter") {
      if (steering?.active && !isCommandInput) {
        if ((event.ctrlKey || event.metaKey) && !event.shiftKey) {
          event.preventDefault();
          if (value.trim() && !steering.pending) {
            steering.onSubmit(value);
            requestAnimationFrame(() => textareaRef.current?.focus());
          }
        }
        return;
      }
      if (!event.shiftKey) {
        event.preventDefault();
        const canSubmitNow = (!busy || slashCommandWhileBusy) && !sendBlockedReason && value.trim();
        if (canSubmitNow) {
          onSubmit();
        }
      }
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const raw = await file.text();
      onAttachmentChange({
        name: file.name,
        content: raw.slice(0, 24000),
      });
    } catch {
      // Ignore unreadable file gracefully
    }
  };

  const triggerAtMention = () => {
    const el = textareaRef.current;
    const pos = el?.selectionStart ?? value.length;
    const prefix = pos > 0 && !/\s/.test(value[pos - 1]) ? " @" : "@";
    const nextText = `${value.slice(0, pos)}${prefix}${value.slice(pos)}`;
    const nextPos = pos + prefix.length;
    setMentionDismissed(false);
    setMentionIdx(0);
    onChange(nextText);
    setCaret(nextPos);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(nextPos, nextPos);
    });
  };

  const canSubmitNow = Boolean(
    value.trim() &&
      (slashCommandWhileBusy ||
        (!sendBlockedReason && !(!isLocalSlash && aiMode === "custom" && customProfiles.length > 0 && !customSelection))),
  );

  const fileInputEl = (
    <Input ref={fileInputRef} type="file" accept=".txt,.md,.json" aria-label="上传参考文本" className="sr-only" onChange={(e) => { void handleFileChange(e); }} />
  );
  const trialEl = trialProps && trialProps.active && trialProps.requiresTurnstile && trialProps.siteKey && composerInteracted ? (
    <div className="px-2 pb-1">
      <TrialChallenge key={trialProps.challengeVersion} siteKey={trialProps.siteKey} dailyLimit={trialProps.dailyLimit} onToken={trialProps.onToken} />
    </div>
  ) : null;
  const menusEl = (
    <>
      {slashCandidates.length > 0 && (
        <div className={styles.mentionMenu} role="listbox" aria-label="斜杠命令与参数补全">
          {slashCandidates.map((item) => (
            <Button key={item.key} type="button" variant="ghost" size="xs" role="option" aria-selected={false} className={styles.mentionRow} disabled={item.disabled}
              onClick={() => { onChange(item.insert); requestAnimationFrame(() => textareaRef.current?.focus()); }}>
              <span className="truncate font-medium">{item.label}</span>
              {item.hint && <span className="shrink-0 text-[11px] text-xy-text-muted">{item.hint}</span>}
            </Button>
          ))}
        </div>
      )}
      {mentionMatch && mentionCandidates.length > 0 && (
        <div className={styles.mentionMenu} role="listbox" aria-label="引用术数与分段">
          {mentionCandidates.map((item, idx) => (
            <Button key={item.id} type="button" variant={idx === mentionIdx ? "secondary" : "ghost"} size="xs" role="option" aria-selected={idx === mentionIdx}
              className={styles.mentionRow} disabled={!item.available} onClick={() => applyMention(item)}>
              <span className="truncate font-medium">@{item.label}</span>
              <span className="shrink-0 text-[11px] text-xy-text-muted">{item.available ? item.group : item.why}</span>
            </Button>
          ))}
        </div>
      )}
    </>
  );

  if (isPhone) {
    return (
      <div className={styles.composerShell}>
        <div className="relative mx-auto w-full max-w-[720px]">
          {menusEl}
          {fileInputEl}
          {trialEl}
          <MobileCapsuleComposer
            value={value}
            onChange={(next) => { setComposerInteracted(true); setMentionDismissed(false); setMentionIdx(0); onChange(next); }}
            busy={busy} canSubmit={canSubmitNow} steeringActive={steering?.active} steeringPending={steering?.pending}
            isCommandInput={isCommandInput} sendBlockedReason={sendBlockedReason} textareaRef={textareaRef} composingRef={composingRef}
            attachment={attachment} onAttachmentChange={onAttachmentChange} aiMode={aiMode} activeModelLabel={activeModelLabel}
            thinkingLevel={thinkingLevel} onThinkingChange={onThinkingChange}
            selfProfile={mobileExtras?.selfProfile} partnerProfile={mobileExtras?.partnerProfile}
            activeTechniqueCount={mobileExtras?.activeTechniqueCount} hasLiveChart={mobileExtras?.hasLiveChart}
            onTriggerAtMention={triggerAtMention} onTriggerFileUpload={() => fileInputRef.current?.click()}
            onOpenModelConfig={onOpenModelConfig} onOpenProfileModal={mobileExtras?.onOpenProfileModal}
            onOpenTechniqueModal={mobileExtras?.onOpenTechniqueModal} onOpenSettings={mobileExtras?.onOpenSettings}
            onOpenCommandHelp={onOpenCommandHelp} onOpenVoiceOrb={mobileExtras?.onOpenVoiceOrb}
            onCaretChange={setCaret} onKeyDown={handleKeyDown} onFocus={() => setComposerInteracted(true)}
            onSubmit={() => onSubmit()}
            onSubmitSteering={steering ? () => { steering.onSubmit(value); requestAnimationFrame(() => textareaRef.current?.focus()); } : undefined}
            onStop={onStop}
          />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.composerShell}>
      <div className={styles.composerInner}>
        {menusEl}

        {attachment && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-xy-hairline bg-xy-surface-sunken px-2.5 py-1 text-xs">
            <span className="truncate text-xy-text-secondary">
              已附带参考文本：{attachment.name}（{attachment.content.length} 字）
            </span>
            <Button type="button" variant="ghost" size="icon-xs" aria-label="移除参考文本" onClick={() => onAttachmentChange(null)}>
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        )}

        <Textarea
          ref={textareaRef}
          aria-label={steering?.active ? "补充要求" : "输入研判问题"}
          className={`${styles.composerTextarea} min-h-12 max-h-42 resize-none border-0 bg-transparent px-1 py-0.5 shadow-none focus-visible:ring-0`}
          placeholder={steering?.active ? "补充本轮研判要求…" : "有什么想聊的？直接用平常的话问就好，也可输入 @ 指定盘面…"}
          value={value}
          onFocus={() => setComposerInteracted(true)}
          onChange={(e) => {
            setComposerInteracted(true); setMentionDismissed(false); setMentionIdx(0);
            onChange(e.target.value); setCaret(e.target.selectionStart ?? e.target.value.length);
          }}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? e.currentTarget.value.length)}
          onCompositionStart={() => { composingRef.current = true; }}
          onCompositionEnd={() => { composingRef.current = false; }}
          onKeyDown={handleKeyDown}
        />

        {fileInputEl}
        {trialEl}

        <div className={styles.composerFooter}>
          <div className={styles.composerTools}>
            <Button type="button" variant="ghost" size="xs" aria-label="引用术数" className="px-2" title="输入 @ 引用特定术数" onClick={triggerAtMention}>
              <AtSign className="size-3.5" aria-hidden="true" /><span>引用</span>
            </Button>
            <Button type="button" variant="ghost" size="xs" aria-label="附加参考文本" className="px-2" title="上传 txt / md / json 参考文本" onClick={() => fileInputRef.current?.click()}>
              <Paperclip className="size-3.5" aria-hidden="true" /><span>参考文本</span>
            </Button>
            {!openingMinimal && <CompanionComposerTools onAttachNote={(note) => onAttachmentChange(note)} />}

            <AgentComposerModelBar
              executionMode={executionMode} aiMode={aiMode} activeModelLabel={activeModelLabel}
              serverModels={serverModels} activeServerModel={activeServerModel}
              serverProviderLabel={serverProviderLabel} serverCatalogMessage={serverCatalogMessage}
              onFollowServerDefault={onFollowServerDefault} onRefreshServerModels={onRefreshServerModels}
              customProfiles={customProfiles} customSelection={customSelection} activeModelId={activeModelId}
              thinkingLevel={thinkingLevel} onThinkingChange={onThinkingChange} signedIn={signedIn} trialAvailable={trialAvailable}
              onSelectServerModel={onSelectServerModel} onTrialInteract={() => setComposerInteracted(true)}
              onSelectCustomModel={onSelectCustomModel} onOpenModelConfig={onOpenModelConfig} onOpenAuth={onOpenAuth}
              askMode={askMode} onAskModeChange={onAskModeChange} onOpenCommandHelp={onOpenCommandHelp}
              onNewChat={onNewChat} onOpenTaskCenter={onOpenTaskCenter}
            />
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {!busy && (
              <AiVoiceMicButton disabled={busy} onAppendText={(spoken) => onChange(value.trim() ? `${value.trim()} ${spoken}` : spoken)} />
            )}
            {!busy && !value.trim() && mobileExtras?.onOpenVoiceOrb && (
              <Button type="button" variant="ghost" size="icon-xs" aria-label="开启语音对话" title="语音对话" onClick={mobileExtras.onOpenVoiceOrb}>
                <AudioLines className="size-3.5" aria-hidden="true" />
              </Button>
            )}
            {steering?.active && (
              <span className="text-[11px] text-xy-text-muted" role="status">
                {steering.pending ? "补充已提交，等待下一步" : "补充将用于下一步研判"}
              </span>
            )}
            {busy && (
              <Button type="button" variant="destructive" size="sm" aria-label="停止生成" onClick={onStop}>
                <Square className="size-3.5" aria-hidden="true" /><span>停止</span>
              </Button>
            )}
            {steering?.active && !isCommandInput ? (
              <Button type="button" variant="default" size="sm" aria-label="提交补充" disabled={!value.trim() || steering.pending}
                onClick={() => { steering.onSubmit(value); requestAnimationFrame(() => textareaRef.current?.focus()); }}>
                <Send className="size-3.5" aria-hidden="true" /><span>提交补充</span>
              </Button>
            ) : (!busy || slashCommandWhileBusy) && (
              <Button type="button" variant="default" size="sm" className={styles.composerSendBtn} aria-label="发送消息"
                title={sendBlockedReason || "发送消息"} disabled={!canSubmitNow} onClick={() => onSubmit()}>
                <Send className="size-3.5" aria-hidden="true" /><span>发送</span>
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

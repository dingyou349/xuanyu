import { useState } from "react";
import { AtSign, Compass, MoreHorizontal, Paperclip, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { AiMode, CustomApiProfile, CustomModelSelection, ThinkingLevel } from "../../aiModelService";
import { ASK_MODES, ASK_MODE_DESCRIPTIONS, type AskMode } from "../AiAgentModeMenu";
import { ChatGPTReasoningSelector } from "../ChatGPTReasoningSelector";
import { readModelRouting, updateModelRoute } from "../modelRouting";
import {
  getModelUpstreamMetadata,
  rememberModelThinkingLevel,
  resolveModelReasoningSupport,
  useUpstreamModelMetaVersion,
} from "../providerTelemetry";
import { CompanionComposerTools } from "../companion/CompanionComposerTools";
import type { AttachedTextNote } from "./AgentComposer";
import styles from "./agent-hub.module.css";

export interface ComposerToolsBarProps {
  aiMode: AiMode;
  customProfiles: CustomApiProfile[];
  customSelection: CustomModelSelection | null;
  activeModelId?: string;
  activeServerModel?: string;
  activeModelLabel?: string;
  thinkingLevel?: ThinkingLevel;
  onThinkingChange?: (level: ThinkingLevel) => void;
  askMode?: AskMode;
  onAskModeChange?: (mode: AskMode) => void;
  openingMinimal?: boolean;
  onTriggerAtMention: () => void;
  onTriggerFileUpload: () => void;
  onAttachNote: (note: AttachedTextNote) => void;
  onOpenCommandHelp?: () => void;
  onNewChat?: () => void;
  onOpenTaskCenter?: () => void;
}

/**
 * Left tool cluster inside the ChatGPT-style floating capsule composer:
 * [+] attachment/mention menu, ask-mode pill, ChatGPT-style reasoning effort menu, and overflow actions.
 */
export function ComposerToolsBar({
  aiMode,
  customProfiles,
  customSelection,
  activeModelId = "",
  activeServerModel = "",
  activeModelLabel = "",
  thinkingLevel = "default",
  onThinkingChange,
  askMode = "chat",
  onAskModeChange,
  openingMinimal = false,
  onTriggerAtMention,
  onTriggerFileUpload,
  onAttachNote,
  onOpenCommandHelp,
  onNewChat,
  onOpenTaskCenter,
}: ComposerToolsBarProps) {
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [askModePopoverOpen, setAskModePopoverOpen] = useState(false);
  const [morePopoverOpen, setMorePopoverOpen] = useState(false);
  const [, setRoutingTick] = useState(0);

  useUpstreamModelMetaVersion();
  const activeProf = customProfiles.find((p) => p.id === customSelection?.providerId);
  const modelForSupport =
    aiMode === "server"
      ? activeModelId || activeServerModel || ""
      : activeModelId || activeProf?.config.model || "";
  const routing = readModelRouting();
  const effectiveLevel =
    aiMode === "custom"
      ? (routing.valid ? routing.state.routes.final?.thinkingLevel : undefined) || thinkingLevel
      : thinkingLevel;
  const upstreamMeta =
    aiMode === "custom" && activeProf && modelForSupport
      ? getModelUpstreamMetadata(activeProf.id, modelForSupport)
      : undefined;
  const reasoningSupport = modelForSupport
    ? aiMode === "custom"
      ? resolveModelReasoningSupport(
          modelForSupport,
          activeProf?.config.providerPreset || "custom",
          upstreamMeta,
          activeProf?.config.endpoint,
        )
      : resolveModelReasoningSupport(modelForSupport, "server")
    : null;

  const commitThinkingLevel = (level: ThinkingLevel) => {
    if (aiMode === "custom") {
      updateModelRoute("final", { thinkingLevel: level === "default" ? null : level });
      setRoutingTick((n) => n + 1);
    }
    if (modelForSupport) {
      rememberModelThinkingLevel(aiMode === "server" ? "server" : activeProf?.id, modelForSupport, level);
    }
    onThinkingChange?.(level);
  };

  return (
    <div className={styles.composerTools}>
      <Popover open={plusMenuOpen} onOpenChange={setPlusMenuOpen}>
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              motionPreset="none"
              className={styles.composerPlusBtn}
              aria-label="添加文件或引用术数"
              title="上传参考文本或引用术数"
            />
          }
        >
          <Plus className="size-4" aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent align="start" side="top" sideOffset={8} className="w-52 p-1.5">
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="w-full justify-start gap-2 px-2.5"
            aria-label="附加参考文本"
            onClick={() => {
              setPlusMenuOpen(false);
              onTriggerFileUpload();
            }}
          >
            <Paperclip className="size-3.5 text-xy-text-secondary" aria-hidden="true" />
            <span>上传参考文本</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="w-full justify-start gap-2 px-2.5"
            aria-label="引用术数"
            onClick={() => {
              setPlusMenuOpen(false);
              onTriggerAtMention();
            }}
          >
            <AtSign className="size-3.5 text-xy-text-secondary" aria-hidden="true" />
            <span>引用指定术数（@）</span>
          </Button>
        </PopoverContent>
      </Popover>

      {onAskModeChange && (
        <Popover open={askModePopoverOpen} onOpenChange={setAskModePopoverOpen}>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="xs"
                motionPreset="none"
                className={`${styles.composerQuietPill}${askMode !== "chat" ? ` ${styles.composerQuietPillActive}` : ""}`}
                aria-label="问策模式"
                title={`问策模式：${ASK_MODES[askMode]}`}
              />
            }
          >
            <Compass className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{ASK_MODES[askMode]}</span>
          </PopoverTrigger>
          <PopoverContent align="start" side="top" sideOffset={8} className="w-64 p-2">
            <div className="mb-1 text-[11px] font-medium text-xy-text-muted">选择问策模式</div>
            <div className="flex flex-col gap-1">
              {(Object.entries(ASK_MODES) as Array<[AskMode, string]>).map(([key, label]) => (
                <Button
                  key={key}
                  type="button"
                  variant={askMode === key ? "secondary" : "ghost"}
                  size="xs"
                  className="justify-between px-2"
                  onClick={() => {
                    onAskModeChange(key);
                    setAskModePopoverOpen(false);
                  }}
                >
                  <span>{label}</span>
                  <span className="text-[10px] text-xy-text-muted">{ASK_MODE_DESCRIPTIONS[key]}</span>
                </Button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      )}

      {reasoningSupport?.supported && (
        <ChatGPTReasoningSelector
          variant="pill"
          thinkingLevel={effectiveLevel}
          reasoningSupport={reasoningSupport}
          modelLabel={activeModelLabel || modelForSupport}
          onChange={commitThinkingLevel}
        />
      )}

      {!openingMinimal && <CompanionComposerTools onAttachNote={onAttachNote} />}

      {onOpenCommandHelp && (
        <Popover open={morePopoverOpen} onOpenChange={setMorePopoverOpen}>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                motionPreset="none"
                className={styles.composerMoreBtn}
                aria-label="更多问策操作"
                title="更多操作"
              />
            }
          >
            <MoreHorizontal className="size-3.5" aria-hidden="true" />
          </PopoverTrigger>
          <PopoverContent align="start" side="top" sideOffset={8} className="w-44 p-1.5" role="dialog" aria-label="问策操作">
            {onNewChat && (
              <Button type="button" variant="ghost" size="xs" className="w-full justify-start" onClick={() => { setMorePopoverOpen(false); onNewChat(); }}>
                新对话
              </Button>
            )}
            {onOpenTaskCenter && (
              <Button type="button" variant="ghost" size="xs" className="w-full justify-start" onClick={() => { setMorePopoverOpen(false); onOpenTaskCenter(); }}>
                任务中心
              </Button>
            )}
            <Button type="button" variant="ghost" size="xs" className="w-full justify-start" onClick={() => { setMorePopoverOpen(false); onOpenCommandHelp(); }}>
              命令帮助
            </Button>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

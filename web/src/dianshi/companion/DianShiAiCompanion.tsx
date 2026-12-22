import React, { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Send, Sparkles, Square, X } from "lucide-react";
import { BottomSheet } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MotionSharedPill, MotionSideDrawer } from "@/components/motion/MotionPrimitives";
import type { CustomModelSelection } from "../../aiModelService";
import { haptic } from "../../mobile/mobileHaptics";
import type { Session } from "../../types";
import {
  COMPANION_PERSPECTIVES,
  DEFAULT_COMPANION_FOLLOWUPS,
  type DianShiAiCompanionRequest,
} from "./companionTypes";
import { CompanionModelControls } from "./CompanionModelControls";
import { CompanionTurnStream } from "./CompanionTurnStream";
import { useCompanionSession } from "./useCompanionSession";
import "./dianshi-companion.css";

export type { DianShiAiCompanionRequest };

export interface DianShiAiCompanionProps {
  request: DianShiAiCompanionRequest | null;
  isPhone: boolean;
  session?: Session | null;
  onClose: () => void;
  onLogin?: () => void;
  onNotice?: (msg: string) => void;
  onHandoffFullChat?: (label: string, prompt: string) => void;
}

/**
 * 全端「灵枢伴读」统一自适应容器：
 * - 手机端（<= 767px）：从底部优雅弹出的 BottomSheet，单手拇指操作友好；
 * - 桌面端（>= 768px）：右侧临界阻尼侧滑抽屉（MotionSideDrawer），阅读古籍/史事时原地对照研读。
 */
export function DianShiAiCompanion({
  request,
  isPhone,
  session,
  onClose,
  onLogin,
  onNotice,
  onHandoffFullChat,
}: DianShiAiCompanionProps) {
  const [followupInput, setFollowupInput] = useState("");
  const [modelPickerSignal, setModelPickerSignal] = useState(0);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const companion = useCompanionSession({ request, session, onNotice });

  // 流式输出或新增轮次时柔和跟随底部
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceToBottom < 140) {
      el.scrollTop = el.scrollHeight;
    }
  }, [companion.turns.length, companion.streamingText, companion.streamingReasoning]);

  const handleClose = () => {
    companion.stopStream();
    onClose();
  };

  const handleFollowup = (text: string) => {
    const clean = text.trim();
    if (!clean || companion.streaming) return;
    haptic("selection");
    setFollowupInput("");
    companion.sendFollowup(clean);
  };

  const handleHandoff = () => {
    if (!request || !onHandoffFullChat) return;
    haptic("selection");
    const handoffPrompt = companion.buildHandoffPrompt();
    handleClose();
    onHandoffFullChat(request.label, handoffPrompt);
  };

  const handleSelectServerModel = (modelId: string) => {
    companion.selectServerModel(modelId);
    if (companion.errorState) {
      companion.retryLast({ overrideMode: "server", overrideServerModel: modelId });
    }
  };

  const handleSelectCustomModel = (sel: CustomModelSelection) => {
    const resolvedConfig = companion.selectCustomModel(sel);
    if (companion.errorState) {
      companion.retryLast({ overrideMode: "custom", overrideCustomConfig: resolvedConfig });
    }
  };

  const followups = request?.followups?.length ? request.followups : DEFAULT_COMPANION_FOLLOWUPS;

  const controlsAndPerspectives = (
    <div className="xy-ds-comp-head-meta">
      {request && (
        <div className="xy-ds-comp-context-chip">
          <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{request.label}</span>
        </div>
      )}

      <CompanionModelControls
        aiMode={companion.aiMode}
        activeModelId={companion.activeModelId}
        activeModelLabel={companion.activeModelLabel}
        serverModels={companion.catalog.serverModels}
        serverModelMeta={companion.catalog.serverModelMeta}
        isSyncingServerCatalog={companion.catalog.isSyncingServerCatalog}
        customProfiles={companion.customProfiles}
        customSelection={companion.customSelection}
        reasoningSupport={companion.reasoningSupport}
        thinkingLevel={companion.thinkingLevel}
        signedIn={Boolean(session?.accessToken)}
        unlimited={companion.catalog.isUnlimitedMode}
        hasTurns={companion.turns.length > 0}
        busy={companion.streaming}
        openExternalSignal={modelPickerSignal}
        onSelectServerModel={handleSelectServerModel}
        onSelectCustomModel={handleSelectCustomModel}
        onRefreshServerModels={() => companion.catalog.refreshServerCatalog()}
        onThinkingChange={companion.updateThinkingLevel}
        onClearConversation={companion.clearConversation}
      />

      <div className="xy-ds-comp-perspectives" role="tablist" aria-label="伴读视角切换">
        {COMPANION_PERSPECTIVES.map((item) => {
          const active = companion.perspective === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              title={item.shortHint}
              disabled={companion.streaming && !active}
              className={`xy-ds-comp-persp-btn${active ? " is-active" : ""}`}
              onClick={() => {
                haptic("selection");
                companion.switchPerspective(item.id);
              }}
            >
              {active && <MotionSharedPill layoutId="xy-ds-comp-persp-pill" />}
              <span className="relative z-[1]">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const bodyContent = (
    <div
      className={isPhone ? "xy-ds-comp-body-shell is-mobile" : "xy-ds-comp-body-shell is-desktop"}
      data-testid={isPhone ? "dianshi-mobile-ai-sheet" : "dianshi-desktop-ai-body"}
    >
      {controlsAndPerspectives}

      <div ref={bodyRef} className={isPhone ? "xy-ds-comp-scroll is-mobile" : "xy-ds-comp-scroll is-desktop"}>
        <CompanionTurnStream
          turns={companion.turns}
          streaming={companion.streaming}
          streamingText={companion.streamingText}
          streamingReasoning={companion.streamingReasoning}
          streamingStartedAt={companion.streamingStartedAt}
          activeModelLabel={companion.activeModelLabel}
          errorState={companion.errorState}
          onRetry={companion.retryLast}
          onOpenModelPicker={() => setModelPickerSignal((n) => n + 1)}
          onSaveTurnToNotes={companion.saveTurnToNotes}
          onLogin={onLogin}
          onHandoffFullChat={onHandoffFullChat ? handleHandoff : undefined}
        />

        {!companion.streaming && (
          <div className="xy-ds-ai-followups" aria-label="快捷追问建议">
            {followups.map((item) => (
              <button
                key={item}
                type="button"
                className="xy-ds-ai-followup-btn"
                onClick={() => handleFollowup(item)}
              >
                {item}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const footerContent = (
    <div className="xy-ds-ai-footer">
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          handleFollowup(followupInput);
        }}
      >
        <Input
          value={followupInput}
          onChange={(e) => setFollowupInput(e.target.value)}
          placeholder="继续追问这一段或这个人物…"
          aria-label="继续向灵枢伴读追问"
          className="h-10 flex-1 rounded-full text-sm"
        />
        {companion.streaming ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-10 rounded-full"
            onClick={() => companion.stopStream()}
          >
            <Square className="size-3.5 fill-current" />
            <span>停止</span>
          </Button>
        ) : (
          <Button
            type="submit"
            size="sm"
            className="min-h-10 rounded-full"
            disabled={!followupInput.trim()}
          >
            <Send className="size-3.5" />
            <span>追问</span>
          </Button>
        )}
      </form>

      {request && onHandoffFullChat && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="min-h-10 w-full rounded-full"
          onClick={handleHandoff}
        >
          <span>转入完整问策继续深聊</span>
          <ArrowUpRight className="size-4" />
        </Button>
      )}
    </div>
  );

  if (isPhone) {
    return (
      <BottomSheet open={Boolean(request)} title="灵枢伴读" onClose={handleClose} footer={footerContent}>
        {bodyContent}
      </BottomSheet>
    );
  }

  return (
    <MotionSideDrawer
      open={Boolean(request)}
      side="right"
      width="min(460px, 42vw)"
      ariaLabel="灵枢伴读"
      testId="dianshi-desktop-ai-drawer"
      onClose={handleClose}
    >
      <div className="xy-ds-comp-desktop-shell">
        <header className="xy-ds-comp-desktop-head">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-xy-accent" aria-hidden="true" />
            <h2 className="m-0 font-display text-base font-semibold text-xy-text">灵枢伴读</h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="关闭灵枢伴读"
            onClick={handleClose}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </header>
        {bodyContent}
        {footerContent}
      </div>
    </MotionSideDrawer>
  );
}

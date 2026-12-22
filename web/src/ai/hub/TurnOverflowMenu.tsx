import { navigateAppPath } from "../../routes/router";
import { GitBranch, MoreHorizontal, Scale, Share2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { communityEnabled } from "../../cloudCapabilities";
import { savePendingChartDraft } from "../../pages/community/communityApi";
import type { UserProfile } from "../../profile/profileManager";
import styles from "./agent-hub.module.css";

export interface TurnOverflowMenuProps {
  turnId: string;
  query: string;
  replyText: string;
  selfProfile: UserProfile | null;
  msgId?: string;
  busy: boolean;
  onForkFromTurn?: (turnId: string) => void;
  onCompareTurn?: (query: string) => void;
  onReviewMessage?: (msgId: string) => void;
}

/**
 * Restrained ChatGPT / Cherry Studio style overflow menu for secondary turn actions
 * (Branch, Multi-Model Compare, AI Self-Review, Share to Xingshe Community).
 */
export function TurnOverflowMenu({
  turnId,
  query,
  replyText,
  selfProfile,
  msgId,
  busy,
  onForkFromTurn,
  onCompareTurn,
  onReviewMessage,
}: TurnOverflowMenuProps) {
  const showCommunity = communityEnabled();
  if (!onForkFromTurn && !onCompareTurn && !onReviewMessage && !showCommunity) return null;

  const handleShareToCommunity = () => {
    savePendingChartDraft({
      technique: "general",
      title: query.trim().slice(0, 42) || "灵枢问策研习分享",
      body: `【原问题】\n${query.trim()}\n\n【推演摘要】\n${replyText.trim().slice(0, 900)}`,
      chartSnapshot: {
        technique: "general",
        chartLabel: selfProfile?.name ? `${selfProfile.name} · 多维问策摘录` : "灵枢多维问策摘录",
        birthWindow: selfProfile?.date ? `${selfProfile.date.slice(0, 7)}（已脱敏）` : undefined,
      },
    });
    if (typeof window !== "undefined") {
      navigateAppPath("/community");
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="xs"
            motionPreset="none"
            className={styles.turnActionBtn}
            aria-label="更多回答操作"
            title="更多操作"
            disabled={busy}
          />
        }
      >
        <MoreHorizontal className="size-3.5" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-44">
        {onForkFromTurn ? (
          <DropdownMenuItem onClick={() => onForkFromTurn(msgId || turnId)}>
            <GitBranch className="size-3.5" aria-hidden="true" />
            <span>从此回答分支继续</span>
          </DropdownMenuItem>
        ) : null}
        {onCompareTurn ? (
          <DropdownMenuItem onClick={() => onCompareTurn(query)}>
            <Scale className="size-3.5" aria-hidden="true" />
            <span>多模型同题对比</span>
          </DropdownMenuItem>
        ) : null}
        {onReviewMessage && msgId ? (
          <DropdownMenuItem onClick={() => onReviewMessage(msgId)}>
            <Sparkles className="size-3.5" aria-hidden="true" />
            <span>AI 自审与重写</span>
          </DropdownMenuItem>
        ) : null}
        {showCommunity ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleShareToCommunity}>
              <Share2 className="size-3.5" aria-hidden="true" />
              <span>转为星社活盘帖</span>
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

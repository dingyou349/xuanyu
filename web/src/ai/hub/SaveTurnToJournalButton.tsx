import { BookmarkCheck, BookmarkPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  hasJournalSourceKey,
  saveJournalEntry,
  useObservationJournal,
} from "../../companion/observationJournalStore";

export interface SaveTurnToJournalButtonProps {
  turnId: string;
  query: string;
  replyText: string;
  profileId?: string;
}

export function SaveTurnToJournalButton({
  turnId,
  query,
  replyText,
  profileId,
}: SaveTurnToJournalButtonProps) {
  const journal = useObservationJournal();
  const sourceKey = `ai-turn:${turnId}`;
  const saved = hasJournalSourceKey(sourceKey, journal);

  const handleSave = () => {
    if (saved) return;
    const cleanReply = replyText.replace(/[#>*`]/g, "").replace(/\s+/g, " ").trim();
    saveJournalEntry({
      sourceKey,
      profileId,
      source: "ai_turn",
      title: query.trim().slice(0, 48) || "问策解盘摘要",
      summary: cleanReply.slice(0, 260),
      prompt: query.trim(),
    });
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      motionPreset="none"
      aria-label={saved ? "已存入观象手账" : "存入观象手账"}
      title={saved ? "已存入档案 · 观象手账，日后可回访复盘" : "存入观象手账，日后可标吻合度"}
      disabled={saved}
      onClick={handleSave}
    >
      {saved ? (
        <BookmarkCheck className="size-3.5 text-xy-accent" aria-hidden="true" />
      ) : (
        <BookmarkPlus className="size-3.5" aria-hidden="true" />
      )}
      <span>{saved ? "已入手账" : "记入手账"}</span>
    </Button>
  );
}

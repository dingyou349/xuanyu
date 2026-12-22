import { useMemo, useState } from "react";
import {
  ArrowLeft,
  BookmarkPlus,
  Copy,
  GitBranch,
  ImageDown,
  MessageSquareQuote,
  Pencil,
  RefreshCw,
  RotateCcw,
  TextSelect,
} from "lucide-react";
import { BottomSheet } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";
import { haptic } from "../../mobile/mobileHaptics";
import type { AgentConversationTurn } from "../agent/types";

export type MobileMessageActionTarget =
  | { kind: "user"; turn: AgentConversationTurn }
  | { kind: "assistant"; turn: AgentConversationTurn; initialMode?: "actions" | "snippets" };

export interface MobileMessageActionSheetProps {
  target: MobileMessageActionTarget | null;
  busy: boolean;
  onClose: () => void;
  onCopyText: (text: string, notice: string) => void;
  onEditUserTurn?: (turn: AgentConversationTurn) => void;
  onRewindTurn?: (turnId: string) => void;
  onForkTurn?: (turnId: string) => void;
  onRetryTurn?: (turn: AgentConversationTurn) => void;
  onQuoteSnippet?: (snippet: string) => void;
  onSharePoster?: (turn: AgentConversationTurn) => void;
  onSaveJournal?: (turn: AgentConversationTurn) => void;
}

function extractReadableSnippets(markdown: string): string[] {
  return markdown
    .replace(/```[\s\S]*?```/g, "")
    .split(/\n{2,}/)
    .map((block) =>
      block
        .replace(/^[#>*\-+\d.]+\s*/gm, "")
        .replace(/[*_`~]+/g, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((block) => block.length >= 8)
    .slice(0, 14);
}

/**
 * ChatGPT / Claude / Doubao mobile-style Long-Press Bottom Action Sheet
 * with dedicated Paragraph Snippet Picker for effortless mobile text copying & quote-reply.
 */
export function MobileMessageActionSheet({
  target,
  busy,
  onClose,
  onCopyText,
  onEditUserTurn,
  onRewindTurn,
  onForkTurn,
  onRetryTurn,
  onQuoteSnippet,
  onSharePoster,
  onSaveJournal,
}: MobileMessageActionSheetProps) {
  const [snippetView, setSnippetView] = useState(false);

  const isSnippetMode =
    target?.kind === "assistant" && (snippetView || target.initialMode === "snippets");

  const snippets = useMemo(
    () => (target?.kind === "assistant" ? extractReadableSnippets(target.turn.markdown) : []),
    [target],
  );

  const handleClose = () => {
    setSnippetView(false);
    onClose();
  };

  const run = (fn?: () => void) => {
    haptic("selection");
    setSnippetView(false);
    onClose();
    fn?.();
  };

  const title = !target
    ? ""
    : target.kind === "user"
      ? "提问操作"
      : isSnippetMode
        ? "选择段落 · 复制或引用追问"
        : "解读操作";

  return (
    <BottomSheet open={Boolean(target)} title={title} onClose={handleClose}>
      {target?.kind === "user" ? (
        <div className="flex flex-col gap-1.5 px-4 pb-5 pt-2">
          <div className="mb-1 line-clamp-2 rounded-xl bg-xy-surface-sunken px-3 py-2 text-xs text-xy-text-secondary">
            {target.turn.query}
          </div>
          {onEditUserTurn ? (
            <button
              type="button"
              disabled={busy}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-xy-text disabled:opacity-45"
              onClick={() => run(() => onEditUserTurn(target.turn))}
            >
              <Pencil className="size-4 text-xy-accent" aria-hidden="true" />
              <span>编辑并重新提问</span>
            </button>
          ) : null}
          <button
            type="button"
            className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-xy-text"
            onClick={() => run(() => onCopyText(target.turn.query, "已复制提问"))}
          >
            <Copy className="size-4 text-xy-text-secondary" aria-hidden="true" />
            <span>复制提问</span>
          </button>
          {onRewindTurn ? (
            <button
              type="button"
              disabled={busy}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-xy-text disabled:opacity-45"
              onClick={() => run(() => onRewindTurn(target.turn.id))}
            >
              <RotateCcw className="size-4 text-xy-text-secondary" aria-hidden="true" />
              <span>回退到此轮对话</span>
            </button>
          ) : null}
          {onForkTurn ? (
            <button
              type="button"
              disabled={busy}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-xy-text disabled:opacity-45"
              onClick={() => run(() => onForkTurn(target.turn.id))}
            >
              <GitBranch className="size-4 text-xy-text-secondary" aria-hidden="true" />
              <span>从此轮分叉新对话</span>
            </button>
          ) : null}
        </div>
      ) : target?.kind === "assistant" && isSnippetMode ? (
        <div className="flex flex-col gap-2.5 px-4 pb-5 pt-2">
          {target.initialMode !== "snippets" ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="self-start text-xy-text-secondary"
              onClick={() => setSnippetView(false)}
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>返回操作菜单</span>
            </Button>
          ) : null}
          <div className="flex max-h-[52dvh] flex-col gap-2 overflow-y-auto">
            {snippets.map((snippet, idx) => (
              <div
                key={`${idx}-${snippet.slice(0, 12)}`}
                className="flex flex-col gap-2 rounded-2xl border border-xy-hairline bg-xy-surface p-3"
              >
                <p className="m-0 text-sm leading-relaxed text-xy-text">{snippet}</p>
                <div className="flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    className="min-h-9 px-2.5"
                    onClick={() => run(() => onCopyText(snippet, "已复制选中片段"))}
                  >
                    <Copy className="size-3.5" aria-hidden="true" />
                    <span>复制片段</span>
                  </Button>
                  {onQuoteSnippet ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      className="min-h-9 px-3 text-xy-accent"
                      onClick={() => run(() => onQuoteSnippet(snippet))}
                    >
                      <MessageSquareQuote className="size-3.5" aria-hidden="true" />
                      <span>引用追问</span>
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : target?.kind === "assistant" ? (
        <div className="flex flex-col gap-1 px-4 pb-5 pt-2">
          <button
            type="button"
            className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-xy-text"
            onClick={() => run(() => onCopyText(target.turn.markdown, "已复制完整解读"))}
          >
            <Copy className="size-4 text-xy-text-secondary" aria-hidden="true" />
            <span>复制完整解读</span>
          </button>
          {snippets.length > 0 ? (
            <button
              type="button"
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-xy-text"
              onClick={() => {
                haptic("selection");
                setSnippetView(true);
              }}
            >
              <TextSelect className="size-4 text-xy-accent" aria-hidden="true" />
              <span>选择片段 / 引用追问</span>
            </button>
          ) : null}
          {onSharePoster ? (
            <button
              type="button"
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-xy-text"
              onClick={() => run(() => onSharePoster(target.turn))}
            >
              <ImageDown className="size-4 text-xy-accent" aria-hidden="true" />
              <span>生成宣纸 / 松墨分享长图</span>
            </button>
          ) : null}
          {onRetryTurn ? (
            <button
              type="button"
              disabled={busy}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-xy-text disabled:opacity-45"
              onClick={() => run(() => onRetryTurn(target.turn))}
            >
              <RefreshCw className="size-4 text-xy-text-secondary" aria-hidden="true" />
              <span>重新推演本轮</span>
            </button>
          ) : null}
          {onSaveJournal ? (
            <button
              type="button"
              className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm text-xy-text"
              onClick={() => run(() => onSaveJournal(target.turn))}
            >
              <BookmarkPlus className="size-4 text-xy-text-secondary" aria-hidden="true" />
              <span>记入命理手账</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </BottomSheet>
  );
}

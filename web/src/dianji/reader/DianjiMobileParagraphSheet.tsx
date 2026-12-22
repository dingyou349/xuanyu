import React from "react";
import {
  Bookmark,
  BookPlus,
  Copy,
  FlaskConical,
  MessageSquarePlus,
  Sparkles,
} from "lucide-react";
import { BottomSheet } from "../../components/ui/adaptive-dialog";
import { haptic } from "../../mobile/mobileHaptics";
import { pageLabel as formatPageLabel } from "../dianjiBlocks";
import {
  DIANJI_NOTE_COLOR_LABELS,
  DIANJI_NOTE_COLORS,
  type DianjiNoteColor,
} from "../dianjiState";

export interface DianjiMobileParagraphSheetProps {
  open: boolean;
  paraIdx: number;
  paraNo: number;
  text: string;
  pageKey?: string;
  isMarked: boolean;
  citeCount?: number;
  hasAskAi: boolean;
  onClose: () => void;
  onAskAi: (paraIdx: number) => void;
  onQuickHighlight: (paraIdx: number, color: DianjiNoteColor) => void;
  onToggleMark: (paraIdx: number) => void;
  onOpenNoteEditor: (paraIdx: number) => void;
  onCopyCitation: (paraIdx: number) => void;
  onVerifyQuote: (paraIdx: number) => void;
  onCitePara?: (paraIdx: number) => void;
}

/**
 * 微信读书式移动端古籍段落操作抽屉：
 * 轻点正文任意段落即可一键白话直译、四色划线、写批注、复制引文、收藏或摘句验证。
 */
export function DianjiMobileParagraphSheet({
  open,
  paraIdx,
  paraNo,
  text,
  pageKey,
  isMarked,
  citeCount = 0,
  hasAskAi,
  onClose,
  onAskAi,
  onQuickHighlight,
  onToggleMark,
  onOpenNoteEditor,
  onCopyCitation,
  onVerifyQuote,
  onCitePara,
}: DianjiMobileParagraphSheetProps) {
  const leaf = pageKey ? formatPageLabel(pageKey) : null;
  const preview = text.trim().length > 120 ? `${text.trim().slice(0, 120)}…` : text.trim();
  const title = leaf?.short ? `第 ${paraNo} 段 · 叶${leaf.short}` : `第 ${paraNo} 段`;

  return (
    <BottomSheet open={open} title={title} onClose={onClose}>
      <div className="flex flex-col gap-3 px-4 pb-5" data-testid="dianji-mobile-para-sheet">
        <blockquote className="xy-dj-m-para-quote xuanyu-script-keep">
          「{preview}」
        </blockquote>

        <div className="flex items-center justify-between gap-2 rounded-xl border border-xy-hairline bg-xy-surface px-3 py-1.5">
          <span className="text-xs font-medium text-xy-text-muted">一键划线</span>
          <div className="flex items-center gap-1" role="group" aria-label="选择划线颜色">
            {DIANJI_NOTE_COLORS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`用${DIANJI_NOTE_COLOR_LABELS[color]}划线本段`}
                className="xy-dj-m-dot-hit"
                onClick={() => {
                  haptic("light");
                  onQuickHighlight(paraIdx, color);
                  onClose();
                }}
              >
                <span className={`xy-dj-m-dot xy-dj-m-dot--${color}`} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>

        <div className="xy-dj-m-para-actions">
          {hasAskAi && (
            <button
              type="button"
              className="xy-dj-m-para-btn xy-dj-m-para-btn--primary"
              onClick={() => {
                haptic("selection");
                onClose();
                onAskAi(paraIdx);
              }}
            >
              <Sparkles className="size-4" aria-hidden="true" />
              <span>灵枢白话直译本段</span>
            </button>
          )}

          <button
            type="button"
            className="xy-dj-m-para-btn"
            onClick={() => {
              haptic("selection");
              onToggleMark(paraIdx);
              onClose();
            }}
          >
            <Bookmark className="size-4 text-xy-accent" aria-hidden="true" />
            <span>{isMarked ? "取消收藏" : "收藏本段"}</span>
          </button>

          <button
            type="button"
            className="xy-dj-m-para-btn"
            onClick={() => {
              haptic("selection");
              onClose();
              onOpenNoteEditor(paraIdx);
            }}
          >
            <MessageSquarePlus className="size-4 text-xy-accent" aria-hidden="true" />
            <span>写批注</span>
          </button>

          <button
            type="button"
            className="xy-dj-m-para-btn"
            onClick={() => {
              haptic("light");
              onCopyCitation(paraIdx);
              onClose();
            }}
          >
            <Copy className="size-4 text-xy-text-secondary" aria-hidden="true" />
            <span>复制引文</span>
          </button>

          <button
            type="button"
            className="xy-dj-m-para-btn"
            onClick={() => {
              haptic("selection");
              onClose();
              onVerifyQuote(paraIdx);
            }}
          >
            <FlaskConical className="size-4 text-xy-text-secondary" aria-hidden="true" />
            <span>摘句验证</span>
          </button>

          {onCitePara && (
            <button
              type="button"
              className="xy-dj-m-para-btn col-span-2"
              onClick={() => {
                haptic("light");
                onCitePara(paraIdx);
                onClose();
              }}
            >
              <BookPlus className="size-4 text-xy-text-secondary" aria-hidden="true" />
              <span>{citeCount > 0 ? `已加入参考（${citeCount}）` : "加入问策参考"}</span>
            </button>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}

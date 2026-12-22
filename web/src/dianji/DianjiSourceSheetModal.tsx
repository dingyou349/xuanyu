import { useEffect, useState } from "react";
import { BookMarked, Download, Plus, Share2, Trash2, X } from "lucide-react";
import { Button } from "../components/ui/button";
import { Checkbox } from "../components/ui/checkbox";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import { communityEnabled } from "../cloudCapabilities";
import { getActiveProfile } from "../profile/profileManager";
import {
  createSourceSheet,
  deleteSourceSheet,
  DIANJI_SHEETS_CHANGED_EVENT,
  downloadSourceSheetMarkdown,
  ensureDefaultSourceSheet,
  listSourceSheets,
  removeItemFromSourceSheet,
  shareSourceSheetToCommunity,
  updateSheetItemNote,
  updateSourceSheetMeta,
  type DianjiSourceSheet,
} from "./dianjiSheetStore";

export interface DianjiSourceSheetModalProps {
  open: boolean;
  onClose: () => void;
  onJumpToLocation?: (bookId: string, chapter: number, paragraph: number) => void;
  onToast?: (msg: string) => void;
}

/**
 * Sefaria-style Source Sheet Builder modal: compile excerpts from multiple classics,
 * annotate each passage, optionally attach the active birth profile, export Markdown,
 * or publish directly to Xingshe Community.
 */
export function DianjiSourceSheetModal({
  open,
  onClose,
  onJumpToLocation,
  onToast,
}: DianjiSourceSheetModalProps) {
  const [sheets, setSheets] = useState<DianjiSourceSheet[]>(() => listSourceSheets());
  const [activeId, setActiveId] = useState<string>(() => listSourceSheets()[0]?.id || "");
  const [newTitle, setNewTitle] = useState("");
  const activeProfile = getActiveProfile();

  useEffect(() => {
    if (!open) return;
    const sync = () => {
      const next = listSourceSheets();
      if (next.length === 0) {
        const created = ensureDefaultSourceSheet();
        setSheets([created]);
        setActiveId(created.id);
      } else {
        setSheets(next);
        setActiveId((cur) => (next.some((s) => s.id === cur) ? cur : next[0].id));
      }
    };
    sync();
    window.addEventListener(DIANJI_SHEETS_CHANGED_EVENT, sync);
    return () => window.removeEventListener(DIANJI_SHEETS_CHANGED_EVENT, sync);
  }, [open]);

  if (!open) return null;

  const activeSheet = sheets.find((s) => s.id === activeId) ?? sheets[0] ?? null;

  const handleCreateSheet = () => {
    const clean = newTitle.trim();
    if (!clean) return;
    const created = createSourceSheet(clean);
    setNewTitle("");
    setActiveId(created.id);
    onToast?.(`已新建专题研习单「${created.title}」`);
  };

  return (
    <div
      className="fixed inset-0 z-(--xy-z-modal) flex items-center justify-center bg-xy-bg/75 p-4 backdrop-blur-sm"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="flex max-h-[86dvh] w-[min(96vw,780px)] flex-col gap-3 overflow-hidden rounded-xl border border-xy-border-strong bg-xy-surface-raised p-4 shadow-(--xy-shadow-floating)"
        role="dialog"
        aria-modal="true"
        aria-label="专题研习札记单"
        data-testid="dianji-source-sheet-modal"
      >
        <header className="flex items-center justify-between gap-2 border-b border-xy-hairline pb-2.5">
          <div className="flex items-center gap-2">
            <BookMarked className="size-4 text-xy-accent" aria-hidden="true" />
            <h2 className="font-serif text-base font-semibold text-xy-text">专题研习札记单</h2>
          </div>
          <Button type="button" variant="ghost" size="icon-xs" aria-label="关闭专题研习单" onClick={onClose}>
            <X className="size-4" aria-hidden="true" />
          </Button>
        </header>

        <div className="flex flex-wrap items-center gap-1.5">
          {sheets.map((s) => (
            <Button
              key={s.id}
              type="button"
              size="xs"
              variant={s.id === activeSheet?.id ? "secondary" : "ghost"}
              onClick={() => setActiveId(s.id)}
            >
              {s.title}（{s.items.length}）
            </Button>
          ))}
          <div className="ml-auto flex items-center gap-1.5">
            <Input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="新建专题单名称…"
              aria-label="新建专题单名称"
              className="h-7 w-40 text-xs"
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreateSheet();
              }}
            />
            <Button type="button" size="xs" variant="outline" disabled={!newTitle.trim()} onClick={handleCreateSheet}>
              <Plus className="size-3" aria-hidden="true" />
              <span>新建</span>
            </Button>
          </div>
        </div>

        {activeSheet ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-xy-hairline bg-xy-surface p-2.5">
              <div className="flex flex-1 flex-col gap-1.5 min-w-[200px]">
                <Input
                  value={activeSheet.title}
                  onChange={(e) => updateSourceSheetMeta(activeSheet.id, { title: e.target.value })}
                  aria-label="当前专题单标题"
                  className="h-8 text-sm font-medium"
                />
                {activeProfile ? (
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-xy-text-secondary">
                    <Checkbox
                      checked={Boolean(activeSheet.includeProfileSummary)}
                      onCheckedChange={(checked) =>
                        updateSourceSheetMeta(activeSheet.id, { includeProfileSummary: Boolean(checked) })
                      }
                    />
                    <span>导出/分享时附带当前主盘「{activeProfile.name}」脱敏摘要</span>
                  </label>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={activeSheet.items.length === 0}
                  onClick={() => {
                    downloadSourceSheetMarkdown(activeSheet, activeProfile);
                    onToast?.("已导出专题研习单 Markdown");
                  }}
                >
                  <Download className="size-3.5" aria-hidden="true" />
                  <span>导出 Markdown</span>
                </Button>
                {communityEnabled() ? (
                  <Button
                    type="button"
                    size="xs"
                    variant="default"
                    disabled={activeSheet.items.length === 0}
                    onClick={() => {
                      shareSourceSheetToCommunity(activeSheet, activeProfile);
                      onClose();
                    }}
                  >
                    <Share2 className="size-3.5" aria-hidden="true" />
                    <span>发往星社共研</span>
                  </Button>
                ) : null}
                {sheets.length > 1 ? (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    aria-label="删除当前专题单"
                    onClick={() => deleteSourceSheet(activeSheet.id)}
                  >
                    <Trash2 className="size-3.5 text-xy-danger" aria-hidden="true" />
                  </Button>
                ) : null}
              </div>
            </div>

            {activeSheet.items.length === 0 ? (
              <div className="rounded-lg border border-dashed border-xy-hairline p-6 text-center text-xs text-xy-text-muted">
                当前专题单还没有收录条文。在右侧「互证」栏中点击任意跨书条文的「加入研习单」，即可在此汇编对照。
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {activeSheet.items.map((item, idx) => (
                  <article
                    key={item.id}
                    className="flex flex-col gap-2 rounded-lg border border-xy-hairline bg-xy-surface p-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        className="font-serif font-semibold text-xy-accent hover:underline text-left"
                        onClick={() => {
                          onJumpToLocation?.(item.bookId, item.chapter, item.paragraph);
                          onClose();
                        }}
                      >
                        {idx + 1}. 《{item.bookTitle}》· {item.chapterTitle}
                      </button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="移出研习单"
                        onClick={() => removeItemFromSourceSheet(activeSheet.id, item.id)}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                    <blockquote className="m-0 border-l-2 border-xy-accent pl-2.5 font-serif text-xs leading-relaxed text-xy-text">
                      {item.excerpt}
                    </blockquote>
                    <Textarea
                      rows={2}
                      value={item.note || ""}
                      placeholder="写下这条古籍条文的个人研习批注或对照思路…"
                      aria-label={`批注：${item.bookTitle}`}
                      onChange={(e) => updateSheetItemNote(activeSheet.id, item.id, e.target.value)}
                    />
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </section>
    </div>
  );
}

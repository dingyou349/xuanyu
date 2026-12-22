import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { BookOpenCheck, Loader2, Search, X } from "lucide-react";
import { readVisualViewportBounds, subscribeVisualViewport } from "@/components/shared/floatingPosition";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  CURATED_CLASSICAL_EXCERPTS,
  searchCloudDriveBooks,
  type CloudDriveSnippet,
} from "./companionApi";
import "./companion.css";

interface CloudDriveRagPopoverProps {
  onAttachExcerpt: (name: string, content: string) => void;
}

export function CloudDriveRagPopover({ onAttachExcerpt }: CloudDriveRagPopoverProps) {
  const triggerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [panelStyle, setPanelStyle] = useState<CSSProperties | undefined>(undefined);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [fromPrivateCloud, setFromPrivateCloud] = useState(false);
  const [items, setItems] = useState<CloudDriveSnippet[]>(CURATED_CLASSICAL_EXCERPTS);

  useLayoutEffect(() => {
    if (!open || typeof window === "undefined") {
      setPanelStyle(undefined);
      return;
    }
    const update = () => {
      const vp = readVisualViewportBounds();
      if (vp.width < 768 || !triggerRef.current) {
        setPanelStyle(undefined);
        return;
      }
      const rect = triggerRef.current.getBoundingClientRect();
      const panelW = Math.min(vp.width - 24, 368);
      const clampedLeft = Math.max(vp.left + 12, Math.min(rect.left, vp.right - panelW - 12));
      const bottomOffset = Math.max(12, vp.bottom - rect.top + 8);
      setPanelStyle({ left: `${clampedLeft}px`, bottom: `${bottomOffset}px` });
    };
    update();
    return subscribeVisualViewport(update, [triggerRef.current]);
  }, [open]);

  const runSearch = async (nextQuery = query) => {
    setLoading(true);
    try {
      const res = await searchCloudDriveBooks(nextQuery, 6);
      setItems(res.result.items);
      setFromPrivateCloud(res.fromPrivateCloud);
    } finally {
      setLoading(false);
    }
  };

  const handleAttach = (item: CloudDriveSnippet) => {
    const title = `${item.bookTitle} · ${item.chapterTitle}`;
    const body = `【引自：${title}】\n${item.snippet}`;
    onAttachExcerpt(title, body);
    setOpen(false);
  };

  return (
    <div ref={triggerRef} className="xy-companion-popover">
      <Button
        type="button"
        variant="ghost"
        size="xs"
        className="px-1.5 sm:px-2"
        aria-expanded={open}
        aria-label="检索私藏典籍并引用"
        title="从你的云盘私人典籍或经典注疏中检索条文，附入本次问策"
        onClick={() => setOpen((prev) => !prev)}
      >
        <BookOpenCheck className="size-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">引典籍</span>
      </Button>

      {open && (
        <div className="xy-companion-panel" style={panelStyle} role="dialog" aria-label="私藏典籍检索引证">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-sm font-semibold text-xy-text">私藏典籍检索引证</span>
              <p className="text-[11px] text-xy-text-muted">
                {fromPrivateCloud ? "正在检索你上传的私人云盘典籍" : "检索你的云盘典籍或内置经典条文"}
              </p>
            </div>
            <Button type="button" variant="ghost" size="icon-xs" aria-label="关闭典籍检索" onClick={() => setOpen(false)}>
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          </div>

          <div className="flex items-center gap-1.5">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void runSearch(query);
                }
              }}
              placeholder="输入关键词，如：月令用神、紫微七杀、第九宫…"
              aria-label="典籍检索关键词"
            />
            <Button type="button" variant="default" size="sm" disabled={loading} onClick={() => void runSearch(query)}>
              {loading ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <Search className="size-3.5" aria-hidden="true" />}
              <span>检索</span>
            </Button>
          </div>

          <div className="flex flex-col gap-1.5">
            {items.length === 0 ? (
              <p className="rounded-md bg-xy-surface-sunken px-3 py-4 text-center text-xs text-xy-text-muted">
                暂未命中对应条文，可在「历典 · 我的典籍」上传 TXT/MD/EPUB 后检索。
              </p>
            ) : (
              items.map((item) => (
                <div key={`${item.fileId}_${item.chapterIndex}_${item.snippet.slice(0, 10)}`} className="xy-companion-item">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-xy-text">{item.bookTitle}</span>
                    <Badge variant="default" size="xs">{item.chapterTitle}</Badge>
                  </div>
                  <p className="text-[11px] leading-relaxed text-xy-text-secondary">{item.snippet}</p>
                  <div className="flex justify-end pt-0.5">
                    <Button type="button" variant="outline" size="xs" onClick={() => handleAttach(item)}>
                      附入本次问策
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

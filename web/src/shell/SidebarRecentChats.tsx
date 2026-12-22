import { useEffect, useMemo, useRef, useState } from "react";
import { Check, MessageCircle, Pencil, Pin, Search, Trash2, X } from "lucide-react";
import { IosContextMenuCard } from "@/components/motion/IosContextMenuCard";
import { IosSwipeActionRow } from "@/components/motion/IosSwipeActionRow";
import { ConfirmDialog } from "@/components/ui/adaptive-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getChatSessions,
  saveChatSessions,
  upsertChatSession,
  type ChatSession,
} from "../aiModelService";
import {
  notifySessionsUpdated,
  requestMutateOracleChat,
  requestRestoreOracleChat,
  SESSIONS_UPDATED_EVENT,
  useMobileHomeState,
} from "../mobile/mobileHomeBridge";
import { groupRecentConversations } from "./MobileDrawerHistory";
import { SidebarChatRowMenu } from "./SidebarChatRowMenu";

export interface SidebarRecentChatsProps {
  onSelectChat: (session: ChatSession) => void;
}

/**
 * ChatGPT / Open WebUI-style time-grouped recent conversations list for desktop left sidebar
 * with collapsible quick search, pinned section, inline rename, pin/unpin, and confirmed delete.
 */
export function SidebarRecentChats({ onSelectChat }: SidebarRecentChatsProps) {
  const { publishedSessions, activeChatId } = useMobileHomeState();
  const [tick, setTick] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ChatSession | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const refresh = () => setTick((n) => n + 1);
    window.addEventListener(SESSIONS_UPDATED_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(SESSIONS_UPDATED_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  const rawSessions = useMemo(() => {
    void tick;
    return publishedSessions ?? getChatSessions();
  }, [publishedSessions, tick]);

  const hasAnyChat = useMemo(
    () => rawSessions.some((s) => !s.archived && s.messages.length > 0),
    [rawSessions],
  );

  const groups = useMemo(
    () => groupRecentConversations(rawSessions, searchOpen ? query : ""),
    [query, rawSessions, searchOpen],
  );

  const handleOpen = (session: ChatSession) => {
    if (editingId === session.id) return;
    onSelectChat(session);
    requestRestoreOracleChat(session.id);
  };

  const handleTogglePin = (session: ChatSession) => {
    const nextFav = !session.favorite;
    const handled = requestMutateOracleChat({
      action: "pin",
      sessionId: session.id,
      favorite: nextFav,
    });
    if (!handled) {
      upsertChatSession({ ...session, favorite: nextFav, updatedAt: Date.now() });
      notifySessionsUpdated();
    }
    setTick((n) => n + 1);
  };

  const handleCommitRename = (session: ChatSession) => {
    const clean = editDraft.trim().slice(0, 60);
    setEditingId(null);
    if (!clean || clean === session.title) return;
    const handled = requestMutateOracleChat({
      action: "rename",
      sessionId: session.id,
      title: clean,
    });
    if (!handled) {
      upsertChatSession({ ...session, title: clean, updatedAt: Date.now() });
      notifySessionsUpdated();
    }
    setTick((n) => n + 1);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    const handled = requestMutateOracleChat({ action: "delete", sessionId: target.id });
    if (!handled) {
      const remaining = getChatSessions().filter((item) => item.id !== target.id);
      saveChatSessions(remaining);
      notifySessionsUpdated();
    }
    setTick((n) => n + 1);
  };

  if (!hasAnyChat) {
    return (
      <div className="xy-study-chats-empty" aria-label="最近对话">
        <span>最近对话会按日期整理在这里</span>
      </div>
    );
  }

  return (
    <section className="xy-study-chats" aria-label="最近对话">
      <div className="xy-study-chats-bar">
        <span className="xy-study-chats-bar-label">历史对话</span>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          motionPreset="none"
          className="xy-study-chats-filter-btn"
          aria-label={searchOpen ? "收起对话筛选" : "筛选历史对话"}
          aria-expanded={searchOpen}
          title={searchOpen ? "收起筛选" : "筛选对话"}
          onClick={() => {
            setSearchOpen((prev) => {
              if (prev) setQuery("");
              return !prev;
            });
          }}
        >
          {searchOpen ? <X className="size-3.5" aria-hidden="true" /> : <Search className="size-3.5" aria-hidden="true" />}
        </Button>
      </div>

      {searchOpen ? (
        <div className="xy-study-chats-search">
          <Input
            unstyled
            ref={searchInputRef}
            type="search"
            value={query}
            aria-label="筛选历史对话关键词"
            placeholder="筛选对话标题或提问…"
            className="xy-study-chats-search-input"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setQuery("");
                setSearchOpen(false);
              }
            }}
          />
        </div>
      ) : null}

      {groups.length === 0 ? (
        <div className="xy-study-chats-empty">
          <span>未找到包含「{query.trim()}」的对话</span>
        </div>
      ) : (
        groups.map((group) => (
          <div key={group.label} className="xy-study-chats-group">
            <div className="xy-study-chats-heading">
              {group.label === "置顶" ? (
                <span className="inline-flex items-center gap-1">
                  <Pin className="size-3" aria-hidden="true" />
                  <span>{group.label}</span>
                </span>
              ) : (
                group.label
              )}
            </div>
            <div className="xy-study-chats-list">
              {group.items.map((session) => {
                const isActive = activeChatId === session.id;
                const isEditing = editingId === session.id;
                return (
                  <div
                    key={session.id}
                    className={`xy-study-chat-item${isActive ? " is-active" : ""}`}
                  >
                    {isEditing ? (
                      <form
                        className="xy-study-chat-rename"
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleCommitRename(session);
                        }}
                      >
                        <Input
                          unstyled
                          type="text"
                          autoFocus
                          maxLength={60}
                          aria-label="重命名对话标题"
                          className="xy-study-chat-rename-input"
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          onBlur={() => handleCommitRename(session)}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") setEditingId(null);
                          }}
                        />
                        <button
                          type="submit"
                          className="xy-study-chat-more is-visible"
                          aria-label="保存新标题"
                        >
                          <Check className="size-3.5 text-xy-accent" aria-hidden="true" />
                        </button>
                      </form>
                    ) : (
                      <IosSwipeActionRow
                        actions={[
                          {
                            id: "pin",
                            label: session.favorite ? "取消" : "置顶",
                            icon: <Pin className="size-3.5" aria-hidden="true" />,
                            tone: "amber",
                            onAction: () => handleTogglePin(session),
                          },
                          {
                            id: "delete",
                            label: "删除",
                            icon: <Trash2 className="size-3.5" aria-hidden="true" />,
                            tone: "danger",
                            onAction: () => setDeleteTarget(session),
                          },
                        ]}
                      >
                        <IosContextMenuCard
                          title={session.title || "灵枢问策"}
                          subtitle={`${group.label} · ${session.messages.length} 条对话`}
                          actions={[
                            {
                              id: "open",
                              label: "打开对话",
                              icon: <MessageCircle className="size-4" />,
                              onSelect: () => handleOpen(session),
                            },
                            {
                              id: "pin",
                              label: session.favorite ? "取消置顶" : "置顶对话",
                              icon: <Pin className="size-4" />,
                              onSelect: () => handleTogglePin(session),
                            },
                            {
                              id: "rename",
                              label: "重命名",
                              icon: <Pencil className="size-4" />,
                              onSelect: () => {
                                setEditDraft(session.title || "灵枢问策");
                                setEditingId(session.id);
                              },
                            },
                            {
                              id: "delete",
                              label: "删除对话",
                              icon: <Trash2 className="size-4" />,
                              danger: true,
                              dividerBefore: true,
                              onSelect: () => setDeleteTarget(session),
                            },
                          ]}
                        >
                          <div className="flex w-full min-w-0 items-center">
                            <Button
                              unstyled
                              type="button"
                              className={`xy-study-chat-row${isActive ? " is-active" : ""}`}
                              aria-current={isActive ? "true" : undefined}
                              title={session.title || "灵枢问策"}
                              onClick={() => handleOpen(session)}
                            >
                              <span className="xy-study-chat-title">{session.title || "灵枢问策"}</span>
                            </Button>
                            <SidebarChatRowMenu
                              session={session}
                              onTogglePin={() => handleTogglePin(session)}
                              onStartRename={() => {
                                setEditDraft(session.title || "灵枢问策");
                                setEditingId(session.id);
                              }}
                              onRequestDelete={() => setDeleteTarget(session)}
                            />
                          </div>
                        </IosContextMenuCard>
                      </IosSwipeActionRow>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="删除这条对话？"
        description={`删除「${deleteTarget?.title || "灵枢问策"}」后将无法恢复，你的生辰档案与观象手账不受影响。`}
        confirmLabel="确认删除"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </section>
  );
}

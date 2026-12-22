import { MoreHorizontal, Pencil, Pin, PinOff, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ChatSession } from "../aiModelService";

export interface SidebarChatRowMenuProps {
  session: ChatSession;
  onTogglePin: () => void;
  onStartRename: () => void;
  onRequestDelete: () => void;
}

/**
 * Restrained ChatGPT / Open WebUI style overflow menu for a single sidebar conversation row.
 */
export function SidebarChatRowMenu({
  session,
  onTogglePin,
  onStartRename,
  onRequestDelete,
}: SidebarChatRowMenuProps) {
  const isPinned = Boolean(session.favorite);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        type="button"
        className="xy-study-chat-more"
        aria-label={`更多操作：${session.title || "灵枢问策"}`}
        title="更多操作"
        onClick={(e) => e.stopPropagation()}
      >
        <MoreHorizontal className="size-3.5" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-36">
        <DropdownMenuItem onClick={onTogglePin}>
          {isPinned ? (
            <PinOff className="size-3.5" aria-hidden="true" />
          ) : (
            <Pin className="size-3.5" aria-hidden="true" />
          )}
          <span>{isPinned ? "取消置顶" : "置顶对话"}</span>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onStartRename}>
          <Pencil className="size-3.5" aria-hidden="true" />
          <span>重命名</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-xy-danger" onClick={onRequestDelete}>
          <Trash2 className="size-3.5" aria-hidden="true" />
          <span>删除对话</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

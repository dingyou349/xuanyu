import { Pin, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IosSwipeActionRow } from "../components/motion/IosSwipeActionRow";
import {
  getChatSessions,
  saveChatSessions,
  upsertChatSession,
  type ChatSession,
} from "../aiModelService";
import { notifySessionsUpdated, requestMutateOracleChat } from "../mobile/mobileHomeBridge";

export interface GroupedConversations {
  label: string;
  items: ChatSession[];
}

export function groupRecentConversations(
  sessions: ChatSession[],
  query = "",
): GroupedConversations[] {
  const needle = query.trim().toLowerCase();
  const visible = sessions
    .filter((s) => {
      if (s.archived || s.messages.length === 0) return false;
      if (!needle) return true;
      const titleHit = (s.title || "").toLowerCase().includes(needle);
      const firstUser = s.messages.find((m) => m.role === "user")?.content || "";
      return titleHit || firstUser.toLowerCase().includes(needle);
    })
    .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0))
    .slice(0, needle ? 40 : 24);

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfWeek = startOfToday - 7 * 86_400_000;

  const buckets: Record<string, ChatSession[]> = {
    置顶: [],
    今天: [],
    昨天: [],
    近7天: [],
    更早: [],
  };

  for (const s of visible) {
    if (s.favorite) {
      buckets["置顶"].push(s);
      continue;
    }
    const ts = s.updatedAt || s.createdAt || 0;
    if (ts >= startOfToday) buckets["今天"].push(s);
    else if (ts >= startOfYesterday) buckets["昨天"].push(s);
    else if (ts >= startOfWeek) buckets["近7天"].push(s);
    else buckets["更早"].push(s);
  }

  return Object.entries(buckets)
    .filter(([, items]) => items.length > 0)
    .map(([label, items]) => ({ label, items }));
}

export interface MobileDrawerHistoryProps {
  groups: GroupedConversations[];
  onSelectSession: (session: ChatSession) => void;
}

function toggleSessionPin(session: ChatSession) {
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
}

function removeSession(session: ChatSession) {
  const handled = requestMutateOracleChat({ action: "delete", sessionId: session.id });
  if (!handled) {
    const remaining = getChatSessions().filter((item) => item.id !== session.id);
    saveChatSessions(remaining);
    notifySessionsUpdated();
  }
}

export function MobileDrawerHistory({ groups, onSelectSession }: MobileDrawerHistoryProps) {
  if (groups.length === 0) return null;
  return (
    <section className="xy-mobile-drawer-history" aria-label="最近对话">
      {groups.map((group) => (
        <div key={group.label} className="xy-mobile-drawer-history-group">
          <div className="xy-mobile-drawer-group-label">{group.label}</div>
          {group.items.map((session) => (
            <IosSwipeActionRow
              key={session.id}
              actions={[
                {
                  id: "pin",
                  label: session.favorite ? "取消置顶" : "置顶",
                  icon: <Pin className="size-3.5" aria-hidden="true" />,
                  tone: "amber",
                  onAction: () => toggleSessionPin(session),
                },
                {
                  id: "delete",
                  label: "删除",
                  icon: <Trash2 className="size-3.5" aria-hidden="true" />,
                  tone: "danger",
                  onAction: () => removeSession(session),
                },
              ]}
            >
              <Button
                unstyled
                type="button"
                className="xy-mobile-drawer-chat-row"
                onClick={() => onSelectSession(session)}
              >
                <span className="xy-mobile-drawer-chat-title">
                  {session.title || "灵枢问策"}
                </span>
              </Button>
            </IosSwipeActionRow>
          ))}
        </div>
      ))}
    </section>
  );
}

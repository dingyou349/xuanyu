import { Button } from "@/components/ui/button";
import type { ChatSession } from "../aiModelService";

export interface GroupedConversations {
  label: string;
  items: ChatSession[];
}

export function groupRecentConversations(sessions: ChatSession[]): GroupedConversations[] {
  const visible = sessions
    .filter((s) => !s.archived && s.messages.length > 0)
    .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0))
    .slice(0, 18);

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfWeek = startOfToday - 7 * 86_400_000;

  const buckets: Record<string, ChatSession[]> = {
    今天: [],
    昨天: [],
    近7天: [],
    更早: [],
  };

  for (const s of visible) {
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

export function MobileDrawerHistory({ groups, onSelectSession }: MobileDrawerHistoryProps) {
  if (groups.length === 0) return null;
  return (
    <section className="xy-mobile-drawer-history" aria-label="最近对话">
      {groups.map((group) => (
        <div key={group.label} className="xy-mobile-drawer-history-group">
          <div className="xy-mobile-drawer-group-label">{group.label}</div>
          {group.items.map((session) => (
            <Button
              key={session.id}
              unstyled
              type="button"
              className="xy-mobile-drawer-chat-row"
              onClick={() => onSelectSession(session)}
            >
              <span className="xy-mobile-drawer-chat-title">
                {session.title || "灵枢问策"}
              </span>
            </Button>
          ))}
        </div>
      ))}
    </section>
  );
}

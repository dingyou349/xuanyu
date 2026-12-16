import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import styles from "./agent-hub.module.css";

export interface AgentFollowupBarProps {
  followups: string[];
  disabled?: boolean;
  onSelectFollowup: (question: string) => void;
}

export function AgentFollowupBar({ followups, disabled = false, onSelectFollowup }: AgentFollowupBarProps) {
  if (!followups.length) return null;

  return (
    <div className={styles.followupBar} role="group" aria-label="智能追问建议">
      <span className={styles.followupTitle}>继续深入追问</span>
      <div className={styles.followupChips}>
        {followups.slice(0, 3).map((question) => (
          <Button
            key={question}
            type="button"
            variant="outline"
            size="xs"
            disabled={disabled}
            className="h-auto min-h-8 max-w-full rounded-full px-3 py-1.5 text-left whitespace-normal"
            onClick={() => onSelectFollowup(question)}
          >
            <span>{question}</span>
            <ArrowUpRight className="size-3 shrink-0 text-xy-accent" aria-hidden="true" />
          </Button>
        ))}
      </div>
    </div>
  );
}

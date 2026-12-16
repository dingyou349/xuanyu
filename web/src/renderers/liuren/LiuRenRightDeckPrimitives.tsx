import type { CSSProperties, ReactNode } from "react";
import { Card as SharedCard } from "@/components/ui/card";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { INFO_CARD } from "@/components/shared/surfaces";
import type { LiurenReferenceItem } from "./liurenTypes";

export const RIGHT_DECK_COLORS = {
  MUTED: "var(--xy-text-muted)",
  SOFT: "var(--xy-text-secondary)",
  TEXT: "var(--xy-text)",
  ACCENT: "var(--xy-gold)",
  WARN: "var(--xy-danger)",
  CARD_BORDER: "var(--xy-border)",
} as const;

export const rightDeckTitleStyle: CSSProperties = {
  fontWeight: 600,
  color: RIGHT_DECK_COLORS.TEXT,
  marginBottom: 4,
};

export const rightDeckSmallStyle: CSSProperties = {
  fontSize: 11,
  color: RIGHT_DECK_COLORS.MUTED,
};

export const rightDeckBodyStyle: CSSProperties = {
  fontSize: 12,
  color: RIGHT_DECK_COLORS.SOFT,
  lineHeight: "20px",
  whiteSpace: "pre-wrap",
  overflowWrap: "anywhere",
};

export const RIGHT_DECK_WX_COLOR: Record<string, string> = {
  木: "var(--xy-wuxing-wood)",
  火: "var(--xy-wuxing-fire)",
  土: "var(--xy-wuxing-earth)",
  金: "var(--xy-wuxing-metal)",
  水: "var(--xy-wuxing-water)",
};

export function RightDeckCard({
  heading,
  badge,
  children,
}: {
  heading?: string;
  badge?: string;
  children: ReactNode;
}) {
  return (
    <SharedCard size="sm" className={`${INFO_CARD} xy-liuren-card`}>
      {heading && (
        <SectionHeader
          title={heading}
          action={badge ? <span className="xy-status-badge">{badge}</span> : undefined}
        />
      )}
      {children}
    </SharedCard>
  );
}

export function ReferenceCards<T extends LiurenReferenceItem>({
  items,
  textOf,
  emptyText,
  badge,
}: {
  items: T[];
  textOf: (item: T) => string;
  emptyText: string;
  badge?: string;
}) {
  if (!items.length) {
    return (
      <RightDeckCard>
        <div style={rightDeckSmallStyle}>{emptyText}</div>
      </RightDeckCard>
    );
  }
  return (
    <>
      {items.map((item) => (
        <RightDeckCard key={item.key} heading={item.name} badge={badge}>
          <div style={rightDeckBodyStyle}>{textOf(item)}</div>
          {item.evidence && item.evidence.length ? (
            <div style={{ ...rightDeckSmallStyle, marginTop: 6 }}>
              依据：{item.evidence.join("；")}
            </div>
          ) : null}
        </RightDeckCard>
      ))}
    </>
  );
}

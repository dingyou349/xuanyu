import { useMemo } from "react";
import { Cake, Sparkles } from "lucide-react";
import type { UserProfile } from "../../profile/profileManager";

export interface UpcomingBirthItem {
  profile: UserProfile;
  daysUntil: number;
  monthDayLabel: string;
}

export function findUpcomingBirthdays(
  profiles: UserProfile[],
  today: Date = new Date(),
  windowDays = 30,
): UpcomingBirthItem[] {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const out: UpcomingBirthItem[] = [];
  for (const profile of profiles) {
    const match = profile.date?.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (!match) continue;
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (!month || !day) continue;
    let next = new Date(start.getFullYear(), month - 1, day);
    if (next.getTime() < start.getTime()) {
      next = new Date(start.getFullYear() + 1, month - 1, day);
    }
    const diffDays = Math.round((next.getTime() - start.getTime()) / 86400000);
    if (diffDays >= 0 && diffDays <= windowDays) {
      out.push({
        profile,
        daysUntil: diffDays,
        monthDayLabel: `${month}月${day}日`,
      });
    }
  }
  return out.sort((a, b) => a.daysUntil - b.daysUntil);
}

export interface UpcomingBirthStripProps {
  profiles: UserProfile[];
  onInspectPerson: (profile: UserProfile) => void;
  onAskSolarReturn?: (profile: UserProfile) => void;
}

/**
 * Monica CRM style 30-day upcoming birthday & solar-return reminder strip.
 */
export function UpcomingBirthStrip({
  profiles,
  onInspectPerson,
  onAskSolarReturn,
}: UpcomingBirthStripProps) {
  const items = useMemo(() => findUpcomingBirthdays(profiles), [profiles]);
  if (items.length === 0) return null;

  return (
    <section
      className="xy-upcoming-birth-strip"
      aria-label="近期生辰与太阳返照提醒"
      data-testid="upcoming-birth-strip"
    >
      <div className="xy-upcoming-birth-head">
        <Cake className="size-3.5 text-xy-accent" aria-hidden="true" />
        <span>未来 30 天生辰 / 太阳返照窗口</span>
      </div>
      <div className="xy-upcoming-birth-list">
        {items.slice(0, 6).map(({ profile, daysUntil, monthDayLabel }) => (
          <div key={profile.id} className="xy-upcoming-birth-chip">
            <button
              type="button"
              className="xy-upcoming-birth-main"
              onClick={() => onInspectPerson(profile)}
            >
              <strong>{profile.name}</strong>
              <span className="xy-telemetry-num text-xy-text-muted">{monthDayLabel}</span>
              <span className="xy-upcoming-birth-days">
                {daysUntil === 0 ? "今日生辰" : `${daysUntil} 天后`}
              </span>
            </button>
            {onAskSolarReturn ? (
              <button
                type="button"
                className="xy-upcoming-birth-ask"
                title={`为 ${profile.name} 推演今年太阳返照与流年`}
                onClick={() => onAskSolarReturn(profile)}
              >
                <Sparkles className="size-3" aria-hidden="true" />
                <span>看返照</span>
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}

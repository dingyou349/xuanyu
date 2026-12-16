import { useMemo } from "react";
import { Sparkles } from "lucide-react";
import { getStoredProfiles, type UserProfile } from "../../profile/profileManager";

export interface SynastryQuickPartnerChipsProps {
  activeProfileId: string;
  selectedSecondName?: string;
  calculating?: boolean;
  onSelectPartner: (profile: UserProfile) => void;
}

/**
 * One-tap archived profile chips for Person B on the Synastry entry card.
 * Selecting any chip fills Person B and directly launches calculation.
 */
export function SynastryQuickPartnerChips({
  activeProfileId,
  selectedSecondName,
  calculating = false,
  onSelectPartner,
}: SynastryQuickPartnerChipsProps) {
  const partners = useMemo(
    () =>
      getStoredProfiles()
        .filter((profile) => profile.id !== activeProfileId && Boolean(profile.date && profile.time))
        .slice(0, 6),
    [activeProfileId],
  );

  if (partners.length === 0) return null;

  return (
    <div className="xy-quick-partner-strip" role="group" aria-label="快捷合盘对象">
      <div className="xy-quick-partner-head">
        <span className="xy-quick-partner-label">一键合盘 · 选择对方档案</span>
        <span className="xy-quick-partner-hint">点选即刻出盘</span>
      </div>
      <div className="xy-quick-partner-chips">
        {partners.map((partner) => {
          const isCurrent = selectedSecondName === partner.name;
          return (
            <button
              key={partner.id}
              type="button"
              disabled={calculating}
              className={`xy-quick-partner-chip${isCurrent ? " is-selected" : ""}`}
              onClick={() => onSelectPartner(partner)}
            >
              <span className="xy-quick-partner-badge" aria-hidden="true">B</span>
              <span className="xy-quick-partner-copy">
                <strong className="xy-quick-partner-name">{partner.name}</strong>
                <small className="xy-quick-partner-meta xy-telemetry-num">
                  {partner.date}{partner.cityName ? ` · ${partner.cityName}` : ""}
                </small>
              </span>
              <Sparkles size={13} className="xy-quick-partner-arrow" aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

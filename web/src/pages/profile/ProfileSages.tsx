import { Button as ShadcnButton } from "@/components/ui/button";
import { SageCasesSection } from "../../profile/SageCasesSection";
import type { SageCase } from "../../profile/sageCaseData";
import type { UserProfile } from "../../profile/profileManager";

export function ProfileSages({
  activeProfileId,
  userProfilesCount,
  onSelectForChart,
  onSetAsActiveProfile,
  onImportToMyProfiles,
  onSwitchToMyProfiles,
}: {
  activeProfileId: string;
  userProfilesCount: number;
  onSelectForChart: (sage: SageCase) => void;
  onSetAsActiveProfile: (sage: SageCase) => void;
  onImportToMyProfiles: (sage: SageCase) => void;
  onSwitchToMyProfiles?: () => void;
}) {
  return (
    <section aria-label="先贤案例">
      <div className="xy-profile-actions" style={{ marginBottom: "var(--xy-space-3)" }}>
        <ShadcnButton unstyled
          type="button"
          className="xy-btn xy-btn-secondary xy-btn-sm"
          onClick={() => { window.location.hash = "#astrodata"; }}
        >
           名人数据库 (5.9万+) ↗
        </ShadcnButton>
      </div>
      <SageCasesSection
        activeProfileId={activeProfileId}
        userProfilesCount={userProfilesCount}
        onSelectForChart={onSelectForChart}
        onSetAsActiveProfile={onSetAsActiveProfile}
        onImportToMyProfiles={onImportToMyProfiles}
        onSwitchToMyProfiles={onSwitchToMyProfiles}
      />
    </section>
  );
}

import { SageCasesSection } from "../../profile/SageCasesSection";
import type { SageCase } from "../../profile/sageCaseData";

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
  onSelectForChart: (sage: SageCase, preferredKind?: string) => void;
  onSetAsActiveProfile: (sage: SageCase) => void;
  onImportToMyProfiles: (sage: SageCase) => void;
  onSwitchToMyProfiles?: () => void;
}) {
  return (
    <section aria-label="先贤案例">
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

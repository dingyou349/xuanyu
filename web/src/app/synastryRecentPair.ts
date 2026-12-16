import type { UserProfile } from "../profile/profileManager";
import { buildSynastryLaunchFromProfile } from "./synastryLaunch";
import {
  clearRecentSynastryPair,
  loadRecentSynastryPair,
  saveRecentSynastryPair,
  type SavedSynastryRecentPair,
} from "../platform/relative/synastryRecentPair";
import type { Chart } from "../types";

export { clearRecentSynastryPair, loadRecentSynastryPair, saveRecentSynastryPair, type SavedSynastryRecentPair };

/** Build and remember a direct synastry launch from activeProfile × secondaryProfile. */
export function prepareQuickSynastryLaunch(
  profileIdentity: string,
  chart: Chart | null,
  activeProfile: UserProfile,
  secondaryProfile: UserProfile,
) {
  const launch = buildSynastryLaunchFromProfile(chart, activeProfile, secondaryProfile);
  saveRecentSynastryPair(profileIdentity, launch.primaryName, launch.pairParams, launch.synDraft);
  return launch;
}

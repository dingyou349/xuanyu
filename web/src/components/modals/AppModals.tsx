import { AuthModal } from "../AuthModal";
import { ProfileModal, type ProfileEditorEntry } from "../../profile/ProfileModal";
import { DateTimePickerModal } from "../DateTimePickerModal";
import { CityPickerModal, type SelectedLocation } from "../CityPickerModal";
import { SavePanel, type SaveOperation } from "../../archive/SavePanel";
import type { SavedCalculation, ResultProvenance, Session } from "../../types";
import type { UserProfile } from "../../profile/profileManager";

export interface AppModalsProps {
  saveChart: SavedCalculation | null;
  saveKey: string;
  generation: number;
  saveOperations: SaveOperation[];
  saveProvenance: ResultProvenance;
  onOpenAuth: () => void;
  onCloseModal: () => void;

  auth: "login" | "register" | null;
  onAuthenticated: (session: Session, mode: "login" | "register") => void;
  onToggleAuthMode: (mode: "login" | "register") => void;

  showProfileModal: boolean;
  profileEditorEntry?: ProfileEditorEntry;
  profileFinalFocus?: () => HTMLElement | null;
  onCloseProfileModal: () => void;
  onProfileSelected: (profile: UserProfile) => void;

  showWheelDatePicker: boolean;
  onCloseWheelDatePicker: () => void;
  activeProfile: UserProfile;
  draft: Record<string, string>;
  onDateConfirm: (date: string, time: string) => void;
  onCityConfirm: (location: SelectedLocation) => void;

  showWheelCityPicker: boolean;
  onCloseWheelCityPicker: () => void;
}

export function AppModals({
  saveChart,
  saveKey,
  generation,
  saveOperations,
  saveProvenance,
  onOpenAuth,
  onCloseModal,
  auth,
  onAuthenticated,
  onToggleAuthMode,
  showProfileModal,
  profileEditorEntry,
  profileFinalFocus,
  onCloseProfileModal,
  onProfileSelected,
  showWheelDatePicker,
  onCloseWheelDatePicker,
  activeProfile,
  draft,
  onDateConfirm,
  onCityConfirm,
  showWheelCityPicker,
  onCloseWheelCityPicker,
}: AppModalsProps) {
  return (
    <>
      {saveChart && (
        <SavePanel
          key={saveKey}
          chart={saveChart}
          generation={generation}
          operations={saveOperations}
          provenance={saveProvenance}
          onLogin={onOpenAuth}
          onClose={onCloseModal}
        />
      )}
      <AuthModal
        auth={auth}
        onClose={onCloseModal}
        onAuthenticated={onAuthenticated}
        onToggleMode={onToggleAuthMode}
      />
      <ProfileModal
        isOpen={showProfileModal}
        editorEntry={profileEditorEntry}
        finalFocus={profileFinalFocus}
        onClose={onCloseProfileModal}
        onProfileSelected={onProfileSelected}
      />
      <DateTimePickerModal
        isOpen={showWheelDatePicker}
        longitude={draft.longitude !== undefined && draft.longitude !== "" && Number.isFinite(Number(draft.longitude)) ? Number(draft.longitude) : activeProfile.longitude}
        initialValue={{
          date: draft.date ?? activeProfile.date,
          time: draft.time ?? activeProfile.time,
        }}
        onConfirm={(d, t) => {
          onDateConfirm(d, t);
          onCloseWheelDatePicker();
        }}
        onCancel={onCloseWheelDatePicker}
      />
      <CityPickerModal
        isOpen={showWheelCityPicker}
        initialCityName={draft.cityName ?? activeProfile.cityName}
        initialLongitude={draft.longitude !== undefined && draft.longitude !== "" && Number.isFinite(Number(draft.longitude)) ? Number(draft.longitude) : activeProfile.longitude}
        initialLatitude={draft.latitude !== undefined && draft.latitude !== "" && Number.isFinite(Number(draft.latitude)) ? Number(draft.latitude) : activeProfile.latitude}
        initialZone={draft.zone ?? activeProfile.zone}
        onConfirm={(loc) => {
          onCityConfirm(loc);
          onCloseWheelCityPicker();
        }}
        onCancel={onCloseWheelCityPicker}
      />
    </>
  );
}

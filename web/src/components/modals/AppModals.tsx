import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import type { ProfileEditorEntry } from "../../profile/ProfileModal";
import type { SelectedLocation } from "../CityPickerModal";
import type { SaveOperation } from "../../archive/SavePanel";
import type { SavedCalculation, ResultProvenance, Session } from "../../types";
import type { TechniqueTimeKind } from "../../design/techniqueCapabilities";
import { chartZoneCurrentCivil } from "../time/civilZone";
import type { UserProfile } from "../../profile/profileManager";
import { GlassFormDialogHostContext } from "../GlassFormDialog";

const LazyAuthModal = lazy(() =>
  import("../AuthModal").then((m) => ({ default: m.AuthModal }))
);
const LazySavePanel = lazy(() =>
  import("../../archive/SavePanel").then((m) => ({ default: m.SavePanel }))
);
const LazyProfileModal = lazy(() =>
  import("../../profile/ProfileModal").then((m) => ({ default: m.ProfileModal }))
);
const LazyDateTimePickerModal = lazy(() =>
  import("../DateTimePickerModal").then((m) => ({ default: m.DateTimePickerModal }))
);
const LazyCityPickerModal = lazy(() =>
  import("../CityPickerModal").then((m) => ({ default: m.CityPickerModal }))
);

function ModalLoadingFallback({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`正在加载${label}`}
      className="pointer-events-none fixed inset-0 z-(--xy-z-modal) flex items-center justify-center"
    >
      <div className="inline-flex items-center gap-2 rounded-full border border-xy-border-strong bg-xy-surface-raised px-3.5 py-2 text-xs font-medium text-xy-text-secondary shadow-(--xy-shadow-floating)">
        <span className="xy-spinner" aria-hidden="true" />
        <span>正在加载…</span>
      </div>
    </div>
  );
}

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
  onSaveAndChart?: (profile: UserProfile) => void;

  showWheelDatePicker: boolean;
  onCloseWheelDatePicker: () => void;
  datePickerTimeKind?: TechniqueTimeKind;
  allowTrueSolarTime?: boolean;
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
  onSaveAndChart,
  showWheelDatePicker,
  onCloseWheelDatePicker,
  datePickerTimeKind,
  allowTrueSolarTime,
  activeProfile,
  draft,
  onDateConfirm,
  onCityConfirm,
  showWheelCityPicker,
  onCloseWheelCityPicker,
}: AppModalsProps) {
  // Lazy-mount Base UI dialogs/drawers on first open, then keep mounted with `open={false}`
  // so `[data-ending-style]` exit transitions play cleanly without abrupt unmounting.
  const [mountedProfile, setMountedProfile] = useState(showProfileModal);
  const [mountedDatePicker, setMountedDatePicker] = useState(showWheelDatePicker);
  const [mountedCityPicker, setMountedCityPicker] = useState(showWheelCityPicker);

  // Retain active SavePanel / AuthModal payloads during their Base UI closing transition.
  const [retainedSave, setRetainedSave] = useState<{ chart: SavedCalculation; key: string } | null>(
    saveChart ? { chart: saveChart, key: saveKey } : null,
  );
  const [retainedAuth, setRetainedAuth] = useState<"login" | "register" | null>(auth);

  useEffect(() => {
    if (showProfileModal && !mountedProfile) setMountedProfile(true);
  }, [showProfileModal, mountedProfile]);

  useEffect(() => {
    if (showWheelDatePicker && !mountedDatePicker) setMountedDatePicker(true);
  }, [showWheelDatePicker, mountedDatePicker]);

  useEffect(() => {
    if (showWheelCityPicker && !mountedCityPicker) setMountedCityPicker(true);
  }, [showWheelCityPicker, mountedCityPicker]);

  useEffect(() => {
    if (saveChart) {
      setRetainedSave({ chart: saveChart, key: saveKey });
    }
  }, [saveChart, saveKey]);

  useEffect(() => {
    if (auth) {
      setRetainedAuth(auth);
    }
  }, [auth]);

  const activeSaveChart = saveChart ?? retainedSave?.chart ?? null;
  const activeSaveKey = saveChart ? saveKey : (retainedSave?.key ?? saveKey);
  const activeAuth = auth ?? retainedAuth;

  const saveHostValue = useMemo(
    () => ({
      open: Boolean(saveChart),
      onOpenChangeComplete: (nextOpen: boolean) => {
        if (!nextOpen) setRetainedSave(null);
      },
    }),
    [saveChart],
  );

  const authHostValue = useMemo(
    () => ({
      open: Boolean(auth),
      onOpenChangeComplete: (nextOpen: boolean) => {
        if (!nextOpen) setRetainedAuth(null);
      },
    }),
    [auth],
  );

  return (
    <>
      {activeSaveChart && (
        <GlassFormDialogHostContext.Provider value={saveHostValue}>
          <Suspense fallback={saveChart ? <ModalLoadingFallback label="保存面板" /> : null}>
            <LazySavePanel
              key={activeSaveKey}
              chart={activeSaveChart}
              generation={generation}
              operations={saveOperations}
              provenance={saveProvenance}
              onLogin={onOpenAuth}
              onClose={onCloseModal}
            />
          </Suspense>
        </GlassFormDialogHostContext.Provider>
      )}
      {activeAuth && (
        <GlassFormDialogHostContext.Provider value={authHostValue}>
          <Suspense fallback={auth ? <ModalLoadingFallback label="账号窗口" /> : null}>
            <LazyAuthModal
              auth={activeAuth}
              onClose={onCloseModal}
              onAuthenticated={onAuthenticated}
              onToggleMode={onToggleAuthMode}
            />
          </Suspense>
        </GlassFormDialogHostContext.Provider>
      )}
      {(mountedProfile || showProfileModal) && (
        <Suspense fallback={showProfileModal ? <ModalLoadingFallback label="档案管理" /> : null}>
          <LazyProfileModal
            isOpen={showProfileModal}
            editorEntry={profileEditorEntry}
            finalFocus={profileFinalFocus}
            onClose={onCloseProfileModal}
            onProfileSelected={onProfileSelected}
            onSaveAndChart={onSaveAndChart}
          />
        </Suspense>
      )}
      {(mountedDatePicker || showWheelDatePicker) && (
        <Suspense fallback={showWheelDatePicker ? <ModalLoadingFallback label="时间选择" /> : null}>
          <LazyDateTimePickerModal
            isOpen={showWheelDatePicker}
            longitude={draft.longitude !== undefined && draft.longitude !== "" && Number.isFinite(Number(draft.longitude)) ? Number(draft.longitude) : activeProfile.longitude}
            zone={draft.zone ?? activeProfile.zone}
            timeKind={datePickerTimeKind}
            allowTrueSolarTime={allowTrueSolarTime}
            initialValue={(() => {
              if (draft.date && draft.time) return { date: draft.date, time: draft.time };
              if (datePickerTimeKind !== "natal") {
                try {
                  const now = chartZoneCurrentCivil(new Date(), draft.zone ?? activeProfile.zone ?? "+08:00");
                  return { date: draft.date ?? now.date, time: draft.time ?? now.time };
                } catch {
                  const now = chartZoneCurrentCivil(new Date(), "+08:00");
                  return { date: draft.date ?? now.date, time: draft.time ?? now.time };
                }
              }
              return {
                date: draft.date ?? activeProfile.date,
                time: draft.time ?? activeProfile.time,
              };
            })()}
            onConfirm={(d, t) => {
              onDateConfirm(d, t);
              onCloseWheelDatePicker();
            }}
            onCancel={onCloseWheelDatePicker}
          />
        </Suspense>
      )}
      {(mountedCityPicker || showWheelCityPicker) && (
        <Suspense fallback={showWheelCityPicker ? <ModalLoadingFallback label="地点选择" /> : null}>
          <LazyCityPickerModal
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
        </Suspense>
      )}
    </>
  );
}

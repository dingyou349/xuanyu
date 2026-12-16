import "@/styles/modules/profile/profile-styles";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Compass, Sparkles } from "lucide-react";
import { useId } from "react";
import { CityPickerModal } from "../components/CityPickerModal";
import { DateTimePickerModal } from "../components/DateTimePickerModal";
import { useBodyScrollLock } from "../hooks/useBodyScrollLock";
import { ProfileBirthLocationSection } from "./ProfileBirthLocationSection";
import {
  ProfileIdentitySection,
  ProfileLivePreviewAside,
  ProfilePreferencesSection,
  ProfileSmartPasteDrawer,
} from "./ProfileIdentitySection";
import { ProfileListPane } from "./ProfileListPane";
import { ProfileSageCasesPane } from "./ProfileSageCasesPane";
import type { UserProfile } from "./profileManager";
import { SAGE_CASES } from "./sageCaseData";
import { useProfileModalState, type ProfileEditorEntry } from "./useProfileModalState";
import "./profile-modal-redesign.css";

export type { ProfileEditorEntry };

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProfileSelected?: (profile: UserProfile) => void;
  onSaveAndChart?: (profile: UserProfile) => void;
  initialTab?: "profiles" | "sages";
  editorEntry?: ProfileEditorEntry;
  finalFocus?: () => HTMLElement | null;
}

export function ProfileModal({
  isOpen,
  onClose,
  onProfileSelected,
  onSaveAndChart,
  initialTab = "profiles",
  editorEntry,
  finalFocus,
}: ProfileModalProps) {
  const formId = useId();
  useBodyScrollLock(isOpen);
  const st = useProfileModalState({
    isOpen,
    onClose,
    onProfileSelected,
    onSaveAndChart,
    initialTab,
    editorEntry,
  });

  return (
    <Dialog
      open={isOpen}
      disablePointerDismissal
      onOpenChange={(open) => {
        if (!open) st.dismiss();
      }}
    >
      <DialogPortal>
        <DialogOverlay className="xy-overlay-backdrop profile-dialog-backdrop" />
        <div className="profile-modal-backdrop fixed inset-0 z-(--xy-z-modal) flex items-center justify-center p-4 pointer-events-none max-md:items-end max-md:p-0">
          <DialogPopup
            className={`profile-modal-container ${st.editorOpen ? "is-editor" : ""}`.trim()}
            data-glassy-float
            aria-labelledby="profile-modal-title"
            finalFocus={finalFocus}
            initialFocus={st.resolveInitialFocus}
          >
            <div className="profile-sheet-grabber" aria-hidden="true" />
            <div className="profile-modal-header">
              <div className="header-text-group">
                {st.editorOpen ? (
                  <>
                    <ShadcnButton
                      variant="ghost"
                      size="icon-sm"
                      ref={st.editorBack}
                      type="button"
                      className="form-back-arrow-btn"
                      onClick={st.closeEditor}
                      aria-label="返回档案列表"
                    >
                      ‹
                    </ShadcnButton>
                    <h3 id="profile-modal-title" className="sr-only">
                      档案管理
                    </h3>
                    <strong className="form-heading-title">
                      {st.editingProfile ? `档案编辑 · ${st.editingProfile.name}` : "新建档案"}
                    </strong>
                  </>
                ) : (
                  <h3 id="profile-modal-title">档案管理</h3>
                )}
              </div>

              <div className="header-actions">
                {!st.editorOpen && st.modalTab === "profiles" && (
                  <ShadcnButton
                    variant="default"
                    size="sm"
                    ref={st.createButton}
                    type="button"
                    className="profile-create-btn"
                    onClick={st.startCreating}
                    title="新增排盘人物档案"
                  >
                    + 新增档案
                  </ShadcnButton>
                )}
                {st.editorOpen && (
                  <ShadcnButton
                    variant="outline"
                    size="compact"
                    type="button"
                    className="profile-smart-toggle-btn"
                    aria-expanded={st.smartPasteOpen}
                    onClick={() => st.setSmartPasteOpen((v) => !v)}
                  >
                    <Sparkles size={13} aria-hidden="true" />
                    <span>智能粘贴</span>
                  </ShadcnButton>
                )}
                <ShadcnButton
                  variant="ghost"
                  size="icon-sm"
                  ref={st.closeButton}
                  type="button"
                  className="profile-close-btn"
                  onClick={st.dismiss}
                  aria-label="关闭档案管理"
                >
                  ✕
                </ShadcnButton>
              </div>
            </div>

            {st.profileError && (
              <div role="alert" className="profile-storage-error">
                {st.profileError}
              </div>
            )}

            <Tabs
              className="profile-sections"
              value={st.modalTab}
              onValueChange={(value) => st.setModalTab(value as "profiles" | "sages")}
            >
              {!st.editorOpen && (
                <TabsList activateOnFocus className="profile-modal-tab-bar" aria-label="档案管理板块切换">
                  <TabsTrigger value="profiles" className={`modal-tab-pill ${st.modalTab === "profiles" ? "active" : ""}`}>
                    我的档案 ({st.profiles.length})
                  </TabsTrigger>
                  <TabsTrigger value="sages" className={`modal-tab-pill ${st.modalTab === "sages" ? "active" : ""}`}>
                    先贤案例 ({SAGE_CASES.length})
                  </TabsTrigger>
                </TabsList>
              )}

              {st.editorOpen ? (
                <form ref={st.editFormRef} className="profile-edit-form" onSubmit={st.handleSaveForm}>
                  {st.livePreview && (
                    <div className="profile-mobile-telemetry-bar" aria-label="生辰实时速览">
                      <strong className="profile-live-bazi">{st.livePreview.baziLine}</strong>
                      <span className="profile-mobile-telemetry-meta xy-telemetry-num">
                        {st.livePreview.zodiac} · 真太阳 {st.livePreview.trueSolarTime}
                      </span>
                    </div>
                  )}

                  <div className="profile-editor-layout">
                    <div className="profile-editor-main">
                      {st.smartPasteOpen && (
                        <ProfileSmartPasteDrawer
                          formId={formId}
                          smartPasteText={st.smartPasteText}
                          smartPasteHint={st.smartPasteHint}
                          onSmartPasteTextChange={st.setSmartPasteText}
                          onApplySmartPaste={st.handleApplySmartPaste}
                        />
                      )}
                      <ProfileIdentitySection
                        formId={formId}
                        formName={st.formName}
                        formGender={st.formGender}
                        formCategory={st.formCategory}
                        categories={st.categories}
                        customCategoryDraft={st.customCategoryDraft}
                        onNameChange={st.setFormName}
                        onGenderChange={st.setFormGender}
                        onCategoryChange={st.setFormCategory}
                        onCustomCategoryDraftChange={st.setCustomCategoryDraft}
                        onAddCustomCategory={st.handleAddCustomCategory}
                      />
                      <ProfileBirthLocationSection
                        formId={formId}
                        formDate={st.formDate}
                        formTime={st.formTime}
                        formIsDst={st.formIsDst}
                        formCityName={st.formCityName}
                        formLongitude={st.formLongitude}
                        formLatitude={st.formLatitude}
                        formZone={st.formZone}
                        coordsExpanded={st.coordsExpanded}
                        pcCitySearch={st.pcCitySearch}
                        pcCitySuggestionsOpen={st.pcCitySuggestionsOpen}
                        pcSearchResults={st.pcSearchResults}
                        onDateChange={st.handleDateChange}
                        onTimeChange={st.setFormTime}
                        onSetNowBirthTime={st.setNowBirthTime}
                        onOpenDatePicker={() => st.setShowDatePicker(true)}
                        onIsDstChange={st.setFormIsDst}
                        onOpenCityPicker={() => st.setShowCityPicker(true)}
                        onPcCitySearchChange={st.setPcCitySearch}
                        onPcCitySuggestionsOpenChange={st.setPcCitySuggestionsOpen}
                        onSelectPcCity={st.handleSelectPcCity}
                        onToggleCoordsExpanded={() => st.setCoordsExpanded((v) => !v)}
                        onLongitudeChange={st.setFormLongitude}
                        onLatitudeChange={st.setFormLatitude}
                        onZoneChange={st.setFormZone}
                      />
                      <ProfilePreferencesSection
                        formId={formId}
                        formPinned={st.formPinned}
                        formNotes={st.formNotes}
                        onPinnedChange={st.setFormPinned}
                        onNotesChange={st.setFormNotes}
                      />
                      <input type="hidden" name="date" value={st.formDate} />
                      <input type="hidden" name="time" value={st.formTime} />
                      <input type="hidden" name="cityName" value={st.formCityName} />
                      <input type="hidden" name="longitude" value={st.formLongitude} />
                      <input type="hidden" name="latitude" value={st.formLatitude} />
                      <input type="hidden" name="zone" value={st.formZone} />
                    </div>

                    <ProfileLivePreviewAside
                      formName={st.formName}
                      formGender={st.formGender}
                      formCityName={st.formCityName}
                      formLongitude={st.formLongitude}
                      formLatitude={st.formLatitude}
                      formZone={st.formZone}
                      formIsDst={st.formIsDst}
                      livePreview={st.livePreview}
                    />
                  </div>

                  <div className="profile-form-footer">
                    <ShadcnButton variant="outline" type="button" className="btn-cancel" onClick={st.closeEditor}>
                      取消
                    </ShadcnButton>
                    <div className="profile-footer-primary-group">
                      <ShadcnButton variant="outline" type="submit" className="btn-save" disabled={st.profileBusy}>
                        {st.editingProfile ? "保存档案" : "仅保存"}
                      </ShadcnButton>
                      <ShadcnButton
                        variant="default"
                        type="button"
                        className="btn-save-chart"
                        disabled={st.profileBusy}
                        onClick={() => void st.persistProfileForm(true)}
                      >
                        <Compass size={14} aria-hidden="true" />
                        <span>保存并排盘</span>
                      </ShadcnButton>
                    </div>
                  </div>
                </form>
              ) : st.modalTab === "profiles" ? (
                <TabsContent keepMounted key="profiles" value="profiles" className="profile-tab-panel">
                  <ProfileListPane
                    profiles={st.profiles}
                    visibleProfiles={st.visibleProfiles}
                    activeId={st.activeId}
                    profileSearch={st.profileSearch}
                    profileCategory={st.profileCategory}
                    categories={st.categories}
                    confirmDeleteId={st.confirmDeleteId}
                    profileBusy={st.profileBusy}
                    profileListRef={st.profileList}
                    onSearchChange={st.setProfileSearch}
                    onCategoryChange={st.setProfileCategory}
                    onSelect={st.handleSelect}
                    onStartEditing={st.startEditing}
                    onToggleConfirmDelete={st.setConfirmDeleteId}
                    onConfirmDelete={(id) => void st.confirmDelete(id)}
                  />
                </TabsContent>
              ) : (
                <TabsContent keepMounted key="sages" value="sages" className="profile-tab-panel">
                  <ProfileSageCasesPane
                    sageCategory={st.sageCategory}
                    sageSearch={st.sageSearch}
                    filteredSages={st.filteredSages}
                    activeId={st.activeId}
                    profiles={st.profiles}
                    importedSageIds={st.importedSageIds}
                    onSageCategoryChange={st.setSageCategory}
                    onSageSearchChange={st.setSageSearch}
                    onSelectSage={st.handleSelectSage}
                    onImportSage={(sage, e) => void st.handleImportSage(sage, e)}
                  />
                </TabsContent>
              )}
              {!st.editorOpen && (
                <TabsContent
                  keepMounted
                  key={st.modalTab === "profiles" ? "sages" : "profiles"}
                  value={st.modalTab === "profiles" ? "sages" : "profiles"}
                  className="profile-tab-panel"
                />
              )}
            </Tabs>
          </DialogPopup>
        </div>
      </DialogPortal>

      <DateTimePickerModal
        isOpen={st.showDatePicker}
        initialValue={{ date: st.formDate, time: st.formTime }}
        longitude={Number(st.formLongitude) || 120.0}
        zone={st.formZone}
        allowTrueSolarTime={false}
        onConfirm={st.handleDateTimeConfirm}
        onCancel={() => st.setShowDatePicker(false)}
      />

      <CityPickerModal
        isOpen={st.showCityPicker}
        initialCityName={st.formCityName}
        initialLongitude={st.formLongitude}
        initialLatitude={st.formLatitude}
        initialZone={st.formZone}
        onConfirm={st.handleCityConfirm}
        onCancel={() => st.setShowCityPicker(false)}
      />
    </Dialog>
  );
}

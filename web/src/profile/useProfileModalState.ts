import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from "react";
import type { SelectedLocation } from "../components/CityPickerModal";
import { isChinaHistoricalDST, searchRegions, type RegionSearchResult } from "../data/chinaRegions";
import { ALL_PROFILES, filterProfiles, profileCategories } from "./ProfileBrowseControls";
import { computeProfileAstroPreview } from "./profileAstroPreview";
import { PROFILE_CATEGORIES_CHANGED_EVENT, addProfileCategory } from "./profileCategoryStore";
import {
  buildValidatedProfile,
  deleteProfileAndReload,
  importSageAndReload,
  saveProfileAndReload,
  type ProfileFormValues,
} from "./profileFormPersistence";
import {
  getActiveProfileId,
  getStoredProfiles,
  setActiveProfileId,
  touchProfileLastUsed,
  type UserProfile,
} from "./profileManager";
import { parseSmartProfileText } from "./profileSmartParse";
import { filterSageCases, sageToUserProfile, type SageCase } from "./sageCaseData";

export type ProfileEditorEntry = UserProfile | "new";

export function useProfileModalState({
  isOpen,
  onClose,
  onProfileSelected,
  onSaveAndChart,
  initialTab = "profiles",
  editorEntry,
}: {
  isOpen: boolean;
  onClose: () => void;
  onProfileSelected?: (profile: UserProfile) => void;
  onSaveAndChart?: (profile: UserProfile) => void;
  initialTab?: "profiles" | "sages";
  editorEntry?: ProfileEditorEntry;
}) {
  const [modalTab, setModalTab] = useState<"profiles" | "sages">(initialTab);
  const [sageCategory, setSageCategory] = useState<string>("全部");
  const [sageSearch, setSageSearch] = useState<string>("");
  const [importedSageIds, setImportedSageIds] = useState<Set<string>>(new Set());
  const [profiles, setProfiles] = useState<UserProfile[]>(getStoredProfiles);
  const [activeId, setActiveId] = useState<string>(getActiveProfileId);
  const [profileSearch, setProfileSearch] = useState("");
  const [profileCategory, setProfileCategory] = useState(ALL_PROFILES);
  const [editingProfile, setEditingProfile] = useState<UserProfile | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const profileList = useRef<HTMLDivElement>(null);
  const editFormRef = useRef<HTMLFormElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const editorBack = useRef<HTMLButtonElement>(null);
  const editorOrigin = useRef<{ id: string | null; scrollTop: number } | null>(null);
  const editorOpen = isCreating || editingProfile !== null;

  const [formName, setFormName] = useState("");
  const [formGender, setFormGender] = useState<"male" | "female">("male");
  const [formCategory, setFormCategory] = useState("朋友");
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [customCategoryDraft, setCustomCategoryDraft] = useState("");
  const [categoryRevision, setCategoryRevision] = useState(0);
  const [formDate, setFormDate] = useState("2000-01-01");
  const [formTime, setFormTime] = useState("12:00:00");
  const [formCityName, setFormCityName] = useState("北京 东城");
  const [formLongitude, setFormLongitude] = useState(116.41);
  const [formLatitude, setFormLatitude] = useState(39.92);
  const [formZone, setFormZone] = useState("+08:00");
  const [formIsDst, setFormIsDst] = useState(false);
  const [formPinned, setFormPinned] = useState(false);
  const [formNotes, setFormNotes] = useState("");

  const [smartPasteOpen, setSmartPasteOpen] = useState(false);
  const [smartPasteText, setSmartPasteText] = useState("");
  const [smartPasteHint, setSmartPasteHint] = useState("");

  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showCityPicker, setShowCityPicker] = useState(false);
  const [coordsExpanded, setCoordsExpanded] = useState(false);
  const [pcCitySearch, setPcCitySearch] = useState("");
  const [pcCitySuggestionsOpen, setPcCitySuggestionsOpen] = useState(false);

  const categories = useMemo(
    () => profileCategories(profiles, customCategories),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profiles, customCategories, categoryRevision],
  );
  const visibleProfiles = useMemo(
    () => filterProfiles(profiles, profileSearch, profileCategory, activeId),
    [profiles, profileSearch, profileCategory, activeId],
  );
  const livePreview = useMemo(
    () =>
      computeProfileAstroPreview({
        date: formDate,
        time: formTime,
        longitude: formLongitude,
        zone: formZone,
        isDst: formIsDst,
      }),
    [formDate, formTime, formLongitude, formZone, formIsDst],
  );
  const filteredSages = useMemo(() => filterSageCases(sageCategory, sageSearch), [sageCategory, sageSearch]);
  const pcSearchResults = useMemo(
    () => (pcCitySearch.trim() ? searchRegions(pcCitySearch).slice(0, 8) : []),
    [pcCitySearch],
  );

  useLayoutEffect(() => {
    if (!isOpen || !editorOrigin.current) return;
    if (editorOpen) {
      editorBack.current?.focus({ preventScroll: true });
      return;
    }
    const { id, scrollTop } = editorOrigin.current;
    editorOrigin.current = null;
    const list = profileList.current;
    if (!list) return;
    list.scrollTop = scrollTop;
    const opener = Array.from(list.querySelectorAll<HTMLButtonElement>("[data-profile-editor]")).find(
      (button) => button.dataset.profileEditor === id,
    );
    (opener ?? createButton.current)?.focus({ preventScroll: true });
  }, [editorOpen, isOpen]);

  useEffect(() => {
    const sync = () => {
      setProfiles(getStoredProfiles());
      setActiveId(getActiveProfileId());
    };
    const syncCats = () => setCategoryRevision((v) => v + 1);
    window.addEventListener("storage", sync);
    window.addEventListener("storage", syncCats);
    window.addEventListener("xuanyu:profiles_changed", sync);
    window.addEventListener(PROFILE_CATEGORIES_CHANGED_EVENT, syncCats);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("storage", syncCats);
      window.removeEventListener("xuanyu:profiles_changed", sync);
      window.removeEventListener(PROFILE_CATEGORIES_CHANGED_EVENT, syncCats);
    };
  }, []);

  const rememberEditorOrigin = (id: string | null) => {
    editorOrigin.current = { id, scrollTop: profileList.current?.scrollTop ?? 0 };
    setProfileError("");
    setConfirmDeleteId(null);
  };

  const resetEditor = () => {
    setIsCreating(false);
    setEditingProfile(null);
    setProfileError("");
    setPcCitySuggestionsOpen(false);
    setSmartPasteOpen(false);
    setSmartPasteText("");
    setSmartPasteHint("");
    setCustomCategoryDraft("");
    setCoordsExpanded(false);
  };

  const dismiss = () => {
    editorOrigin.current = null;
    resetEditor();
    onClose();
  };

  const closeEditor = editorEntry ? dismiss : resetEditor;

  const applyFormFields = (fields: ProfileFormValues) => {
    setFormName(fields.name);
    setFormGender(fields.gender);
    setFormCategory(fields.category);
    setFormDate(fields.date);
    setFormTime(fields.time);
    setFormCityName(fields.cityName);
    setFormLongitude(fields.longitude);
    setFormLatitude(fields.latitude);
    setFormZone(fields.zone);
    setFormIsDst(fields.isDst);
    setFormPinned(fields.pinned);
    setFormNotes(fields.notes);
    setPcCitySearch("");
    setSmartPasteOpen(false);
    setSmartPasteHint("");
  };

  const setNowBirthTime = () => {
    const now = new Date();
    const p2 = (n: number) => String(n).padStart(2, "0");
    setFormDate(`${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())}`);
    setFormTime(`${p2(now.getHours())}:${p2(now.getMinutes())}:00`);
  };

  const startEditing = (p: UserProfile) => {
    rememberEditorOrigin(p.id);
    setEditingProfile(p);
    setIsCreating(false);
    applyFormFields({
      name: p.name,
      gender: p.gender,
      category: p.category || "自己",
      date: p.date,
      time: p.time,
      cityName: p.cityName || "北京 东城",
      longitude: Number.isFinite(p.longitude) ? Math.round(p.longitude * 1e4) / 1e4 : 116.41,
      latitude: Number.isFinite(p.latitude) ? Math.round(p.latitude * 1e4) / 1e4 : 39.92,
      zone: p.zone,
      isDst: p.isDst || false,
      pinned: Boolean(p.pinned),
      notes: p.notes || "",
    });
  };

  const startCreating = () => {
    rememberEditorOrigin(null);
    setIsCreating(true);
    setEditingProfile(null);
    applyFormFields({
      name: "新档案",
      gender: "male",
      category: categories.includes("朋友") ? "朋友" : categories[0] ?? "",
      date: "2000-01-01",
      time: "12:00:00",
      cityName: "北京 东城",
      longitude: 116.41,
      latitude: 39.92,
      zone: "+08:00",
      isDst: false,
      pinned: false,
      notes: "",
    });
  };

  useLayoutEffect(() => {
    if (!isOpen || !editorEntry) return;
    setModalTab("profiles");
    if (editorEntry === "new") startCreating();
    else startEditing(editorEntry);
  }, [isOpen, editorEntry]);

  const handleApplySmartPaste = () => {
    const parsed = parseSmartProfileText(smartPasteText);
    if (parsed.matchedFields.length === 0) {
      setSmartPasteHint("未能识别出生辰信息，请参考格式示例重新输入：张三 1990年5月18日 10:30 杭州 男");
      return;
    }
    if (parsed.name) setFormName(parsed.name);
    if (parsed.gender) setFormGender(parsed.gender);
    if (parsed.category) setFormCategory(parsed.category);
    if (parsed.date) setFormDate(parsed.date);
    if (parsed.time) setFormTime(parsed.time);
    if (parsed.cityName) setFormCityName(parsed.cityName);
    if (parsed.longitude !== undefined) setFormLongitude(parsed.longitude);
    if (parsed.latitude !== undefined) setFormLatitude(parsed.latitude);
    if (parsed.zone) setFormZone(parsed.zone);
    if (parsed.isDst !== undefined) setFormIsDst(parsed.isDst);
    setSmartPasteHint(
      `已自动填充：${parsed.matchedFields.join("、")}${parsed.shichenNote ? `（${parsed.shichenNote}）` : ""}`,
    );
  };

  const handleAddCustomCategory = () => {
    const res = addProfileCategory(customCategoryDraft);
    if (!res.ok) {
      const trimmed = customCategoryDraft.trim();
      if (trimmed && categories.includes(trimmed)) {
        setFormCategory(trimmed);
        setCustomCategoryDraft("");
      }
      return;
    }
    setCategoryRevision((v) => v + 1);
    setCustomCategories((prev) => (prev.includes(res.name) ? prev : [...prev, res.name]));
    setFormCategory(res.name);
    setCustomCategoryDraft("");
  };

  const handleSelect = (profile: UserProfile) => {
    setActiveProfileId(profile.id);
    setActiveId(profile.id);
    void touchProfileLastUsed(profile.id);
    onProfileSelected?.(profile);
    onClose();
  };

  const handleSelectSage = (sage: SageCase) => handleSelect(sageToUserProfile(sage));

  const handleImportSage = async (sage: SageCase, e: MouseEvent) => {
    e.stopPropagation();
    if (profileBusy) return;
    setProfileBusy(true);
    setProfileError("");
    try {
      setProfiles(await importSageAndReload(sage));
      setImportedSageIds((prev) => new Set(prev).add(sage.id));
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : String(error));
    } finally {
      setProfileBusy(false);
    }
  };

  const persistProfileForm = async (launchChart: boolean) => {
    if (profileBusy) return;
    const built = buildValidatedProfile(
      {
        name: formName, gender: formGender, category: formCategory, date: formDate, time: formTime,
        cityName: formCityName, longitude: formLongitude, latitude: formLatitude, zone: formZone,
        isDst: formIsDst, pinned: formPinned, notes: formNotes,
      },
      editingProfile,
    );
    if (!built.ok) {
      setProfileError(built.error);
      return;
    }
    setProfileBusy(true);
    setProfileError("");
    try {
      const { profiles: updated, saved } = await saveProfileAndReload(built.profile, editingProfile);
      setProfiles(updated);
      if (launchChart) {
        setActiveProfileId(saved.id);
        setActiveId(saved.id);
        void touchProfileLastUsed(saved.id);
        resetEditor();
        if (onSaveAndChart) onSaveAndChart(saved);
        else handleSelect(saved);
        return;
      }
      if (editingProfile) closeEditor();
      else {
        resetEditor();
        handleSelect(saved);
      }
    } catch (error) {
      setProfiles(getStoredProfiles());
      setProfileError(error instanceof Error ? error.message : String(error));
    } finally {
      setProfileBusy(false);
    }
  };

  const handleSaveForm = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await persistProfileForm(false);
  };

  const confirmDelete = async (id: string) => {
    if (profileBusy) return;
    if (profiles.length <= 1) {
      setProfileError("请至少保留一份排盘档案");
      return;
    }
    setProfileBusy(true);
    setProfileError("");
    try {
      setProfiles(await deleteProfileAndReload(id, profiles));
      setActiveId(getActiveProfileId());
      setConfirmDeleteId(null);
    } catch (error) {
      setProfiles(getStoredProfiles());
      setProfileError(error instanceof Error ? error.message : String(error));
    } finally {
      setProfileBusy(false);
    }
  };

  const handleSelectPcCity = (res: RegionSearchResult) => {
    setFormCityName(res.title);
    setFormLongitude(Number(res.lng.toFixed(4)));
    setFormLatitude(Number(res.lat.toFixed(4)));
    setFormZone(res.zone);
    setPcCitySearch("");
  };

  const handleDateChange = (nextDate: string) => {
    setFormDate(nextDate);
    if (isChinaHistoricalDST(nextDate) && !formIsDst) setFormIsDst(true);
  };

  const handleDateTimeConfirm = (d: string, t: string) => {
    setFormDate(d);
    setFormTime(t);
    setShowDatePicker(false);
    if (isChinaHistoricalDST(d) && !formIsDst) setFormIsDst(true);
  };

  const handleCityConfirm = (loc: SelectedLocation) => {
    setFormCityName(loc.fullName);
    setFormLongitude(loc.longitude);
    setFormLatitude(loc.latitude);
    setFormZone(loc.zone);
    setShowCityPicker(false);
  };

  const resolveInitialFocus = useCallback(() => {
    const active = document.activeElement;
    if (active === editorBack.current || editFormRef.current?.contains(active)) return false;
    return editorBack.current ?? closeButton.current;
  }, []);

  return {
    modalTab, setModalTab, sageCategory, setSageCategory, sageSearch, setSageSearch, importedSageIds,
    profiles, activeId, profileSearch, setProfileSearch, profileCategory, setProfileCategory,
    editingProfile, profileBusy, profileError, confirmDeleteId, setConfirmDeleteId,
    profileList, editFormRef, createButton, closeButton, editorBack, editorOpen,
    formName, setFormName, formGender, setFormGender, formCategory, setFormCategory,
    customCategoryDraft, setCustomCategoryDraft, formDate, formTime, setFormTime,
    formCityName, formLongitude, setFormLongitude, formLatitude, setFormLatitude, formZone, setFormZone,
    formIsDst, setFormIsDst, formPinned, setFormPinned, formNotes, setFormNotes,
    smartPasteOpen, setSmartPasteOpen, smartPasteText, setSmartPasteText, smartPasteHint,
    showDatePicker, setShowDatePicker, showCityPicker, setShowCityPicker,
    coordsExpanded, setCoordsExpanded, pcCitySearch, setPcCitySearch,
    pcCitySuggestionsOpen, setPcCitySuggestionsOpen,
    categories, visibleProfiles, livePreview, filteredSages, pcSearchResults,
    dismiss, closeEditor, setNowBirthTime, startEditing, startCreating,
    handleApplySmartPaste, handleAddCustomCategory, handleSelect, handleSelectSage, handleImportSage,
    persistProfileForm, handleSaveForm, confirmDelete, handleSelectPcCity,
    handleDateChange, handleDateTimeConfirm, handleCityConfirm, resolveInitialFocus,
  };
}

import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { useState, useMemo, useEffect, useLayoutEffect, useId, useRef, type FormEvent } from "react";
import { Pencil, Trash2 } from "lucide-react";
import {
  type UserProfile,
  getStoredProfiles,
  getActiveProfileId,
  setActiveProfileId,
  saveProfile,
  deleteProfile,
  getZodiacSign,
} from "./profileManager";
import { SAGE_CASES, sageToUserProfile, type SageCase } from "./sageCaseData";
import { ZodiacGlyph } from "../renderers/astro/ZodiacGlyph";
import { DateTimePickerModal } from "../components/DateTimePickerModal";
import { CityPickerModal, type SelectedLocation } from "../components/CityPickerModal";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal } from "../components/ui/dialog";
import { Combobox, ComboboxInput, ComboboxItem, ComboboxList } from "../components/ui/combobox";
import { RadioGroup, RadioGroupItem } from "../components/ui/radio-group";
import { Switch } from "../components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { useBodyScrollLock } from "../components/xq-ui/useBodyScrollLock";
import { isChinaHistoricalDST, searchRegions, type RegionSearchResult } from "../data/chinaRegions";
import { ALL_PROFILES, filterProfiles, profileCategories, ProfileBrowseControls } from "./ProfileBrowseControls";
import "./profile-modal-redesign.css";

export type ProfileEditorEntry = UserProfile | "new";

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProfileSelected?: (profile: UserProfile) => void;
  initialTab?: "profiles" | "sages";
  editorEntry?: ProfileEditorEntry;
  finalFocus?: () => HTMLElement | null;
}

export function ProfileModal({ isOpen, onClose, onProfileSelected, initialTab = "profiles", editorEntry, finalFocus }: ProfileModalProps) {
  const formId = useId();
  useBodyScrollLock(isOpen);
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
  const profileList = useRef<HTMLDivElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const editorBack = useRef<HTMLButtonElement>(null);
  const editorOrigin = useRef<{ id: string | null; scrollTop: number } | null>(null);
  const editorOpen = isCreating || editingProfile !== null;
  const categories = useMemo(() => profileCategories(profiles), [profiles]);
  const visibleProfiles = useMemo(() => filterProfiles(profiles, profileSearch, profileCategory, activeId),
    [profiles, profileSearch, profileCategory, activeId]);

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
    const sync = () => { setProfiles(getStoredProfiles()); setActiveId(getActiveProfileId()); };
    window.addEventListener("storage", sync);
    window.addEventListener("horosa:profiles_changed", sync);
    return () => { window.removeEventListener("storage", sync); window.removeEventListener("horosa:profiles_changed", sync); };
  }, []);

  // Form interactive states
  const [formName, setFormName] = useState("");
  const [formGender, setFormGender] = useState<"male" | "female">("male");
  const [formCategory, setFormCategory] = useState("朋友");
  const [formDate, setFormDate] = useState("2000-01-01");
  const [formTime, setFormTime] = useState("12:00:00");
  const [formCityName, setFormCityName] = useState("北京 东城");
  const [formLongitude, setFormLongitude] = useState(116.41);
  const [formLatitude, setFormLatitude] = useState(39.92);
  const [formZone, setFormZone] = useState("+08:00");
  const [formIsDst, setFormIsDst] = useState(false);
  const [formNotes, setFormNotes] = useState("");

  // Modals
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showCityPicker, setShowCityPicker] = useState(false);
  const [pcCitySearch, setPcCitySearch] = useState("");
  const [pcCitySuggestionsOpen, setPcCitySuggestionsOpen] = useState(false);

  // Initialize form when opening edit or create
  const rememberEditorOrigin = (id: string | null) => {
    editorOrigin.current = { id, scrollTop: profileList.current?.scrollTop ?? 0 };
    setProfileError("");
  };

  const resetEditor = () => {
    setIsCreating(false);
    setEditingProfile(null);
    setProfileError("");
    setPcCitySuggestionsOpen(false);
  };
  const dismiss = () => {
    editorOrigin.current = null;
    resetEditor();
    onClose();
  };
  const closeEditor = editorEntry ? dismiss : resetEditor;

  const startEditing = (p: UserProfile) => {
    rememberEditorOrigin(p.id);
    setEditingProfile(p);
    setIsCreating(false);
    setFormName(p.name);
    setFormGender(p.gender);
    setFormCategory(p.category || "自己");
    setFormDate(p.date);
    setFormTime(p.time);
    setFormCityName(p.cityName || "北京 东城");
    setFormLongitude(p.longitude);
    setFormLatitude(p.latitude);
    setFormZone(p.zone);
    setFormIsDst(p.isDst || false);
    setFormNotes(p.notes || "");
    setPcCitySearch("");
  };

  const startCreating = () => {
    rememberEditorOrigin(null);
    setIsCreating(true);
    setEditingProfile(null);
    setFormName("新档案");
    setFormGender("male");
    setFormCategory("朋友");
    setFormDate("2000-01-01");
    setFormTime("12:00:00");
    setFormCityName("北京 东城");
    setFormLongitude(116.41);
    setFormLatitude(39.92);
    setFormZone("+08:00");
    setFormIsDst(false);
    setFormNotes("");
    setPcCitySearch("");
  };

  useLayoutEffect(() => {
    if (!isOpen || !editorEntry) return;
    setModalTab("profiles");
    if (editorEntry === "new") startCreating();
    else startEditing(editorEntry);
  }, [isOpen, editorEntry]);

  const handleSelect = (profile: UserProfile) => {
    setActiveProfileId(profile.id);
    setActiveId(profile.id);
    if (onProfileSelected) {
      onProfileSelected(profile);
    }
    onClose();
  };

  const handleSelectSage = (sage: SageCase) => {
    const p = sageToUserProfile(sage);
    handleSelect(p);
  };

  const handleImportSage = async (sage: SageCase, e: React.MouseEvent) => {
    e.stopPropagation();
    if (profileBusy) return;
    setProfileBusy(true); setProfileError("");
    try {
      const p = sageToUserProfile(sage);
      const expected = getStoredProfiles().find((item) => item.id === p.id) ?? null;
      if (!(await saveProfile(p, expected))) throw new Error("浏览器存储不可用，资料仅保留在当前页面");
      setProfiles(getStoredProfiles());
      setImportedSageIds((prev) => new Set(prev).add(sage.id));
    } catch (error) { setProfileError(error instanceof Error ? error.message : String(error)); }
    finally { setProfileBusy(false); }
  };

  const filteredSages = useMemo(() => {
    return SAGE_CASES.filter((s) => {
      if (sageCategory === "东方" && s.school !== "eastern") return false;
      if (sageCategory === "西方" && s.school !== "western") return false;
      if (sageCategory === "帝王" && s.category !== "emperor") return false;
      if (sageCategory === "大儒" && s.category !== "sage") return false;
      if (sageCategory === "科学" && s.category !== "science") return false;

      if (sageSearch.trim()) {
        const q = sageSearch.trim().toLowerCase();
        const match = [
          s.nameZh,
          s.nameEn,
          s.title,
          s.bazi || "",
          s.classicSource,
          s.cityName,
          s.solarSign,
          s.desc,
        ]
          .join(" ")
          .toLowerCase();
        return match.includes(q);
      }
      return true;
    });
  }, [sageCategory, sageSearch]);

  const handleSaveForm = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (profileBusy) return;
    setProfileBusy(true); setProfileError("");
    const newProfile: UserProfile = {
      id: editingProfile?.id ?? `profile-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`}`,
      name: formName.trim() || "未命名档案",
      gender: formGender,
      category: formCategory,
      date: formDate,
      time: formTime.length === 5 ? `${formTime}:00` : formTime,
      zone: formZone,
      latitude: Number(formLatitude),
      longitude: Number(formLongitude),
      cityName: formCityName.trim() || undefined,
      isDst: formIsDst,
      notes: formNotes.trim() || undefined,
      createdAt: editingProfile?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    };

    try {
      if (!(await saveProfile(newProfile, editingProfile))) throw new Error("浏览器存储不可用，资料仅保留在当前页面；请保留本页内容");
      const updated = getStoredProfiles();
      setProfiles(updated);
      if (editingProfile) closeEditor();
      else {
        resetEditor();
        handleSelect(updated.find((item) => item.id === newProfile.id) ?? newProfile);
      }
    } catch (error) {
      setProfiles(getStoredProfiles());
      setProfileError(error instanceof Error ? error.message : String(error));
    } finally { setProfileBusy(false); }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (profileBusy) return;
    if (profiles.length <= 1) { setProfileError("请至少保留一份排盘档案"); return; }
    if (!confirm("确定要删除此档案吗？")) return;
    setProfileBusy(true); setProfileError("");
    try {
      const expected = profiles.find((p) => p.id === id);
      if (!expected) throw new Error("档案已改变，请刷新后重试");
      if (!(await deleteProfile(id, expected))) throw new Error("浏览器存储不可用，此更改仅保留在当前页面");
      setProfiles(getStoredProfiles());
      setActiveId(getActiveProfileId());
    } catch (error) {
      setProfiles(getStoredProfiles());
      setProfileError(error instanceof Error ? error.message : String(error));
    } finally { setProfileBusy(false); }
  };

  // PC quick search match
  const pcSearchResults = useMemo(() => {
    if (!pcCitySearch.trim()) return [];
    return searchRegions(pcCitySearch).slice(0, 8);
  }, [pcCitySearch]);

  const handleSelectPcCity = (res: RegionSearchResult) => {
    setFormCityName(res.title);
    setFormLongitude(Number(res.lng.toFixed(4)));
    setFormLatitude(Number(res.lat.toFixed(4)));
    setFormZone(res.zone);
    setPcCitySearch("");
  };

  // Handle Date Time Confirm from Wheel Picker
  const handleDateTimeConfirm = (d: string, t: string) => {
    setFormDate(d);
    setFormTime(t);
    setShowDatePicker(false);
    // If date falls in China DST, auto suggest
    if (isChinaHistoricalDST(d) && !formIsDst) {
      setFormIsDst(true);
    }
  };

  // Handle City Confirm from Wheel Picker
  const handleCityConfirm = (loc: SelectedLocation) => {
    setFormCityName(loc.fullName);
    setFormLongitude(loc.longitude);
    setFormLatitude(loc.latitude);
    setFormZone(loc.zone);
    setShowCityPicker(false);
  };

  // DST Warning check
  const inHistoricalDstPeriod = isChinaHistoricalDST(formDate);

  return (
    <Dialog open={isOpen} disablePointerDismissal onOpenChange={(open) => { if (!open) dismiss(); }}>
      <DialogPortal>
        <div className="profile-modal-backdrop">
          <DialogOverlay unstyled contained className="profile-dialog-backdrop" />
          <DialogPopup className="profile-modal-container" data-glassy-float aria-labelledby="profile-modal-title" finalFocus={finalFocus}
            initialFocus={() => {
              const back = editorBack.current;
              if (back?.form?.contains(document.activeElement)) return false;
              return back ?? closeButton.current;
            }}>
        {/* Header */}
        <div className="profile-modal-header">
          <div className="header-text-group">
            <h3 id="profile-modal-title">档案管理</h3>
          </div>
          <div className="header-actions">
            {!isCreating && !editingProfile && modalTab === "profiles" && (
              <ShadcnButton unstyled
                ref={createButton}
                type="button"
                className="profile-create-btn"
                onClick={startCreating}
                title="新增排盘人物档案"
              >
                + 新增档案
              </ShadcnButton>
            )}
            <ShadcnButton unstyled
              ref={closeButton}
              type="button"
              className="profile-close-btn"
              onClick={dismiss}
              aria-label="关闭档案管理"
            >
              ✕
            </ShadcnButton>
          </div>
        </div>

        {profileError && <div role="alert" className="profile-storage-error">{profileError}</div>}

        <Tabs unstyled className="profile-sections" value={modalTab}
          onValueChange={(value) => setModalTab(value as "profiles" | "sages")}>
        {/* 板块分段选择器（仅在浏览列表模式下展示） */}
        {!isCreating && !editingProfile && (
          <TabsList unstyled activateOnFocus className="profile-modal-tab-bar" aria-label="档案管理板块切换">
            <TabsTrigger unstyled value="profiles"
              className={`modal-tab-pill ${modalTab === "profiles" ? "active" : ""}`}
            >
              我的档案 ({profiles.length})
            </TabsTrigger>
            <TabsTrigger unstyled value="sages"
              className={`modal-tab-pill ${modalTab === "sages" ? "active" : ""}`}
            >
              先贤案例 ({SAGE_CASES.length})
            </TabsTrigger>
          </TabsList>
        )}

        {/* Edit / Create Form View (对齐用户截图 1: 档案编辑结构) */}
        {(isCreating || editingProfile) ? (
          <form className="profile-edit-form" onSubmit={handleSaveForm}>
            <div className="form-heading">
              <ShadcnButton unstyled
                ref={editorBack}
                type="button"
                className="form-back-arrow-btn"
                onClick={closeEditor}
                aria-label="返回档案列表"
              >
                ‹
              </ShadcnButton>
              <strong className="form-heading-title">
                {editingProfile ? `档案编辑 · ${editingProfile.name}` : "新建档案"}
              </strong>
              <ShadcnButton unstyled
                type="button"
                className="form-cancel-btn"
                onClick={closeEditor}
              >
                取消
              </ShadcnButton>
            </div>

            <div className="profile-roller-form-body">
              {/* 1. 姓名 / 标识 */}
              <div className="roller-form-row">
                <label className="row-label" htmlFor={`${formId}-name`}>姓名 / 标识</label>
                <div className="row-input-wrap">
                  <ShadcnInput unstyled
                    id={`${formId}-name`}
                    name="name"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="如：自己、王刚、乾造示例"
                    required
                    className="roller-text-input"
                  />
                </div>
              </div>

              {/* 2. 性别 (对齐截图 1: ○ 男  ● 女) */}
              <div className="roller-form-row">
                <span className="row-label">性别</span>
                <RadioGroup className="roller-gender-selector" aria-label="性别选择" name="gender"
                  value={formGender} onValueChange={(value) => setFormGender(value as "male" | "female")}>
                  <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="male"
                    className={`gender-radio-item ${formGender === "male" ? "active" : ""}`}>
                    <span className="gender-check-dot" aria-hidden="true">
                      {formGender === "male" ? "✓" : "○"}
                    </span>
                    <span className="gender-label-text">乾造 / 男 (♂)</span>
                  </RadioGroupItem>
                  <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="female"
                    className={`gender-radio-item ${formGender === "female" ? "active" : ""}`}>
                    <span className="gender-check-dot" aria-hidden="true">
                      {formGender === "female" ? "✓" : "○"}
                    </span>
                    <span className="gender-label-text">坤造 / 女 (♀)</span>
                  </RadioGroupItem>
                </RadioGroup>
              </div>

              {/* 3. 分类 (对齐截图 1: 分类 朋友 >) */}
              <div className="roller-form-row">
                <span className="row-label">分类</span>
                <RadioGroup className="roller-category-pills" name="category" aria-label="档案分类"
                  value={formCategory} onValueChange={setFormCategory}>
                  {categories.map((cat) => (
                    <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value={cat}
                      key={cat}
                      className={`cat-pill ${formCategory === cat ? "active" : ""}`}
                    >
                      {cat}
                    </RadioGroupItem>
                  ))}
                </RadioGroup>
              </div>

              {/* 4. 出生日期 (公历) (对齐截图 1: 出生日期(公历) 2000-01-01 12:00 >) */}
              <ShadcnButton unstyled type="button"
                className="roller-form-row clickable-row"
                aria-label="修改出生日期"
                aria-haspopup="dialog"
                onClick={() => setShowDatePicker(true)}
                title="点击呼出公历/农历/干支滚轮时间选择器"
              >
                <div className="row-label-group">
                  <span className="row-label">出生日期 (公历)</span>
                  <span className="row-subtag">五列滚轮 / 农历联动</span>
                </div>
                <div className="row-value-action">
                  <span className="row-display-value">
                    {formDate} {formTime.slice(0, 5)}
                  </span>
                  <span className="row-chevron">›</span>
                </div>
              </ShadcnButton>

              {/* PC端出生日期快捷增减与当前时刻按钮 (PC体验优化) */}
              <div className="pc-quick-time-assist">
                <ShadcnButton unstyled
                  type="button"
                  className="pc-time-now-btn"
                  onClick={() => {
                    const now = new Date();
                    const d = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
                    const t = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:00`;
                    setFormDate(d);
                    setFormTime(t);
                  }}
                  title="一键将时间设为此刻"
                >
                  当前时刻
                </ShadcnButton>
                <ShadcnButton unstyled
                  type="button"
                  className="pc-open-picker-btn"
                  onClick={() => setShowDatePicker(true)}
                >
                  滚轮调节
                </ShadcnButton>
                <span className="zodiac-preview-pill">✦ {getZodiacSign(formDate)}</span>
              </div>

              {/* 5. 夏令时 (对齐截图 1: 夏令时 ⓘ 开关) */}
              <div className="roller-form-row dst-row">
                <div className="row-label-group">
                  <div className="label-with-info">
                    <span className="row-label" id={`${formId}-dst-label`}>夏令时</span>
                    <span className="info-badge" title="中国在1986年至1991年每年4-9月间曾实行夏令时（时钟拨快1小时）">
                      ⓘ
                    </span>
                  </div>
                  <span className="row-hint-text" id={`${formId}-dst-hint`}>
                    我国1986-1991的夏天用过，具体请点击查看
                  </span>
                  {inHistoricalDstPeriod && (
                    <span className="dst-alert-tag">
                       当前日期处于我国历史夏令时执行期
                    </span>
                  )}
                </div>
                <Switch checked={formIsDst} onCheckedChange={setFormIsDst}
                  aria-labelledby={`${formId}-dst-label`} aria-describedby={`${formId}-dst-hint`} />
              </div>

              {/* 6. 出生地点 / 城市 (对齐截图 1: 城市三列滚轮与搜索) */}
              <ShadcnButton unstyled type="button"
                className="roller-form-row clickable-row"
                aria-label="修改出生地点"
                aria-haspopup="dialog"
                onClick={() => setShowCityPicker(true)}
                title="点击呼出省市区三列联动滚轮与海外城市检索"
              >
                <div className="row-label-group">
                  <span className="row-label">出生地点 / 坐标</span>
                  <span className="row-subtag">三列滚轮 / 全国省市</span>
                </div>
                <div className="row-value-action">
                  <span className="row-display-value city-val">
                    {formCityName || "北京 东城"}
                  </span>
                  <span className="row-chevron">›</span>
                </div>
              </ShadcnButton>

              {/* PC端城市快速搜索联想与经纬度输入 (PC体验优化) */}
              <div className="pc-city-quick-search-box">
                <Combobox<RegionSearchResult> inline={pcCitySuggestionsOpen && pcCitySearch.trim().length > 0} open={pcCitySuggestionsOpen && pcCitySearch.trim().length > 0} items={pcSearchResults}
                  onOpenChange={setPcCitySuggestionsOpen}
                  value={null} inputValue={pcCitySearch} onInputValueChange={(value, details) => {
                    if (details.reason !== "input-change") { details.cancel(); return; }
                    setPcCitySearch(value); setPcCitySuggestionsOpen(true);
                  }}
                  onValueChange={(value) => { if (value) handleSelectPcCity(value); }}
                  itemToStringLabel={(value) => value.title} filter={null}>
                <div className="pc-search-bar-row">
                  <ComboboxInput unstyled
                    type="text"
                    className="pc-search-input"
                    placeholder="PC极速定位：输入国内省市或区县（如朝阳、深圳、杭州、东京）"
                    aria-label="快速搜索出生城市"
                    onFocus={() => setPcCitySuggestionsOpen(true)}
                    onKeyDown={(event) => {
                      if (event.nativeEvent.isComposing || event.keyCode === 229) { event.preventBaseUIHandler(); return; }
                      if (event.key === "Escape" && pcCitySuggestionsOpen && pcCitySearch.trim()) {
                        event.preventDefault(); event.stopPropagation(); event.preventBaseUIHandler();
                        setPcCitySuggestionsOpen(false);
                      } else if (event.key === "ArrowDown" && pcCitySearch.trim()) {
                        setPcCitySuggestionsOpen(true);
                      } else if (event.key === "Enter" && pcCitySearch.trim() && !event.currentTarget.getAttribute("aria-activedescendant")) {
                        event.preventDefault();
                      }
                    }}
                  />
                  <ShadcnButton unstyled
                    type="button"
                    className="pc-wheel-call-btn"
                    onClick={() => setShowCityPicker(true)}
                  >
                     滚轮/地图
                  </ShadcnButton>
                </div>
                {pcCitySuggestionsOpen && pcCitySearch.trim().length > 0 && (
                  <ComboboxList unstyled className="pc-search-suggestions">
                    {pcSearchResults.length === 0 && <div role="status" className="pc-suggestion-empty">未找到匹配城市</div>}
                    {pcSearchResults.map((res, i) => (
                      <ComboboxItem unstyled value={res}
                        key={`${res.title}-${i}`}
                        className="pc-suggestion-item"
                      >
                        <strong>{res.title}</strong>
                        <small>E {res.lng.toFixed(2)}° · N {res.lat.toFixed(2)}°</small>
                      </ComboboxItem>
                    ))}
                  </ComboboxList>
                )}
                </Combobox>
                <div className="pc-coords-meta-row">
                  <span>经度: {Number(formLongitude).toFixed(4)}°</span>
                  <span>纬度: {Number(formLatitude).toFixed(4)}°</span>
                  <span>时区: UTC {formZone}</span>
                </div>
              </div>

              {/* 7. 档案备注 */}
              <div className="roller-form-row">
                <label className="row-label" htmlFor={`${formId}-notes`}>档案备注</label>
                <div className="row-input-wrap">
                  <ShadcnInput unstyled
                    id={`${formId}-notes`}
                    name="notes"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="如：合盘参考、本人命格、运势分析等 (选填)"
                    className="roller-text-input"
                  />
                </div>
              </div>

              {/* Hidden inputs to guarantee standard form compatibility */}
              <ShadcnInput unstyled type="hidden" name="date" value={formDate} />
              <ShadcnInput unstyled type="hidden" name="time" value={formTime} />
              <ShadcnInput unstyled type="hidden" name="cityName" value={formCityName} />
              <ShadcnInput unstyled type="hidden" name="longitude" value={formLongitude} />
              <ShadcnInput unstyled type="hidden" name="latitude" value={formLatitude} />
              <ShadcnInput unstyled type="hidden" name="zone" value={formZone} />
            </div>

            {/* Footer Buttons */}
            <div className="profile-form-footer">
              <ShadcnButton unstyled
                type="button"
                className="btn-cancel"
                onClick={closeEditor}
              >
                放弃修改
              </ShadcnButton>
              <ShadcnButton unstyled type="submit" className="btn-save primary" disabled={profileBusy}>
                {editingProfile ? "保存档案" : "创建并设为当前档案"}
              </ShadcnButton>
            </div>
          </form>
        ) : modalTab === "profiles" ? (
          /* Profile List View (我的档案) */
          <TabsContent unstyled keepMounted key="profiles" value="profiles" className="profile-tab-panel">
          <ProfileBrowseControls
            search={profileSearch}
            category={profileCategory}
            categories={categories}
            onSearchChange={setProfileSearch}
            onCategoryChange={setProfileCategory}
            categoryLabel="档案分类筛选"
          />
          {visibleProfiles.length === 0 && <p className="profile-empty-results" role="status">未找到匹配的档案</p>}
          <div className="profile-cards-list" role="list" ref={profileList}>
            {visibleProfiles.map((p) => {
              const isSelected = p.id === activeId;
              const zodiac = getZodiacSign(p.date);
              return (
                <div
                  key={p.id}
                  className={`profile-card-item ${isSelected ? "active" : ""}`}
                  role="listitem"
                  onClick={() => handleSelect(p)}
                >
                  <div className="profile-card-left">
                    <div className={`profile-avatar ${p.gender}`}>
                      <span>{p.gender === "female" ? "♀" : "♂"}</span>
                    </div>
                    <div className="profile-meta">
                      <div className="profile-title-row">
                        <strong className="profile-name">{p.name}</strong>
                        {p.category && <span className="profile-cat-badge">{p.category}</span>}
                        <span className="profile-zodiac-tag">{zodiac}</span>
                        {p.cityName && <span className="profile-city-tag">{p.cityName}</span>}
                      </div>
                      <div className="profile-datetime-row">
                        <span>{p.date} {p.time}</span>
                        <span>(UTC {p.zone})</span>
                      </div>
                      {p.notes && <div className="profile-notes">{p.notes}</div>}
                    </div>
                  </div>

                  <div className="profile-card-right">
                    {isSelected ? (
                      <span className="profile-active-tag">✦ 当前使用</span>
                    ) : (
                      <ShadcnButton unstyled
                        type="button"
                        className="profile-switch-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelect(p);
                        }}
                      >
                        选择
                      </ShadcnButton>
                    )}
                    <div className="profile-item-tools">
                      <ShadcnButton unstyled
                        type="button"
                        className="profile-tool-btn edit"
                        onClick={(e) => {
                          e.stopPropagation();
                          startEditing(p);
                        }}
                        title="编辑档案"
                        aria-label="编辑档案"
                        data-profile-editor={p.id}
                      >
                        <Pencil aria-hidden="true" size={15} />
                      </ShadcnButton>
                      {profiles.length > 1 && (
                        <ShadcnButton unstyled
                          type="button"
                          className="profile-tool-btn delete"
                          onClick={(e) => handleDelete(p.id, e)}
                          title="删除档案"
                          aria-label="删除档案"
                        >
                          <Trash2 aria-hidden="true" size={15} />
                        </ShadcnButton>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

          </div>
          </TabsContent>
        ) : (
          /* Sage Cases List View (先贤案例板块) */
          <TabsContent unstyled keepMounted key="sages" value="sages" className="profile-tab-panel">
          <div className="sage-modal-view-container">
            <div className="sage-modal-toolbar">
              <RadioGroup className="sage-modal-filters" aria-label="先贤分类筛选" value={sageCategory}
                onValueChange={setSageCategory}>
                {[
                  { key: "全部", label: "全部先贤" },
                  { key: "东方", label: "东方典籍" },
                  { key: "西方", label: "西方星占" },
                  { key: "帝王", label: "帝王名相" },
                  { key: "大儒", label: "先贤大儒" },
                  { key: "科学", label: "科学泰斗" },
                ].map((f) => (
                  <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value={f.key}
                    key={f.key}
                    className={`sage-modal-filter-btn ${sageCategory === f.key ? "active" : ""}`}
                  >
                    {f.label}
                  </RadioGroupItem>
                ))}
              </RadioGroup>
              <div className="sage-modal-search-wrap">
                <span className="sage-search-icon" aria-hidden="true"></span>
                <ShadcnInput unstyled
                  type="search"
                  className="sage-modal-search-input"
                  placeholder="检索先贤（如：朱元璋、王阳明、爱因斯坦、滴天髓）"
                  value={sageSearch}
                  onChange={(e) => setSageSearch(e.target.value)}
                  aria-label="检索先贤案例"
                />
                {sageSearch && (
                  <ShadcnButton unstyled
                    type="button"
                    className="sage-search-clear-btn"
                    onClick={() => setSageSearch("")}
                    aria-label="清空搜索"
                  >
                    ✕
                  </ShadcnButton>
                )}
              </div>
            </div>

            <div className="profile-cards-list sage-cards-list" role="list">
              {filteredSages.length === 0 ? (
                <div className="sage-modal-empty">
                  <span>未找到匹配的先贤案例</span>
                  <ShadcnButton unstyled
                    type="button"
                    className="sage-modal-reset-btn"
                    onClick={() => {
                      setSageCategory("全部");
                      setSageSearch("");
                    }}
                  >
                    重置筛选
                  </ShadcnButton>
                </div>
              ) : (
                filteredSages.map((sage) => {
                  const [signName, signSymbol] = sage.solarSign.split(" ");
                  const isSelected = activeId === `sage-${sage.id}` || activeId === sage.id;
                  const isImported =
                    importedSageIds.has(sage.id) ||
                    profiles.some((p) => p.id === `sage-${sage.id}` || p.name.includes(sage.nameZh));
                  return (
                    <div
                      key={sage.id}
                      className={`profile-card-item sage-item ${isSelected ? "active" : ""}`}
                      role="listitem"
                      onClick={() => handleSelectSage(sage)}
                    >
                      <div className="profile-card-left">
                        <div className={`profile-avatar sage-avatar ${sage.school}`} aria-hidden="true">
                          <span>{sage.nameZh.slice(0, 1)}</span>
                        </div>
                        <div className="profile-meta">
                          <div className="profile-title-row">
                            <strong className="profile-name">{sage.nameZh}</strong>
                            <span className="profile-cat-badge">{sage.categoryLabel}</span>
                            <span className="sage-era-tag">{sage.era}</span>
                            <span className="profile-zodiac-tag">{signName} <ZodiacGlyph sign={signSymbol} /></span>
                            <span className="profile-city-tag">{sage.cityName}</span>
                            <span className="sage-modal-source-tag"> {sage.classicSource.split("·")[0].trim()}</span>
                          </div>

                          {sage.bazi && (
                            <div className="sage-modal-bazi-line">
                              <span className="bazi-label">四柱干支：</span>
                              <strong className="bazi-val">{sage.bazi}</strong>
                            </div>
                          )}

                          <div className="profile-datetime-row">
                            <span>{sage.date} {sage.time}</span>
                            <span>(UTC {sage.zone})</span>
                          </div>

                          <div className="profile-notes">
                            【{sage.title}】{sage.desc}
                          </div>
                        </div>
                      </div>

                      <div className="profile-card-right">
                        {isSelected ? (
                          <span className="profile-active-tag">✦ 当前使用</span>
                        ) : (
                          <ShadcnButton unstyled
                            type="button"
                            className="profile-switch-btn sage-select-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectSage(sage);
                            }}
                          >
                            选择
                          </ShadcnButton>
                        )}
                        <div className="profile-item-tools">
                          <ShadcnButton unstyled
                            type="button"
                            className={`profile-tool-btn import-btn ${isImported ? "imported" : ""}`}
                            onClick={(e) => handleImportSage(sage, e)}
                            title={isImported ? "已导入我的档案" : "导入至我的常用档案"}
                          >
                            {isImported ? "✓" : "＋"}
                          </ShadcnButton>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
          </TabsContent>
        )}
        {!isCreating && !editingProfile && <TabsContent unstyled keepMounted
          key={modalTab === "profiles" ? "sages" : "profiles"}
          value={modalTab === "profiles" ? "sages" : "profiles"} className="profile-tab-panel" />}
        </Tabs>
          </DialogPopup>
        </div>
      </DialogPortal>

      {/* Date & Time Roller Wheel Modal (对齐截图 2) */}
      <DateTimePickerModal
        isOpen={showDatePicker}
        initialValue={{ date: formDate, time: formTime }}
        longitude={Number(formLongitude) || 120.0}
        onConfirm={handleDateTimeConfirm}
        onCancel={() => setShowDatePicker(false)}
      />

      {/* City & District 3-Column Roller Wheel Modal (对齐截图 1) */}
      <CityPickerModal
        isOpen={showCityPicker}
        initialCityName={formCityName}
        initialLongitude={formLongitude}
        initialLatitude={formLatitude}
        initialZone={formZone}
        onConfirm={handleCityConfirm}
        onCancel={() => setShowCityPicker(false)}
      />
    </Dialog>
  );
}

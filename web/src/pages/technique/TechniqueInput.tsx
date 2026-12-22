import { Button } from "@/components/ui/button";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { ModuleDefinition } from "../../types";
import { getStoredProfiles, type UserProfile } from "../../profile/profileManager";
import { MobileSheetScopeProvider } from "../../components/shared/MobileSheetScope";
import { techniqueManualCoordsSchema } from "../../components/shared/form/schemas";
import { validateWithSchema } from "../../components/shared/form/xuanyuForm";
import { Input } from "../../components/ui/input";
import { Icon } from "../../design/icons";
import { resolveTechniqueCapabilities, techniqueTimeLabels } from "../../design/techniqueCapabilities";
import { safeZoneCurrentCivil } from "../../design/techniqueCapabilityParams";
import {
  clearSharedTemporaryBirthDraft,
  pickTemporaryBirthFields,
  readSharedTemporaryBirthDraft,
  writeSharedTemporaryBirthDraft,
} from "./techniqueTemporaryDraft";
export { clearSharedTemporaryBirthDraft };
import { menuById, requiresWorkbenchOptions, resolveWorkbench } from "../../design/workbench";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { relativePeopleFrom, relativeSecondFields, type RelativePeople } from "../../platform/relative/pairPeople";
import {
  CoordinateTelemetryList,
  GenderToggleRow,
  ManualCoordinatesCollapsible,
  ModuleOptionsCollapsible,
  SecondPartnerSummary,
  SourceSegmentedSwitch,
  TemporaryNameRow,
  validCoordinate,
  validZone,
  type ManualErrors,
  type ManualField,
} from "./TechniqueInputFields";
import {
  TechniqueInputDesktopSections,
  TechniqueInputPhoneSections,
} from "./TechniqueInputLayouts";
import "./technique-page.css";
import "./technique-page-actions.css";

export function TechniqueInput({
  activeProfile, menuId, subtabId, module, formError, calculating, onSubmit, onOpenProfile, onOpenDate, onOpenCity,
  draft, onDraftChange, modules, onKindChange, source = "profile", onSourceChange, onQuickLaunchPartner,
}: {
  activeProfile: UserProfile; menuId?: string; subtabId?: string; module: ModuleDefinition; modules: ModuleDefinition[];
  onKindChange: (kind: string) => void; formError?: string; calculating: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void; onOpenProfile: () => void; onOpenDate: () => void; onOpenCity: () => void;
  draft?: Record<string, string>; onDraftChange?: (values: Record<string, string>) => void;
  source?: "profile" | "temporary"; onSourceChange?: (source: "profile" | "temporary") => void;
  onQuickLaunchPartner?: (partner: UserProfile) => void;
}) {
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const formRef = useRef<HTMLFormElement>(null);
  const pendingParameterFocus = useRef<ManualField | null>(null);
  const errorId = useId();
  const [manualErrors, setManualErrors] = useState<ManualErrors>({});
  // 手动时空参数默认收起；校验失败时自动展开并把焦点送到第一个出错字段。
  const [manualOpen, setManualOpen] = useState(false);
  const [secondOpen, setSecondOpen] = useState<boolean>();
  const [localGender, setLocalGender] = useState<string | undefined>(undefined);
  const restoredTempScopeRef = useRef<string>("");
  const caps = resolveTechniqueCapabilities({ menuId, subtabId, kind: module.kind });
  const timeLabels = techniqueTimeLabels(caps.timeKind);
  const pairInput = caps.supportsDualPersonInput;
  const resolvedLabel = (subtabId ? resolveWorkbench(menuId, subtabId, module.kind)?.subtab?.label : undefined) ?? module.label;
  const hasSubtabRail = Boolean(subtabId && (menuById(menuId)?.subtabs?.length ?? 0) > 1);
  const hasQuickPartners = pairInput && Boolean(onQuickLaunchPartner) &&
    getStoredProfiles().some((profile) => profile.id !== activeProfile.id && Boolean(profile.date && profile.time));
  const requiresOptions = requiresWorkbenchOptions(module);
  const visibleOptionFields = module.optionFields.filter((field) => !field.hidden);
  const selectableModules = modules.filter(
    (item) => item.kind === module.kind || (item.kind !== "composite" && resolveTechniqueCapabilities({ kind: item.kind }).supportsInputForm),
  );

  const sharedTempDraft =
    source === "temporary" && caps.defaultTimeSource !== "now"
      ? pickTemporaryBirthFields(readSharedTemporaryBirthDraft(), caps)
      : {};
  const effectiveDraft = source === "temporary" ? { ...sharedTempDraft, ...(draft ?? {}) } : draft;

  useEffect(() => {
    pendingParameterFocus.current = null;
    setManualErrors({});
    setSecondOpen(undefined);
    setLocalGender(undefined);
  }, [source, module.kind, activeProfile.id]);

  // 切换技法时保留「临时排盘」生辰草稿，仅补齐当前本命技法能力允许的通用字段（绝不污染事占/历法当下时刻）
  useEffect(() => {
    if (source !== "temporary" || caps.defaultTimeSource === "now") {
      restoredTempScopeRef.current = "";
      return;
    }
    const scopeKey = `${module.kind}:${source}`;
    const savedTemp = pickTemporaryBirthFields(readSharedTemporaryBirthDraft(), caps);
    const hasMissingField = Object.entries(savedTemp).some(
      ([key, value]) => value !== "" && (draft?.[key] === undefined || draft[key] === ""),
    );
    if (hasMissingField && onDraftChange && restoredTempScopeRef.current !== scopeKey) {
      restoredTempScopeRef.current = scopeKey;
      onDraftChange({ ...savedTemp, ...(draft ?? {}) });
      return;
    }
    restoredTempScopeRef.current = scopeKey;
  }, [source, module.kind, draft, onDraftChange, caps.defaultTimeSource, caps.requiresGender, caps.usesAstroHouseZodiac]);

  // 同步外部时间/地点选择器写入临时草稿的变更，避免切技法后丢失（仅本命类写回共享生辰临时草稿）
  useEffect(() => {
    if (source !== "temporary" || caps.defaultTimeSource === "now" || !draft) return;
    if (Object.keys(pickTemporaryBirthFields(draft, caps)).length > 0) {
      writeSharedTemporaryBirthDraft(pickTemporaryBirthFields(draft, caps));
    }
  }, [source, draft, caps.defaultTimeSource, caps.requiresGender, caps.usesAstroHouseZodiac]);

  useEffect(() => {
    const field = pendingParameterFocus.current;
    if (!manualOpen || !field) return;
    pendingParameterFocus.current = null;
    (formRef.current?.elements.namedItem(field) as HTMLInputElement | null)?.focus();
  }, [manualOpen, manualErrors]);

  const clearManualError = (field: ManualField) => setManualErrors((errors) => {
    if (!errors[field]) return errors;
    const next = { ...errors };
    delete next[field];
    return next;
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    const values = new FormData(event.currentTarget);
    const errors: ManualErrors = {};
    if (caps.requiresLocation) {
      const check = validateWithSchema(techniqueManualCoordsSchema, {
        latitude: String(values.get("latitude") ?? ""),
        longitude: String(values.get("longitude") ?? ""),
        zone: String(values.get("zone") ?? ""),
      });
      if (!check.ok) {
        if (check.fieldErrors.latitude) errors.latitude = check.fieldErrors.latitude;
        if (check.fieldErrors.longitude) errors.longitude = check.fieldErrors.longitude;
        if (check.fieldErrors.zone) errors.zone = check.fieldErrors.zone;
      }
    }
    setManualErrors(errors);
    const first = (Object.keys(errors) as ManualField[])[0];
    if (first) {
      event.preventDefault();
      pendingParameterFocus.current = first;
      setManualOpen(true);
      return;
    }
    onSubmit(event);
  };

  const saveDraft = (override?: Record<string, string>) => {
    if (override?.gender) setLocalGender(override.gender);
    const form = formRef.current;
    if (!form) return;
    const values: Record<string, string> = {};
    for (const [key, value] of new FormData(form).entries()) {
      if (typeof value === "string") values[key] = value;
    }
    for (const field of module.optionFields) {
      if (!field.hidden && field.type === "boolean") {
        const optionName = `option.${field.key}`;
        values[optionName] = optionName in values ? "true" : "false";
      }
    }
    const merged = { ...values, ...override };
    if (source === "temporary" && caps.defaultTimeSource !== "now") {
      writeSharedTemporaryBirthDraft(pickTemporaryBirthFields(merged, caps));
    }
    onDraftChange?.(merged);
  };

  const zone = effectiveDraft?.zone ?? activeProfile.zone;
  const fallbackNow = caps.defaultTimeSource === "now" ? safeZoneCurrentCivil(zone) : null;
  const date = effectiveDraft?.date ?? (fallbackNow ? fallbackNow.date : activeProfile.date);
  const time = effectiveDraft?.time ?? (fallbackNow ? fallbackNow.time : activeProfile.time);
  const city = effectiveDraft?.cityName ?? activeProfile.cityName ?? "";
  const tempDefaultName =
    caps.timeKind === "date" ? "日期查询" : caps.timeKind === "event" ? resolvedLabel : "临时命盘";
  const name =
    caps.defaultTimeSource === "now"
      ? effectiveDraft?.name || resolvedLabel
      : source === "temporary"
        ? effectiveDraft?.name === undefined || (!pairInput && effectiveDraft.name === activeProfile.name)
          ? tempDefaultName
          : effectiveDraft.name
        : (effectiveDraft?.name ?? activeProfile.name);
  const showsActiveProfile = caps.supportsProfileSwitch && (!pairInput || name === activeProfile.name);
  const showTemporaryNameInput = caps.supportsProfileSwitch && source === "temporary" && showsActiveProfile;
  const latitude = effectiveDraft?.latitude ?? String(activeProfile.latitude);
  const longitude = effectiveDraft?.longitude ?? String(activeProfile.longitude);
  const gender = effectiveDraft?.gender ?? localGender ?? activeProfile.gender;
  const people = pairInput ? relativePeopleFrom({
    date, time, zone, latitude, longitude, gender, cityName: city,
    options: Object.fromEntries(Object.entries(effectiveDraft ?? {}).filter(([key]) => key.startsWith("option.second"))
      .map(([key, value]) => [key.slice(7), value])),
  }, name) : null;

  const choosePeople = ([a, b]: RelativePeople) => {
    saveDraft({
      ...(a ? { ...a, place: a.cityName, latitude: String(a.latitude), longitude: String(a.longitude) } : {}),
      ...(b ? Object.fromEntries(Object.entries(relativeSecondFields(b)).map(([key, value]) => [`option.${key}`, String(value)])) : {}),
    });
    if (b) setSecondOpen(false);
  };

  const modified = ["date", "time", "cityName", "zone", "latitude", "longitude", "gender"].some((key) => {
    const original = key === "cityName" ? activeProfile.cityName ?? "" : activeProfile[key as keyof UserProfile];
    return effectiveDraft?.[key] !== undefined && effectiveDraft[key] !== String(original ?? "");
  });

  const validLat = validCoordinate(latitude, 90);
  const validLon = validCoordinate(longitude, 180);
  const validTz = validZone(zone);
  const lonNum = validLon ? Number(longitude) : null;
  const latNum = validLat ? Number(latitude) : null;

  const secondName = draft?.["option.secondName"]?.trim() ?? "";
  const secondDate = draft?.["option.secondDate"]?.trim() ?? "";
  const secondTime = draft?.["option.secondTime"]?.trim() ?? "";
  const secondCity = draft?.["option.secondCityName"]?.trim() ?? "";
  const secondZone = draft?.["option.secondZone"]?.trim() ?? "";
  const secondLon = draft?.["option.secondLongitude"]?.trim() ?? "";
  const secondLat = draft?.["option.secondLatitude"]?.trim() ?? "";
  const secondLonNum = validCoordinate(secondLon, 180) ? Number(secondLon) : null;
  const secondLatNum = validCoordinate(secondLat, 90) ? Number(secondLat) : null;

  const sourceSegmented = caps.supportsProfileSwitch && onSourceChange ? (
    <SourceSegmentedSwitch pairInput={pairInput} source={source} onSourceChange={onSourceChange} />
  ) : null;

  const coordinateSummary = caps.requiresLocation && !manualOpen ? (
    <CoordinateTelemetryList zoneValid={validTz} zone={zone} lon={lonNum} lat={latNum} emptyLabel="待校验" />
  ) : null;

  const genderField = caps.requiresGender ? (
    <GenderToggleRow phone={phone} gender={gender} onChangeGender={(nextGender) => saveDraft({ gender: nextGender })} />
  ) : null;

  const temporaryNameRow = (
    <TemporaryNameRow
      phone={phone}
      errorId={errorId}
      name={name}
      tempDefaultName={tempDefaultName}
      onChangeName={(nextName) => saveDraft({ name: nextName })}
    />
  );

  const manualCoordinatesCollapsible = caps.requiresLocation ? (
    <ManualCoordinatesCollapsible
      open={manualOpen}
      onOpenChange={setManualOpen}
      errorId={errorId}
      latitude={latitude}
      longitude={longitude}
      zone={zone}
      manualErrors={manualErrors}
      onFieldChange={(field, value) => {
        clearManualError(field);
        saveDraft({ [field]: value });
      }}
    />
  ) : null;

  const secondSummary = pairInput && secondName ? (
    <SecondPartnerSummary
      secondName={secondName}
      secondDate={secondDate}
      secondTime={secondTime}
      secondCity={secondCity}
      secondZone={secondZone}
      secondLonNum={secondLonNum}
      secondLatNum={secondLatNum}
    />
  ) : null;

  const moduleOptionsCollapsible = visibleOptionFields.length > 0 ? (
    <ModuleOptionsCollapsible
      moduleKind={module.kind}
      resolvedLabel={resolvedLabel}
      phone={phone}
      pairInput={pairInput}
      requiresOptions={requiresOptions}
      visibleOptionFields={visibleOptionFields}
      secondOpen={secondOpen}
      onSecondOpenChange={setSecondOpen}
      draft={draft}
      onDraftValueChange={onDraftChange ? (optionName, value) => saveDraft({ [optionName]: value }) : undefined}
    />
  ) : null;

  const useNativeMobileSheet = menuId === "auxchart" || menuId === "relativechart";
  const layoutProps = {
    activeProfile, module, selectableModules, resolvedLabel, hasSubtabRail, caps, timeLabels,
    pairInput, hasQuickPartners, source, showsActiveProfile, modified, name, gender, date, time,
    city, draft, hasDraftChangeHandler: Boolean(onDraftChange), people, secondName, calculating,
    sourceSegmented, genderField, temporaryNameRow, coordinateSummary,
    manualCoordinatesCollapsible, secondSummary, moduleOptionsCollapsible,
    onKindChange, onOpenProfile, onOpenDate, onOpenCity, onChoosePeople: choosePeople, onQuickLaunchPartner,
  };

  return (
    <MobileSheetScopeProvider nativeMobileSelect={useNativeMobileSheet}>
      <form
        ref={formRef}
        id="xy-technique-form"
        data-technique-kind={module.kind}
        className={`xy-input-card${phone ? " is-phone-cards" : ""}`}
        onSubmit={submit}
        onChange={() => saveDraft()}
        onInvalid={pairInput ? event => {
          if ((event.target as HTMLInputElement).name?.startsWith("option.second")) setSecondOpen(true);
        } : undefined}
      >
        {!showTemporaryNameInput ? <input type="hidden" name="name" value={caps.supportsProfileSwitch ? (name || tempDefaultName) : (effectiveDraft?.name || module.label)} readOnly /> : null}
        {caps.requiresGender ? <input type="hidden" name="gender" value={gender} readOnly /> : null}
        <label className="xy-sr-only">
          {caps.timeKind === "natal" ? "出生日期" : caps.timeKind === "date" ? "查询日期" : "起课日期"}
          <Input tabIndex={-1} name="date" value={date} onChange={(event) => saveDraft({ date: event.target.value })} />
        </label>
        <label className="xy-sr-only">
          {caps.timeKind === "natal" ? "出生时间" : caps.timeKind === "date" ? "查询时间" : "起课时间"}
          <Input tabIndex={-1} name="time" value={time} onChange={(event) => saveDraft({ time: event.target.value })} />
        </label>
        <input type="hidden" name="cityName" value={city} readOnly />
        <input type="hidden" name="place" value={effectiveDraft?.place ?? city} readOnly />
        {!caps.requiresLocation ? (<>
          <input type="hidden" name="latitude" value={latitude} readOnly />
          <input type="hidden" name="longitude" value={longitude} readOnly />
          <input type="hidden" name="zone" value={zone} readOnly />
        </>) : null}
        {caps.usesAstroHouseZodiac ? (<>
          <input type="hidden" name="hsys" value={effectiveDraft?.hsys ?? "1"} readOnly />
          <input type="hidden" name="zodiacal" value={effectiveDraft?.zodiacal ?? "0"} readOnly />
        </>) : null}

        {phone ? <TechniqueInputPhoneSections {...layoutProps} /> : <TechniqueInputDesktopSections {...layoutProps} />}

        {formError ? <div className="xy-technique-error" role="alert">
          <Icon name="warning" size={18} aria-hidden="true" />
          <span>{formError}</span>
        </div> : null}

        <div className="xy-technique-actionbar" role="toolbar" aria-label="排盘操作">
          {!phone ? (
            <span className="xy-technique-actionbar-note" aria-hidden="true">
              <span className="xy-technique-actionbar-dot" />
              <span>{caps.formFootNote}</span>
            </span>
          ) : null}
          <Button
            variant="default"
            size="lg"
            type="submit"
            className={phone ? "xy-technique-pill-cta" : "xy-technique-primary-cta"}
            loading={calculating}
          >
            {!calculating ? <Icon name={caps.ctaIcon} size={16} aria-hidden="true" /> : null}
            <span>{calculating ? "研算中…" : caps.submitLabel}</span>
          </Button>
        </div>
      </form>
    </MobileSheetScopeProvider>
  );
}

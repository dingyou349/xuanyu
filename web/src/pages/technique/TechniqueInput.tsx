import { Button } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import type { ModuleDefinition } from "../../types";
import type { UserProfile } from "../../profile/profileManager";
import { OptionInput } from "../../components/moduleForm/ModuleOptions";
import { XQSelect } from "../../components/xq-ui";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../../components/ui/collapsible";
import { Input } from "../../components/ui/input";
import { Icon } from "../../design/icons";
import { requiresWorkbenchOptions } from "../../design/workbench";
import { TAIYI_FORM_SETTINGS } from "../../platform/taiyi/formSettings";
import { relativePeopleFrom, relativeSecondFields, type RelativePeople } from "../../platform/relative/pairPeople";
import { RelativePairFields } from "../../renderers/relative/RelativePairFields";
import "./technique-page.css";

type ManualField = "latitude" | "longitude" | "zone";
type ManualErrors = Partial<Record<ManualField, string>>;

function validCoordinate(value: FormDataEntryValue | null, limit: number): boolean {
  if (typeof value !== "string") return false;
  const text = value.trim();
  return /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text) &&
    Number.isFinite(Number(text)) && Math.abs(Number(text)) <= limit;
}

// The calculation contract accepts numeric offsets and signed hour:minute offsets.
function validZone(value: FormDataEntryValue | null): boolean {
  if (typeof value !== "string") return false;
  const text = value.trim();
  if (/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text)) return Math.abs(Number(text)) < 24;
  const parts = /^[+-]?(\d{1,2}):(\d{1,2})$/.exec(text);
  return !!parts && Number(parts[1]) < 24 && Number(parts[2]) < 60;
}

export function TechniqueInput({
  activeProfile,
  module,
  formError,
  calculating,
  onSubmit,
  onOpenProfile,
  onOpenDate,
  onOpenCity,
  draft,
  onDraftChange,
  modules,
  onKindChange,
  source = "profile",
  onSourceChange,
}: {
  activeProfile: UserProfile;
  module: ModuleDefinition;
  modules: ModuleDefinition[];
  onKindChange: (kind: string) => void;
  formError?: string;
  calculating: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onOpenProfile: () => void;
  onOpenDate: () => void;
  onOpenCity: () => void;
  draft?: Record<string, string>;
  onDraftChange?: (values: Record<string, string>) => void;
  source?: "profile" | "temporary";
  onSourceChange?: (source: "profile" | "temporary") => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const pendingParameterFocus = useRef<ManualField | null>(null);
  const errorId = useId();
  const [manualErrors, setManualErrors] = useState<ManualErrors>({});
  // 手动时空参数默认收起；校验失败时自动展开并把焦点送到第一个出错字段。
  const [manualOpen, setManualOpen] = useState(false);
  const [secondOpen, setSecondOpen] = useState<boolean>();
  const pairInput = module.kind === "synastry" || module.kind === "composite";
  const requiresOptions = requiresWorkbenchOptions(module);
  useEffect(() => {
    pendingParameterFocus.current = null;
    setManualErrors({});
    setSecondOpen(undefined);
  }, [source, module.kind, activeProfile.id]);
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
    if (!validCoordinate(values.get("latitude"), 90)) errors.latitude = "纬度须在 −90～90° 之间。";
    if (!validCoordinate(values.get("longitude"), 180)) errors.longitude = "经度须在 −180～180° 之间。";
    if (!validZone(values.get("zone"))) errors.zone = "请输入有效的时区偏移，例如 +08:00。";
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
    const form = formRef.current;
    if (!form || !onDraftChange) return;
    const values: Record<string, string> = {};
    for (const [key, value] of new FormData(form).entries()) {
      if (typeof value === "string") values[key] = value;
    }
    for (const field of module.optionFields) {
      if (!field.hidden && field.type === "boolean") {
        const name = `option.${field.key}`;
        values[name] = name in values ? "true" : "false";
      }
    }
    onDraftChange({ ...values, ...override });
  };
  const date = draft?.date ?? activeProfile.date;
  const time = draft?.time ?? activeProfile.time;
  const city = draft?.cityName ?? activeProfile.cityName ?? "";
  const name = source === "temporary" && (!draft?.name || (!pairInput && draft.name === activeProfile.name))
    ? "临时命盘"
    : draft?.name ?? activeProfile.name;
  const showsActiveProfile = !pairInput || name === activeProfile.name;
  const latitude = draft?.latitude ?? String(activeProfile.latitude);
  const longitude = draft?.longitude ?? String(activeProfile.longitude);
  const zone = draft?.zone ?? activeProfile.zone;
  const gender = draft?.gender ?? activeProfile.gender;
  const people = pairInput ? relativePeopleFrom({ date, time, zone, latitude, longitude, gender, cityName: city,
    options: Object.fromEntries(Object.entries(draft ?? {}).filter(([key]) => key.startsWith("option.second"))
      .map(([key, value]) => [key.slice(7), value])) }, name) : null;
  const choosePeople = ([a, b]: RelativePeople) => {
    saveDraft({
      ...(a ? { ...a, place: a.cityName, latitude: String(a.latitude), longitude: String(a.longitude) } : {}),
      ...(b ? Object.fromEntries(Object.entries(relativeSecondFields(b)).map(([key, value]) => [`option.${key}`, String(value)])) : {}),
    });
    if (b) setSecondOpen(false);
  };
  const modified = ["date", "time", "cityName", "zone", "latitude", "longitude", "gender"].some((key) => {
    const original = key === "cityName" ? activeProfile.cityName ?? "" : activeProfile[key as keyof UserProfile];
    return draft?.[key] !== undefined && draft[key] !== String(original ?? "");
  });
  return (
    <form
      ref={formRef}
      id="xy-technique-form"
      className="xy-input-card"
      onSubmit={submit}
      key={`${module.kind}:${activeProfile.id}:${activeProfile.date}:${activeProfile.time}:${activeProfile.cityName}:${source}`}
      onChange={() => saveDraft()}
      onInvalid={pairInput ? event => {
        if ((event.target as HTMLInputElement).name?.startsWith("option.second")) setSecondOpen(true);
      } : undefined}
    >
      <ShadcnInput unstyled type="hidden" name="name" value={name} readOnly />
      <label className="xy-sr-only">
        出生日期
        <Input unstyled tabIndex={-1} name="date" value={date} onChange={(event) => saveDraft({ date: event.target.value })} />
      </label>
      <label className="xy-sr-only">
        出生时间
        <Input unstyled tabIndex={-1} name="time" value={time} onChange={(event) => saveDraft({ time: event.target.value })} />
      </label>
      <ShadcnInput unstyled type="hidden" name="cityName" value={city} readOnly />
      <ShadcnInput unstyled type="hidden" name="place" value={draft?.place ?? city} readOnly />
      <ShadcnInput unstyled type="hidden" name="hsys" value={draft?.hsys ?? "1"} readOnly />
      <ShadcnInput unstyled type="hidden" name="zodiacal" value={draft?.zodiacal ?? "0"} readOnly />

      {people && onDraftChange && <section className="col-span-full grid min-w-0 gap-2" aria-label="合盘选档">
        <h2 className="xy-input-title">合盘双方</h2>
        <RelativePairFields people={people} onChoose={choosePeople} />
        <input type="hidden" name="option.secondName" value={draft?.["option.secondName"] ?? ""} />
        <input type="hidden" name="option.secondCityName" value={draft?.["option.secondCityName"] ?? ""} />
      </section>}

      <section className="xy-input-setup" aria-label="排盘方式">
        <h2 className="xy-input-title">排盘方式</h2>
        {onSourceChange && <div className="xy-input-source" role="group" aria-label="排盘资料来源">
          <Button variant="ghost" size="sm" type="button" aria-pressed={source === "profile"} onClick={() => onSourceChange("profile")}>{pairInput ? "档案排盘" : "当前档案"}</Button>
          <Button variant="ghost" size="sm" type="button" aria-pressed={source === "temporary"} onClick={() => onSourceChange("temporary")}>临时排盘</Button>
        </div>}

        <div className="xy-field">
          <span className="xy-field-label">排盘模块</span>
          <XQSelect
            selectClassName="xy-input"
            ariaLabel="排盘模块"
            value={module.kind}
            onChange={onKindChange}
            groups={Array.from(new Set(modules.map((item) => item.group))).map((group) => ({
              header: group,
              options: modules.filter((item) => item.group === group).map((item) => ({ value: item.kind, label: item.label })),
            }))}
          />
        </div>
      </section>

      <section aria-label="出生资料" className="xy-input-group">
        <h2 className="xy-input-title">{pairInput ? "星盘A · 出生资料" : "出生资料"}</h2>
        {showsActiveProfile && <div className="xy-input-row">
          <span className="xy-menu-item-icon"><Icon name="user" size={18} /></span>
          <div className="xy-input-row-copy">
            <small>{source === "temporary" ? "本次排盘" : modified ? "基于档案 · 已修改" : "当前档案"}</small>
            <strong>{name}</strong>
          </div>
          {source === "profile" && <Button variant="ghost" size="sm" className="xy-input-row-action" onClick={onOpenProfile} aria-label="切换当前档案" type="button">
            切换 <Icon name="chevron" size={14} />
          </Button>}
        </div>}

        <div className="xy-input-row">
          <span className="xy-menu-item-icon"><Icon name="calendar" size={18} /></span>
          <div className="xy-input-row-copy">
            <small>出生时间</small>
            <strong>{date} {time}</strong>
          </div>
          <Button variant="ghost" size="sm" className="xy-input-row-action" onClick={onOpenDate} type="button">
            修改时间 <Icon name="chevron" size={14} />
          </Button>
        </div>

        <div className="xy-input-row">
          <span className="xy-menu-item-icon"><Icon name="location" size={18} /></span>
          <div className="xy-input-row-copy">
            <small>出生地点</small>
            <strong>{city || "未命名地点"}</strong>
          </div>
          <Button variant="ghost" size="sm" className="xy-input-row-action" onClick={onOpenCity} type="button">
            修改地点 <Icon name="chevron" size={14} />
          </Button>
        </div>
        {source === "profile" && activeProfile.isDst && showsActiveProfile && <p className="xy-field-hint">
          档案标记夏令时，计算直接使用时区 {draft?.zone ?? activeProfile.zone}。请确认这是出生时实际 UTC 偏移，已包含夏令时。
        </p>}
      </section>

      <section className="xy-input-parameters" aria-label="计算参数">
        <h2 className="xy-input-title">计算参数</h2>
        {!manualOpen && <dl className="xy-input-parameter-summary">
          <div><dt>时区</dt><dd>{validZone(zone) ? zone : "待校验"}</dd></div>
          <div><dt>经度</dt><dd>{validCoordinate(longitude, 180) ? `${longitude}°` : "待校验"}</dd></div>
          <div><dt>纬度</dt><dd>{validCoordinate(latitude, 90) ? `${latitude}°` : "待校验"}</dd></div>
        </dl>}
        <Collapsible open={manualOpen} onOpenChange={setManualOpen} className="xy-input-advanced">
          <CollapsibleTrigger className="xy-input-advanced-trigger">
            手动时空参数
            <Icon name="down" size={14} />
          </CollapsibleTrigger>
          <CollapsibleContent keepMounted>
            <div className="xy-form-grid">
            <div className="xy-field">
              <label className="xy-field-label" htmlFor={`${errorId}-latitude-input`}>纬度</label>
              <Input unstyled id={`${errorId}-latitude-input`} className="xy-input" name="latitude" value={latitude}
                aria-invalid={manualErrors.latitude ? true : undefined} aria-describedby={manualErrors.latitude ? `${errorId}-latitude` : undefined}
                onChange={(event) => { clearManualError("latitude"); saveDraft({ latitude: event.target.value }); }} />
              {manualErrors.latitude && <span className="xy-field-error" id={`${errorId}-latitude`}>{manualErrors.latitude}</span>}
            </div>
            <div className="xy-field">
              <label className="xy-field-label" htmlFor={`${errorId}-longitude-input`}>经度</label>
              <Input unstyled id={`${errorId}-longitude-input`} className="xy-input" name="longitude" value={longitude}
                aria-invalid={manualErrors.longitude ? true : undefined} aria-describedby={manualErrors.longitude ? `${errorId}-longitude` : undefined}
                onChange={(event) => { clearManualError("longitude"); saveDraft({ longitude: event.target.value }); }} />
              {manualErrors.longitude && <span className="xy-field-error" id={`${errorId}-longitude`}>{manualErrors.longitude}</span>}
            </div>
            <div className="xy-field">
              <label className="xy-field-label" htmlFor={`${errorId}-zone-input`}>时区</label>
              <Input unstyled id={`${errorId}-zone-input`} className="xy-input" name="zone" value={zone}
                aria-invalid={manualErrors.zone ? true : undefined} aria-describedby={manualErrors.zone ? `${errorId}-zone` : undefined}
                onChange={(event) => { clearManualError("zone"); saveDraft({ zone: event.target.value }); }} />
              {manualErrors.zone && <span className="xy-field-error" id={`${errorId}-zone`}>{manualErrors.zone}</span>}
            </div>
            <div className="xy-field">
              <span className="xy-field-label">性别</span>
              <XQSelect
                selectClassName="xy-input"
                ariaLabel="性别"
                name="gender"
                defaultValue={draft?.gender ?? activeProfile.gender}
                value={onDraftChange ? draft?.gender ?? activeProfile.gender : undefined}
                onChange={(value) => saveDraft({ gender: value })}
                options={[{ value: "male", label: "男" }, { value: "female", label: "女" }]}
              />
            </div>
            </div>
          </CollapsibleContent>
        </Collapsible>
        {module.optionFields.some((field) => !field.hidden) ? (
          <Collapsible
            key={module.kind}
            className="xy-input-advanced"
            defaultOpen={pairInput ? undefined : requiresOptions}
            open={pairInput ? secondOpen ?? !draft?.["option.secondName"] : undefined}
            onOpenChange={pairInput ? setSecondOpen : undefined}
          >
            <CollapsibleTrigger className="xy-input-advanced-trigger">
              {pairInput
                ? "星盘B · 手动录入"
                : requiresOptions ? "计算参数（必填）" : `高级设置 · ${module.label}`}
              <Icon name="down" size={14} />
            </CollapsibleTrigger>
            <CollapsibleContent keepMounted>
            <div className="xy-form-grid">
              {module.optionFields.filter((field) => !field.hidden).map((field) => (
                <OptionInput
                  key={field.key}
                  field={field}
                  defaultValue={draft?.[`option.${field.key}`] ?? (module.kind === "taiyi" && (field.key === "style" || field.key === "tn") ? TAIYI_FORM_SETTINGS.load()[field.key] : undefined)}
                  onDraftValueChange={onDraftChange ? (name, value) => saveDraft({ [name]: value }) : undefined}
                />
              ))}
            </div>
            </CollapsibleContent>
          </Collapsible>
        ) : null}
      </section>

      {formError ? <div className="xy-technique-error" role="alert">
        <Icon name="warning" size={18} aria-hidden="true" />
        <span>{formError}</span>
      </div> : null}

      <div className="xy-technique-actionbar" role="toolbar" aria-label="排盘操作">
        <Button variant="default" size="lg" type="submit" loading={calculating}>
          {calculating ? "研算中…" : module.kind === "nongli" ? "立即查看" : "开始排盘"}
        </Button>
      </div>
    </form>
  );
}

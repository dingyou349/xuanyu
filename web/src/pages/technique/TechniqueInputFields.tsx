import { Button } from "@/components/ui/button";
import type { ModuleDefinition } from "../../types";
import { OptionInput } from "../../components/module-form/ModuleOptions";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../../components/ui/collapsible";
import { Input } from "../../components/ui/input";
import { Icon } from "../../design/icons";
import { TAIYI_FORM_SETTINGS } from "../../platform/taiyi/formSettings";

export type ManualField = "latitude" | "longitude" | "zone";
export type ManualErrors = Partial<Record<ManualField, string>>;

export function validCoordinate(value: FormDataEntryValue | null, limit: number): boolean {
  if (typeof value !== "string") return false;
  const text = value.trim();
  return /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text) &&
    Number.isFinite(Number(text)) && Math.abs(Number(text)) <= limit;
}

// The calculation contract accepts numeric offsets and signed hour:minute offsets.
export function validZone(value: FormDataEntryValue | null): boolean {
  if (typeof value !== "string") return false;
  const text = value.trim();
  if (/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(text)) return Math.abs(Number(text)) < 24;
  const parts = /^[+-]?(\d{1,2}):(\d{1,2})$/.exec(text);
  return !!parts && Number(parts[1]) < 24 && Number(parts[2]) < 60;
}

export function CoordinateTelemetryList({ zoneValid, zone, lon, lat, emptyLabel }: {
  zoneValid: boolean; zone: string; lon: number | null; lat: number | null; emptyLabel: string;
}) {
  return (
    <dl className="xy-input-parameter-summary">
      {[
        ["时区", "UTC", zoneValid ? zone : emptyLabel],
        ["经度", lon === null ? "LON" : lon >= 0 ? "E" : "W", lon !== null ? `${Number(lon.toFixed(4))}°` : emptyLabel],
        ["纬度", lat === null ? "LAT" : lat >= 0 ? "N" : "S", lat !== null ? `${Number(lat.toFixed(4))}°` : emptyLabel],
      ].map(([label, code, value]) => (
        <div key={label} className="xy-input-telemetry-cell">
          <dt>
            <span>{label}</span>
            <span className="xy-input-telemetry-code" aria-hidden="true">{code}</span>
          </dt>
          <dd className="xy-telemetry-num">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function CoordinateFieldRow({ phone, icon, label, value, action, ariaLabel, onClick }: {
  phone: boolean; icon: "user" | "calendar" | "location"; label: string; value: string; action: string; ariaLabel?: string; onClick: () => void;
}) {
  if (phone) {
    return (
      <Button variant="ghost" type="button" className="xy-input-row xy-input-row-tappable" aria-label={ariaLabel} onClick={onClick}>
        <span className="xy-menu-item-icon"><Icon name={icon} size={18} /></span>
        <span className="xy-input-row-copy"><small>{label}</small><strong className="xy-telemetry-num">{value}</strong></span>
        <span className="xy-input-row-action">{action} <Icon name="chevron" size={14} /></span>
      </Button>
    );
  }
  return (
    <div className="xy-input-row">
      <span className="xy-menu-item-icon"><Icon name={icon} size={16} /></span>
      <div className="xy-input-row-copy"><small>{label}</small><strong className="xy-telemetry-num">{value}</strong></div>
      <Button variant="ghost" size="sm" className="xy-input-row-action" aria-label={ariaLabel} onClick={onClick} type="button">
        {action} <Icon name="chevron" size={14} />
      </Button>
    </div>
  );
}

export function SourceSegmentedSwitch({ pairInput, source, onSourceChange }: {
  pairInput: boolean;
  source: "profile" | "temporary";
  onSourceChange: (source: "profile" | "temporary") => void;
}) {
  return (
    <div className="xy-input-source" role="group" aria-label="排盘资料来源">
      <Button variant="ghost" size="sm" type="button" aria-pressed={source === "profile"} onClick={() => onSourceChange("profile")}>
        {pairInput ? "档案排盘" : "当前档案"}
      </Button>
      <Button variant="ghost" size="sm" type="button" aria-pressed={source === "temporary"} onClick={() => onSourceChange("temporary")}>
        临时排盘
      </Button>
    </div>
  );
}

export function GenderToggleRow({ phone, gender, onChangeGender }: {
  phone: boolean;
  gender: string;
  onChangeGender: (gender: "male" | "female") => void;
}) {
  return (
    <div className="xy-input-row">
      <span className="xy-menu-item-icon"><Icon name="user" size={phone ? 18 : 16} /></span>
      <div className="xy-input-row-copy">
        <small>性别</small>
        <strong>{gender === "female" ? "女" : "男"}</strong>
      </div>
      <div className="xy-input-source" role="group" aria-label="性别">
        <Button variant="ghost" size="sm" type="button" aria-pressed={gender === "male"} onClick={() => onChangeGender("male")}>男</Button>
        <Button variant="ghost" size="sm" type="button" aria-pressed={gender === "female"} onClick={() => onChangeGender("female")}>女</Button>
      </div>
    </div>
  );
}

export function TemporaryNameRow({ phone, errorId, name, tempDefaultName, onChangeName }: {
  phone: boolean;
  errorId: string;
  name: string;
  tempDefaultName: string;
  onChangeName: (nextName: string) => void;
}) {
  return (
    <div className="xy-input-row">
      <span className="xy-menu-item-icon"><Icon name="user" size={phone ? 18 : 16} /></span>
      <div className="xy-input-row-copy">
        <small>本次排盘</small>
        <strong>{name || tempDefaultName}</strong>
        <Input
          id={`${errorId}-temp-name`} name="name" value={name} placeholder={tempDefaultName} aria-label="临时盘名称"
          className="xy-input mt-1.5 h-9 text-base font-medium md:h-8 md:text-sm"
          onChange={(event) => onChangeName(event.target.value)}
          onBlur={(event) => { if (!event.target.value.trim()) onChangeName(tempDefaultName); }}
        />
      </div>
    </div>
  );
}

export function ManualCoordinatesCollapsible({
  open, onOpenChange, errorId, latitude, longitude, zone, manualErrors, onFieldChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  errorId: string;
  latitude: string;
  longitude: string;
  zone: string;
  manualErrors: ManualErrors;
  onFieldChange: (field: ManualField, value: string) => void;
}) {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange} className="xy-input-advanced">
      <CollapsibleTrigger className="xy-input-advanced-trigger">
        手动时空参数
        <Icon name="down" size={14} />
      </CollapsibleTrigger>
      <CollapsibleContent keepMounted>
        <div className="xy-form-grid">
          {([
            ["latitude", "纬度", latitude],
            ["longitude", "经度", longitude],
            ["zone", "时区", zone],
          ] as const).map(([field, label, value]) => (
            <div key={field} className="xy-field">
              <label className="xy-field-label" htmlFor={`${errorId}-${field}-input`}>{label}</label>
              <Input
                id={`${errorId}-${field}-input`}
                className="xy-input"
                name={field}
                value={value}
                aria-invalid={manualErrors[field] ? true : undefined}
                aria-describedby={manualErrors[field] ? `${errorId}-${field}` : undefined}
                onChange={(event) => onFieldChange(field, event.target.value)}
              />
              {manualErrors[field] && <span className="xy-field-error" id={`${errorId}-${field}`}>{manualErrors[field]}</span>}
            </div>
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function SecondPartnerSummary({
  secondName, secondDate, secondTime, secondCity, secondZone, secondLonNum, secondLatNum,
}: {
  secondName: string;
  secondDate: string;
  secondTime: string;
  secondCity: string;
  secondZone: string;
  secondLonNum: number | null;
  secondLatNum: number | null;
}) {
  return (
    <div className="xy-input-partner-summary" aria-label="星盘B已选档案摘要">
      <div className="xy-input-row">
        <span className="xy-menu-item-icon"><Icon name="user" size={16} /></span>
        <div className="xy-input-row-copy">
          <small>已选档案</small>
          <strong>{secondName}</strong>
        </div>
      </div>
      {(secondDate || secondTime) ? (
        <div className="xy-input-row">
          <span className="xy-menu-item-icon"><Icon name="calendar" size={16} /></span>
          <div className="xy-input-row-copy">
            <small>出生时间</small>
            <strong className="xy-telemetry-num">{[secondDate, secondTime].filter(Boolean).join(" ")}</strong>
          </div>
        </div>
      ) : null}
      {secondCity ? (
        <div className="xy-input-row">
          <span className="xy-menu-item-icon"><Icon name="location" size={16} /></span>
          <div className="xy-input-row-copy">
            <small>出生地点</small>
            <strong>{secondCity}</strong>
          </div>
        </div>
      ) : null}
      {(secondZone || secondLonNum !== null || secondLatNum !== null) ? (
        <CoordinateTelemetryList zoneValid={validZone(secondZone)} zone={secondZone} lon={secondLonNum} lat={secondLatNum} emptyLabel="—" />
      ) : null}
    </div>
  );
}

export function ModuleOptionsCollapsible({
  moduleKind, resolvedLabel, phone, pairInput, requiresOptions,
  visibleOptionFields, secondOpen, onSecondOpenChange, draft, onDraftValueChange,
}: {
  moduleKind: string;
  resolvedLabel: string;
  phone: boolean;
  pairInput: boolean;
  requiresOptions: boolean;
  visibleOptionFields: ModuleDefinition["optionFields"];
  secondOpen: boolean | undefined;
  onSecondOpenChange: (open: boolean) => void;
  draft?: Record<string, string>;
  onDraftValueChange?: (optionName: string, value: string) => void;
}) {
  return (
    <Collapsible
      key={moduleKind}
      className="xy-input-advanced"
      defaultOpen={pairInput ? undefined : requiresOptions}
      open={pairInput ? secondOpen ?? !draft?.["option.secondName"] : undefined}
      onOpenChange={pairInput ? onSecondOpenChange : undefined}
    >
      <CollapsibleTrigger className="xy-input-advanced-trigger">
        {pairInput
          ? "星盘B · 手动录入"
          : requiresOptions ? "计算参数（必填）" : `高级设置 · ${resolvedLabel}`}
        <Icon name="down" size={14} />
      </CollapsibleTrigger>
      <CollapsibleContent keepMounted>
        <div className="xy-form-grid">
          {visibleOptionFields.map((field) => (
            <OptionInput
              key={field.key}
              field={field}
              useNativeSelect={phone}
              defaultValue={draft?.[`option.${field.key}`] ?? (moduleKind === "taiyi" && (field.key === "style" || field.key === "tn") ? TAIYI_FORM_SETTINGS.load()[field.key] : undefined)}
              onDraftValueChange={onDraftValueChange}
            />
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

import { useId, type ComponentProps, type ReactNode, type RefObject } from "react";
import { ChevronRight, MapPin, Minus, Plus } from "lucide-react";
import { cn } from "@/design/cn";
import { Button, buttonVariants } from "../ui/button";
import { Input } from "../ui/input";
import { FieldSelect } from "../shared";
import { RadioGroup, RadioGroupItem } from "../ui/radio-group";
import type { AstroCivilStep } from "../../renderers/astroSettings/astroCivilStep";
import { parseCoordinateDegrees } from "../../platform/coordinateDegrees";
import { civilStepOptions, GENDER_OPTIONS, numericTimeBasisOptions } from "./civilTimeOptions";
import "./civil-time-controls.css";

function formatDegreeMinute(value: number, positive: string, negative: string): string {
  const totalMinutes = Math.round(Math.abs(value) * 60);
  const degrees = Math.floor(totalMinutes / 60);
  const minutes = String(totalMinutes % 60).padStart(2, "0");
  return `${degrees}°${minutes}′${value < 0 ? negative : positive}`;
}

type StepperProps = {
  label?: string;
  step: AstroCivilStep;
  onStepChange: (step: AstroCivilStep) => void;
  onShift: (direction: 1 | -1) => void;
  onNow?: () => void;
  onApply?: () => void;
  disabled?: boolean;
  nowDisabled?: boolean;
  applyDisabled?: boolean;
  stepOptions?: readonly AstroCivilStep[];
  backwardLabel?: string;
  forwardLabel?: string;
  stepLabel?: string;
  nowLabel?: string;
  nowAriaLabel?: string;
  applyAriaLabel?: string;
  applyVariant?: "default" | "outline" | "secondary";
  portalContainer?: RefObject<HTMLElement | null>;
};

/** Presentation only: staged and immediate callers keep their own commit semantics. */
export function CivilTimeStepper({label = "", step, onStepChange, onShift, onNow, onApply, disabled = false,
  nowDisabled = disabled, applyDisabled = disabled, stepOptions, backwardLabel, forwardLabel, stepLabel,
  nowLabel = "此刻", nowAriaLabel, applyAriaLabel, applyVariant = "default", portalContainer}: StepperProps) {
  return <div className="civil-time-stepper" role="group" aria-label={`${label}时间微调`} data-civil-time-action>
    <Button size="sm" variant="outline" type="button" className="civil-time-shift" title="倒退"
      aria-label={backwardLabel ?? `${label}时间向前`} disabled={disabled} onClick={() => onShift(-1)}><Minus aria-hidden="true" size={14} /></Button>
    <FieldSelect ariaLabel={stepLabel ?? `${label}时间步长`} value={step} onChange={onStepChange} disabled={disabled}
      options={civilStepOptions(stepOptions, step)} portalContainer={portalContainer} />
    <Button size="sm" variant="outline" type="button" className="civil-time-shift" title="前进"
      aria-label={forwardLabel ?? `${label}时间向后`} disabled={disabled} onClick={() => onShift(1)}><Plus aria-hidden="true" size={14} /></Button>
    {(onNow || onApply) && <span className="civil-time-step-actions">
      {onNow && <Button size="sm" variant="outline" type="button" aria-label={nowAriaLabel} disabled={nowDisabled} onClick={onNow}>{nowLabel}</Button>}
      {onApply && <Button size="sm" variant={applyVariant} type="button" className={cn("civil-time-apply", applyVariant === "default" && "border-[color-mix(in_srgb,var(--xy-accent)_46%,transparent)] bg-xy-accent-soft text-xy-accent shadow-none hover:border-xy-accent hover:bg-xy-accent hover:text-xy-accent-contrast")} aria-label={applyAriaLabel} disabled={applyDisabled} onClick={onApply}>确定</Button>}
    </span>}
  </div>;
}

export function CivilTimeGroup({ label = "时间", zone, children, stepper, error }: {
  label?: string | null;
  zone?: string;
  children: ReactNode;
  stepper?: ReactNode;
  error?: string;
}) {
  return <div className="civil-time-group">
    {(label || zone) && <div className="civil-time-heading">
      {label && <span>{label}</span>}
      {zone && <span className="civil-time-zone">时区 {zone}</span>}
    </div>}
    {children}
    {stepper}
    {error && <p className="civil-time-error" role="alert">{error}</p>}
  </div>;
}

export function CivilPlaceField({ label = "地点", cityName, latitude, longitude, coordinateLabel, className, ...props }:
  Omit<ComponentProps<typeof Button>, "children" | "size" | "variant"> & {
    label?: string | null;
    cityName?: string;
    latitude?: string | number;
    longitude?: string | number;
    coordinateLabel?: string;
  }) {
  const lat = parseCoordinateDegrees(latitude, "latitude");
  const lon = parseCoordinateDegrees(longitude, "longitude");
  const coordinates = lat !== undefined && lon !== undefined
    ? `${formatDegreeMinute(lon, "E", "W")} · ${formatDegreeMinute(lat, "N", "S")}`
    : "坐标未设置";
  return <div className="civil-place-field">
    {label && <span className="civil-time-label">{label}</span>}
    <Button type="button" variant="outline" size="sm" aria-haspopup="dialog"
      className={["civil-place-trigger", className].filter(Boolean).join(" ")} {...props}>
      <span className="civil-place-pin" aria-hidden="true"><MapPin size={14} /></span>
      <span className="civil-place-copy">
        <strong title={cityName}>{cityName || "未命名地点"}</strong>
        <small>{coordinateLabel ?? coordinates}</small>
      </span>
      <ChevronRight className="civil-place-chevron" size={15} aria-hidden="true" />
    </Button>
  </div>;
}

export function NumericTimeBasisSelect({value, onChange, meanSolar = true, legacy = true, hasLongitude = true,
  ...props}: Omit<ComponentProps<typeof FieldSelect<number>>, "value" | "options" | "onChange"> & {
  value: number | string; onChange: (value:number) => void; meanSolar?: boolean; legacy?: boolean; hasLongitude?: boolean;
}) {
  return <FieldSelect {...props} value={Number(value)} onChange={onChange} options={numericTimeBasisOptions({meanSolar,legacy,hasLongitude})} />;
}

/** A controlled timestamp also accepts an incomplete draft; the owner validates on apply. */
export function CivilDateTimeInput(props: Omit<ComponentProps<typeof Input>, "type">) {
  return <Input {...props} type="text" className={`civil-date-time-input ${props.className ?? ""}`} placeholder={props.placeholder ?? "YYYY-MM-DD HH:mm:ss"} />;
}

export function BirthGenderControl({value,onChange,label = "性别"}: {value:string;onChange:(value:string)=>void;label?:string}) {
  const id = useId();
  return <div className="civil-gender-field"><span id={id} className="civil-time-label">{label}</span>
    <RadioGroup<string> className="civil-gender-control" aria-labelledby={id} value={value} onValueChange={onChange}>
      {GENDER_OPTIONS.map(option => <RadioGroupItem key={option.value} value={option.value} variant="segment" nativeButton
        className={buttonVariants({variant:"outline",size:"sm"})}
        render={<button type="button" />} onClick={() => { if (value === option.value) onChange(value); }}>{option.label}</RadioGroupItem>)}
    </RadioGroup>
  </div>;
}

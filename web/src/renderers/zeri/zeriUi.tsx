import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { Button } from "@/components/ui/button";
import type { ReactNode } from "react";
import { XQCheckbox, XQInput, XQSelect } from "../../components/xq-ui";
import { TabsTrigger } from "../../components/ui/tabs";

/** 择日面板共用移动端样式原子（无 antd；内联样式）。 */

export const ZERI_C = {
  control: "var(--xy-surface-sunken)",
  border: "var(--xy-border-strong)",
  text: "var(--xy-text)",
  dim: "var(--xy-text-secondary)",
  accent: "var(--xy-accent)",
  danger: "var(--xy-danger)",
  ok: "var(--xy-success)",
  chip: "var(--xy-accent-soft)",
};

export const ZERI_NOT_FETCHED = "未取数";

export function ZeriSection({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <SharedCard as="section" size="sm" className={`${INFO_CARD} zeri-section`}>
      <SectionHeader title={title} titleAs="h3" description={hint} />
      {children}
    </SharedCard>
  );
}

export function ZeriKV({ label, value }: { label: string; value: unknown }) {
  const text =
    value === null || value === undefined || value === ""
      ? "—"
      : Array.isArray(value)
        ? value.length ? value.join("、") : "—"
        : typeof value === "object"
          ? JSON.stringify(value)
          : String(value);
  return (
    <KeyValueRow label={label} value={text} />
  );
}

/** 显式「未取数」：缺什么、为何缺、怎样才取得到——绝不填示例值。 */
export function ZeriNotFetched({ label, reason }: { label: string; reason: string }) {
  return (
    <div style={{ fontSize: 12, color: ZERI_C.dim, lineHeight: 1.7 }}>
      <span style={{ color: ZERI_C.danger, fontWeight: 700 }}>{label}：{ZERI_NOT_FETCHED}</span>
      <span>（{reason}）</span>
    </div>
  );
}

export function ZeriChip({ text, active, disabled, onClick }: { text: string; active?: boolean; disabled?: boolean; onClick?: () => void }) {
  return (
    <Button size="sm" variant={active ? "default" : "outline"} className="zeri-chip" aria-pressed={active} disabled={disabled} onClick={onClick} type="button">
      {text}
    </Button>
  );
}

/** Tab semantics with the same compact appearance as the workbench chips. */
export function ZeriTab({ value, text, active }: { value: string; text: string; active: boolean }) {
  return <TabsTrigger unstyled value={value}
    className={`xy-btn xy-btn-${active ? "primary" : "secondary"} xy-btn-sm zeri-chip`}>{text}</TabsTrigger>;
}

export function ZeriSelect({ value, options, onChange, width, disabled, label }: {
  value: unknown;
  options: Array<{ value: string | number; label: string; disabled?: boolean }>;
  onChange: (value: string | number) => void;
  width?: number | string;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <div style={{ width: width ?? 110, maxWidth: "100%" }}>
      <XQSelect selectClassName="zeri-select" ariaLabel={label} value={value as string | number | undefined} options={options} disabled={disabled} onChange={onChange} />
    </div>
  );
}

export function ZeriToggle({ checked, label, onChange }: { checked: boolean; label: string; onChange: (next: boolean) => void }) {
  return (
    <XQCheckbox checked={checked} label={label} onChange={onChange} />
  );
}

/** 移动端按钮原子（找局工作台/方案库用；禁用态显式，绝不假装可点）。 */
export function ZeriButton({ text, onClick, disabled, active, primary, danger, wide }: {
  text: string;
  onClick?: () => void;
  disabled?: boolean;
  active?: boolean;
  primary?: boolean;
  danger?: boolean;
  wide?: boolean;
}) {
  return (
    <Button size="sm" variant={danger ? "destructive" : primary || active ? "default" : "outline"} className="zeri-button" aria-pressed={active} disabled={disabled} onClick={onClick} style={{ width: wide ? "100%" : undefined }} type="button">
      {text}
    </Button>
  );
}

/** 移动端文本输入原子（找局工作台时间/地点/方案名用）。 */
export function ZeriInput({ value, onChange, width, placeholder, type, ariaLabel }: {
  value: string;
  onChange: (next: string) => void;
  width?: number | string;
  placeholder?: string;
  type?: string;
  ariaLabel?: string;
}) {
  return (
    <div style={{ display: "inline-block", width: width ?? 120, maxWidth: "100%" }}>
      <XQInput size="small" className="zeri-input" type={type || "text"} value={value} placeholder={placeholder} aria-label={ariaLabel} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

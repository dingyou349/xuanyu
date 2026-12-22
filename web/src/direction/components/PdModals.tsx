import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import {
  readVisualViewportBounds,
  subscribeVisualViewport,
  useBoundedFloating,
} from "@/components/shared/floatingPosition";
import { X } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import React, { useLayoutEffect, useRef, useState } from "react";
import type { PdEventRow } from "../primaryDirectionEngine";
import type { PdLensPoint } from "../usePdTableLens";
import { primarySourceText } from "../pdOriginalTable";
import { PD_OPTIONAL_COLUMNS } from "../directionConstants";
import { PdResponsiveDialog } from "./PdResponsiveDialog";

export { PdExtensionModal, type PdExtensionModalProps } from "./PdExtensionModal";
export { PdMobileFilterDrawer, type PdMobileFilterDrawerProps } from "./PdMobileFilterDrawer";

export interface PdLensPopoverProps {
  activeLens: {
    row: PdEventRow;
    x: number;
    y: number;
  } | null;
  result: { points?: Record<string, PdLensPoint>; error?: string } | null;
}

function lensAngle(value: unknown, normalize = false) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  const v = normalize ? ((value % 360) + 360) % 360 : value;
  const degrees = Math.floor(Math.abs(v));
  const minutes = Math.round((Math.abs(v) - degrees) * 60);
  return `${v < 0 ? "-" : ""}${degrees}°${String(minutes).padStart(2, "0")}′`;
}

function lensPoint(point: PdLensPoint | undefined, result: PdLensPopoverProps["result"]) {
  if (result?.error) return `坐标加载失败：${result.error}`;
  if (!result?.points) return "坐标载入中…(hover 稍候)";
  if (!point) return "(引擎点表无此 id)";
  const projection =
    typeof point.raZ === "number" &&
    Number.isFinite(point.raZ) &&
    typeof point.declZ === "number" &&
    Number.isFinite(point.declZ)
      ? ` · 投影α=${lensAngle(point.raZ)} δ=${lensAngle(point.declZ)}`
      : "";
  return `λ=${lensAngle(point.lon, true)} β=${lensAngle(point.lat)} · α=${lensAngle(point.ra)} δ=${lensAngle(point.decl)}${projection}`;
}

export function PdLensPopover({ activeLens, result }: PdLensPopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const position = useBoundedFloating(ref, activeLens, { margin: 8 }, result);
  if (!activeLens) return null;

  return (
    <div
      ref={ref}
      role="tooltip"
      className="pd-lens-popover"
      data-glassy-float
      style={{ top: position.top, left: position.left }}
    >
      <div className="lens-item">
        <strong>迫星</strong> {primarySourceText(activeLens.row.promittorId)}：
        <span>{lensPoint(result?.points?.[activeLens.row.promittorId], result)}</span>
      </div>
      <div className="lens-item">
        <strong>应星</strong> {primarySourceText(activeLens.row.significatorId)}：
        <span>{lensPoint(result?.points?.[activeLens.row.significatorId], result)}</span>
      </div>
      <div className="lens-foot-note">
        引擎坐标与主限天球/表格同源；λβ=黄道 αδ=赤道，投影=β取0。
      </div>
    </div>
  );
}

export interface PdColumnModalProps {
  isOpen: boolean;
  onClose: () => void;
  visibleCols: string[];
  setVisibleCols: (cols: string[]) => void;
  orbYears: number;
  setOrbYears: (orb: number) => void;
}

export function PdColumnModal({
  isOpen,
  onClose,
  visibleCols,
  setVisibleCols,
  orbYears,
  setOrbYears,
}: PdColumnModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const mobile = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
  const [position, setPosition] = useState<{ left: number; top: number; above: boolean } | null>(null);

  useLayoutEffect(() => {
    if (!isOpen) {
      setPosition(null);
      return;
    }
    const update = () => {
      const trigger = document.querySelector<HTMLElement>(".pd-column-trigger");
      const rect = trigger?.getBoundingClientRect();
      if (mobile || !rect || !rect.width || !rect.height) {
        setPosition(null);
        return;
      }
      const vp = readVisualViewportBounds();
      const left = Math.max(vp.left + 8, Math.min(vp.right - 213, rect.right - 205));
      const below = rect.bottom + 19;
      const panelH = panelRef.current?.getBoundingClientRect().height || 220;
      const above = below + panelH > vp.bottom - 8 && rect.top - 19 - panelH >= vp.top + 8;
      const top = above
        ? Math.max(vp.top + 8, rect.top - 19 - panelH)
        : Math.max(vp.top + 8, Math.min(below, vp.bottom - panelH - 8));
      setPosition((current) =>
        current?.left === left && current.top === top && current.above === above
          ? current
          : { left, top, above },
      );
    };
    update();
    return subscribeVisualViewport(update, [panelRef.current]);
  }, [isOpen, mobile]);

  if (!isOpen) return null;

  return (
    <PdResponsiveDialog
      mobile={mobile}
      onClose={onClose}
      panelRef={panelRef}
      id="pd-column-menu"
      title="显示列"
      closeLabel="关闭显示列"
      label="显示列"
      closeButton={
        <ShadcnButton
          variant="ghost"
          size="icon-sm"
          type="button"
          className="close-btn direction-mobile-sheet-close"
          aria-label="关闭显示列"
          onClick={onClose}
        >
          <X size={16} aria-hidden="true" />
        </ShadcnButton>
      }
      backdropClassName={`pd-modal-backdrop pd-column-backdrop${position ? " pd-column-desktop" : ""}`}
      panelClassName={`pd-modal-dialog small pd-column-dialog${position ? " pd-column-popover" : ""}${position?.above ? " pd-column-above" : ""}`}
      style={position ? { left: position.left, top: position.top } : undefined}
    >
      <div className="modal-body-list">
        {PD_OPTIONAL_COLUMNS.map((c) => (
          <label key={c.key} className="modal-checkbox-row">
            <Checkbox
              checked={visibleCols.includes(c.key)}
              onCheckedChange={(checked) => {
                const cur = [...visibleCols];
                if (checked && !cur.includes(c.key)) cur.push(c.key);
                else if (!checked && cur.includes(c.key)) cur.splice(cur.indexOf(c.key), 1);
                setVisibleCols(cur);
              }}
            />
            <span>{c.title}</span>
          </label>
        ))}
        <div className="orb-input-group">
          <span>影响期(年)</span>
          <ShadcnInput
            type="number"
            step={0.25}
            min={0.25}
            max={10}
            defaultValue={orbYears}
            onChange={(e) => {
              const text = e.currentTarget.value;
              const value = Number(text);
              if (text !== "" && Number.isFinite(value) && value >= 0.25 && value <= 10) {
                setOrbYears(value);
              }
            }}
            onBlur={(e) => {
              const text = e.currentTarget.value;
              const value = text === "" ? 0.25 : Number(text);
              const next = Number.isFinite(value) ? Math.max(0.25, Math.min(10, value)) : 0.25;
              e.currentTarget.value = String(next);
              setOrbYears(next);
            }}
            className="pd-number-input"
          />
        </div>
      </div>
    </PdResponsiveDialog>
  );
}

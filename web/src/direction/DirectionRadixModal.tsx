import { useState, type RefObject } from "react";
import { MapPin, X } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "../components/ui/dialog";
import { FieldSelect } from "../components/shared";
import { directionRadixSchema } from "../components/shared/form/schemas";
import { focusFirstInvalidField, validateWithSchema } from "../components/shared/form/xuanyuForm";
import { CityPickerModal, type SelectedLocation } from "../components/CityPickerModal";
import { PdMobileSheet } from "./components/PdMobileSheet";
import {
  ASTRO_FULL_HOUSE_SYSTEMS,
  ASTRO_SIDEREAL_AYANAMSA_OPTIONS,
} from "../renderers/astroSettings/astroOriginalSettingsOptions";
import { directionCoordinateDegrees } from "./directionRadixParams";
import "../styles/modules/astro/astro-overlays-ios27.css";

export interface DirectionRadixModalProps {
  open: boolean;
  compactViewport: boolean;
  rebuildingRadix: boolean;
  radixDialogRef: RefObject<HTMLDivElement | null>;
  radixDate: string;
  setRadixDate: (v: string) => void;
  manualRadixDate: boolean;
  setManualRadixDate: (v: boolean) => void;
  radixNativeDateSupported: (date: string) => boolean;
  radixTime: string;
  setRadixTime: (v: string) => void;
  radixZone: string;
  setRadixZone: (v: string) => void;
  radixLat: string;
  setRadixLat: (v: string) => void;
  radixLon: string;
  setRadixLon: (v: string) => void;
  radixCityName: string;
  setRadixCityName: (v: string) => void;
  radixHsys: string;
  setRadixHsys: (v: string) => void;
  radixZodiacal: string;
  setRadixZodiacal: (v: string) => void;
  radixAyanamsa: string;
  setRadixAyanamsa: (v: string) => void;
  radixAyanT0: string;
  setRadixAyanT0: (v: string) => void;
  radixAyanDeg: string;
  setRadixAyanDeg: (v: string) => void;
  errorText: string;
  onClose: () => void;
  onSave: () => void;
}

export function DirectionRadixModal({
  open,
  compactViewport,
  rebuildingRadix,
  radixDialogRef,
  radixDate,
  setRadixDate,
  manualRadixDate,
  setManualRadixDate,
  radixNativeDateSupported,
  radixTime,
  setRadixTime,
  radixZone,
  setRadixZone,
  radixLat,
  setRadixLat,
  radixLon,
  setRadixLon,
  radixCityName,
  setRadixCityName,
  radixHsys,
  setRadixHsys,
  radixZodiacal,
  setRadixZodiacal,
  radixAyanamsa,
  setRadixAyanamsa,
  radixAyanT0,
  setRadixAyanT0,
  radixAyanDeg,
  setRadixAyanDeg,
  errorText,
  onClose,
  onSave,
}: DirectionRadixModalProps) {
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [validationMessage, setValidationMessage] = useState("");
  const phone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });

  if (!open) return null;

  const clearValidation = (field?: string) => {
    setValidationMessage("");
    if (!field) {
      setValidationErrors({});
      return;
    }
    setValidationErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleValidatedSave = () => {
    const check = validateWithSchema(directionRadixSchema, {
      date: radixDate,
      time: radixTime,
      zone: radixZone,
      lon: radixLon,
      lat: radixLat,
      zodiacal: radixZodiacal,
      ayanamsa: radixAyanamsa,
      ayanT0: radixAyanT0,
      ayanDeg: radixAyanDeg,
    });
    if (!check.ok) {
      setValidationErrors(check.fieldErrors);
      setValidationMessage(check.firstMessage);
      focusFirstInvalidField(
        radixDialogRef.current,
        check.firstField ? [check.firstField] : ["date", "time", "zone", "lon", "lat"],
      );
      return;
    }
    clearValidation();
    onSave();
  };

  const displayedError = validationMessage || errorText;

  const initialLat = directionCoordinateDegrees(radixLat, true) ?? undefined;
  const initialLon = directionCoordinateDegrees(radixLon, false) ?? undefined;
  const resolveFinalFocus = () =>
    document.querySelector<HTMLElement>(
      phone
        ? '[aria-label="查看或编辑本命基准"]'
        : compactViewport
          ? '[aria-label="星运工具（移动）"]'
          : '[aria-label="星运工具（桌面）"]',
    );

  const handleCityConfirm = (loc: SelectedLocation) => {
    setRadixCityName(loc.city || loc.fullName || "");
    if (Number.isFinite(loc.longitude)) setRadixLon(String(Number(loc.longitude.toFixed(6))));
    if (Number.isFinite(loc.latitude)) setRadixLat(String(Number(loc.latitude.toFixed(6))));
    if (loc.zone) setRadixZone(loc.zone);
    clearValidation();
    setCityPickerOpen(false);
  };

  const formContent = (
    <>
      <div className="modal-body-list direction-radix-form-grid">
                <div className="orb-input-group direction-radix-field">
                  <div className="direction-radix-label-row">
                    <span>出生日期</span>
                    <ShadcnButton
                      variant="ghost"
                      size="compact"
                      type="button"
                      className="direction-radix-inline-toggle"
                      disabled={manualRadixDate && !radixNativeDateSupported(radixDate)}
                      onClick={() => setManualRadixDate(!manualRadixDate)}
                    >
                      {manualRadixDate ? "使用日期选择器" : "输入历史日期"}
                    </ShadcnButton>
                  </div>
                  <ShadcnInput
                    name="date"
                    aria-label="星运出生日期"
                    aria-invalid={Boolean(validationErrors.date) || undefined}
                    type={manualRadixDate ? "text" : "date"}
                    placeholder={manualRadixDate ? "YYYY-MM-DD，公元前加负号" : undefined}
                    value={radixDate}
                    onChange={(e) => {
                      const date = e.target.value;
                      clearValidation("date");
                      setRadixDate(date);
                      if (!manualRadixDate && date && !radixNativeDateSupported(date)) {
                        setManualRadixDate(true);
                      }
                    }}
                    className="pd-text-input"
                  />
                  {manualRadixDate && (
                    <small className="direction-radix-hint">公元前年份前加负号；1582 年以前按儒略历。</small>
                  )}
                </div>

                <div className="orb-input-group direction-radix-field">
                  <span>出生时间</span>
                  <ShadcnInput
                    name="time"
                    type="time"
                    step="1"
                    aria-invalid={Boolean(validationErrors.time) || undefined}
                    value={radixTime}
                    onChange={(e) => {
                      clearValidation("time");
                      setRadixTime(e.target.value);
                    }}
                    className="pd-text-input"
                  />
                </div>

                <div className="orb-input-group direction-radix-field direction-radix-field-wide">
                  <span>出生地点</span>
                  <div className="direction-radix-city-row">
                    <ShadcnButton
                      variant="outline"
                      size="compact"
                      type="button"
                      className="direction-radix-city-btn"
                      aria-label="选择本命基准城市"
                      onClick={() => setCityPickerOpen(true)}
                    >
                      <MapPin size={14} aria-hidden="true" />
                      <span>{radixCityName ? `更改城市（${radixCityName}）` : "选择城市"}</span>
                    </ShadcnButton>
                    {radixCityName && (
                      <span className="direction-radix-city-chip">已选：{radixCityName}</span>
                    )}
                  </div>
                </div>

                <div className="orb-input-group direction-radix-field">
                  <span>时区偏移 (UTC)</span>
                  <ShadcnInput
                    name="zone"
                    type="text"
                    aria-invalid={Boolean(validationErrors.zone) || undefined}
                    value={radixZone}
                    onChange={(e) => {
                      clearValidation("zone");
                      setRadixZone(e.target.value);
                    }}
                    className="pd-text-input"
                  />
                </div>

                <div className="orb-input-group direction-radix-field">
                  <span>经度 / 纬度</span>
                  <div className="radix-coordinate-pair">
                    <ShadcnInput
                      name="lon"
                      type="text"
                      aria-invalid={Boolean(validationErrors.lon) || undefined}
                      placeholder="经度：116.4 或 116e24"
                      value={radixLon}
                      onChange={(e) => {
                        clearValidation("lon");
                        setRadixLon(e.target.value);
                      }}
                      className="pd-number-input"
                    />
                    <ShadcnInput
                      name="lat"
                      type="text"
                      aria-invalid={Boolean(validationErrors.lat) || undefined}
                      placeholder="纬度：39.9 或 39n54"
                      value={radixLat}
                      onChange={(e) => {
                        clearValidation("lat");
                        setRadixLat(e.target.value);
                      }}
                      className="pd-number-input"
                    />
                  </div>
                </div>

                <div className="orb-input-group direction-radix-field">
                  <span>分宫制</span>
                  <FieldSelect
                    ariaLabel="星运分宫制"
                    selectClassName="radix-select"
                    value={radixHsys}
                    onChange={setRadixHsys}
                    portalContainer={radixDialogRef}
                    options={ASTRO_FULL_HOUSE_SYSTEMS.map((h) => ({
                      value: String(h.value),
                      label: h.label,
                    }))}
                  />
                </div>

                <div className="orb-input-group direction-radix-field">
                  <span>黄道坐标</span>
                  <FieldSelect
                    ariaLabel="星运黄道模式"
                    selectClassName="radix-select"
                    value={radixZodiacal}
                    onChange={setRadixZodiacal}
                    portalContainer={radixDialogRef}
                    options={[
                      { value: "0", label: "回归黄道" },
                      { value: "1", label: "恒星黄道" },
                    ]}
                  />
                </div>

                {radixZodiacal === "1" && (
                  <div className="orb-input-group direction-radix-field direction-radix-field-wide">
                    <span>岁差制</span>
                    <FieldSelect
                      ariaLabel="星运岁差制"
                      selectClassName="radix-select"
                      value={radixAyanamsa}
                      onChange={setRadixAyanamsa}
                      portalContainer={radixDialogRef}
                      options={ASTRO_SIDEREAL_AYANAMSA_OPTIONS}
                    />
                  </div>
                )}

                {radixZodiacal === "1" && radixAyanamsa === "user" && (
                  <div
                    className="orb-input-group direction-radix-field direction-radix-field-wide direction-radix-custom-ayan"
                    role="group"
                    aria-label="星运自定义岁差参数"
                  >
                    <label>
                      <span>参考历元（儒略日）</span>
                      <ShadcnInput
                        aria-label="星运自定义岁差参考历元JD"
                        type="number"
                        step="any"
                        value={radixAyanT0}
                        onChange={(e) => setRadixAyanT0(e.target.value)}
                      />
                    </label>
                    <label>
                      <span>基准岁差角（度）</span>
                      <ShadcnInput
                        aria-label="星运自定义岁差基准角度"
                        type="number"
                        step="any"
                        value={radixAyanDeg}
                        onChange={(e) => setRadixAyanDeg(e.target.value)}
                      />
                    </label>
                  </div>
                )}
              </div>
              {displayedError && (
                <p role="alert" className="direction-form-error direction-radix-error">
                  {displayedError}
                </p>
              )}
              <div className="modal-footer">
                <ShadcnButton
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={onClose}
                  disabled={rebuildingRadix}
                >
                  取消
                </ShadcnButton>
                <ShadcnButton
                  variant="outline"
                  size="sm"
                  type="button"
                  className="pd-calc-btn dirty border-[color-mix(in_srgb,var(--xy-accent)_48%,transparent)] bg-[var(--xy-accent-soft)] text-[var(--xy-accent)] font-semibold hover:border-[var(--xy-accent)] hover:bg-[color-mix(in_srgb,var(--xy-accent)_22%,var(--xy-surface))]"
                  onClick={handleValidatedSave}
                  disabled={rebuildingRadix}
                >
                  {rebuildingRadix ? "正在重新排盘…" : "重排并保存基准盘"}
                </ShadcnButton>
              </div>
    </>
  );

  return (
    <>
      {phone ? (
        <PdMobileSheet
          open
          onClose={onClose}
          title="设定星运本命基准盘"
          ariaLabel="设定星运本命基准盘"
          closeLabel="关闭本命基准编辑器"
          panelRef={radixDialogRef}
          className="pd-modal-dialog radix-modal-dialog"
          closeDisabled={rebuildingRadix}
          disableDismiss={rebuildingRadix || cityPickerOpen}
          finalFocus={resolveFinalFocus}
        >
          {formContent}
        </PdMobileSheet>
      ) : (
        <Dialog
          open
          onOpenChange={(nextOpen) => {
            if (!nextOpen && !rebuildingRadix && !cityPickerOpen) onClose();
          }}
        >
          <DialogPortal>
            <DialogOverlay className="xy-overlay-backdrop mobile-pd-dialog-overlay" />
            <div className="pd-modal-backdrop mobile-pd-dialog-backdrop radix-modal-backdrop">
              <DialogPopup
                ref={radixDialogRef}
                className="pd-modal-dialog radix-modal-dialog"
                aria-label="设定星运本命基准盘"
                aria-modal="true"
                finalFocus={resolveFinalFocus}
              >
                <div className="modal-header">
                  <DialogTitle render={<h4 />}>设定星运本命基准盘</DialogTitle>
                  <ShadcnButton
                    variant="ghost"
                    size="icon-sm"
                    type="button"
                    className="close-btn size-8 rounded-full border border-xy-border/65 bg-xy-text/[0.08] text-xy-text-secondary hover:bg-xy-text/[0.14] hover:text-xy-text"
                    aria-label="关闭本命基准编辑器"
                    disabled={rebuildingRadix}
                    onClick={onClose}
                  >
                    <X size={16} aria-hidden="true" />
                  </ShadcnButton>
                </div>
                {formContent}
              </DialogPopup>
            </div>
          </DialogPortal>
        </Dialog>
      )}

      <CityPickerModal
        isOpen={cityPickerOpen}
        staged={false}
        applySelectedZone
        resetOnReopen
        initialCityName={radixCityName || undefined}
        initialLatitude={initialLat}
        initialLongitude={initialLon}
        initialZone={radixZone || "+08:00"}
        timeZoneDate={radixDate || undefined}
        onCancel={() => setCityPickerOpen(false)}
        onConfirm={handleCityConfirm}
      />
    </>
  );
}

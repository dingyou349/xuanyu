import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { Checkbox } from "@/components/ui/checkbox";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useLayoutEffect, useRef, useState } from "react";
import { FieldSelect } from "../../components/shared";
import { PdResponsiveDialog } from "./PdResponsiveDialog";
import { pdSolarArcRegressiveApplies } from "../../ai/original/astro/primaryDirectionSync";
import {
  PD_SIGNIFICATOR_OPTIONS,
  PD_PROMISSOR_TYPE_OPTIONS,
} from "../directionConstants";
import type { PdGeometry } from "../pdProjectionChoices";
import type { PdAspectSide } from "../pdAspectSide";
import type { PdPointOptions, PdPointOptionKey } from "../pdPointOptions";
import { PD_ASPECT_LATITUDE_LABELS, type PdAspectLatitude } from "../pdAspectLatitude";
import { pdExtensionOptionInertReason } from "../pdExtensionOptions";

export interface PdExtensionModalProps {
  isOpen: boolean;
  pdTradConverse: boolean;
  setPdTradConverse: (value: boolean) => void;
  tradConverseSupported: boolean;
  pdPointOptions: PdPointOptions;
  setPdPointOptions: (options: PdPointOptions) => void;
  pointOptionsSupported: boolean;
  pdPromAspectLat: PdAspectLatitude;
  setPdPromAspectLat: (value: PdAspectLatitude) => void;
  aspectLatitudeSupported: boolean;
  pdAspectSide: PdAspectSide;
  setPdAspectSide: (side: PdAspectSide) => void;
  aspectSideSupported: boolean;
  onClose: () => void;
  pdSignificators: string[];
  setPdSignificators: (sigs: string[]) => void;
  pdPromissorTypes: string[];
  setPdPromissorTypes: (proms: string[]) => void;
  pdAntiscia: boolean;
  setPdAntiscia: (a: boolean) => void;
  pdTerms: boolean;
  pdFramework?: string;
  pdYearDays: 0 | 1;
  setPdYearDays: (value: 0 | 1) => void;
  pdTimeKey: string;
  pdProjection: string;
  pdGeometry: PdGeometry;
  pdSolarArcRegressive: boolean;
  setPdSolarArcRegressive: (value: boolean) => void;
  setPdTerms: (t: boolean) => void;
  termsVariant: number;
  setTermsVariant: (v: number) => void;
  pdParallel: boolean;
  setPdParallel: (p: boolean) => void;
  pdRaptParallel: boolean;
  setPdRaptParallel: (r: boolean) => void;
  pdType: number;
  setDirty: (d: boolean) => void;
  onApply: () => void;
}

const PD_POINT_OPTION_ITEMS: Array<[PdPointOptionKey, string, string]> = [
  ["pdIgnoreSigLat", "忽略应星黄纬", "将应星黄纬视为零"],
  ["pdIgnorePromLat", "忽略迫星黄纬", "将迫星黄纬视为零"],
  ["pdLunarParallax", "月亮视差", "月亮作迫星时按出生地点修正"],
  ["pdTruePosition", "真位置", "本体按几何位置取点，福点随日月同步"],
];

const IGNORE_PROM_LAT_PROJECTIONS = [
  "ptolemy", "in_zodiaco_abs", "regiomontanus", "campanus", "placidus",
  "topocentric", "placidus_under_pole", "morinus", "horizontal", "koch",
];

export function PdExtensionModal({
  isOpen, pdTradConverse, setPdTradConverse, tradConverseSupported,
  pdPointOptions, setPdPointOptions, pointOptionsSupported,
  pdPromAspectLat, setPdPromAspectLat, aspectLatitudeSupported,
  pdAspectSide, setPdAspectSide, aspectSideSupported, onClose,
  pdSignificators, setPdSignificators, pdPromissorTypes, setPdPromissorTypes,
  pdAntiscia, setPdAntiscia, pdTerms, setPdTerms, pdFramework,
  pdYearDays, setPdYearDays, pdTimeKey, pdProjection, pdGeometry,
  pdSolarArcRegressive, setPdSolarArcRegressive, termsVariant, setTermsVariant,
  pdParallel, setPdParallel, pdRaptParallel, setPdRaptParallel, pdType,
  setDirty, onApply,
}: PdExtensionModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const mobile = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
  const [position, setPosition] = useState<{ left: number; top: number; above: boolean; arrow: number } | null>(null);

  useLayoutEffect(() => {
    if (!isOpen) {
      setPosition(null);
      return;
    }
    const update = () => {
      const trigger = document.querySelector<HTMLElement>(".pd-extension-trigger");
      const rect = trigger?.getBoundingClientRect();
      if (mobile || !rect || !rect.width || !rect.height) {
        setPosition(null);
        return;
      }
      const width = 720;
      const workspace = trigger?.closest(".xuanyu-pd-workspace")?.getBoundingClientRect();
      const minLeft = workspace && workspace.width >= width ? Math.max(8, workspace.left) : 8;
      const maxRight =
        workspace && workspace.width >= width
          ? Math.min(window.innerWidth - 8, workspace.right)
          : window.innerWidth - 8;
      const left = Math.max(minLeft, Math.min(maxRight - width, (rect.left + rect.right) / 2 - width / 2));
      const below = rect.bottom + 19;
      const height = Math.min(panelRef.current?.getBoundingClientRect().height || 400, window.innerHeight - 16);
      const above = below + height > window.innerHeight - 8 && rect.top - 19 - height >= 8;
      const top = above ? rect.top - 19 - height : Math.max(8, Math.min(below, window.innerHeight - height - 8));
      const arrow = Math.max(12, Math.min(width - 12, (rect.left + rect.right) / 2 - left));
      setPosition((old) =>
        old?.left === left && old.top === top && old.above === above && old.arrow === arrow
          ? old
          : { left, top, above, arrow },
      );
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    if (panelRef.current) observer?.observe(panelRef.current);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [isOpen, mobile]);

  if (!isOpen) return null;

  return (
    <PdResponsiveDialog
      mobile={mobile} onClose={onClose} panelRef={panelRef}
      id="pd-extension-menu" title="主限应星与迫星扩展" closeLabel="关闭" label="主限应星与迫星扩展"
      backdropClassName={`pd-modal-backdrop pd-extension-backdrop${position ? " pd-extension-desktop" : ""}`}
      panelClassName={`pd-modal-dialog pd-extension-dialog${position ? " pd-extension-popover" : ""}${position?.above ? " pd-extension-above" : ""}`}
      style={
        position
          ? ({ left: position.left, top: position.top, "--pd-extension-arrow": `${position.arrow}px` } as React.CSSProperties)
          : undefined
      }
    >
      <div className="modal-body-grid">
        <div className="modal-col">
          <div className="col-title">
            <span>应星扩展</span>
            <div className="col-links">
              <ShadcnButton variant="ghost" size="compact" type="button" onClick={() => {
                setPdSignificators(PD_SIGNIFICATOR_OPTIONS.filter((o) => !pdExtensionOptionInertReason(pdType, pdProjection, "pdSignificators", o.value) || pdSignificators.includes(o.value)).map((o) => o.value));
                setDirty(true);
              }}>全选</ShadcnButton>
              <span>|</span>
              <ShadcnButton variant="ghost" size="compact" type="button" onClick={() => { setPdSignificators([]); setDirty(true); }}>清空</ShadcnButton>
            </div>
          </div>
          <div className="checks-list">
            {PD_SIGNIFICATOR_OPTIONS.map((o) => (
              <label key={o.value} className="modal-checkbox-row" title={pdExtensionOptionInertReason(pdType, pdProjection, "pdSignificators", o.value)}>
                <Checkbox
                  disabled={Boolean(pdExtensionOptionInertReason(pdType, pdProjection, "pdSignificators", o.value)) && !pdSignificators.includes(o.value)}
                  checked={pdSignificators.includes(o.value)}
                  onCheckedChange={(checked) => {
                    const cur = [...pdSignificators];
                    if (checked) cur.push(o.value);
                    else cur.splice(cur.indexOf(o.value), 1);
                    setPdSignificators(cur);
                    setDirty(true);
                  }}
                />
                <span>{o.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="modal-col">
          <div className="col-title">
            <span>迫星扩展</span>
            <div className="col-links">
              <ShadcnButton variant="ghost" size="compact" type="button" onClick={() => {
                setPdPromissorTypes(PD_PROMISSOR_TYPE_OPTIONS.filter((o) => !pdExtensionOptionInertReason(pdType, pdProjection, "pdPromissorTypes", o.value) || pdPromissorTypes.includes(o.value)).map((o) => o.value));
                setDirty(true);
              }}>全选</ShadcnButton>
              <span>|</span>
              <ShadcnButton variant="ghost" size="compact" type="button" onClick={() => { setPdPromissorTypes([]); setDirty(true); }}>清空</ShadcnButton>
            </div>
          </div>
          <div className="checks-list">
            {PD_PROMISSOR_TYPE_OPTIONS.map((o) => (
              <label key={o.value} className="modal-checkbox-row" title={pdExtensionOptionInertReason(pdType, pdProjection, "pdPromissorTypes", o.value)}>
                <Checkbox
                  disabled={Boolean(pdExtensionOptionInertReason(pdType, pdProjection, "pdPromissorTypes", o.value)) && !pdPromissorTypes.includes(o.value)}
                  checked={pdPromissorTypes.includes(o.value)}
                  onCheckedChange={(checked) => {
                    const cur = [...pdPromissorTypes];
                    if (checked) cur.push(o.value);
                    else cur.splice(cur.indexOf(o.value), 1);
                    setPdPromissorTypes(cur);
                    setDirty(true);
                  }}
                />
                <span>{o.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="modal-col">
          <div className="col-title"><span>取点与方向</span></div>
          <div className="checks-list pd-setting-options">
            <div className="pd-setting-select">
              <span>相位侧</span>
              <FieldSelect<PdAspectSide>
                ariaLabel="相位侧" selectClassName="pd-select" disabled={!aspectSideSupported}
                value={aspectSideSupported ? pdAspectSide : 0} portalContainer={panelRef}
                title="右旋为迫星黄经减相位，左旋为加相位；本体合相只在左旋出现，冲两侧都出"
                onChange={(value) => { setPdAspectSide(value); setDirty(true); }}
                options={[{ value: 0, label: "两侧都出" }, { value: 1, label: "只出右旋" }, { value: 2, label: "只出左旋" }]}
              />
            </div>
            {!aspectSideSupported && <small>此算法暂不支持相位侧</small>}
            <label className="modal-checkbox-row pd-trad-converse" title={pdType === 4 ? "Field Plane 的迫星点本来就在动；切换传统逆向不改变事件弧" : "关闭时采用新式逆向，按原版约定改变运动点"}>
              <Checkbox
                disabled={!tradConverseSupported || (pdType === 4 && pdTradConverse) || (pdType === 0 && pdProjection === "horosa_legacy" && pdTradConverse) || (pdType === 0 && pdProjection === "in_zodiaco_abs" && pdTradConverse)}
                checked={!tradConverseSupported || pdTradConverse}
                onCheckedChange={(checked) => { setPdTradConverse(checked); setDirty(true); }}
              />
              <span>传统逆向</span>
            </label>
            {!tradConverseSupported && <small>此算法暂不支持新式逆向</small>}
            <div className="pd-point-options">
              {PD_POINT_OPTION_ITEMS.map(([key, label, help]) => (
                <label
                  key={key}
                  className="modal-checkbox-row"
                  title={
                    pdType === 0 && pdProjection === "horosa_legacy"
                      ? "经典原方法的事件弧不读此项，保留先前设置供其他方法使用"
                      : pdType === 0 && ["zodiacal", "ra_direct"].includes(pdProjection) && ["pdIgnoreSigLat", "pdIgnorePromLat"].includes(key)
                        ? "该弧算法的点位投在黄道上，黄纬恒为零"
                        : pdType === 4 && key === "pdIgnorePromLat" && pdGeometry === "classic"
                          ? "Field Plane 经典口径下相位点照借黄纬"
                          : help
                  }
                >
                  <Checkbox
                    disabled={
                      !pointOptionsSupported ||
                      (pdType === 1 && !pdPointOptions[key] && pdProjection === "morinus" && key === "pdIgnoreSigLat") ||
                      (pdType === 4 && !pdPointOptions[key] && ((pdProjection === "in_zodiaco_lon" && (key === "pdIgnoreSigLat" || key === "pdIgnorePromLat")) || (pdProjection === "morinus" && key === "pdIgnoreSigLat") || (pdGeometry === "classic" && pdProjection !== "in_zodiaco_lon" && key === "pdIgnorePromLat"))) ||
                      (pdType === 0 && !pdPointOptions[key] && (pdProjection === "horosa_legacy" || (pdProjection === "in_zodiaco_lon" && (key === "pdIgnoreSigLat" || key === "pdIgnorePromLat")) || (["zodiacal", "ra_direct"].includes(pdProjection) && (key === "pdIgnoreSigLat" || key === "pdIgnorePromLat")) || (pdProjection === "morinus" && key === "pdIgnoreSigLat") || (IGNORE_PROM_LAT_PROJECTIONS.includes(pdProjection) && key === "pdIgnorePromLat" && pdPromAspectLat === 0)))
                    }
                    checked={pointOptionsSupported && pdPointOptions[key]}
                    onCheckedChange={(checked) => { setPdPointOptions({ ...pdPointOptions, [key]: checked }); setDirty(true); }}
                  />
                  <span>{label}</span>
                </label>
              ))}
              {!pointOptionsSupported && <small>此算法暂不支持取点选项</small>}
            </div>
            <label className="modal-checkbox-row pd-solar-regressive" title="真太阳弧或 Van Dam 的负弧改用出生前太阳；其他钥匙不受影响">
              <Checkbox
                checked={pdSolarArcRegressive}
                disabled={(!pdSolarArcRegressiveApplies(pdTimeKey) || (pdType === 0 && pdProjection === "horosa_legacy")) && !pdSolarArcRegressive}
                onCheckedChange={(checked) => { setPdSolarArcRegressive(checked); setDirty(true); }}
              />
              <span>逆向弧用出生前太阳</span>
            </label>
            <div className="pd-setting-select">
              <span>日期年长</span>
              <FieldSelect<0 | 1>
                ariaLabel="日期年长" selectClassName="pd-select" value={pdYearDays} portalContainer={panelRef}
                title="整年取周年；零头按实际间隔或 365 / 366 定长年换算"
                onChange={(value) => { setPdYearDays(value); setDirty(true); }}
                options={[{ value: 0, label: "实际天数" }, { value: 1, label: "365 / 366" }]}
              />
            </div>
            <div className="pd-setting-select">
              <span>相位点黄纬</span>
              <FieldSelect<PdAspectLatitude>
                ariaLabel="相位点黄纬" selectClassName="pd-select" value={pdPromAspectLat} portalContainer={panelRef}
                disabled={(!aspectLatitudeSupported || (pdType === 0 && ["zodiacal", "ra_direct", "horosa_legacy"].includes(pdProjection))) && pdPromAspectLat === 0}
                title={pdType === 0 && pdProjection === "horosa_legacy" ? "经典原方法的事件弧不读此项" : pdType === 0 && ["zodiacal", "ra_direct"].includes(pdProjection) ? "该弧算法的点位投在黄道上，相位点黄纬不影响事件弧" : "黄道制迫星相位点的黄纬；按宫位仅对有相应宫位度量的算法生效"}
                onChange={(value) => { setPdPromAspectLat(value); setDirty(true); }}
                options={PD_ASPECT_LATITUDE_LABELS.map((label, value) => ({ value: value as PdAspectLatitude, label }))}
              />
            </div>
            {!aspectLatitudeSupported && (
              <small>{pdType === 4 ? "Field Plane 使用借用的实际黄纬，相位点黄纬选项不起作用" : "此算法暂不支持相位点黄纬"}</small>
            )}
          </div>
        </div>

        <div className="modal-col">
          <div className="col-title"><span>附加促发</span></div>
          <div className="checks-list">
            <label className="modal-checkbox-row">
              <Checkbox checked={pdAntiscia} disabled={pdType === 0 && pdProjection === "horosa_legacy" && !pdAntiscia} onCheckedChange={(checked) => { setPdAntiscia(checked); setDirty(true); }} />
              <span>映点</span>
            </label>
            <label className="modal-checkbox-row">
              <Checkbox checked={pdTerms} disabled={pdType === 0 && pdProjection === "horosa_legacy" && !pdTerms} onCheckedChange={(checked) => { setPdTerms(checked); setDirty(true); }} />
              <span>界</span>
            </label>
            {(pdTerms || pdFramework === "bounds" || pdType === 2 || pdType === 3) && (
              <FieldSelect<number>
                ariaLabel="主限界表版本" className="pd-terms-select" selectClassName="pd-select"
                value={termsVariant} portalContainer={panelRef}
                onChange={(value) => { setTermsVariant(value); setDirty(true); }}
                options={[
                  { value: 0, label: "埃及界" },
                  { value: 1, label: "托勒密界·校勘本" },
                  { value: 2, label: "托勒密界·经典传本" },
                  { value: 3, label: "迦勒底界" },
                  { value: 4, label: "自定义界表（请求级昼夜表）" },
                ]}
              />
            )}
            <label className="modal-checkbox-row">
              <Checkbox checked={pdParallel} disabled={pdType === 0 && pdProjection === "horosa_legacy" && !pdParallel} onCheckedChange={(checked) => { setPdParallel(checked); setDirty(true); }} />
              <span>{pdType === 1 ? "世界平行" : "平行"}</span>
            </label>
            <label className="modal-checkbox-row">
              <Checkbox checked={pdType === 1 && pdRaptParallel} disabled={pdType !== 1} onCheckedChange={(checked) => { setPdRaptParallel(checked); setDirty(true); }} />
              <span title="急动平行需先选择实空推运">急动</span>
            </label>
          </div>
        </div>
      </div>
      <div className="modal-footer">
        <ShadcnButton variant="default" size="sm" type="button" className="pd-calc-btn dirty" onClick={() => { onClose(); onApply(); }}>
          应用并重新计算
        </ShadcnButton>
      </div>
    </PdResponsiveDialog>
  );
}

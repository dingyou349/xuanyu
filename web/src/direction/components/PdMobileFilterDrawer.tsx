import { Checkbox } from "@/components/ui/checkbox";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useRef } from "react";
import { FieldSelect } from "../../components/shared";
import { PdYearsInput } from "./PdYearsInput";
import { PdCustomRateInput } from "./PdCustomRateInput";
import { PdMobileSheet } from "./PdMobileSheet";
import {
  PD_SCHOOL_PRESET_OPTIONS,
  PD_SCHOOL_PRESET_CUSTOM,
  SUPPORTED_PD_FRAMES,
  PD_FRAME_LABELS,
  SUPPORTED_PD_TIME_KEYS,
  PD_TIME_KEY_LABELS,
} from "../directionConstants";
import {
  parseProjectionChoice,
  projectionChoices,
  projectionChoiceValue,
  type PdGeometry,
} from "../pdProjectionChoices";
import type { PdPresetSyncOverrides } from "../directionTypes";

export interface PdMobileFilterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  pdPreset: string;
  handlePresetChange: (p: string) => void;
  pdProjection: string;
  setPdProjection: (p: string) => void;
  pdGeometry: PdGeometry;
  setPdGeometry: (value: PdGeometry) => void;
  pdParallel: boolean;
  pdFrame: string;
  setPdFrame: (f: string) => void;
  pdFramework: string;
  setPdFramework: (f: string) => void;
  pdTimeKey: string;
  setPdTimeKey: (k: string) => void;
  pdTimeKeyCustom: number | null;
  setPdTimeKeyCustom: (v: number | null) => void;
  pdType: number;
  setPdType: (t: number) => void;
  pdDirect: boolean;
  setPdDirect: (d: boolean) => void;
  pdConverse: boolean;
  setPdConverse: (c: boolean) => void;
  pdYears: number;
  setPdYears: (y: number) => void;
  checkPresetSync: (overrides?: PdPresetSyncOverrides) => void;
  setDirty: (dirty: boolean) => void;
  loading: boolean;
  onOpenExtension: () => void;
  onOpenColumns: () => void;
  onApply: () => void;
}

export function PdMobileFilterDrawer({
  isOpen, onClose, pdPreset, handlePresetChange, pdProjection, setPdProjection,
  pdGeometry, setPdGeometry, pdParallel, pdFrame, setPdFrame, pdFramework, setPdFramework,
  pdTimeKey, setPdTimeKey, pdTimeKeyCustom, setPdTimeKeyCustom, pdType, setPdType,
  pdDirect, setPdDirect, pdConverse, setPdConverse, pdYears, setPdYears,
  checkPresetSync, setDirty, loading, onOpenExtension, onOpenColumns, onApply,
}: PdMobileFilterDrawerProps) {
  const drawerRef = useRef<HTMLDivElement>(null);

  return (
    <PdMobileSheet
      open={isOpen}
      onClose={onClose}
      title="主限法运算参数配置"
      ariaLabel="主限法运算参数配置"
      closeLabel="关闭主限参数"
      panelRef={drawerRef}
      className="mobile-drawer-sheet"
      headerClassName="drawer-header"
    >
      <div className="drawer-body">
        <div className="drawer-item">
          <label>流派预设</label>
          <FieldSelect
            ariaLabel="手机主限流派预设"
            selectClassName="pd-mobile-select"
            value={pdPreset}
            portalContainer={drawerRef}
            onChange={handlePresetChange}
            options={PD_SCHOOL_PRESET_OPTIONS.map((o) => ({
              ...o,
              disabled: o.value === PD_SCHOOL_PRESET_CUSTOM,
            }))}
          />
        </div>
        <div className="drawer-item">
          <label>弧算法</label>
          <FieldSelect
            ariaLabel="手机主限弧算法"
            selectClassName="pd-mobile-select"
            portalContainer={drawerRef}
            value={projectionChoiceValue(pdProjection, pdGeometry, { pdtype: pdType, pdFrame, pdParallel })}
            onChange={(value) => {
              const choice = parseProjectionChoice(value);
              setPdProjection(choice.projection);
              setPdGeometry(choice.geometry);
              checkPresetSync({ pdProjection: choice.projection });
            }}
            options={projectionChoices({ pdtype: pdType, pdFrame, pdParallel })}
          />
        </div>
        <div className="drawer-item">
          <label>盘面宫制</label>
          <FieldSelect
            ariaLabel="手机主限盘面宫制"
            selectClassName="pd-mobile-select"
            value={pdFrame}
            portalContainer={drawerRef}
            onChange={(value) => {
              setPdFrame(value);
              checkPresetSync({ pdFrame: value });
            }}
            options={SUPPORTED_PD_FRAMES.map((value) => ({
              value,
              label: PD_FRAME_LABELS[value] || value,
            }))}
          />
        </div>
        <div className="drawer-item">
          <label>计算框架</label>
          <FieldSelect
            ariaLabel="手机主限计算框架"
            selectClassName="pd-mobile-select"
            value={pdFramework}
            portalContainer={drawerRef}
            onChange={(mode) => {
              setPdFramework(mode);
              if (mode !== "aspect" && (pdType === 2 || pdType === 3)) {
                setPdType(0);
                checkPresetSync({ pdFramework: mode, pdtype: 0 });
              } else {
                checkPresetSync({ pdFramework: mode });
              }
            }}
            options={[
              { value: "aspect", label: "相位主限（Aspect）" },
              { value: "bounds", label: "界行（ASC × 60界）" },
              { value: "release", label: "释放（Hyleg / Anareta）" },
            ]}
          />
        </div>
        <div className="drawer-item">
          <label>时间钥匙 Key</label>
          <FieldSelect
            ariaLabel="手机主限时间钥匙"
            selectClassName="pd-mobile-select"
            value={pdTimeKey}
            portalContainer={drawerRef}
            onChange={(value) => {
              setPdTimeKey(value);
              checkPresetSync({ pdTimeKey: value });
            }}
            options={SUPPORTED_PD_TIME_KEYS.map((value) => ({
              value,
              label: PD_TIME_KEY_LABELS[value] || value,
            }))}
          />
        </div>
        {pdTimeKey === "User" && (
          <div className="drawer-item">
            <label>自定义时钥每年度数</label>
            <PdCustomRateInput
              label="手机主限自定义时钥每年度数"
              value={pdTimeKeyCustom}
              onChange={setPdTimeKeyCustom}
              onDirty={() => setDirty(true)}
            />
          </div>
        )}
        <div className="drawer-item">
          <label>方向模式</label>
          <FieldSelect<number>
            ariaLabel="手机主限方向"
            selectClassName="pd-mobile-select"
            value={pdType}
            portalContainer={drawerRef}
            onChange={(value) => {
              setPdType(value);
              checkPresetSync({ pdtype: value });
            }}
            options={[
              { value: 0, label: "黄道推运（In Zodiaco）" },
              { value: 1, label: "实空推运（In Mundo）" },
              { value: 4, label: "视场平面（Field Plane）" },
              { value: 2, label: "界推运·顺时针", disabled: pdFramework !== "aspect" },
              { value: 3, label: "界推运·逆时针", disabled: pdFramework !== "aspect" },
            ]}
          />
        </div>
        <div className="drawer-item">
          <label>向运开关</label>
          <div style={{ display: "flex", gap: 16 }}>
            <label>
              <Checkbox
                aria-label="手机主限顺推"
                checked={pdDirect}
                title={pdType === 0 && pdProjection === "horosa_legacy" ? "经典原方法的传统计算不读取顺逆开关" : ""}
                onCheckedChange={(checked) => {
                  if (!checked && !pdConverse) return;
                  setPdDirect(checked);
                  checkPresetSync({ pdDirect: checked ? 1 : 0 });
                }}
              />{" "}
              顺推 Direct
            </label>
            <label>
              <Checkbox
                aria-label="手机主限逆推"
                checked={pdConverse}
                title={pdType === 0 && pdProjection === "horosa_legacy" ? "经典原方法的传统计算不读取顺逆开关" : ""}
                onCheckedChange={(checked) => {
                  if (!checked && !pdDirect) return;
                  setPdConverse(checked);
                  checkPresetSync({ pdConverse: checked ? 1 : 0 });
                }}
              />{" "}
              逆推 Converse
            </label>
          </div>
        </div>
        <div className="drawer-item">
          <label>年数上限</label>
          <PdYearsInput
            label="手机主限年数"
            value={pdYears}
            onChange={setPdYears}
            onDirty={() => setDirty(true)}
          />
        </div>
        <div className="mobile-pd-extra-actions">
          <ShadcnButton variant="outline" size="sm" type="button" className="pd-btn" onClick={onOpenExtension}>
            扩展设置
          </ShadcnButton>
          <ShadcnButton variant="outline" size="sm" type="button" className="pd-btn" onClick={onOpenColumns}>
            显示列设置
          </ShadcnButton>
        </div>
      </div>
      <div className="drawer-footer">
        <ShadcnButton
          variant="default"
          type="button"
          className="drawer-submit-btn"
          disabled={loading}
          onClick={() => {
            onClose();
            onApply();
          }}
        >
          确定并计算
        </ShadcnButton>
      </div>
    </PdMobileSheet>
  );
}

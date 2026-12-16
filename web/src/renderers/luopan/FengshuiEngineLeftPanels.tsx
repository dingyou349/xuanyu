import { Card as SharedCard } from "@/components/ui/card";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { INFO_CARD } from "@/components/shared/surfaces";
import { FieldRow } from "@/components/shared/FieldLayout";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Button as ShadcnButton } from "@/components/ui/button";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { useId, type ReactNode, type RefObject } from "react";
import { MARKER_TYPES, BAGUA_MARKER_TYPES, DISK_SKINS } from "../../platform/fengshui/fengshuiEngine.js";
import { RadioSegmentedControl } from "../../components/ui/segmented-control";
import {
  CENTER_OPTIONS,
  MEMBER_RULE,
  PERIOD_OPTIONS,
  saveFengshuiSettings,
} from "./fengshuiEngineConstants";
import type {
  BaguaMarkerTypeOption,
  DiskSkinOption,
  FengshuiEngineInstance,
  FengshuiEngineVm,
  MarkerTypeOption,
} from "./fengshuiEngineTypes";

const TYPED_MARKER_TYPES = MARKER_TYPES as MarkerTypeOption[];
const TYPED_BAGUA_MARKER_TYPES = BAGUA_MARKER_TYPES as BaguaMarkerTypeOption[];
const TYPED_DISK_SKINS = DISK_SKINS as DiskSkinOption[];

function EngineCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <SharedCard size="sm" className={`${INFO_CARD} mb-2`}>
      <SectionHeader title={title} />
      {children}
    </SharedCard>
  );
}

function EngineField({ label, children, group = false }: { label: string; children: ReactNode; group?: boolean }) {
  const id = useId();
  if (group) {
    return (
      <fieldset className="xy-field">
        <legend className="xy-field-label">{label}</legend>
        {children}
      </fieldset>
    );
  }
  return <FieldRow label={label} htmlFor={id} wrapControl>{children}</FieldRow>;
}

function EngineSegmented({
  ariaLabel,
  value,
  options,
  onChange,
}: {
  ariaLabel: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (v: string) => void;
}) {
  return (
    <RadioSegmentedControl
      ariaLabel={ariaLabel}
      value={value}
      options={options.map((option) => ({ ...option, ariaLabel: option.label }))}
      onChange={onChange}
    />
  );
}

function DiskSkinField({ engine, vm }: { engine: FengshuiEngineInstance | null; vm: FengshuiEngineVm | null }) {
  return (
    <EngineField label="盘面样式">
      <ShadcnNativeSelect
        className="w-full"
        aria-label="盘面样式"
        value={vm?.diskSkin ?? "draw"}
        onChange={(e) => {
          saveFengshuiSettings({ diskSkin: e.target.value });
          engine?.setDiskSkin(e.target.value);
        }}
      >
        {TYPED_DISK_SKINS.map((s) => (
          <option key={s.key} value={s.key}>{s.label}</option>
        ))}
      </ShadcnNativeSelect>
    </EngineField>
  );
}

function DiskCard({
  engine,
  vm,
  phone,
  onPickCenter,
}: {
  engine: FengshuiEngineInstance | null;
  vm: FengshuiEngineVm | null;
  phone: boolean;
  onPickCenter: () => void;
}) {
  return (
    <EngineCard title="纳气盘">
      <EngineField group label={`透明度 ${Math.round((vm?.globalAlpha ?? 0.3) * 100)}%`}>
        <Slider
          thumbLabel="盘透明度"
          min={0.2}
          max={0.95}
          step={0.05}
          value={vm?.globalAlpha ?? 0.3}
          onValueChange={(value) => engine?.setOpacity(String(value))}
        />
      </EngineField>
      <EngineField group label={`盘大小 ${Math.round((vm?.diskScale ?? 1) * 100)}%`}>
        <Slider
          thumbLabel="盘大小"
          min={1}
          max={1.6}
          step={0.05}
          value={vm?.diskScale ?? 1}
          onValueChange={(value) => engine?.setDiskScale(String(value))}
        />
      </EngineField>
      <EngineField label="盘中心位置" group>
        <EngineSegmented
          ariaLabel="盘中心位置"
          value={vm?.diskCenterMode ?? "house"}
          options={CENTER_OPTIONS}
          onChange={(v) => engine?.setDiskCenterMode(v)}
        />
        {phone && vm?.diskCenterMode === "custom" && (
          <ShadcnButton
            variant="outline"
            size="xs"
            type="button"
            className="pd-btn"
            disabled={!vm?.rectActive}
            onClick={onPickCenter}
          >
            在画布设定盘心
          </ShadcnButton>
        )}
        <div className="text-xs text-[var(--xy-text-secondary)]">
          {phone ? "选择自定义点后，在画布上点按设定。" : "自定义点：选「自定义」后按住 Shift 在画布点击设定。"}
        </div>
      </EngineField>
      <EngineField label="运期模式" group>
        <EngineSegmented
          ariaLabel="运期模式"
          value={vm?.periodMode ?? "current"}
          options={PERIOD_OPTIONS}
          onChange={(v) => engine?.setPeriodMode(v)}
        />
        <div className="text-xs text-[var(--xy-text-secondary)]">2044 后风水位置反转：气位与水位互换。</div>
      </EngineField>
    </EngineCard>
  );
}

export function NaqiLeftPanel({
  engine,
  vm,
  fileInputRef,
  phone,
  onStageAction,
  onPickCenter,
}: {
  engine: FengshuiEngineInstance | null;
  vm: FengshuiEngineVm | null;
  fileInputRef: RefObject<HTMLInputElement | null>;
  phone: boolean;
  onStageAction: () => void;
  onPickCenter: () => void;
}) {
  const dis = !vm?.imgLoaded;
  return (
    <div>
      <EngineCard title="图片与房屋">
        <div className="flex flex-wrap gap-1.5">
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" onClick={() => fileInputRef.current?.click()}>上传户型图</ShadcnButton>
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => { engine?.startDrawRect(); onStageAction(); }}>框选房屋</ShadcnButton>
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => engine?.resetRect()}>重置</ShadcnButton>
        </div>
        <EngineField group label={`矩形旋转角度 ${vm?.rectRotation ?? 0}°`}>
          <Slider
            thumbLabel="矩形旋转角度"
            min={-45}
            max={45}
            step={0.5}
            disabled={dis}
            value={vm?.rectRotation ?? 0}
            onValueChange={(value) => engine?.setRectRotation(String(value))}
          />
        </EngineField>
      </EngineCard>
      <EngineCard title="角度与门向">
        <EngineField label="单元门真北角度 (0-360°)">
          <ShadcnInput
            type="number"
            min={0}
            max={360}
            step={0.1}
            placeholder="例如 58.5"
            disabled={dis}
            aria-label="单元门真北角度"
            value={vm?.unitAzimuth ?? ""}
            onChange={(e) => engine?.setUnitAngle(e.target.value)}
          />
        </EngineField>
        <EngineField label="入户门方向 (0-360°)">
          <ShadcnInput
            type="number"
            min={0}
            max={360}
            step={1}
            disabled={dis}
            aria-label="入户门方向"
            value={vm?.doorImageAngle ?? ""}
            onChange={(e) => engine?.setDoorAngle(e.target.value)}
          />
          <ShadcnButton
            variant="outline"
            size="xs"
            type="button"
            className="pd-btn mt-1"
            disabled={dis}
            onClick={() => { engine?.startDrawDoor(); onStageAction(); }}
          >
            在图上画入户门方向
          </ShadcnButton>
        </EngineField>
        <div className="flex flex-wrap gap-2.5 text-xs">
          <span>单元门 <strong>{vm?.unitAngleText ?? "--"}</strong></span>
          <span>入户门 <strong>{vm?.doorAngleText ?? "--"}</strong></span>
          <span>盘旋转 <strong>{vm?.diskRotationText ?? "--"}</strong></span>
        </div>
        <DiskSkinField engine={engine} vm={vm} />
      </EngineCard>
      <EngineCard title="家具与设施标注">
        <EngineField label="选择标记类型">
          <ShadcnNativeSelect
            className="w-full"
            aria-label="标记类型"
            disabled={dis}
            value={vm?.markerType ?? TYPED_MARKER_TYPES[0]?.id ?? ""}
            onChange={(e) => engine?.setMarkerType(e.target.value)}
          >
            {TYPED_MARKER_TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {`${t.label}（${t.category === "wind" ? "气" : t.category === "water" ? "水" : "观"}）`}
              </option>
            ))}
          </ShadcnNativeSelect>
        </EngineField>
        <div className="flex gap-1.5">
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => { engine?.startPlaceMarker(); onStageAction(); }}>放置标记</ShadcnButton>
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => engine?.clearMarkers()}>清空标记</ShadcnButton>
        </div>
        <div className="text-xs text-[var(--xy-text-secondary)]">点击画布放置，拖动可调整位置。</div>
      </EngineCard>
      <DiskCard engine={engine} vm={vm} phone={phone} onPickCenter={onPickCenter} />
      <EngineCard title="导出">
        <div className="flex flex-wrap gap-1.5">
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => engine?.exportPng()}>视图 PNG</ShadcnButton>
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => engine?.exportReportPng()}>报告 PNG</ShadcnButton>
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => engine?.exportReportPdf()}>报告 PDF</ShadcnButton>
        </div>
      </EngineCard>
    </div>
  );
}

export function BaguaLeftPanel({
  engine,
  vm,
  fileInputRef,
  onStageAction,
}: {
  engine: FengshuiEngineInstance | null;
  vm: FengshuiEngineVm | null;
  fileInputRef: RefObject<HTMLInputElement | null>;
  onStageAction: () => void;
}) {
  const dis = !vm?.imgLoaded;
  const members = TYPED_BAGUA_MARKER_TYPES.filter((t) => t.kind === "member");
  const features = TYPED_BAGUA_MARKER_TYPES.filter((t) => t.kind === "feature");
  const chip = (t: BaguaMarkerTypeOption) => (
    <ShadcnButton
      variant="outline"
      size="xs"
      key={t.id}
      type="button"
      aria-pressed={vm?.markerType === t.id}
      style={{ borderColor: t.color, fontWeight: vm?.markerType === t.id ? 700 : 400 }}
      className="pd-btn"
      disabled={dis}
      onClick={() => {
        engine?.setMarkerType(t.id);
        engine?.startPlaceMarker();
        onStageAction();
      }}
    >
      {t.label}
    </ShadcnButton>
  );
  return (
    <div>
      <EngineCard title="户型图">
        <div className="flex flex-wrap gap-1.5">
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" onClick={() => fileInputRef.current?.click()}>上传户型图</ShadcnButton>
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => { engine?.startDrawRect(); onStageAction(); }}>框选房屋</ShadcnButton>
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => engine?.resetRect()}>重置</ShadcnButton>
        </div>
        <EngineField label="正北方向 (0-360°)">
          <div className="flex gap-1.5">
            <ShadcnInput
              type="number"
              min={0}
              max={360}
              step={1}
              placeholder="例如 0 / 90"
              disabled={dis}
              aria-label="正北方向"
              value={vm?.baguaOrient ?? ""}
              onChange={(e) => engine?.setBaguaOrient(e.target.value)}
            />
            <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => { engine?.startBaguaNorth(); onStageAction(); }}>图上画</ShadcnButton>
          </div>
          <div className="mt-1 text-xs text-[var(--xy-text-secondary)]">
            盘旋转 <strong>{vm?.diskRotationText ?? "--"}</strong>，盘心＝房屋正中（太极点）。
          </div>
        </EngineField>
      </EngineCard>
      <EngineCard title="成員">
        <div className="flex flex-wrap gap-1">{members.map(chip)}</div>
        <details className="mt-1.5">
          <summary className="cursor-pointer text-xs">定卦规则（成员以在家中的名分定卦）</summary>
          <p className="text-xs text-[var(--xy-text-secondary)]">{MEMBER_RULE}</p>
        </details>
      </EngineCard>
      <EngineCard title="四类象格局">
        <div className="flex flex-wrap gap-1">{features.map(chip)}</div>
        <div className="mt-1 text-xs text-[var(--xy-text-secondary)]">点角色/格局，再到户型图上点对应位置即自动判卦。</div>
        <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn mt-1.5" disabled={dis} onClick={() => engine?.clearMarkers()}>清空本盘标记</ShadcnButton>
      </EngineCard>
      <EngineCard title="罗盘">
        <DiskSkinField engine={engine} vm={vm} />
        <div className="mb-2 text-xs text-[var(--xy-text-secondary)]">
          绘制盘＝矢量绘制；纳气罗盘 / 二十四山阳宅图＝透明底图叠加，可作底盘对位。
        </div>
        <EngineField group label={`透明度 ${Math.round((vm?.globalAlpha ?? 0.3) * 100)}%`}>
          <Slider
            thumbLabel="盘透明度"
            min={0.2}
            max={0.95}
            step={0.05}
            value={vm?.globalAlpha ?? 0.3}
            onValueChange={(value) => engine?.setOpacity(String(value))}
          />
        </EngineField>
        <EngineField group label={`盘大小 ${Math.round((vm?.diskScale ?? 1) * 100)}%`}>
          <Slider
            thumbLabel="盘大小"
            min={1}
            max={1.6}
            step={0.05}
            value={vm?.diskScale ?? 1}
            onValueChange={(value) => engine?.setDiskScale(String(value))}
          />
        </EngineField>
      </EngineCard>
      <EngineCard title="导出">
        <div className="flex flex-wrap gap-1.5">
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => engine?.exportPng()}>视图 PNG</ShadcnButton>
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => engine?.exportReportPng()}>报告 PNG</ShadcnButton>
          <ShadcnButton variant="outline" size="xs" type="button" className="pd-btn" disabled={dis} onClick={() => engine?.exportReportPdf()}>报告 PDF</ShadcnButton>
        </div>
      </EngineCard>
    </div>
  );
}

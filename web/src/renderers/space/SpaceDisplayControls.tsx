import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { FieldSelect, SwitchField } from "../../components/shared";
import type { SpaceAppearance } from "./spaceAppearance";

type SliderKey = "fov" | "longitude" | "latitude" | "sunIntensity" | "ambientIntensity" | "starDistance" | "starRadius";
const sliders: { key: SliderKey; label: string; min: number; max: number; step: number }[] = [
  { key: "fov", label: "摄像机视野", min: 30, max: 120, step: 1 },
  { key: "longitude", label: "摄像机天球经度", min: 0, max: 360, step: 1 },
  { key: "latitude", label: "摄像机天球纬度", min: -90, max: 90, step: 1 },
  { key: "sunIntensity", label: "太阳光强度", min: 0, max: 6.5, step: 0.1 },
  { key: "ambientIntensity", label: "环境光强度", min: 0, max: 0.3, step: 0.01 },
  { key: "starDistance", label: "恒星距离行星圈", min: 0, max: 500, step: 5 },
  { key: "starRadius", label: "恒星半径", min: 0.5, max: 8, step: 0.1 },
];
type ColorKey = "background" | "gridColor" | "sunColor" | "ambientColor" | "textColor";
const colors: { key: ColorKey; label: string }[] = [
  { key: "background", label: "星盘背景" }, { key: "gridColor", label: "天球线条颜色" },
  { key: "sunColor", label: "太阳光颜色" }, { key: "ambientColor", label: "环境光颜色" },
  { key: "textColor", label: "文本颜色" },
];

export type SpaceCameraPreset = "vernal" | "north" | "top" | "asc" | "reset";

export function SpaceDisplayControls({
  value,
  onChange,
  onPreset,
  available,
  activePreset,
  onResetColors,
  showPresets = true,
  hideHudDuplicates = false,
}: {
  value: SpaceAppearance;
  onChange: (patch: Partial<SpaceAppearance>) => void;
  onPreset?: (preset: "vernal" | "north" | "top" | "asc") => void;
  available: { webgl: boolean; equator: boolean; ascendant: boolean; virtual28: boolean; su28: boolean; polar: boolean; fixed: boolean; dipperLine: boolean };
  activePreset?: SpaceCameraPreset | null;
  onResetColors?: () => void;
  showPresets?: boolean;
  hideHudDuplicates?: boolean;
}) {
  return <div className="grid min-w-0 gap-2">
    {showPresets && onPreset && <InspectorSection title="视角预设">
      <div className="space-preset-grid grid grid-cols-2 gap-1.5">
        <Button size="sm" disabled={!available.webgl} aria-pressed={activePreset === "vernal"} onClick={() => onPreset("vernal")} variant={activePreset === "vernal" ? "secondary" : "outline"} type="button">春分点</Button>
        <Button size="sm" disabled={!available.webgl || !available.equator} aria-pressed={activePreset === "north"} onClick={() => onPreset("north")} variant={activePreset === "north" ? "secondary" : "outline"} type="button">北天极</Button>
        <Button size="sm" disabled={!available.webgl} aria-pressed={activePreset === "top"} onClick={() => onPreset("top")} variant={activePreset === "top" ? "secondary" : "outline"} type="button">黄道极</Button>
        <Button size="sm" disabled={!available.webgl || !available.ascendant} aria-pressed={activePreset === "asc"} onClick={() => onPreset("asc")} variant={activePreset === "asc" ? "secondary" : "outline"} type="button">出生地地平</Button>
      </div>
    </InspectorSection>}
    {!hideHudDuplicates && <InspectorSection title="天球风格与标牌">
      <div className="space-display-switches">
        <FieldSelect
          label="天球底色"
          ariaLabel="天球底色模式"
          value={value.canvasTone}
          options={[
            { value: "theme", label: "随主题浑天仪" },
            { value: "dark", label: "深空夜幕" },
          ]}
          onChange={canvasTone => onChange({ canvasTone: canvasTone as SpaceAppearance["canvasTone"] })}
        />
        <FieldSelect
          label="天体标牌"
          ariaLabel="天体标牌密度"
          value={value.badgeDensity}
          options={[
            { value: "core", label: "精简核心标牌" },
            { value: "all", label: "全部星标" },
            { value: "none", label: "隐藏浮动标牌" },
          ]}
          onChange={badgeDensity => onChange({ badgeDensity: badgeDensity as SpaceAppearance["badgeDensity"] })}
        />
      </div>
    </InspectorSection>}
    <InspectorSection title="天球图层开关">
      <div className="space-display-switches">
        {!hideHudDuplicates && <SwitchField size="sm" label="摄像机旋转" checked={value.autoRotate} onChange={autoRotate => onChange({ autoRotate })} />}
        <SwitchField size="sm" label="有云地球" checked={false} disabled subtitle="暂未内置云层贴图" />
        <SwitchField size="sm" label="隐藏地球" checked={!value.showEarth} onChange={hidden => onChange({ showEarth: !hidden })} />
        <SwitchField size="sm" label="地球自转轴" checked={value.showEarthAxis} disabled={!available.equator} onChange={showEarthAxis => onChange({ showEarthAxis })} />
        <SwitchField size="sm" label="隐藏地球附近星体" checked={value.hideNearby} onChange={hideNearby => onChange({ hideNearby })} />
        <SwitchField size="sm" label="使用虚拟28宿" checked={value.virtual28} disabled={!available.virtual28} onChange={virtual28 => onChange({ virtual28 })} />
        {!hideHudDuplicates && <SwitchField size="sm" label="隐藏28宿距星" checked={value.hide28} disabled={!available.su28} onChange={hide28 => onChange({ hide28 })} />}
        <SwitchField size="sm" label="隐藏北极和北斗" checked={value.hidePolar} disabled={!available.polar} onChange={hidePolar => onChange({ hidePolar })} />
        <SwitchField size="sm" label="隐藏其它恒星" checked={value.hideFixed} disabled={!available.fixed} onChange={hideFixed => onChange({ hideFixed })} />
        <SwitchField size="sm" label="显示斗柄连线" checked={value.showDipperLine} disabled={!available.dipperLine} onChange={showDipperLine => onChange({ showDipperLine })} />
      </div>
    </InspectorSection>
    <InspectorSection title="显示效果">
      <FieldSelect label="纹理编码" ariaLabel="纹理编码" value={value.encoding}
        options={[{ value: "sRGB", label: "sRGB" }, { value: "Linear", label: "Linear" }]}
        onChange={encoding => onChange({ encoding })} />
      {sliders.map(({ key, label, min, max, step }) => <div key={key}>
        <div className="space-setting-slider-heading"><span>{label}</span><output>{value[key]}</output></div>
        <Slider thumbLabel={label} min={min} max={max} step={step} value={value[key]} onValueChange={next => onChange({ [key]: next })} />
      </div>)}
    </InspectorSection>
    <InspectorSection title="颜色">
      {colors.map(({ key, label }) => <label className="space-color-row flex items-center justify-between gap-2" key={key}>
        <span>{label}</span>
        <Input type="color" aria-label={label} className="w-11 cursor-pointer p-1" value={value[key]} onChange={event => onChange({ [key]: event.target.value })} />
      </label>)}
      {onResetColors && <Button size="sm" variant="ghost" type="button" className="space-reset-colors-btn w-full justify-center" onClick={onResetColors}>恢复主题默认配色</Button>}
    </InspectorSection>
  </div>;
}

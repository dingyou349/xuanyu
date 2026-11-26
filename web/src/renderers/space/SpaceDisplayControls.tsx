import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { XQSelect, XQSwitch } from "../../components/xq-ui";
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

export function SpaceDisplayControls({ value, onChange, onPreset, available }: {
  value: SpaceAppearance;
  onChange: (patch: Partial<SpaceAppearance>) => void;
  onPreset: (preset: "vernal" | "north" | "top" | "asc") => void;
  available: { webgl: boolean; equator: boolean; ascendant: boolean; virtual28: boolean; su28: boolean; polar: boolean; fixed: boolean; dipperLine: boolean };
}) {
  return <div className="grid min-w-0 gap-2">
    <InspectorSection title="视角预设">
      <div className="grid grid-cols-2 gap-1.5">
        <Button size="sm" disabled={!available.webgl} onClick={() => onPreset("vernal")} variant="outline" type="button">春分点</Button>
        <Button size="sm" disabled={!available.webgl || !available.equator} onClick={() => onPreset("north")} variant="outline" type="button">北天极</Button>
        <Button size="sm" disabled={!available.webgl} onClick={() => onPreset("top")} variant="outline" type="button">黄道极</Button>
        <Button size="sm" disabled={!available.webgl || !available.ascendant} onClick={() => onPreset("asc")} variant="outline" type="button">出生地地平</Button>
      </div>
    </InspectorSection>
    <InspectorSection title="显示开关">
      <div className="space-display-switches">
        <XQSwitch size="sm" label="摄像机旋转" checked={value.autoRotate} onChange={autoRotate => onChange({ autoRotate })} />
        <XQSwitch size="sm" label="有云地球" checked={false} disabled subtitle="地球纹理未提供" />
        <XQSwitch size="sm" label="隐藏地球" checked={!value.showEarth} onChange={hidden => onChange({ showEarth: !hidden })} />
        <XQSwitch size="sm" label="地球自转轴" checked={value.showEarthAxis} disabled={!available.equator} onChange={showEarthAxis => onChange({ showEarthAxis })} />
        <XQSwitch size="sm" label="隐藏地球附近星体" checked={value.hideNearby} onChange={hideNearby => onChange({ hideNearby })} />
        <XQSwitch size="sm" label="使用虚拟28宿" checked={value.virtual28} disabled={!available.virtual28} onChange={virtual28 => onChange({ virtual28 })} />
        <XQSwitch size="sm" label="隐藏28宿距星" checked={value.hide28} disabled={!available.su28} onChange={hide28 => onChange({ hide28 })} />
        <XQSwitch size="sm" label="隐藏北极和北斗" checked={value.hidePolar} disabled={!available.polar} onChange={hidePolar => onChange({ hidePolar })} />
        <XQSwitch size="sm" label="隐藏其它恒星" checked={value.hideFixed} disabled={!available.fixed} onChange={hideFixed => onChange({ hideFixed })} />
        <XQSwitch size="sm" label="显示斗柄连线" checked={value.showDipperLine} disabled={!available.dipperLine} onChange={showDipperLine => onChange({ showDipperLine })} />
      </div>
    </InspectorSection>
    <InspectorSection title="渲染参数">
      <XQSelect label="纹理编码" ariaLabel="纹理编码" value={value.encoding}
        options={[{ value: "sRGB", label: "sRGB" }, { value: "Linear", label: "Linear" }]}
        onChange={encoding => onChange({ encoding })} />
      {sliders.map(({ key, label, min, max, step }) => <div key={key}>
        <div className="space-setting-slider-heading"><span>{label}</span><output>{value[key]}</output></div>
        <Slider thumbLabel={label} min={min} max={max} step={step} value={value[key]} onValueChange={next => onChange({ [key]: next })} />
      </div>)}
    </InspectorSection>
    <InspectorSection title="颜色">
      {colors.map(({ key, label }) => <label className="flex items-center justify-between gap-2" key={key}>
        <span>{label}</span>
        <Input type="color" aria-label={label} className="w-11 cursor-pointer p-1" value={value[key]} onChange={event => onChange({ [key]: event.target.value })} />
      </label>)}
    </InspectorSection>
  </div>;
}

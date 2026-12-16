import { Button } from "@/components/ui/button";
import { useRef, useState, type ReactNode } from "react";
import { Check, ChevronRight, SlidersHorizontal } from "lucide-react";
import type { AstroSettings } from "./astroSettingsConstants";
import { FieldSelect, SlideDrawer } from "../../components/shared";
import {ChartDisplayOptions} from './ChartDisplayOptions';
import { AstroAspectSettings, type AstroChartSettingsMode, type OpenAstroChartSettings } from "./AstroChartSettings";
import { AstroSettingsSection } from "./AstroSettingsSection";
import {useWheelArt,writeWheelArt,writeRingStyle,WHEEL_ART_OPTIONS} from './wheelArtStore';
import {
  ASTRO_WHEEL_VISUAL_PRESETS,
  astroWheelVisualShortLabel,
  useAstroWheelVisualStyle,
  type AstroWheelVisualStyle,
} from '../astro/astroWheelVisualStore';
import {
  DISPLAY_PLANETS,DISPLAY_ASPECTS,DISPLAY_ANGLE_LINES,DISPLAY_TERMS,DISPLAY_PLANET_DEGREES,
  DISPLAY_GLYPH_ONLY,updateChartDisplay,useChartDisplayMask,
} from './chartDisplayStore';

export interface AstroDisplayStyleSectionProps {
  settings: AstroSettings;
  returnValues?: {solarReturnVariant?:string;returnLatitudeMode?:string};
  compact?: boolean;
  onOpenChartSettings?: OpenAstroChartSettings;
  orbControl?: ReactNode;
  updateSetting: <K extends keyof AstroSettings>(
    key: K,
    val: AstroSettings[K],
  ) => void;
}

const quickDisplay = [
  { flag: DISPLAY_ASPECTS, label: "相位线", title: "显示相位连线" },
  { flag: DISPLAY_ANGLE_LINES, label: "四角", title: "显示上升、天顶、下降与天底" },
  { flag: DISPLAY_PLANET_DEGREES, label: "度数", title: "显示星体度数" },
  { flag: DISPLAY_TERMS, label: "界限", title: "显示界限与刻度" },
];

export function AstroDisplayStyleSection({
  settings, updateSetting, returnValues, onOpenChartSettings, orbControl, compact = false,
}: AstroDisplayStyleSectionProps) {
  const [localDialog, setLocalDialog] = useState<AstroChartSettingsMode | null>(null);
  const localTrigger = useRef<HTMLElement | null>(null);
  const openSettings: OpenAstroChartSettings = onOpenChartSettings ?? ((mode, trigger) => {
    localTrigger.current = trigger;
    setLocalDialog(mode);
  });
  const closeSettings = () => setLocalDialog(null);
  const restoreFocus = () => localTrigger.current;
  const wheelArt=useWheelArt();
  const [wheelVisualStyle, setWheelVisualStyle] = useAstroWheelVisualStyle();
  const displayMask=useChartDisplayMask();
  const hasDisplay=(flag:number)=>(displayMask&flag)!==0;
  const syncSetting=(flag:number,enabled:boolean)=>{
    if(flag===DISPLAY_PLANETS)updateSetting('showPlanets',enabled);
    if(flag===DISPLAY_ASPECTS)updateSetting('showAspectLines',enabled);
    if(flag===DISPLAY_ANGLE_LINES)updateSetting('showAngles',enabled);
    if(flag===DISPLAY_TERMS)updateSetting('showBounds',enabled);
    if(flag===DISPLAY_PLANET_DEGREES)updateSetting('showDegrees',enabled&&!hasDisplay(DISPLAY_GLYPH_ONLY));
    if(flag===DISPLAY_GLYPH_ONLY)updateSetting('showDegrees',hasDisplay(DISPLAY_PLANET_DEGREES)&&!enabled);
  };
  const setDisplay=(flag:number,enabled:boolean)=>{
    syncSetting(flag,enabled);
    updateChartDisplay(flag,enabled);
  };
  const setQuickDegrees=(enabled:boolean)=>{
    updateSetting('showDegrees',enabled);
    updateChartDisplay(DISPLAY_PLANET_DEGREES,enabled,enabled?[DISPLAY_GLYPH_ONLY]:[]);
  };
  const showDegrees = hasDisplay(DISPLAY_PLANET_DEGREES) && !hasDisplay(DISPLAY_GLYPH_ONLY);
  const isClassicWheel = wheelArt === 'classic';
  const normalizedRingStyle =
    settings.ringStyle === "original" || settings.ringStyle === "double"
      ? "original"
      : "current";
  const wheelLabel = WHEEL_ART_OPTIONS.find(option => option.value === wheelArt)?.label ?? "经典圆盘";
  const visualLabel = astroWheelVisualShortLabel(wheelVisualStyle);

  return (
    <>
      <AstroSettingsSection title="星盘样式" compact={compact}
        summary={isClassicWheel ? `${visualLabel} · ${wheelLabel}` : `${visualLabel} · ${wheelLabel}`}>
        <div className="xy-workbench-settings-grid astro-wheel-style-fields">
          <FieldSelect<AstroWheelVisualStyle>
            label="盘面风格"
            value={wheelVisualStyle}
            onChange={(val) => setWheelVisualStyle(val)}
            options={ASTRO_WHEEL_VISUAL_PRESETS.map((preset) => ({
              value: preset.key,
              label: preset.shortLabel,
            }))}
          />
          <FieldSelect
            label="盘面美术"
            value={wheelArt}
            onChange={(val) => { updateSetting("wheelStyle", val); writeWheelArt(val); }}
            options={[...WHEEL_ART_OPTIONS]}
          />
          <FieldSelect
            label="外环样式"
            value={normalizedRingStyle}
            disabled={!isClassicWheel || wheelVisualStyle !== "classical"}
            title={!isClassicWheel ? "外环样式仅适用于经典圆盘" : wheelVisualStyle !== "classical" ? "切换为古典细线后可调整外环样式" : undefined}
            onChange={(val) => { updateSetting("ringStyle", val); writeRingStyle(val); }}
            options={[
              { value: "current", label: "清简" },
              { value: "original", label: "经典" },
            ]}
          />
        </div>
      </AstroSettingsSection>

      <AstroSettingsSection title="显示" compact={compact}
        summary={`相位线${hasDisplay(DISPLAY_ASPECTS) ? "开" : "关"} · 度数${showDegrees ? "开" : "关"}`}>
        <div role="group" aria-label="盘面显示设置" className="grid min-w-0 gap-2">
          <div className="grid grid-cols-2 gap-(--xy-space-1)" role="group" aria-label="星盘显示快捷项">
            <Button type="button" variant="outline" size="field" className="astro-settings-toggle justify-start text-left"
              aria-pressed={hasDisplay(DISPLAY_PLANETS)} title="切换星体显示"
              onClick={() => setDisplay(DISPLAY_PLANETS, !hasDisplay(DISPLAY_PLANETS))}>
              <Check className="astro-settings-mark size-3" aria-hidden="true" />显示星体
            </Button>
            <Button type="button" variant="outline" size="field" className="astro-settings-toggle justify-start text-left"
              aria-pressed={settings.showHouses} title="切换宫位与黄道"
              onClick={() => updateSetting("showHouses", !settings.showHouses)}>
              <Check className="astro-settings-mark size-3" aria-hidden="true" />宫位与黄道
            </Button>
            {quickDisplay.map(({ flag, label, title }) => {
              const degrees = flag === DISPLAY_PLANET_DEGREES;
              const checked = degrees ? showDegrees : hasDisplay(flag);
              return <Button key={flag} type="button" variant="outline" size="field"
                className="astro-settings-toggle justify-start text-left" role="checkbox" aria-checked={checked}
                title={title} onClick={() => degrees ? setQuickDegrees(!checked) : setDisplay(flag, !checked)}>
                <Check className="astro-settings-mark size-3" aria-hidden="true" />{label}
              </Button>;
            })}
          </div>
          <div className="astro-settings-links grid grid-cols-2 gap-(--xy-space-1)">
            <Button type="button" variant="outline" size="field" className="astro-settings-link col-span-full"
              title="切换显示与样式" aria-haspopup="dialog" onClick={event => openSettings("chart", event.currentTarget)}>
              <SlidersHorizontal className="size-3.5" aria-hidden="true" />
              <span className="me-auto">显示与样式</span>
              <ChevronRight className="size-3" aria-hidden="true" />
            </Button>
            <Button type="button" variant="outline" size="field"
              className={`astro-settings-link ${orbControl ? "" : "col-span-full"}`}
              aria-haspopup="dialog" onClick={event => openSettings("aspects", event.currentTarget)}>
              相位类型<ChevronRight className="size-3" aria-hidden="true" />
            </Button>
            {orbControl}
          </div>
        </div>
      </AstroSettingsSection>
      {!onOpenChartSettings && <>
        <SlideDrawer open={localDialog === "chart"} onClose={closeSettings} finalFocus={restoreFocus}
          title="星盘设置" width="min(480px, 100vw)" className="xy-workbench-side">
          <ChartDisplayOptions onFlagChange={syncSetting} returnValues={returnValues} />
        </SlideDrawer>
        <AstroAspectSettings open={localDialog === "aspects"} onClose={closeSettings} finalFocus={restoreFocus} />
      </>}
    </>
  );
}

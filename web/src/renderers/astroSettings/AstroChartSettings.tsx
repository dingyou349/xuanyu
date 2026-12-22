import { useEffect, useId, useState, type ReactNode } from "react";
import { Orbit, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { CheckboxField, SlideDrawer, SwitchField } from "../../components/shared";
import { ASTRO_ASPECT_CHOICES, useAstroChartDisplay, writeChartAspectSelection } from "../../direction/useAstroChartDisplay";
import { parsePdCustomTerms, readSavedPdCustomTerms, type PdCustomTerms } from "../../direction/pdOriginalCustomTerms";
import { ClassicalGlobalOptions } from "../astroClassical/ClassicalGlobalOptions";
import {
  CLASSICAL_GLOBALS_EVENT, CLASSICAL_GLOBALS_STORAGE_KEY, getClassicalChartGlobals, setClassicalChartGlobal,
} from "../astroClassical/classicalChartGlobals.js";
import { TermsEditor } from "../astroClassical/TermsEditor";
import { AstroOrbSettings, type OrbPatch } from "./AstroOrbSettings";
import { ChartDisplayOptions } from "./ChartDisplayOptions";
import { DISPLAY_ASPECTS, updateChartDisplay } from "./chartDisplayStore";
import "./astro-chart-settings.css";
import "../../styles/modules/astro/astro-overlays-ios27.css";

export type AstroChartSettingsMode = "chart" | "aspects" | "system" | "style" | "classical" | "terms";
export type AstroSettingsSheetSection = "system" | "style" | "aspects" | "classical" | "terms";
export type OpenAstroChartSettings = (mode: AstroChartSettingsMode, trigger: HTMLElement) => void;

function modeToSection(mode: AstroChartSettingsMode | null, hasSystem: boolean): AstroSettingsSheetSection {
  if (mode === "aspects") return "aspects";
  if (mode === "classical") return "classical";
  if (mode === "terms") return "terms";
  if (mode === "system" && hasSystem) return "system";
  return "style";
}

export function AstroChartSettingsActions({
  onOpen,
  compactLabels = false,
}: {
  onOpen: OpenAstroChartSettings;
  compactLabels?: boolean;
}) {
  const pillClass = compactLabels ? "astro-chart-settings-trigger rounded-full" : "astro-chart-settings-trigger";
  return <div role="group" aria-label="盘面设置操作" className="flex shrink-0 items-center gap-1">
    <Button variant="outline" type="button" size={compactLabels ? "xs" : "icon-sm"} className={pillClass} aria-label="星盘设置"
      aria-haspopup="dialog" title="星盘设置" onClick={(event) => onOpen("chart", event.currentTarget)}>
      <Settings2 size={14} aria-hidden="true" />
      {compactLabels && <span>盘面</span>}
    </Button>
    <Button variant="outline" type="button" size={compactLabels ? "xs" : "icon-sm"} className={pillClass} aria-label="相位设置"
      aria-haspopup="dialog" title="相位设置" onClick={(event) => onOpen("aspects", event.currentTarget)}>
      <Orbit size={14} aria-hidden="true" />
      {compactLabels && <span>相位</span>}
    </Button>
  </div>;
}

export function AspectDisplayOptions({ orbs, orbScale, onOrbsApply }: {
  orbs?: Record<string, number> | null;
  orbScale?: number | null;
  onOrbsApply?: (patch: OrbPatch) => void;
} = {}) {
  const { aspects, flags } = useAstroChartDisplay();
  const showLines = flags.includes(DISPLAY_ASPECTS);
  const switchId = useId();
  const typesHeading = useId();
  const selectedCount = ASTRO_ASPECT_CHOICES.filter(({ id }) => aspects.includes(id)).length;
  return <div className="astro-aspect-settings grid gap-4">
    <SwitchField id={switchId} className="astro-aspect-display-switch" label="相位线" checked={showLines}
      subtitle={showLines ? "在盘面显示所选相位" : "盘面暂不显示，仍保留所选相位"}
      onChange={(checked) => updateChartDisplay(DISPLAY_ASPECTS, checked)} />
    <section aria-labelledby={typesHeading} className="min-w-0">
      <div className="astro-aspect-types-heading">
        <h3 id={typesHeading}>相位类型</h3>
        <output className="tabular-nums">{`${selectedCount} / ${ASTRO_ASPECT_CHOICES.length} 已选`}</output>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {ASTRO_ASPECT_CHOICES.map(({ id, degree, glyph, name }) =>
          <CheckboxField key={id} ariaLabel={`${degree}°（${glyph}） · ${name}`} checked={aspects.includes(id)}
            className="astro-chart-aspect-choice" label={<span className="astro-aspect-choice-caption">
              <span className="astro-aspect-glyph" data-degree={degree} aria-hidden="true">{glyph}</span>
              <span className="astro-aspect-choice-name">{name}<span>{degree}°</span></span>
            </span>}
            onChange={(checked) => writeChartAspectSelection(checked ? [...aspects, id] : aspects.filter((item) => item !== id))} />)}
      </div>
    </section>
    {onOrbsApply && (
      <section aria-label="相位容许度" className="rounded-xl border border-xy-border p-3.5">
        <h4 className="mb-2 mt-0 text-sm font-semibold text-xy-text">相位容许度</h4>
        <AstroOrbSettings embedded orbs={orbs} orbScale={orbScale} onApply={onOrbsApply} />
      </section>
    )}
  </div>;
}

export function AstroAspectSettings({ open, onClose, finalFocus, orbs, orbScale, onOrbsApply }: {
  open: boolean;
  onClose: () => void;
  finalFocus?: () => HTMLElement | null;
  orbs?: Record<string, number> | null;
  orbScale?: number | null;
  onOrbsApply?: (patch: OrbPatch) => void;
}) {
  return <SlideDrawer open={open} onClose={onClose} finalFocus={finalFocus}
    title={<span className="astro-settings-title"><Orbit aria-hidden="true" />相位设置</span>}
    placement="left" width="min(420px, 100vw)" className="xy-workbench-side">
    <AspectDisplayOptions orbs={orbs} orbScale={orbScale} onOrbsApply={onOrbsApply} />
  </SlideDrawer>;
}

/**
 * Unified sectioned settings sheet for Western Astrology & Synastry
 * consolidating 盘制 / 样式 / 相位 / 古典 / 界表 into ONE drawer while keeping
 * full backwards-compatible props & accessible titles.
 */
export function AstroChartSettings({
  mode,
  onClose,
  finalFocus,
  values: activeValues,
  onClassicalChange,
  onTermsSaved,
  systemSection,
  orbs,
  orbScale,
  onOrbsApply,
}: {
  mode: AstroChartSettingsMode | null;
  onClose: () => void;
  finalFocus?: () => HTMLElement | null;
  values?: Record<string, unknown>;
  onClassicalChange?: (key: string, value: string | number) => void;
  onTermsSaved?: (table: PdCustomTerms) => void;
  systemSection?: ReactNode;
  orbs?: Record<string, number> | null;
  orbScale?: number | null;
  onOrbsApply?: (patch: OrbPatch) => void;
}) {
  const hasSystem = Boolean(systemSection);
  const [section, setSection] = useState<AstroSettingsSheetSection>(() => modeToSection(mode, hasSystem));
  const [globals, setGlobals] = useState(() => getClassicalChartGlobals());

  useEffect(() => {
    if (mode) setSection(modeToSection(mode, hasSystem));
  }, [mode, hasSystem]);

  useEffect(() => {
    let mounted = true;
    const refresh = (event: Event) => {
      if (event.type === "storage" && (event as StorageEvent).key && (event as StorageEvent).key !== CLASSICAL_GLOBALS_STORAGE_KEY) return;
      const apply = () => { if (mounted) setGlobals(getClassicalChartGlobals()); };
      if ((event as CustomEvent).detail?.key === "*") queueMicrotask(apply);
      else apply();
    };
    window.addEventListener(CLASSICAL_GLOBALS_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      mounted = false;
      window.removeEventListener(CLASSICAL_GLOBALS_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  const values = { ...globals, ...activeValues };

  const applyTerms = (table: PdCustomTerms) => {
    setClassicalChartGlobal("termsVariant", 4);
    onTermsSaved?.(table);
  };

  const changeClassical = (key: string, value: string | number) => {
    if (key === "termsVariant" && value === 4 && onTermsSaved) {
      let table: PdCustomTerms;
      try { table = parsePdCustomTerms(readSavedPdCustomTerms(null, values)); }
      catch { setSection("terms"); return; }
      applyTerms(table);
      return;
    }
    setClassicalChartGlobal(key, value);
    onClassicalChange?.(key, value);
  };

  const sectionOptions = [
    ...(hasSystem ? [{ value: "system" as const, label: "盘制" }] : []),
    { value: "style" as const, label: "样式" },
    { value: "aspects" as const, label: "相位" },
    { value: "classical" as const, label: "古典" },
    { value: "terms" as const, label: "界表" },
  ];

  const isAspectsEntry = mode === "aspects" && section === "aspects";

  return (
    <SlideDrawer
      open={mode !== null}
      onClose={onClose}
      finalFocus={finalFocus}
      title={
        <span className="astro-settings-title">
          {isAspectsEntry ? <Orbit aria-hidden="true" /> : <Settings2 aria-hidden="true" />}
          {isAspectsEntry ? "相位设置" : "星盘设置"}
        </span>
      }
      placement="left"
      width="min(560px, 100vw)"
      className="xy-workbench-side"
    >
      <div className="grid min-w-0 gap-3" data-astro-unified-settings="true">
        <SegmentedControl<AstroSettingsSheetSection>
          ariaLabel="星盘设置分区"
          value={section}
          onValueChange={setSection}
          options={sectionOptions}
          size="sm"
          fullWidth
        />

        <div className="astro-chart-settings-content min-w-0">
          {section === "system" && systemSection}
          {section === "style" && <ChartDisplayOptions includeGlobalOptions={false} showRingStyle />}
          {section === "aspects" && (
            <AspectDisplayOptions orbs={orbs} orbScale={orbScale} onOrbsApply={onOrbsApply} />
          )}
          {section === "classical" && (
            <ClassicalGlobalOptions
              values={values}
              onEditTerms={() => setSection("terms")}
              onChange={changeClassical}
            />
          )}
          {section === "terms" && (
            <section aria-label="界表配置" className="rounded-xl border border-xy-border p-3.5">
              <TermsEditor
                embedded
                values={values}
                onSaved={applyTerms}
              />
            </section>
          )}
        </div>
      </div>
    </SlideDrawer>
  );
}

import { useEffect, useId, useRef, useState } from "react";
import { Orbit, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { XQCheckbox, XQDrawer, XQSelect, XQSwitch } from "../../components/xq-ui";
import { ASTRO_ASPECT_CHOICES, useAstroChartDisplay, writeChartAspectSelection } from "../../direction/useAstroChartDisplay";
import { parsePdCustomTerms, readSavedPdCustomTerms, type PdCustomTerms } from "../../direction/pdOriginalCustomTerms";
import {
  CLASSICAL_SETTINGS_GROUPS, ClassicalGlobalOptions, DIVINATION_SETTINGS_GROUP,
} from "../astroClassical/ClassicalGlobalOptions";
import {
  CLASSICAL_GLOBALS_EVENT, CLASSICAL_GLOBALS_STORAGE_KEY, getClassicalChartGlobals, setClassicalChartGlobal,
} from "../astroClassical/classicalChartGlobals.js";
import { TermsEditor } from "../astroClassical/TermsEditor";
import { ChartDisplayOptions } from "./ChartDisplayOptions";
import { DISPLAY_ASPECTS, updateChartDisplay } from "./chartDisplayStore";
import "./AstroChartSettings.css";

export type AstroChartSettingsMode = "chart" | "aspects";
export type OpenAstroChartSettings = (mode: AstroChartSettingsMode, trigger: HTMLElement) => void;
const mainDisplayGroup = "盘面显示";
const settingsIndex = [
  { header: "显示与解读", sections: [mainDisplayGroup, "经典尊贵显示", "解释与计算"] },
  { header: "古典计算", sections: [...CLASSICAL_SETTINGS_GROUPS, DIVINATION_SETTINGS_GROUP] },
].map(({ header, sections }) => ({
  header,
  options: sections.map((name) => ({ value: name, label: name })),
}));
const sectionNames = new Set(settingsIndex.flatMap(({ options }) => options.map(({ value }) => value)));

export function AstroChartSettingsActions({ onOpen }: { onOpen: OpenAstroChartSettings }) {
  return <div role="group" aria-label="盘面设置操作" className="flex shrink-0 items-center gap-1">
    <Button variant="outline" type="button" size="icon-sm" className="astro-chart-settings-trigger" aria-label="星盘设置"
      aria-haspopup="dialog" title="星盘设置" onClick={(event) => onOpen("chart", event.currentTarget)}>
      <Settings2 aria-hidden="true" />
    </Button>
    <Button variant="outline" type="button" size="icon-sm" className="astro-chart-settings-trigger" aria-label="相位设置"
      aria-haspopup="dialog" title="相位设置" onClick={(event) => onOpen("aspects", event.currentTarget)}>
      <Orbit aria-hidden="true" />
    </Button>
  </div>;
}

function AspectDisplayOptions() {
  const { aspects, flags } = useAstroChartDisplay();
  const showLines = flags.includes(DISPLAY_ASPECTS);
  const switchId = useId();
  const typesHeading = useId();
  const selectedCount = ASTRO_ASPECT_CHOICES.filter(({ id }) => aspects.includes(id)).length;
  return <div className="astro-aspect-settings grid gap-4">
    <XQSwitch id={switchId} className="astro-aspect-display-switch" label="相位线" checked={showLines}
      subtitle={showLines ? "在盘面显示所选相位" : "盘面暂不显示，仍保留所选相位"}
      onChange={(checked) => updateChartDisplay(DISPLAY_ASPECTS, checked)} />
    <section aria-labelledby={typesHeading} className="min-w-0">
      <div className="astro-aspect-types-heading">
        <h3 id={typesHeading}>相位类型</h3>
        <output className="tabular-nums">{`${selectedCount} / ${ASTRO_ASPECT_CHOICES.length} 已选`}</output>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {ASTRO_ASPECT_CHOICES.map(({ id, degree, glyph, name }) =>
          <XQCheckbox key={id} ariaLabel={`${degree}º（${glyph}） · ${name}`} checked={aspects.includes(id)}
            className="astro-chart-aspect-choice" label={<span className="astro-aspect-choice-caption">
              <span className="astro-aspect-glyph" data-degree={degree} aria-hidden="true">{glyph}</span>
              <span className="astro-aspect-choice-name">{name}<span>{degree}°</span></span>
            </span>}
            onChange={(checked) => writeChartAspectSelection(checked ? [...aspects, id] : aspects.filter((item) => item !== id))} />)}
      </div>
    </section>
  </div>;
}

function ChartSettingsBody({ values: activeValues, onEditTerms, onChange }: {
  values?: Record<string, unknown>;
  onEditTerms?: () => void;
  onChange?: (key: string, value: string | number) => void;
}) {
  const [globals, setGlobals] = useState(() => getClassicalChartGlobals());
  const [activeGroup, setActiveGroup] = useState(mainDisplayGroup);
  const layoutRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const compactIndexRef = useRef<HTMLDivElement>(null);
  const lastJump = useRef<HTMLElement | null>(null);
  useEffect(() => {
    let mounted = true;
    const refresh = (event: Event) => {
      if (event.type === "storage" && (event as StorageEvent).key && (event as StorageEvent).key !== CLASSICAL_GLOBALS_STORAGE_KEY) return;
      const apply = () => { if (mounted) setGlobals(getClassicalChartGlobals()); };
      // The store can detect restored data during a render.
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

  useEffect(() => {
    const scroller = layoutRef.current?.parentElement;
    const sections = Array.from(contentRef.current?.querySelectorAll<HTMLElement>("section[aria-label]") ?? [])
      .filter((section) => sectionNames.has(section.getAttribute("aria-label") ?? ""));
    if (!scroller || !sections.length) return;

    let frame = 0;
    function syncCurrentGroup() {
      frame = 0;
      if (!scroller) return;
      const viewport = scroller.getBoundingClientRect();
      const readingLine = Math.max(viewport.top, compactIndexRef.current?.getBoundingClientRect().bottom ?? 0) + 20;
      const scrollLimit = scroller.scrollHeight - scroller.clientHeight;
      let current = sections[0];
      for (const section of sections) {
        if (section.getBoundingClientRect().top > readingLine) break;
        current = section;
      }
      if (scrollLimit > 0 && scrollLimit - scroller.scrollTop < 2) {
        const jumpTop = lastJump.current?.getBoundingClientRect().top ?? 0;
        // Short groups near the end cannot always reach the top of the scroll area.
        current = lastJump.current && jumpTop > readingLine && jumpTop < viewport.bottom
          ? lastJump.current : sections[sections.length - 1];
      } else {
        lastJump.current = null;
      }
      setActiveGroup(current.getAttribute("aria-label") ?? mainDisplayGroup);
    }
    const queueSync = () => { if (!frame) frame = requestAnimationFrame(syncCurrentGroup); };
    scroller.addEventListener("scroll", queueSync, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", queueSync);
      cancelAnimationFrame(frame);
    };
  }, []);

  function jumpTo(group: string) {
    const target = Array.from(contentRef.current?.querySelectorAll<HTMLElement>("section[aria-label]") ?? [])
      .find((section) => section.getAttribute("aria-label") === group);
    if (!target) return;
    lastJump.current = target;
    setActiveGroup(group);
    target.scrollIntoView?.({ block: "start" });
    target.querySelector<HTMLElement>("h4, h5")?.focus({ preventScroll: true });
  }

  const values = { ...globals, ...activeValues };
  return <div className="astro-chart-settings-layout" ref={layoutRef}>
    <nav aria-label="星盘设置分组" className="astro-chart-settings-index">
      <div className="astro-chart-settings-index-wide">
        {settingsIndex.map(({ header, options }) => <div key={header} className="astro-chart-settings-index-group">
          <p>{header}</p>
          {options.map(({ value, label }) => <Button key={value} type="button" size="sm" variant="ghost"
            className="astro-chart-settings-index-link" aria-current={activeGroup === value ? "location" : undefined}
            onClick={() => jumpTo(value)}>{label}</Button>)}
        </div>)}
      </div>
      <div className="astro-chart-settings-index-compact" ref={compactIndexRef}>
        <span aria-hidden="true">分组</span>
        <XQSelect value={activeGroup} ariaLabel="设置分组" groups={settingsIndex} onChange={jumpTo} />
      </div>
    </nav>
    <div ref={contentRef} className="astro-chart-settings-content min-w-0">
      <ChartDisplayOptions includeGlobalOptions={false} showRingStyle />
      <ClassicalGlobalOptions values={values} onEditTerms={onEditTerms} onChange={onChange} />
    </div>
  </div>;
}

export function AstroAspectSettings({ open, onClose, finalFocus }: {
  open: boolean;
  onClose: () => void;
  finalFocus?: () => HTMLElement | null;
}) {
  return <XQDrawer open={open} onClose={onClose} finalFocus={finalFocus}
    title={<span className="astro-settings-title"><Orbit aria-hidden="true" />相位设置</span>}
    placement="left" width="min(380px, 100vw)" className="xy-workbench-side">
    <AspectDisplayOptions />
  </XQDrawer>;
}

/** Shared by the natal and derived single-chart workbenches. */
export function AstroChartSettings({ mode, onClose, finalFocus, values, onClassicalChange, onTermsSaved }: {
  mode: AstroChartSettingsMode | null;
  onClose: () => void;
  finalFocus?: () => HTMLElement | null;
  values?: Record<string, unknown>;
  onClassicalChange?: (key: string, value: string | number) => void;
  onTermsSaved?: (table: PdCustomTerms) => void;
}) {
  const [termsOpen, setTermsOpen] = useState(false);
  const applyTerms = (table: PdCustomTerms) => {
    setClassicalChartGlobal("termsVariant", 4);
    onTermsSaved?.(table);
    setTermsOpen(false);
  };
  const changeClassical = (key: string, value: string | number) => {
    if (key === "termsVariant" && value === 4 && onTermsSaved) {
      let table: PdCustomTerms;
      try { table = parsePdCustomTerms(readSavedPdCustomTerms(null, values)); }
      catch { setTermsOpen(true); return; }
      applyTerms(table);
      return;
    }
    setClassicalChartGlobal(key, value);
    onClassicalChange?.(key, value);
  };

  return <>
    <XQDrawer open={mode === "chart"} onClose={() => { setTermsOpen(false); onClose(); }} finalFocus={finalFocus}
      title={<span className="astro-settings-title"><Settings2 aria-hidden="true" />星盘设置</span>}
      placement="left" width="min(740px, 100vw)" className="xy-workbench-side">
      <ChartSettingsBody values={values} onEditTerms={() => setTermsOpen(true)} onChange={changeClassical} />
      {mode === "chart" && termsOpen && <TermsEditor values={values ?? {}} onClose={() => setTermsOpen(false)} onSaved={applyTerms} />}
    </XQDrawer>
    <AstroAspectSettings open={mode === "aspects"} onClose={onClose} finalFocus={finalFocus} />
  </>;
}

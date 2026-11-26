import { useEffect, useMemo, useState } from "react";
import { parsePdCustomTerms, readSavedPdCustomTerms } from "../../direction/pdOriginalCustomTerms";
import { CLASSICAL_GLOBALS_EVENT, classicalBackendOverrides, getClassicalChartGlobals } from "../astroClassical/classicalChartGlobals.js";
import { CLASSICAL_PARAM_SPEC } from "../astroClassical/classicalParamSpec.js";

type Values = Record<string, any>;
type Spec = { key: string; backendKey?: string; send: string; default: any };
const specs = (CLASSICAL_PARAM_SPEC as Spec[]).filter(spec => spec.send === "nonDefault");

// DivinationChartShell in the reference updates these fields when global settings change.
export const DIVINATION_GLOBAL_KEYS = ["termsVariant", "geminiBoundEmended", "westNodeType", "sectBuffer", "leoBoundFirst", "triplicity", "lotReversal",
  "houseCuspAdvance", "cazimiOrb", "combustOrb", "underBeamsOrb", "vocMode", "vocIncludeOuter", "fixedStarOrb", "fixedStarOrbMode", "antisciaOrb",
  "viaCombustaVariant", "lotsDocReverse", "nodeExaltation", "combustOwnChariotExempt", "westLilithType", "topocentricMoon", "stationMarking",
  "hermeticLotsReversal", "erosConstruction", "lotFortuneVariant", "lotFatherCombustAlt", "lotProjection", "dignityDebilities", "almutenTripMode",
  "planetaryHourMethod", "sunriseMode", "orbSystem", "luminaryOrbBonus", "aspectIncludeCusps", "aspectIncludeLots", "aspectIncludeMidpoints",
  "solarReturnVariant", "returnLatitudeMode", "vulcanCalc"];
export const HORARY_GLOBAL_KEYS = ["westNodeType", "sectBuffer", "leoBoundFirst", "houseCuspAdvance", "cazimiOrb", "combustOrb", "underBeamsOrb",
  "antisciaOrb", "fixedStarOrb", "fixedStarOrbMode", "vocMode", "vocIncludeOuter", "stationMarking"];

const present = (v: any) => v !== undefined && v !== null && v !== "";
/** Top-level request values take precedence over legacy nested options. */
export function readClassicalValue(source: Values | null | undefined, key: string): any {
  const alias = specs.find(spec => spec.key === key)?.backendKey;
  const options = source?.options && typeof source.options === "object" ? source.options : {};
  for (const value of [source?.[key], alias ? source?.[alias] : undefined, options[key], alias ? options[alias] : undefined]) {
    if (present(value)) return value;
  }
  return undefined;
}

function tableFrom(source: Values): Values {
  try {
    const raw = readSavedPdCustomTerms(null, source);
    if (raw) {
      const table = parsePdCustomTerms(raw);
      return { customTermsDay: table.day, ...(table.night ? { customTermsNight: table.night } : {}) };
    }
  } catch { /* Missing or invalid tables follow the backend's default fallback. */ }
  return {};
}

function initialValues(source?: Values | null): Values {
  const globals = getClassicalChartGlobals();
  const next: Values = {};
  for (const spec of specs) next[spec.key] = readClassicalValue(source, spec.key) ?? globals[spec.key];
  if (Number(next.termsVariant) === 4) {
    const options = source?.options && typeof source.options === "object" ? source.options : {};
    Object.assign(next, tableFrom({ customTermsDay: source?.customTermsDay ?? options.customTermsDay,
      customTermsNight: source?.customTermsNight ?? options.customTermsNight }));
  }
  return next;
}

export function divinationBackendOverrides(values: Values): Values {
  return classicalBackendOverrides((key: string) => values[key]);
}

/** Record the values actually sent (or the backend defaults when omitted), including zeros. */
export function divinationCaseValues(overrides: Values): Values {
  const result: Values = {};
  for (const spec of specs) result[spec.key] = overrides[spec.backendKey || spec.key] ?? spec.default;
  if (overrides.termsVariant === 4 && overrides.customTermsDay) {
    result.customTermsDay = overrides.customTermsDay;
    if (overrides.customTermsNight) result.customTermsNight = overrides.customTermsNight;
  }
  return result;
}

/** Remove stale aliases in both request shapes before inserting the current field set. */
export function stripDivinationClassical(source?: Values | null): Values {
  const result = { ...(source || {}) };
  const options = result.options && typeof result.options === "object" && !Array.isArray(result.options) ? { ...result.options } : null;
  for (const spec of specs) {
    delete result[spec.key];
    if (spec.backendKey) delete result[spec.backendKey];
    if (options) { delete options[spec.key]; if (spec.backendKey) delete options[spec.backendKey]; }
  }
  for (const key of ["customTermsDay", "customTermsNight"]) { delete result[key]; if (options) delete options[key]; }
  if (options) result.options = options;
  return result;
}

/** Restore saved fields first; only a later global change replaces the shell's sync keys. */
export function useDivinationClassical(source?: Values | null, syncKeys: string[] = DIVINATION_GLOBAL_KEYS) {
  const [values, setValues] = useState<Values>(() => initialValues(source));
  useEffect(() => {
    let mounted = true;
    const receive = (event: Event) => {
      if (!mounted) return;
      const globals = getClassicalChartGlobals();
      const named = (event as CustomEvent).detail?.key;
      setValues(previous => {
        const next = { ...previous };
        let changed = false;
        for (const key of syncKeys) {
          if (globals[key] !== undefined && next[key] !== globals[key]) { next[key] = globals[key]; changed = true; }
        }
        if (syncKeys.includes("termsVariant") && (previous.termsVariant !== next.termsVariant || named === "termsVariant")) {
          delete next.customTermsDay; delete next.customTermsNight;
          if (Number(next.termsVariant) === 4) Object.assign(next, tableFrom({}));
          changed = true;
        }
        return changed ? next : previous;
      });
    };
    const onChange = (event: Event) => {
      // A storage self-heal can dispatch while React is rendering a different component.
      if ((event as CustomEvent).detail?.key === "*") queueMicrotask(() => receive(event));
      else receive(event);
    };
    window.addEventListener(CLASSICAL_GLOBALS_EVENT, onChange);
    return () => { mounted = false; window.removeEventListener(CLASSICAL_GLOBALS_EVENT, onChange); };
  }, [syncKeys]);
  const backendOverrides = useMemo(() => divinationBackendOverrides(values), [values]);
  const caseValues = useMemo(() => divinationCaseValues(backendOverrides), [backendOverrides]);
  return { values, backendOverrides, caseValues };
}

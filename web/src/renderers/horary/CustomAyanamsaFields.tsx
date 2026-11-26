import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useState } from "react";
import { customAyanamsaOf, type CustomAyanamsa } from "../astroSettings/astroCustomAyanamsa";

const STORE = "horosa.astro.customAyanamsa.v1";
const FALLBACK = "horosa.divination.customAyanamsa.v1";

function valid(t0: unknown, deg: unknown): CustomAyanamsa | null {
  try { return customAyanamsaOf(t0, deg); } catch { return null; }
}

/** Saved charts take precedence; new charts can use the currently selected global slot. */
export function initialCustomAyanamsa(params: any, isCase: boolean): CustomAyanamsa | null {
  const options = params?.options || {};
  const own = valid(params?.userAyanT0 ?? options.userAyanT0, params?.userAyanDeg ?? options.userAyanDeg);
  if (own || (isCase && (params?.siderealAyanamsa ?? options.siderealAyanamsa) === "user")) return own;
  try {
    const stored = JSON.parse(localStorage.getItem(STORE) || "{}");
    const slot = Number.isInteger(stored.current) && Array.isArray(stored.slots) ? stored.slots[stored.current] : null;
    const active = valid(slot?.t0, slot?.deg);
    if (active) return active;
    const fallback = JSON.parse(localStorage.getItem(FALLBACK) || "{}");
    return valid(fallback.userAyanT0, fallback.userAyanDeg);
  } catch { return null; }
}

function saveCustomAyanamsa(value: CustomAyanamsa) {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) || "{}");
    const slots: any[] = Array.isArray(raw.slots) ? [...raw.slots] : [];
    let current = Number.isInteger(raw.current) && raw.current >= 0 && raw.current < slots.length ? raw.current : null;
    if (current === null && slots.length < 10) { current = slots.length; slots.push({ name: "自定义" }); }
    if (current !== null) {
      slots[current] = { ...slots[current], t0: value.userAyanT0, deg: value.userAyanDeg };
      localStorage.setItem(STORE, JSON.stringify({ slots, current }));
    } else {
      // Do not overwrite any of the user's existing slots when all are occupied.
      localStorage.setItem(FALLBACK, JSON.stringify(value));
    }
  } catch { /* The selected values remain usable for this session. */ }
}

export function CustomAyanamsaFields({ label, value, onApply }: {
  label: string;
  value: CustomAyanamsa | null;
  onApply: (value: CustomAyanamsa) => void;
}) {
  const [t0, setT0] = useState(value ? String(value.userAyanT0) : "");
  const [deg, setDeg] = useState(value ? String(value.userAyanDeg) : "");
  const [error, setError] = useState("");
  const apply = () => {
    try {
      const next = customAyanamsaOf(t0, deg);
      saveCustomAyanamsa(next); setError(""); onApply(next);
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };
  return <div className="divination-custom-ayanamsa" role="group" aria-label={`${label}自定义岁差`}>
    <label>参考历元 JD<ShadcnInput unstyled type="number" step="any" aria-label={`${label}自定义岁差参考历元 JD`} value={t0} onChange={event => setT0(event.target.value)} /></label>
    <label>基准岁差角（度）<ShadcnInput unstyled type="number" step="any" aria-label={`${label}自定义岁差基准角度`} value={deg} onChange={event => setDeg(event.target.value)} /></label>
    <ShadcnButton unstyled type="button" aria-label={`应用${label}自定义岁差`} onClick={apply}>应用自定义岁差</ShadcnButton>
    {error && <p role="alert">{error}</p>}
  </div>;
}

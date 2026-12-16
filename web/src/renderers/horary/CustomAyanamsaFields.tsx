import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useState } from "react";
import { customAyanamsaOf, type CustomAyanamsa } from "../astroSettings/astroCustomAyanamsa";

const STORE = "horosa.astro.customAyanamsa.v1";
const FALLBACK = "xuanyu.divination.customAyanamsa.v1";

function valid(t0: unknown, deg: unknown): CustomAyanamsa | null {
  try { return customAyanamsaOf(t0, deg); } catch { return null; }
}

type ParamRecord = Record<string, unknown>;
type StoredSlot = { name?: string; t0?: unknown; deg?: unknown; [key: string]: unknown };
const asRec = (v: unknown): ParamRecord => (v && typeof v === "object" && !Array.isArray(v) ? (v as ParamRecord) : {});

/** Saved charts take precedence; new charts can use the currently selected global slot. */
export function initialCustomAyanamsa(params: unknown, isCase: boolean): CustomAyanamsa | null {
  const rec = asRec(params);
  const options = asRec(rec.options);
  const own = valid(rec.userAyanT0 ?? options.userAyanT0, rec.userAyanDeg ?? options.userAyanDeg);
  if (own || (isCase && (rec.siderealAyanamsa ?? options.siderealAyanamsa) === "user")) return own;
  try {
    const stored = asRec(JSON.parse(localStorage.getItem(STORE) || "{}"));
    const currentIdx = typeof stored.current === "number" && Number.isInteger(stored.current) ? stored.current : -1;
    const slot = currentIdx >= 0 && Array.isArray(stored.slots) ? asRec(stored.slots[currentIdx]) : null;
    const active = valid(slot?.t0, slot?.deg);
    if (active) return active;
    const fallback = asRec(JSON.parse(localStorage.getItem(FALLBACK) || "{}"));
    return valid(fallback.userAyanT0, fallback.userAyanDeg);
  } catch { return null; }
}

function saveCustomAyanamsa(value: CustomAyanamsa) {
  try {
    const raw = asRec(JSON.parse(localStorage.getItem(STORE) || "{}"));
    const slots: StoredSlot[] = Array.isArray(raw.slots) ? raw.slots.map((item) => asRec(item) as StoredSlot) : [];
    const rawCurrent = typeof raw.current === "number" && Number.isInteger(raw.current) ? raw.current : null;
    let current = rawCurrent !== null && rawCurrent >= 0 && rawCurrent < slots.length ? rawCurrent : null;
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

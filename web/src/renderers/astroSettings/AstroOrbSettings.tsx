import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { XQModal } from "../../components/xq-ui";
import "./AstroOrbSettings.css";

// 参考端 AstroOrbSetting 的引擎默认表；仅差异项需要发给计算服务。
const DEFAULTS = [
  ["Sun", "太阳", 15], ["Moon", "月亮", 12], ["Mercury", "水星", 7],
  ["Venus", "金星", 8], ["Mars", "火星", 8], ["Jupiter", "木星", 9],
  ["Saturn", "土星", 9], ["Uranus", "天王星", 5], ["Neptune", "海王星", 5],
  ["Pluto", "冥王星", 5], ["North Node", "北交点", 12],
] as const;
const MOIETY: Record<string, number> = { Sun: 15, Moon: 12, Mercury: 7, Venus: 7, Mars: 8, Jupiter: 9, Saturn: 9 };

export type OrbPatch = { orbs: Record<string, number> | null; orbScale: number | null };

export function AstroOrbSettings({ orbs, orbScale, onApply, onClose }: {
  orbs?: Record<string, number> | null;
  orbScale?: number | null;
  onApply: (patch: OrbPatch) => void;
  onClose: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(DEFAULTS.map(([id, , fallback]) =>
    [id, String(typeof orbs?.[id] === "number" && Number.isFinite(orbs[id]) ? orbs[id] : fallback)])));
  const [scale, setScale] = useState(String(typeof orbScale === "number" && Number.isFinite(orbScale) ? orbScale : 1));
  const numberInRange = (value: string, min: number, max: number) =>
    value.trim() !== "" && Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max;
  const valid = numberInRange(scale, .5, 2.5) && DEFAULTS.every(([id]) => numberInRange(values[id], 0, 30));
  const apply = () => {
    if (!valid) return;
    const changed: Record<string, number> = {};
    for (const [id, , fallback] of DEFAULTS) if (Number(values[id]) !== fallback) changed[id] = Number(values[id]);
    const factor = Number(scale);
    onApply({ orbs: Object.keys(changed).length ? changed : null, orbScale: factor === 1 ? null : factor });
  };
  return <XQModal open title="相位容许度" width={520} onClose={onClose} footer={null}>
    <div className="astro-orb-settings">
      <p>调整参与相位判定的容许度；修改仅在应用后生效，并重新排盘。</p>
      <div className="astro-orb-scale">
        <label htmlFor="astro-orb-scale">整体缩放</label>
        <Slider thumbLabel="整体缩放滑块" min={0.5} max={2.5} step={0.1}
          value={numberInRange(scale, .5, 2.5) ? Number(scale) : 1} onValueChange={value => setScale(String(value))} />
        <Input id="astro-orb-scale" type="number" aria-label="整体缩放" min={0.5} max={2.5} step={0.1}
          value={scale} onChange={event => setScale(event.target.value)} />
        <span>×</span>
      </div>
      <div className="astro-orb-heading">
        <strong>逐星容许度（度）</strong>
        <Button variant="outline" size="sm" type="button" onClick={() => setValues(current => ({ ...current,
          ...Object.fromEntries(Object.entries(MOIETY).map(([key, value]) => [key, String(value)])) }))}>套用 moiety 表</Button>
      </div>
      <p>古典半径表将金星设为 7°；三王星与交点保持当前值。</p>
      <div className="astro-orb-grid">
        {DEFAULTS.map(([id, name]) => <label key={id}>
          <span>{name}</span><Input type="number" aria-label={`${name}容许度`} min={0} max={30} step={0.5}
            value={values[id]} onChange={event => setValues(current => ({ ...current, [id]: event.target.value }))} />
        </label>)}
      </div>
      {!valid && <p role="alert">整体缩放须为 0.5–2.5，逐星容许度须为 0–30 度。</p>}
      <div className="astro-orb-actions">
        <Button type="button" disabled={!valid} onClick={apply}>应用并排盘</Button>
        <Button variant="outline" type="button" onClick={() => onApply({ orbs: null, orbScale: null })}>恢复默认</Button>
        <Button variant="ghost" type="button" onClick={onClose}>取消</Button>
      </div>
    </div>
  </XQModal>;
}

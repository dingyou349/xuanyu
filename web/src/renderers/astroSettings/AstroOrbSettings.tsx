import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { AppModal } from "../../components/shared";
import "../../styles/modules/astro/astro-overlays-ios27.css";

// 引擎默认容许度表；仅差异项需要随排盘提交。
const CORE_BODIES = [
  ["Sun", "太阳", 15], ["Moon", "月亮", 12], ["Mercury", "水星", 7],
  ["Venus", "金星", 8], ["Mars", "火星", 8], ["Jupiter", "木星", 9],
  ["Saturn", "土星", 9],
] as const;

const OUTER_BODIES = [
  ["Uranus", "天王星", 5], ["Neptune", "海王星", 5],
  ["Pluto", "冥王星", 5], ["North Node", "北交点", 12],
] as const;

const DEFAULTS = [...CORE_BODIES, ...OUTER_BODIES] as const;
const CLASSICAL_RADIUS: Record<string, number> = { Sun: 15, Moon: 12, Mercury: 7, Venus: 7, Mars: 8, Jupiter: 9, Saturn: 9 };

export type OrbPatch = { orbs: Record<string, number> | null; orbScale: number | null };

export function AstroOrbSettings({ orbs, orbScale, onApply, onClose, embedded = false }: {
  orbs?: Record<string, number> | null;
  orbScale?: number | null;
  onApply: (patch: OrbPatch) => void;
  onClose?: () => void;
  embedded?: boolean;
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

  const applyClassical = () => setValues(current => ({
    ...current,
    ...Object.fromEntries(Object.entries(CLASSICAL_RADIUS).map(([key, value]) => [key, String(value)])),
  }));

  const renderTile = ([id, name]: readonly [string, string, number]) => (
    <label key={id} className="astro-orb-tile">
      <span className="astro-orb-tile-name">{name}</span>
      <span className="astro-orb-tile-control">
        <Input
          className="astro-orb-tile-input w-[72px]"
          type="number"
          aria-label={`${name}容许度`}
          min={0}
          max={30}
          step={0.5}
          value={values[id]}
          onChange={event => setValues(current => ({ ...current, [id]: event.target.value }))}
        />
        <span className="astro-orb-tile-unit" aria-hidden="true">°</span>
      </span>
    </label>
  );

  const actions = (
    <div className="astro-orb-actions flex w-full flex-wrap items-center justify-between gap-2">
      <Button variant="outline" size="sm" type="button" onClick={() => onApply({ orbs: null, orbScale: null })}>恢复默认</Button>
      <div className="flex flex-wrap items-center gap-2">
        {!embedded && onClose && <Button variant="ghost" size="sm" type="button" onClick={onClose}>取消</Button>}
        <Button size="sm" type="button" disabled={!valid} onClick={apply}>应用并排盘</Button>
      </div>
    </div>
  );

  const body = (
    <div className="astro-orb-settings grid gap-4">
      <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">
        调整参与相位判定的容许度；修改在点按「应用并排盘」后立即生效。
      </p>

      <section className="xy-ios-section" aria-label="整体容许度缩放">
        <div className="xy-ios-group-header">
          <label htmlFor="astro-orb-scale">整体缩放</label>
          <span className="xy-ios-micro-badge tabular-nums">{numberInRange(scale, .5, 2.5) ? `${Number(scale).toFixed(1)}×` : "无效"}</span>
        </div>
        <div className="xy-ios-group astro-orb-scale-card">
          <div className="astro-orb-scale grid grid-cols-[minmax(80px,1fr)_76px_auto] items-center gap-2.5">
            <Slider
              thumbLabel="整体缩放滑块"
              min={0.5}
              max={2.5}
              step={0.1}
              value={numberInRange(scale, .5, 2.5) ? Number(scale) : 1}
              onValueChange={value => setScale(String(value))}
            />
            <Input
              id="astro-orb-scale"
              type="number"
              aria-label="整体缩放"
              min={0.5}
              max={2.5}
              step={0.1}
              value={scale}
              onChange={event => setScale(event.target.value)}
            />
            <span className="text-xs text-xy-text-secondary">×</span>
          </div>
        </div>
      </section>

      <section className="xy-ios-section" aria-label="逐星容许度设置">
        <div className="xy-ios-group-header">
          <strong>逐星容许度 · 个人与社会星</strong>
          <Button variant="outline" size="xs" type="button" onClick={applyClassical}>套用古典半径表</Button>
        </div>
        <p className="m-0 px-1 text-xs leading-relaxed text-xy-text-muted">
          古典光晕半径表将金星设为 7°，三王星与北交点保留你的当前设定。
        </p>
        <div className="astro-orb-grid astro-orb-tile-grid">
          {CORE_BODIES.map(renderTile)}
        </div>
      </section>

      <section className="xy-ios-section" aria-label="三王星与交点容许度">
        <div className="xy-ios-group-header">
          <span>三王星与交点</span>
        </div>
        <div className="astro-orb-tile-grid">
          {OUTER_BODIES.map(renderTile)}
        </div>
      </section>

      {!valid && (
        <p role="alert" className="m-0 rounded-xl border border-(--xy-danger)/35 bg-(--xy-danger)/10 px-3 py-2 text-xs leading-normal text-(--xy-danger)">
          整体缩放须为 0.5–2.5，逐星容许度须为 0–30 度。
        </p>
      )}
      {embedded && actions}
    </div>
  );

  if (embedded) return body;
  return (
    <AppModal open title="相位容许度" subtitle="自定义相位判定宽松度与古典光晕半径" width={540} onClose={onClose ?? (() => {})} footer={actions}>
      {body}
    </AppModal>
  );
}

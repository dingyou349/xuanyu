import { Button } from "@/components/ui/button";
import {
  ASTRO_STAR_CATALOG,
  ALL_STAR_IDS,
  type AstroSettings,
} from "./astroSettingsConstants";
import { CheckboxField } from "../../components/shared";
import { AstroSettingsSection } from "./AstroSettingsSection";

export interface AstroStarSelectionSectionProps {
  settings: AstroSettings;
  compact?: boolean;
  updateSetting: <K extends keyof AstroSettings>(
    key: K,
    val: AstroSettings[K],
  ) => void;
}

const starGroups = [
  { label: "行星", stars: ASTRO_STAR_CATALOG.filter(({ category }) => category === "traditional" || category === "modern") },
  { label: "交点与虚点", stars: ASTRO_STAR_CATALOG.filter(({ category }) => category === "points" || category === "asteroids") },
  { label: "四轴", stars: ASTRO_STAR_CATALOG.filter(({ category }) => category === "angles") },
];

const starPresets = [
  { label: "七曜古典", title: "显示古典七曜及四轴",
    ids: ASTRO_STAR_CATALOG.filter(({ category }) => category === "traditional" || category === "angles").map(({ id }) => id) },
  { label: "现代十星", title: "显示十大行星、交点、福点及四轴",
    ids: ASTRO_STAR_CATALOG.filter(({ category }) => category !== "asteroids").map(({ id }) => id) },
  { label: "全选", title: "显示全部星曜与虚点", ids: ALL_STAR_IDS },
  { label: "清空", title: "清空星曜勾选", ids: [] },
];

export function AstroStarSelectionSection({ settings, updateSetting, compact = false }: AstroStarSelectionSectionProps) {
  const visible = new Set(settings.visibleStars ?? ALL_STAR_IDS);
  const count = ALL_STAR_IDS.filter(id => visible.has(id)).length;

  const setVisibleStars = (next: string[]) => {
    updateSetting("visibleStars", next);
    try {
      localStorage.setItem("xuanyu.astro.visibleStars", JSON.stringify(next));
      window.dispatchEvent(new Event("xuanyu:astro-visible-stars-changed"));
    } catch {}
  };

  return (
    <AstroSettingsSection title="星曜勾选" count={`${count}/${ALL_STAR_IDS.length}`} compact={compact} defaultOpen={false}>
      <div className="star-presets-bar grid grid-cols-2 gap-(--xy-space-1)" role="group" aria-label="星曜预设">
        {starPresets.map(({ label, title, ids }) => (
          <Button key={label} type="button" variant="outline" size="field"
            aria-pressed={visible.size === ids.length && ids.every(id => visible.has(id))}
            onClick={() => setVisibleStars([...ids])} title={title}>
            {label}
          </Button>
        ))}
      </div>
      {starGroups.map(({ label, stars }) => (
        <div className="astro-star-group" role="group" aria-label={label} key={label}>
          <h4>{label}</h4>
          <div className="stars-checkbox-grid grid grid-cols-2 gap-(--xy-space-1)">
            {stars.map(star => (
              <CheckboxField key={star.id} checked={visible.has(star.id)} onChange={checked => {
                const next = new Set(visible);
                if (checked) next.add(star.id);
                else next.delete(star.id);
                setVisibleStars([...next]);
              }}
                icon={<span className="astro-star-glyph" data-axis={star.category === "angles" || undefined}
                  aria-hidden="true">{star.symbol}</span>}
                label={star.name} className="star-choice-item" />
            ))}
          </div>
        </div>
      ))}
    </AstroSettingsSection>
  );
}

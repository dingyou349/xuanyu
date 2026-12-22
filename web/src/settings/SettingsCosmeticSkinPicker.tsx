import { useState } from "react";
import { RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  COSMETIC_CATEGORIES,
  type CosmeticCategoryId,
} from "../../../shared/cosmetics/cosmetic-catalog.mjs";
import { isOssEdition } from "../cloudCapabilities";
import {
  CATEGORY_TO_SLOT,
  clearCosmeticCategory,
  equipCosmeticSku,
  useCosmetics,
} from "../cosmetics/cosmeticStore";
import "./settings-update.css";

const PICKER_CATEGORIES: readonly CosmeticCategoryId[] = [
  "global_theme",
  "eastern_board",
  "astro_wheel",
  "tarot_bundle",
  "poster_seal",
  "voice_pack",
];

export function SettingsCosmeticSkinPicker() {
  const cosmetics = useCosmetics();
  const [activeCat, setActiveCat] = useState<CosmeticCategoryId>("global_theme");

  if (!isOssEdition()) return null;

  const slotKey = CATEGORY_TO_SLOT[activeCat];
  const equippedSku = cosmetics.effectiveLoadout[slotKey] || "";
  const categoryItems = cosmetics.items.filter((item) => item.category === activeCat);
  const categoryMeta = COSMETIC_CATEGORIES.find((c) => c.id === activeCat);

  return (
    <div className="xy-cgpt-row xy-cgpt-row-stack" data-testid="oss-cosmetic-skin-picker">
      <div className="flex flex-wrap items-center justify-between gap-2 w-full">
        <div className="xy-cgpt-row-copy">
          <span className="xy-cgpt-row-label">
            <Sparkles className="size-4 text-xy-accent" aria-hidden="true" />
            <span>典藏外观与盘面皮肤</span>
            <span className="xy-cgpt-scope-badge">开源版全部免费可用</span>
          </span>
          <p className="xy-cgpt-row-hint">
            {categoryMeta?.description || "自由切换典藏外观与各技法盘面皮肤，即时生效并保存在本机"}
          </p>
        </div>
        {equippedSku ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => void clearCosmeticCategory(activeCat)}
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>恢复默认</span>
          </Button>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="典藏外观分类">
        {PICKER_CATEGORIES.map((catId) => {
          const meta = COSMETIC_CATEGORIES.find((c) => c.id === catId);
          if (!meta) return null;
          const selected = activeCat === catId;
          return (
            <Button
              key={catId}
              type="button"
              role="tab"
              aria-selected={selected}
              variant={selected ? "secondary" : "outline"}
              size="xs"
              onClick={() => setActiveCat(catId)}
            >
              <span>{meta.shortLabel}</span>
            </Button>
          );
        })}
      </div>

      <div className="xy-upd-skin-grid">
        {categoryItems.map((item) => {
          const active = equippedSku === item.sku;
          return (
            <button
              key={item.sku}
              type="button"
              className={`xy-upd-skin-btn${active ? " is-active" : ""}`}
              aria-pressed={active}
              onClick={() =>
                void (active ? clearCosmeticCategory(activeCat) : equipCosmeticSku(item.sku))
              }
            >
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-xy-text truncate">{item.title}</div>
                <div className="text-[11px] text-xy-text-muted truncate">{item.subtitle}</div>
              </div>
              {item.swatches?.length ? (
                <span className="xy-upd-swatches" aria-hidden="true">
                  {item.swatches.slice(0, 3).map((color, idx) => (
                    <span
                      key={idx}
                      className="xy-upd-swatch"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

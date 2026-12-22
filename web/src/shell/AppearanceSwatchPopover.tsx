import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { equipCosmeticSku, stopCosmeticTryOn, useCosmetics } from "../cosmetics/cosmeticStore";
import { Icon } from "../design/icons";
import { APPEARANCE_OPTIONS } from "./appearance";
import type { AppearanceMode } from "./PrecisionTopRail";



export interface AppearanceSwatchPopoverProps {
  activeAppearance: AppearanceMode;
  onSelectAppearance: (mode: AppearanceMode) => void;
  onOpenStore?: () => void;
}

/**
 * 顶部导航栏主题色卡弹出胶囊：
 * 将原本占位的三颗松墨 / 宣纸 / 素白按钮收敛为单颗带色点胶囊，
 * 展开呈现三态基础色卡与典藏外观试穿入口，释放顶栏呼吸感。
 */
export function AppearanceSwatchPopover({
  activeAppearance,
  onSelectAppearance,
}: AppearanceSwatchPopoverProps) {
  const [open, setOpen] = useState(false);
  const cosmetics = useCosmetics();
  const activeOption = APPEARANCE_OPTIONS.find((item) => item.id === activeAppearance) ?? APPEARANCE_OPTIONS[0];
  const themeCosmetics = cosmetics.items.filter((item) => item.category === "global_theme").slice(0, 3);
  const activeCosmeticSku = cosmetics.effectiveLoadout.globalThemeSku;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            unstyled
            type="button"
            className="xy-rail-theme-trigger"
            aria-label={`外观主题：${activeOption.label}`}
            title={`切换外观主题（当前：${activeOption.label}）`}
          />
        }
      >
        <span className="xy-rail-theme-swatch" data-tone={activeAppearance} aria-hidden="true" />
        <span className="xy-rail-theme-trigger-label">{activeOption.label}</span>
        <span className="xy-rail-theme-chevron" aria-hidden="true">
          <Icon name="chevron" size={11} />
        </span>
      </PopoverTrigger>

      <PopoverContent align="end" sideOffset={8} className="xy-theme-popover">
        <div className="xy-theme-popover-head">
          <span className="xy-theme-popover-title">外观主题</span>
          <span className="xy-theme-popover-sub">随光线随时切换，三套经典永久免费</span>
        </div>

        <div className="xy-theme-swatch-list" role="group" aria-label="外观主题">
          {APPEARANCE_OPTIONS.map((option) => {
            const pressed = !activeCosmeticSku && activeAppearance === option.id;
            return (
              <Button
                key={option.id}
                unstyled
                type="button"
                className="xy-theme-swatch-card"
                aria-pressed={pressed}
                aria-label={`切换${option.label}主题`}
                title={option.title}
                onClick={() => {
                  stopCosmeticTryOn("global_theme");
                  onSelectAppearance(option.id);
                  setOpen(false);
                }}
              >
                <span className="xy-theme-swatch-chip" data-tone={option.id} aria-hidden="true">
                  <span className="xy-theme-swatch-chip-dot" />
                </span>
                <span className="xy-theme-swatch-copy">
                  <span className="xy-theme-swatch-name">{option.label}</span>
                  <span className="xy-theme-swatch-desc">{option.desc}</span>
                </span>
                <span className="xy-theme-swatch-check" aria-hidden="true">
                  {pressed ? <Icon name="check" size={14} /> : null}
                </span>
              </Button>
            );
          })}
        </div>

        {themeCosmetics.length > 0 ? (
          <div className="xy-theme-cosmetic-section">
            <div className="xy-theme-cosmetic-head">
              <span className="xy-theme-cosmetic-label">
                <Icon name="sparkle" size={12} />
                雅韵风格预览
              </span>
            </div>
            <div className="xy-theme-cosmetic-grid">
              {themeCosmetics.map((item) => {
                const shortTitle = item.title.split(" · ")[0] || item.title;
                const isActive = activeCosmeticSku === item.sku;
                return (
                  <Button
                    key={item.sku}
                    unstyled
                    type="button"
                    className={`xy-theme-cosmetic-pill ${isActive ? "is-active" : ""}`.trim()}
                    aria-pressed={isActive}
                    title={item.subtitle}
                    onClick={() => {
                      void equipCosmeticSku(item.sku);
                      setOpen(false);
                    }}
                  >
                    <span
                      className="xy-theme-cosmetic-dot"
                      style={{
                        backgroundColor: item.swatches?.[0],
                        borderColor: item.swatches?.[1],
                      }}
                      aria-hidden="true"
                    />
                    <span className="xy-theme-cosmetic-name">{shortTitle}</span>
                  </Button>
                );
              })}
            </div>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

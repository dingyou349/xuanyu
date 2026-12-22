import type { CSSProperties, RefObject } from "react";
import { Check, Sparkles } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  ACCENT_COLOR_OPTIONS,
  getAccentColorOption,
  useAccentColor,
  type AccentColorId,
  type AccentColorOption,
} from "../design/accentThemes";
import { useSolarTerm } from "../design/useSolarTerm";
import { haptic } from "../mobile/mobileHaptics";
import "./accent-color-picker.css";

interface AccentSwatchOrbProps {
  option: AccentColorOption;
  solarHex: string;
  selected?: boolean;
  size?: "xs" | "sm" | "md";
}

function AccentSwatchOrb({ option, solarHex, selected = false, size = "md" }: AccentSwatchOrbProps) {
  const style = {
    "--xy-swatch-light": option.isDynamic ? solarHex : option.swatchLight,
    "--xy-swatch-dark": option.isDynamic ? solarHex : option.swatchDark,
  } as CSSProperties;

  const classes = [
    "xy-accent-orb",
    `xy-accent-orb--${size}`,
    option.isMonochrome ? "is-monochrome" : "",
    option.isDynamic ? "is-dynamic" : "",
    selected ? "is-selected" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span className={classes} style={style} aria-hidden="true">
      {selected ? (
        <Check
          className={`xy-accent-orb-check${option.isMonochrome ? " is-mono-check" : ""}`}
          strokeWidth={2.8}
        />
      ) : option.isDynamic && size !== "xs" ? (
        <Sparkles className="xy-accent-orb-spark" strokeWidth={2.2} />
      ) : null}
    </span>
  );
}

export interface AccentColorPaletteProps {
  hasCosmeticSkin?: boolean;
}

/**
 * 完整 9 款主题强调色色盘（用于「设置 → 外观与装扮」）。
 */
export function AccentColorPalette({ hasCosmeticSkin = false }: AccentColorPaletteProps) {
  const [accent, setAccent] = useAccentColor();
  const solarTerm = useSolarTerm();
  const current = getAccentColorOption(accent);
  const activeBadge =
    accent === "solar"
      ? `${current.label} · ${solarTerm.current.name}（${solarTerm.current.traditionalColor}）`
      : current.isDefault
        ? `${current.label} · 默认`
        : current.label;

  const handlePick = (id: AccentColorId) => {
    haptic("selection");
    setAccent(id);
  };

  return (
    <div className="xy-cgpt-row xy-cgpt-row-stack">
      <div className="xy-cgpt-row-copy">
        <span className="xy-cgpt-row-label">
          <span>主题色</span>
          <span className="xy-cgpt-scope-badge">{activeBadge}</span>
        </span>
        <p className="xy-cgpt-row-hint">
          {current.hint}；仅切换按钮、高亮与选中态，保持明暗底色纯净不变
        </p>
      </div>

      <div className="xy-accent-grid" role="radiogroup" aria-label="选择主题色">
        {ACCENT_COLOR_OPTIONS.map((opt) => {
          const selected = accent === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`主题色：${opt.label}${opt.isDefault ? "（默认）" : ""}`}
              title={opt.isDynamic ? `${opt.hint}（当前：${solarTerm.current.name} · ${solarTerm.current.traditionalColor}）` : opt.hint}
              className={`xy-accent-tile${selected ? " is-active" : ""}`}
              onClick={() => handlePick(opt.id)}
            >
              <AccentSwatchOrb option={opt} solarHex={solarTerm.current.accent} selected={selected} size="md" />
              <span className="xy-accent-tile-label">{opt.label}</span>
            </button>
          );
        })}
      </div>

      {hasCosmeticSkin ? (
        <p className="xy-accent-cosmetic-note" role="note">
          当前正在使用典藏全站皮肤，卸下皮肤后将立即呈现此处所选主题色。
        </p>
      ) : null}
    </div>
  );
}

export interface AccentColorQuickPopoverProps {
  compact?: boolean;
  container?: HTMLElement | null | RefObject<HTMLElement | null>;
}

/**
 * 侧栏与移动抽屉底部的轻量主题色快切色点气泡。
 */
export function AccentColorQuickPopover({ compact = false, container }: AccentColorQuickPopoverProps) {
  const [accent, setAccent] = useAccentColor();
  const solarTerm = useSolarTerm();
  const current = getAccentColorOption(accent);
  const currentTitle =
    accent === "solar" ? `${current.label} · ${solarTerm.current.name}` : current.label;

  const handlePick = (id: AccentColorId) => {
    haptic("selection");
    setAccent(id);
  };

  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={`xy-accent-quick-trigger${compact ? " is-compact" : ""}`}
            aria-label={`切换主题色，当前：${current.label}`}
            title={`主题色：${currentTitle}`}
          >
            <AccentSwatchOrb option={current} solarHex={solarTerm.current.accent} size="xs" />
          </button>
        }
      />
      <PopoverContent
        side="top"
        align="start"
        sideOffset={8}
        container={container}
        className="xy-accent-quick-popover w-60!"
      >
        <div className="xy-accent-quick-head">
          <span className="xy-accent-quick-title">主题色</span>
          <span className="xy-accent-quick-current">{currentTitle}</span>
        </div>
        <div className="xy-accent-quick-grid" role="radiogroup" aria-label="快捷切换主题色">
          {ACCENT_COLOR_OPTIONS.map((opt) => {
            const selected = accent === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`切换主题色为${opt.label}`}
                title={opt.hint}
                className={`xy-accent-quick-item${selected ? " is-active" : ""}`}
                onClick={() => handlePick(opt.id)}
              >
                <AccentSwatchOrb option={opt} solarHex={solarTerm.current.accent} selected={selected} size="sm" />
                <span className="xy-accent-quick-label">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

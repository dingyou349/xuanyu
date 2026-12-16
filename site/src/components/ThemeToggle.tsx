import type { SiteCopy } from "../content/types";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useThemeMode } from "../theme";
import type { ThemeMode } from "../theme";
import { BookOpenIcon, MoonIcon, SunIcon } from "./Icons";

interface Props {
  copy: SiteCopy;
  variant?: "compact" | "full";
}

const OPTIONS: Array<{
  mode: ThemeMode;
  icon: typeof MoonIcon;
  labelKey: "themeInk" | "themePaper" | "themeSnow";
}> = [
  { mode: "ink", icon: MoonIcon, labelKey: "themeInk" },
  { mode: "paper", icon: BookOpenIcon, labelKey: "themePaper" },
  { mode: "snow", icon: SunIcon, labelKey: "themeSnow" },
];

export function ThemeToggle({ copy, variant = "compact" }: Props) {
  const { mode, setMode } = useThemeMode();
  return (
    <RadioGroup
      liquidTabs
      className={`theme-toggle theme-toggle--${variant}`}
      aria-label={copy.actions.theme}
      value={mode}
      onValueChange={(value) => { if (value) setMode(value as ThemeMode); }}
    >
      {OPTIONS.map((option) => {
        const Icon = option.icon;
        const label = copy.actions[option.labelKey];
        return (
          <RadioGroupItem
            key={option.mode}
            variant="segment"
            value={option.mode}
            nativeButton
            render={<button type="button" />}
            className="theme-toggle__button"
            aria-label={label}
            title={label}
          >
            <Icon />
            {variant === "full" ? <span>{label}</span> : <span className="sr-only">{label}</span>}
          </RadioGroupItem>
        );
      })}
    </RadioGroup>
  );
}

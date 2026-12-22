import type { Locale, SiteCopy } from "../content/types";
import { alternatePath } from "../routes";
import { GlobeIcon } from "./Icons";
import { SiteLink } from "./SiteLink";

interface Props {
  copy: SiteCopy;
  locale: Locale;
  pathname: string;
  variant?: "compact" | "full";
}

export function LanguageToggle({ copy, locale, pathname, variant = "compact" }: Props) {
  const target: Locale = locale === "zh" ? "en" : "zh";
  const targetLabel = target === "en" ? "EN" : "中文";
  return (
    <SiteLink
      className={`language-toggle language-toggle--${variant}`}
      href={alternatePath(pathname, target)}
      hrefLang={target === "en" ? "en" : "zh-CN"}
      lang={target === "en" ? "en" : "zh-CN"}
      aria-label={copy.actions.switchLanguage}
      title={copy.actions.switchLanguage}
    >
      <GlobeIcon />
      <span>{targetLabel}</span>
    </SiteLink>
  );
}

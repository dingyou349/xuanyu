import { APP_PATH } from "../config";
import downloadsJson from "../content/downloads.json";
import type { DownloadsData, Locale, SiteCopy } from "../content/types";
import { pathFor } from "../routes";
import { useThemeMode } from "../theme";
import { BrandMark } from "./BrandMark";
import { ExternalIcon } from "./Icons";
import { LanguageToggle } from "./LanguageToggle";
import { SiteLink } from "./SiteLink";
import { ThemeToggle } from "./ThemeToggle";

const DOWNLOADS = downloadsJson as unknown as DownloadsData;

interface Props {
  pathname: string;
  locale: Locale;
  copy: SiteCopy;
  isHome?: boolean;
}

export function SiteFooter({ pathname, locale, copy, isHome = false }: Props) {
  const { mode } = useThemeMode();
  const appHref = `${APP_PATH}?theme=${mode}`;
  const primaryLabel = locale === "zh" ? "打开玄语网页版" : "Open Xuanyu Web";

  return (
    <footer
      className={isHome ? "footer closing" : "footer"}
      aria-labelledby={isHome ? "xy-close-h" : undefined}
    >
      <div className="wrap">
        {isHome ? (
          <div className="closing__cta close--type">
            <div className="section-head">
              <h2 id="xy-close-h">{copy.home.closingTitle}</h2>
              <p>{copy.home.closingText}</p>
            </div>
            <a className="btn btn--primary btn--xl btn--wide" href={appHref}>
              <span>{primaryLabel}</span>
              <svg className="m-arrow" viewBox="0 0 12 12" aria-hidden="true">
                <path className="m-arrow__stem" d="M1 6h8" />
                <path className="m-arrow__head" d="M4.5 2.5 8 6l-3.5 3.5" />
              </svg>
            </a>
          </div>
        ) : null}

        <div className="closing__links">
          <div className="grid">
            <div className="span-4 footer__brand-col">
              <SiteLink className="nav__logo" href={pathFor("home", locale)}>
                <BrandMark lazy />
                <span>{locale === "zh" ? "玄语" : "Xuanyu"}</span>
              </SiteLink>
              <p className="footer__lede">{copy.footer.blurb}</p>
              <div className="footer__prefs">
                <ThemeToggle copy={copy} />
                <LanguageToggle copy={copy} locale={locale} pathname={pathname} />
              </div>
            </div>

            <nav className="span-2 start-6 footer__col" aria-label={copy.footer.productTitle}>
              <h3>{copy.footer.productTitle}</h3>
              <ul>
                {copy.footer.productLinks.map((link) => (
                  <li key={link.href}>
                    <SiteLink href={link.href}>{link.label}</SiteLink>
                  </li>
                ))}
              </ul>
            </nav>

            <nav className="span-3 footer__col" aria-label={copy.footer.resourcesTitle}>
              <h3>{copy.footer.resourcesTitle}</h3>
              <ul>
                {copy.footer.resourceLinks.map((link) => (
                  <li key={link.href}>
                    {link.external ? (
                      <a href={link.href} target="_blank" rel="noopener noreferrer">
                        <span>{link.label}</span>
                        <ExternalIcon width={12} height={12} />
                      </a>
                    ) : (
                      <SiteLink href={link.href}>{link.label}</SiteLink>
                    )}
                  </li>
                ))}
              </ul>
            </nav>

            <nav className="span-2 footer__col" aria-label={copy.footer.legalTitle}>
              <h3>{copy.footer.legalTitle}</h3>
              <ul>
                {copy.footer.legalLinks.map((link) => (
                  <li key={link.href}>
                    <SiteLink href={link.href}>{link.label}</SiteLink>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          <div className="footer__legal">
            <span>
              {copy.footer.rights} · {copy.footer.disclaimer}
            </span>
            <SiteLink href={pathFor("changelog", locale)}>
              v{DOWNLOADS.version} · {copy.footer.versionState}
            </SiteLink>
          </div>
        </div>
      </div>
    </footer>
  );
}

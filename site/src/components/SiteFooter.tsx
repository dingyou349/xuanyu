import { APP_PATH } from "../config";
import { DOWNLOADS } from "../content";
import type { Locale, SiteCopy } from "../content/types";
import { pathFor } from "../routes";
import { ExternalIcon } from "./Icons";
import { LanguageToggle } from "./LanguageToggle";
import { Seal } from "./Ornaments";
import { ThemeToggle } from "./ThemeToggle";

interface Props {
  pathname: string;
  locale: Locale;
  copy: SiteCopy;
}

export function SiteFooter({ pathname, locale, copy }: Props) {
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <div className="site-footer__masthead">
          <a className="brand brand--footer" href={pathFor("home", locale)}>
            <Seal />
            <span className="brand__text">
              <span className="brand__name">{locale === "zh" ? "玄语" : "XUANYU"}</span>
              <span className="brand__latin">HOROSA</span>
            </span>
          </a>
          <p className="site-footer__blurb">{copy.footer.blurb}</p>
        </div>

        <div className="site-footer__columns">
          <nav className="footer-column" aria-label={copy.footer.productTitle}>
            <h2>{copy.footer.productTitle}</h2>
            {copy.footer.productLinks.map((link) => (
              <a key={link.href} href={link.href}>
                {link.label}
              </a>
            ))}
          </nav>
          <nav className="footer-column" aria-label={copy.footer.resourcesTitle}>
            <h2>{copy.footer.resourcesTitle}</h2>
            {copy.footer.resourceLinks.map((link) =>
              link.external ? (
                <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer">
                  {link.label}
                  <ExternalIcon width={12} height={12} />
                </a>
              ) : (
                <a key={link.href} href={link.href}>
                  {link.label}
                </a>
              ),
            )}
          </nav>
          <nav className="footer-column" aria-label={copy.footer.legalTitle}>
            <h2>{copy.footer.legalTitle}</h2>
            {copy.footer.legalLinks.map((link) => (
              <a key={link.href} href={link.href}>
                {link.label}
              </a>
            ))}
          </nav>
          <div className="footer-column footer-column--prefs">
            <h2>{copy.footer.themeLabel}</h2>
            <ThemeToggle copy={copy} />
            <h2 className="footer-column__subhead">{copy.footer.languageLabel}</h2>
            <LanguageToggle copy={copy} locale={locale} pathname={pathname} variant="full" />
          </div>
        </div>

        <div className="site-footer__base">
          <div className="site-footer__legal-note">
            <span>{copy.footer.rights}</span>
            <span aria-hidden="true">·</span>
            <span>{copy.footer.disclaimer}</span>
          </div>
          <a className="site-footer__version" href={pathFor("changelog", locale)}>
            <span>{DOWNLOADS.version}</span>
            <span>{copy.footer.versionState}</span>
          </a>
          <a className="site-footer__app-link" href={APP_PATH}>
            {copy.footer.resourceLinks.find((link) => link.href === "/app/")?.label ?? copy.nav.online}
          </a>
        </div>
      </div>
    </footer>
  );
}

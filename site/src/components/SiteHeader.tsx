import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogOverlay, DialogPopup, DialogPortal, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { APP_PATH, UPSTREAM_REPO } from "../config";
import type { Locale, SiteCopy } from "../content/types";
import { pathFor, resolveRoute } from "../routes";
import { CloseIcon, DownloadIcon, ExternalIcon, MenuIcon } from "./Icons";
import { LanguageToggle } from "./LanguageToggle";
import { Seal } from "./Ornaments";
import { ThemeToggle } from "./ThemeToggle";

interface Props {
  pathname: string;
  locale: Locale;
  copy: SiteCopy;
}

export function SiteHeader({ pathname, locale, copy }: Props) {
  const [open, setOpen] = useState(false);
  const route = resolveRoute(pathname);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <header className="site-header">
        <div className="site-header__inner">
          <a className="brand" href={pathFor("home", locale)} aria-label={copy.meta.siteName}>
            <Seal />
            <span className="brand__text">
              <span className="brand__name">{locale === "zh" ? "玄语" : "XUANYU"}</span>
              <span className="brand__latin">HOROSA</span>
            </span>
          </a>

          <nav className="primary-nav" aria-label={copy.nav.primaryNavLabel}>
            <a
              href={pathFor("features", locale)}
              className={route.page === "features" ? "is-active" : undefined}
              aria-current={route.page === "features" ? "page" : undefined}
            >
              {copy.nav.features}
            </a>
            <a
              href={pathFor("guide", locale)}
              className={route.page === "guide" ? "is-active" : undefined}
              aria-current={route.page === "guide" ? "page" : undefined}
            >
              {copy.nav.guide}
            </a>
            <a
              href={pathFor("download", locale)}
              className={route.page === "download" ? "is-active" : undefined}
              aria-current={route.page === "download" ? "page" : undefined}
            >
              {copy.nav.download}
            </a>
            <a href={APP_PATH}>{copy.nav.online}</a>
            <a
              className="nav-external"
              href={UPSTREAM_REPO}
              target="_blank"
              rel="noopener noreferrer"
            >
              {copy.nav.github}
              <ExternalIcon width={13} height={13} />
              <span className="sr-only">({copy.actions.external})</span>
            </a>
          </nav>

          <div className="header-actions">
            <div className="header-actions__prefs">
              <ThemeToggle copy={copy} />
              <LanguageToggle copy={copy} locale={locale} pathname={pathname} />
            </div>
            <a className="button button--primary button--header" href={pathFor("download", locale)}>
              <DownloadIcon width={16} height={16} />
              <span className="button__label-full">{copy.actions.download}</span>
              <span className="button__label-short">{copy.actions.downloadShort}</span>
            </a>
            <DialogTrigger render={<Button unstyled className="menu-button" aria-label={copy.actions.openMenu} />}>
              <MenuIcon width={22} height={22} />
            </DialogTrigger>
          </div>
        </div>
      </header>

      <DialogPortal>
        <DialogOverlay unstyled className="mobile-nav__backdrop" />
        <DialogPopup id="site-mobile-nav" className="mobile-nav" data-xy-motion="sheet">
        <div className="mobile-nav__panel">
          <div className="mobile-nav__head">
            <div>
              <span className="mobile-nav__eyebrow">{copy.meta.siteName}</span>
              <DialogTitle unstyled>{copy.nav.menu}</DialogTitle>
            </div>
            <DialogClose render={<Button unstyled className="icon-button" aria-label={copy.actions.closeMenu} />}>
              <CloseIcon width={22} height={22} />
            </DialogClose>
          </div>

          <nav className="mobile-nav__links" aria-label={copy.nav.primaryNavLabel}>
            <a href={pathFor("features", locale)} onClick={() => setOpen(false)}>
              <span>{copy.nav.features}</span>
              <span className="mobile-nav__index">01</span>
            </a>
            <a href={pathFor("guide", locale)} onClick={() => setOpen(false)}>
              <span>{copy.nav.guide}</span>
              <span className="mobile-nav__index">02</span>
            </a>
            <a href={pathFor("download", locale)} onClick={() => setOpen(false)}>
              <span>{copy.nav.download}</span>
              <span className="mobile-nav__index">03</span>
            </a>
            <a href={pathFor("changelog", locale)} onClick={() => setOpen(false)}>
              <span>{copy.nav.changelog}</span>
              <span className="mobile-nav__index">04</span>
            </a>
            <a href={pathFor("about", locale)} onClick={() => setOpen(false)}>
              <span>{copy.nav.about}</span>
              <span className="mobile-nav__index">05</span>
            </a>
            <a href={APP_PATH} onClick={() => setOpen(false)}>
              <span>{copy.nav.online}</span>
              <span className="mobile-nav__index">↗</span>
            </a>
            <a
              href={UPSTREAM_REPO}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
            >
              <span>{copy.nav.github}</span>
              <ExternalIcon width={16} height={16} />
            </a>
          </nav>

          <div className="mobile-nav__settings">
            <div className="mobile-nav__setting">
              <span className="mobile-nav__setting-label">{copy.footer.themeLabel}</span>
              <ThemeToggle copy={copy} variant="full" />
            </div>
            <div className="mobile-nav__setting">
              <span className="mobile-nav__setting-label">{copy.footer.languageLabel}</span>
              <LanguageToggle copy={copy} locale={locale} pathname={pathname} variant="full" />
            </div>
          </div>

          <a className="button button--primary button--wide" href={pathFor("download", locale)} onClick={() => setOpen(false)}>
            <DownloadIcon width={17} height={17} />
            {copy.actions.download}
          </a>
          <p className="mobile-nav__note">{copy.footer.versionState}</p>
        </div>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}

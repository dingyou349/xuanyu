import { useEffect, useState } from "react";
import { APP_PATH } from "../config";
import type { Locale, SiteCopy } from "../content/types";
import { pathFor, resolveRoute } from "../routes";
import { useThemeMode } from "../theme";
import { BrandMark } from "./BrandMark";
import { CloseIcon, MenuIcon } from "./Icons";
import { LanguageToggle } from "./LanguageToggle";
import { SiteLink } from "./SiteLink";
import { ThemeToggle } from "./ThemeToggle";

interface Props {
  pathname: string;
  locale: Locale;
  copy: SiteCopy;
}

interface MegaLink {
  label: string;
  desc: string;
  href: string;
}

function ChevronSvg() {
  return (
    <svg className="chev" viewBox="0 0 12 12" aria-hidden="true">
      <path
        d="M3 4.5l3 3 3-3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function getMegaColumns(locale: Locale): Array<{ title: string; links: MegaLink[] }> {
  const featuresBase = pathFor("features", locale);
  const guideBase = pathFor("guide", locale);
  if (locale === "en") {
    return [
      {
        title: "Natal & Charts",
        links: [
          { label: "Western Astrology", desc: "Swiss Ephemeris natal wheel & dignities", href: `${featuresBase}#feature-astrochart` },
          { label: "Zi Wei Dou Shu", desc: "Twelve palaces & flying transformations", href: `${featuresBase}#feature-ziwei` },
          { label: "Four Pillars", desc: "Zi Ping stems, luck cycles & annuals", href: `${featuresBase}#feature-bazi` },
        ],
      },
      {
        title: "Divination",
        links: [
          { label: "Da Liu Ren", desc: "Four lessons & three transmissions", href: `${featuresBase}#feature-liureng` },
          { label: "Qi Men Dun Jia", desc: "Hour-based turning plate & patterns", href: `${featuresBase}#feature-dunjia` },
          { label: "Six Lines", desc: "Coin casting & moving hexagrams", href: `${featuresBase}#feature-guazhan` },
        ],
      },
      {
        title: "Corpora & Local AI",
        links: [
          { label: "186 Classical Texts", desc: "6.62M chars offline folio bookshelf", href: `${guideBase}#codex` },
          { label: "Chinese Metaphysics History", desc: "7,921 chronicles & 27,196 celestial logs", href: `${guideBase}#xuanshi` },
          { label: "Local AI MCP", desc: "One-click setup for Claude, Codex & Antigravity", href: `${guideBase}#ai` },
        ],
      },
    ];
  }
  return [
    {
      title: "命理排盘",
      links: [
        { label: "西洋占星", desc: "瑞士星历本命盘、相位与古典格局", href: `${featuresBase}#feature-astrochart` },
        { label: "紫微斗数", desc: "十二宫四化飞星与三方四正联动", href: `${featuresBase}#feature-ziwei` },
        { label: "四柱八字", desc: "四柱十神、大运流年与流月流日", href: `${featuresBase}#feature-bazi` },
      ],
    },
    {
      title: "三式占卜",
      links: [
        { label: "大六壬", desc: "天地盘、四课三传与十二神将", href: `${featuresBase}#feature-liureng` },
        { label: "奇门遁甲", desc: "时家转盘、置闰拆补与九星八门", href: `${featuresBase}#feature-dunjia` },
        { label: "周易六爻", desc: "手动摇卦、装卦与世应动爻", href: `${featuresBase}#feature-guazhan` },
      ],
    },
    {
      title: "典藏与本地 AI",
      links: [
        { label: "186 部离线典籍", desc: "662 万字原典书架、简繁互搜与底本对照", href: `${guideBase}#codex` },
        { label: "三千年中国玄学史", desc: "7,921 条史料、27,196 条天象与一键排盘", href: `${guideBase}#xuanshi` },
        { label: "本地 AI 工具接入", desc: "一键配置 Claude、Codex 与 Antigravity", href: `${guideBase}#ai` },
      ],
    },
  ];
}

export function SiteHeader({ pathname, locale, copy }: Props) {
  const [open, setOpen] = useState(false);
  const [megaExpanded, setMegaExpanded] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { mode, resolved } = useThemeMode();
  const route = resolveRoute(pathname);
  const appHref = `${APP_PATH}?theme=${mode}`;
  const megaCols = getMegaColumns(locale);
  const primaryLabel = locale === "zh" ? "打开玄语网页版" : "Open Xuanyu Web";

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("site-menu-open", open);
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.documentElement.classList.remove("site-menu-open");
    };
  }, [open]);

  const navItems: Array<{ page: "guide" | "download" | "changelog" | "about"; label: string }> = [
    { page: "guide", label: locale === "zh" ? "指南" : copy.nav.guide },
    { page: "download", label: copy.nav.download },
    { page: "changelog", label: locale === "zh" ? "日志" : copy.nav.changelog },
    { page: "about", label: copy.nav.about },
  ];

  return (
    <header className={`nav${open ? " is-open" : ""}${scrolled ? " is-scrolled" : ""}`}>
      <div className="wrap nav__bar">
        <SiteLink className="nav__logo" href={pathFor("home", locale)} aria-label={copy.meta.siteName}>
          <BrandMark />
          <span>{locale === "zh" ? "玄语" : "Xuanyu"}</span>
        </SiteLink>

        <nav id="site-mobile-nav" className="nav__links" aria-label={copy.nav.primaryNavLabel}>
          <div className={`nav__item${megaExpanded ? " is-expanded" : ""}`}>
            <SiteLink
              href={pathFor("features", locale)}
              className="nav__link"
              aria-current={route.page === "features" ? "page" : undefined}
              onClick={() => setOpen(false)}
            >
              <span>{copy.nav.features}</span>
              <ChevronSvg />
            </SiteLink>
            <button
              type="button"
              className="nav__expand"
              aria-expanded={megaExpanded}
              aria-label={locale === "zh" ? "展开功能子菜单" : "Expand features menu"}
              onClick={() => setMegaExpanded((prev) => !prev)}
            >
              <ChevronSvg />
            </button>

            <div className="nav__menu">
              <div className="wrap grid">
                {megaCols.map((col) => (
                  <div key={col.title} className="menu-col span-3">
                    <p className="t-label">{col.title}</p>
                    {col.links.map((link) => (
                      <SiteLink key={link.href} href={link.href} onClick={() => setOpen(false)}>
                        {link.label}
                        <span>{link.desc}</span>
                      </SiteLink>
                    ))}
                  </div>
                ))}

                <a className="menu-card span-3" href={appHref} onClick={() => setOpen(false)}>
                  <span className="menu-card__media">
                    <img
                      src={resolved === "ink" ? "/screens/xuanshi-ink.webp" : "/screens/xuanshi.webp"}
                      srcSet={
                        resolved === "ink"
                          ? "/screens/xuanshi-ink-sm.webp 720w, /screens/xuanshi-ink.webp 1440w"
                          : "/screens/xuanshi-sm.webp 720w, /screens/xuanshi.webp 1440w"
                      }
                      sizes="320px"
                      alt=""
                      width={1440}
                      height={900}
                      loading="lazy"
                      decoding="async"
                    />
                  </span>
                  <strong>{locale === "zh" ? "在线离线观象台" : "Offline Web Observatory"}</strong>
                  <p>
                    {locale === "zh"
                      ? "免费开源，29 门技法、186 部古籍与三千年玄学史打开即算。"
                      : "Free & open-source: 29 arts, 186 classics and XuanShi history in your browser."}
                  </p>
                </a>
              </div>
            </div>
          </div>

          {navItems.map((item) => (
            <div key={item.page} className="nav__item">
              <SiteLink
                href={pathFor(item.page, locale)}
                className="nav__link"
                aria-current={route.page === item.page ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                {item.label}
              </SiteLink>
            </div>
          ))}

          <div className="nav__sheet-foot">
            <ThemeToggle copy={copy} variant="full" />
            <LanguageToggle copy={copy} locale={locale} pathname={pathname} variant="full" />
            <a className="btn btn--primary" href={appHref} onClick={() => setOpen(false)}>
              {primaryLabel}
            </a>
          </div>
        </nav>

        <div className="nav__actions">
          <div className="nav__prefs">
            <ThemeToggle copy={copy} />
            <LanguageToggle copy={copy} locale={locale} pathname={pathname} />
          </div>
          <a className="btn btn--primary" href={appHref}>
            {primaryLabel}
          </a>
        </div>

        <button
          type="button"
          className="nav__toggle"
          aria-expanded={open}
          aria-controls="site-mobile-nav"
          aria-label={open ? copy.actions.closeMenu : copy.actions.openMenu}
          onClick={() => setOpen((prev) => !prev)}
        >
          {open ? <CloseIcon width={18} height={18} /> : <MenuIcon width={18} height={18} />}
        </button>
      </div>
    </header>
  );
}

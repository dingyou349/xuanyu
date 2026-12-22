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
        title: "Natal",
        links: [
          { label: "Western Astrology", desc: "Swiss Ephemeris natal & houses", href: `${featuresBase}#feature-astrochart` },
          { label: "Four Pillars", desc: "Zi Ping stems, luck cycles & years", href: `${featuresBase}#feature-bazi` },
          { label: "Zi Wei Dou Shu", desc: "Twelve palaces & transformations", href: `${featuresBase}#feature-ziwei` },
        ],
      },
      {
        title: "Divination",
        links: [
          { label: "Da Liu Ren", desc: "Four lessons & three transmissions", href: `${featuresBase}#feature-liureng` },
          { label: "Qi Men Dun Jia", desc: "Hour-based turning plate", href: `${featuresBase}#feature-dunjia` },
          { label: "Six Lines", desc: "Coin casting & hexagram changes", href: `${featuresBase}#feature-guazhan` },
        ],
      },
      {
        title: "Tools",
        links: [
          { label: "Classical Codex", desc: "186 offline works in three panes", href: `${guideBase}#codex` },
          { label: "Verification", desc: "Locked claims & exact math", href: `${guideBase}#verify` },
          { label: "LingShu AI", desc: "Preview every line before sending", href: `${guideBase}#ai` },
        ],
      },
    ];
  }
  return [
    {
      title: "命理",
      links: [
        { label: "西洋占星", desc: "瑞士星历本命盘、宫位与相位", href: `${featuresBase}#feature-astrochart` },
        { label: "四柱八字", desc: "四柱十神、大运与流年流时", href: `${featuresBase}#feature-bazi` },
        { label: "紫微斗数", desc: "十二宫安星、四化与大限", href: `${featuresBase}#feature-ziwei` },
      ],
    },
    {
      title: "占卜",
      links: [
        { label: "大六壬", desc: "天地盘、四课三传与神将", href: `${featuresBase}#feature-liureng` },
        { label: "奇门遁甲", desc: "时家转盘、九星八门与格局", href: `${featuresBase}#feature-dunjia` },
        { label: "周易六爻", desc: "手动摇卦、装卦与世应动爻", href: `${featuresBase}#feature-guazhan` },
      ],
    },
    {
      title: "典籍与工具",
      links: [
        { label: "典籍书房", desc: "186 部传世古籍离线三栏精读", href: `${guideBase}#codex` },
        { label: "统计验证", desc: "先锁题再用精确统计检验断语", href: `${guideBase}#verify` },
        { label: "灵枢问策", desc: "发送前先看清单再提交对话", href: `${guideBase}#ai` },
      ],
    },
  ];
}

export function SiteHeader({ pathname, locale, copy }: Props) {
  const [open, setOpen] = useState(false);
  const [megaExpanded, setMegaExpanded] = useState(false);
  const { mode, resolved } = useThemeMode();
  const route = resolveRoute(pathname);
  const appHref = `${APP_PATH}?theme=${mode}`;
  const megaCols = getMegaColumns(locale);
  const primaryLabel = locale === "zh" ? "打开玄语网页版" : "Open Xuanyu Web";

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
    <header className={`nav${open ? " is-open" : ""}`}>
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
                      src={resolved === "ink" ? "/screens/almanac-ink.webp" : "/screens/almanac-card.webp"}
                      alt=""
                      width={1360}
                      height={860}
                      loading="lazy"
                      decoding="async"
                    />
                  </span>
                  <strong>{locale === "zh" ? "在线工作台" : "Web Workbench"}</strong>
                  <p>{locale === "zh" ? "29 门技法与 186 部古籍，浏览器打开即离线运行。" : "29 arts and 186 classics running offline in your browser."}</p>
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

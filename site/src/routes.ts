import type { Locale, PageId } from "./content/types";

export interface ResolvedRoute {
  page: PageId;
  locale: Locale;
}

export const PAGE_PATHS: Record<PageId, Record<Locale, string>> = {
  home: { zh: "/", en: "/en/" },
  features: { zh: "/features/", en: "/en/features/" },
  guide: { zh: "/guide/", en: "/en/guide/" },
  download: { zh: "/download/", en: "/en/download/" },
  changelog: { zh: "/changelog/", en: "/en/changelog/" },
  about: { zh: "/about/", en: "/en/about/" },
  legal: { zh: "/legal/", en: "/en/legal/" },
  "not-found": { zh: "/404.html", en: "/404.html" },
};

export const INDEXABLE_PAGES: Array<Exclude<PageId, "not-found">> = [
  "home",
  "features",
  "guide",
  "download",
  "changelog",
  "about",
  "legal",
];

const PATH_LOOKUP = new Map<string, ResolvedRoute>();
for (const page of [...INDEXABLE_PAGES, "not-found"] as PageId[]) {
  for (const locale of ["zh", "en"] as Locale[]) {
    const routePath = PAGE_PATHS[page][locale];
    if (page === "not-found" && locale === "en") continue;
    PATH_LOOKUP.set(routePath, { page, locale });
  }
}

function normalizePath(pathname: string): string {
  let clean = (pathname || "/").split("?")[0].split("#")[0];
  if (clean === "/404.html") return clean;
  if (clean.endsWith("/index.html")) clean = clean.slice(0, -"/index.html".length) || "/";
  if (clean === "/" || clean === "") return "/";
  if (clean === "/en") return "/en/";
  return clean.endsWith("/") ? clean : `${clean}/`;
}

export function resolveRoute(pathname: string): ResolvedRoute {
  const normalized = normalizePath(pathname);
  const exact = PATH_LOOKUP.get(normalized);
  if (exact) return exact;
  const locale: Locale = normalized === "/en/" || normalized.startsWith("/en/") ? "en" : "zh";
  return { page: "not-found", locale };
}

export function pathFor(page: PageId, locale: Locale): string {
  return PAGE_PATHS[page][locale];
}

export function alternatePath(pathname: string, target: Locale): string {
  const route = resolveRoute(pathname);
  if (route.page === "not-found") return pathFor("home", target);
  return pathFor(route.page, target);
}

function isPage(pathname: string, page: PageId): boolean {
  return resolveRoute(pathname).page === page;
}

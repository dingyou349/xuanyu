import type { Locale, SiteCopy } from "../content/types";

const copyCache = new Map<Locale, Promise<SiteCopy>>();

export function loadLocaleCopy(locale: Locale): Promise<SiteCopy> {
  const existing = copyCache.get(locale);
  if (existing) return existing;
  const pending =
    locale === "en" ? import("../content/en").then((mod) => mod.en) : import("../content/zh").then((mod) => mod.zh);
  copyCache.set(locale, pending);
  return pending;
}

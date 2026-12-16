import citiesFullUrl from "../direction/cities/citiesFull.json?url";

let cachedFullCities: unknown[] | null = null;
let inflightLoad: Promise<unknown[] | null> | null = null;

/**
 * Lazy-load the full global city database (`citiesFull.json`) as a static URL
 * asset rather than an inlined `?raw` JS string literal.
 *
 * In Vitest (`import.meta.env.MODE === "test"`), loads the JSON module directly
 * so unit/UI tests never depend on a live HTTP asset server; in production
 * builds Vite statically eliminates that branch and serves the raw `.json` file.
 */
export async function loadCitiesFull(): Promise<unknown[] | null> {
  if (cachedFullCities) return cachedFullCities;
  if (inflightLoad) return inflightLoad;

  inflightLoad = (async () => {
    try {
      if (import.meta.env.MODE === "test") {
        const mod = await import("../direction/cities/citiesFull.json");
        const parsed: unknown = mod.default;
        return Array.isArray(parsed) ? parsed : null;
      }
      if (typeof fetch !== "function") return null;
      const response = await fetch(citiesFullUrl);
      if (!response.ok) return null;
      const parsed: unknown = await response.json();
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  })().then((result) => {
    if (result) cachedFullCities = result;
    inflightLoad = null;
    return result;
  });

  return inflightLoad;
}

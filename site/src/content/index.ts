import { en } from "./en";
import { zh } from "./zh";
import type { Locale, SiteCopy } from "./types";

export { CHANGELOG, DOWNLOADS, FEATURES } from "./data";

const COPY: Record<Locale, SiteCopy> = { zh, en };

export function getCopy(locale: Locale): SiteCopy {
  return COPY[locale];
}

export type {
  ChangelogData,
  DownloadsData,
  FeaturesData,
  Locale,
  SiteCopy,
} from "./types";

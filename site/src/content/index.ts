import changelogJson from "./changelog.json";
import downloadsJson from "./downloads.json";
import featuresJson from "./features.json";
import { en } from "./en";
import { zh } from "./zh";
import type {
  ChangelogData,
  DownloadsData,
  FeaturesData,
  Locale,
  SiteCopy,
} from "./types";

export const FEATURES = featuresJson as unknown as FeaturesData;
export const DOWNLOADS = downloadsJson as unknown as DownloadsData;
export const CHANGELOG = changelogJson as unknown as ChangelogData;

export const COPY: Record<Locale, SiteCopy> = { zh, en };

export function getCopy(locale: Locale): SiteCopy {
  return COPY[locale];
}

export { en, zh };
export type {
  ChangelogData,
  ChangelogEntry,
  DownloadPlatform,
  DownloadsData,
  FeatureItem,
  FeaturesData,
  FeatureStatus,
  GuideSection,
  LegalSection,
  Locale,
  PageId,
  SiteCopy,
} from "./types";

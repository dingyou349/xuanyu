import changelogJson from "./changelog.json";
import downloadsJson from "./downloads.json";
import featuresJson from "./features.json";
import type { ChangelogData, DownloadsData, FeaturesData } from "./types";

export const FEATURES = featuresJson as unknown as FeaturesData;
export const DOWNLOADS = downloadsJson as unknown as DownloadsData;
export const CHANGELOG = changelogJson as unknown as ChangelogData;

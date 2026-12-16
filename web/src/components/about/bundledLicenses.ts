import type { BundledLicenseId } from "../../../../shared/legal/openSourceNotices";
import { resolveAssetUrl } from "../../utils/assetPath";
import liquidGlassLicense from "../../vendor/liquid-glass-oss/LICENSE?raw";
import glassyUiLicense from "../../vendor/glassyui/LICENSE?raw";
import shadcnLicense from "../../vendor/glassyui/LICENSE-shadcn?raw";
import solidGlassLicense from "../../solid-glass.LICENSE.txt?raw";
import uiThirdPartyNotices from "../ui/THIRD-PARTY-NOTICES.md?raw";

function sliceNoticeSection(marker: string, nextMarker?: string): string {
  const start = uiThirdPartyNotices.indexOf(marker);
  if (start < 0) return uiThirdPartyNotices.trim();
  const end = nextMarker ? uiThirdPartyNotices.indexOf(nextMarker, start + marker.length) : -1;
  return (end > start ? uiThirdPartyNotices.slice(start, end) : uiThirdPartyNotices.slice(start)).trim();
}

const CC_BY_SA_4_NOTICE = `Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)
Official Legal Code: https://creativecommons.org/licenses/by-sa/4.0/legalcode
Chinese Summary: https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans

Applicable Scope in Xuanyu (玄语):
- Kanseki Repository (漢籍リポジトリ / Kanripo, https://www.kanripo.org/): 77 classical titles
- Chinese Wikisource (中文维基文库, https://zh.wikisource.org/): 59 classical titles
- Wikipedia biographies & historical references

You are free to share and adapt these digital transcriptions under the following terms:
1. Attribution — Give appropriate credit to the upstream provider and book source URL, provide a link to the license, and indicate if changes (such as layout/punctuation) were made.
2. ShareAlike — If you remix, transform, or build upon the text material, you must distribute your contributions under the same CC BY-SA 4.0 license.
3. Scope Boundary — This content license applies solely to the bundled digital transcriptions and does not alter the AGPL-3.0-only license of the Xuanyu software itself.`;

/** Synchronously bundled upstream license texts required to ship inside the UI bundle. */
export const INLINE_LICENSES: Partial<Record<BundledLicenseId, string>> = {
  "liquid-glass-oss": liquidGlassLicense.trim(),
  "glassy-ui": glassyUiLicense.trim(),
  "shadcn-ui": shadcnLicense.trim(),
  "solid-glass": solidGlassLicense.trim(),
  reui: sliceNoticeSection("`number-field.tsx`", "`wheel-picker.tsx`"),
  "primer-octicons": sliceNoticeSection("The GitHub mark in `auth/OAuthControls.tsx`"),
  "cc-by-sa-4.0": CC_BY_SA_4_NOTICE,
};

/** Relative public static license asset paths shipped in `web/public/`. */
const PUBLIC_LICENSE_PATHS: Partial<Record<BundledLicenseId, string>> = {
  motion: "licenses/motion.txt",
  geomagnetism: "licenses/geomagnetism.txt",
  "lobe-icons": "licenses/lobe-icons.txt",
  "amd-win-libm": "licenses/amd-win-libm.txt",
  bsc5: "data/planetarium/bsc5-LICENSE.txt",
};

/** Resolve a bundled public license file URL safely under root, `/app/` subpath, and WebView origins. */
export function resolveBundledLicenseUrl(id: BundledLicenseId): string | null {
  const relPath = PUBLIC_LICENSE_PATHS[id];
  return relPath ? resolveAssetUrl(relPath) : null;
}

/** Public static license files shipped in `web/public/` and fetched lazily on expand. */
export const PUBLIC_LICENSE_URLS: Partial<Record<BundledLicenseId, string>> = {
  motion: resolveAssetUrl("licenses/motion.txt"),
  geomagnetism: resolveAssetUrl("licenses/geomagnetism.txt"),
  "lobe-icons": resolveAssetUrl("licenses/lobe-icons.txt"),
  "amd-win-libm": resolveAssetUrl("licenses/amd-win-libm.txt"),
  bsc5: resolveAssetUrl("data/planetarium/bsc5-LICENSE.txt"),
};

const fetchedCache = new Map<BundledLicenseId, string>();

export function clearBundledLicenseCache(): void {
  fetchedCache.clear();
}

export async function loadBundledLicenseText(id: BundledLicenseId): Promise<string | null> {
  if (INLINE_LICENSES[id]) return INLINE_LICENSES[id]!;
  if (fetchedCache.has(id)) return fetchedCache.get(id)!;
  const url = resolveBundledLicenseUrl(id);
  if (!url || typeof fetch !== "function") return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const text = (await res.text()).trim();
    if (text) fetchedCache.set(id, text);
    return text || null;
  } catch {
    return null;
  }
}

export const WEB_RELEASE_META = "horosa-web-release";
export const WEB_RELEASE_FILE = "version.json";
export const WEB_RELEASE_QUERY = "_xuanyu_release";

const validVersion = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{24}$/.test(value);

export const webReleaseStamp = (version: string) => `<meta name="${WEB_RELEASE_META}" content="${version}">`;

export function readWebRelease(document: Document) {
  const value = document.querySelector<HTMLMetaElement>(`meta[name="${WEB_RELEASE_META}"]`)?.content;
  return validVersion(value) ? value : null;
}

const requestOptions: RequestInit = { cache: "no-store", credentials: "same-origin", redirect: "error" };

export async function checkWebRelease(root: URL, signal: AbortSignal) {
  const url = new URL(WEB_RELEASE_FILE, root);
  url.searchParams.set("check", String(Date.now()));
  const response = await fetch(url, { ...requestOptions, signal });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return null;
  const data: { version?: unknown } | null = await response.json();
  return validVersion(data?.version) ? data.version : null;
}

export async function prepareWebReleaseRefresh(href: string, version: string, signal: AbortSignal) {
  const url = new URL(href);
  url.searchParams.set(WEB_RELEASE_QUERY, version);
  const response = await fetch(url, { ...requestOptions, signal });
  if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) return null;
  const html = new DOMParser().parseFromString(await response.text(), "text/html");
  return readWebRelease(html) === version ? url.href : null;
}

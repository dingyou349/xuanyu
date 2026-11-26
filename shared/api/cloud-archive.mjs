/** Maximum UTF-8 JSON body size for an authenticated cloud archive write. */
export const CLOUD_ARCHIVE_REQUEST_LIMIT_BYTES = 3 * 1024 * 1024;

export function isCloudArchiveWrite(method, pathname) {
  return (method === "POST" && pathname === "/charts") ||
    (method === "PATCH" && /^\/charts\/[^/]+$/.test(pathname));
}

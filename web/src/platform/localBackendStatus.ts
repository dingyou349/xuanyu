import { apiOrigin, sendApiRequest } from "./apiTransport";
import { isTauri } from "./tauriBridge";

export type LocalBackendStatus = "starting" | "ready" | "unavailable";

/** Separate from business APIs so static deployments keep their normal storage path. */
export async function readLocalBackendStatus(signal: AbortSignal, wait = false): Promise<LocalBackendStatus | null> {
  if (typeof window === "undefined" || isTauri() || apiOrigin() || window.location.protocol !== "http:" ||
      !["127.0.0.1", "localhost", "[::1]"].includes(window.location.hostname)) return null;
  const endpoint = "/__horosa/local-backend" + (wait ? "?wait=1" : "");
  const response = await sendApiRequest(endpoint, { signal, cache: "no-store" });
  if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return null;
  const data = await response.json();
  if (data?.service !== "horosa-local-backend") return null;
  return data.status === "starting" || data.status === "ready" || data.status === "unavailable" ? data.status : null;
}

/**
 * Browser-safe replacement for `@earendil-works/pi-ai/dist/utils/provider-env.js`.
 *
 * The upstream module only `require("node:fs")` inside a Linux Bun-sandbox
 * fallback that never runs in browsers or Tauri WebViews. Resolving it to this
 * pure browser module keeps `node:fs` completely out of the client bundle.
 */
export function getProviderEnvValue(
  name: string,
  env?: Record<string, string | undefined>,
): string | undefined {
  return env?.[name] || undefined;
}

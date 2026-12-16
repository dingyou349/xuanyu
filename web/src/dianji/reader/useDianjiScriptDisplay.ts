import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { DianjiScriptDisplay } from "../dianjiState";
import {
  convertScriptText,
  ensureScriptConverter,
  getScriptConverterRevision,
  hasScriptConverter,
  subscribeScriptConverter,
} from "./dianjiReaderUtils";

export const DIANJI_SCRIPT_OPTIONS: readonly { value: DianjiScriptDisplay; label: string }[] = [
  { value: "hans", label: "简体" },
  { value: "hant", label: "繁体" },
  { value: "original", label: "原字" },
];

/**
 * Lazily loads the required OpenCC script dictionary on demand (defaulting to
 * `"hans"` Simplified Chinese), subscribing via `useSyncExternalStore` so
 * StrictMode / concurrent mounts never miss converter readiness.
 */
export function useDianjiScriptDisplay(mode: DianjiScriptDisplay): (text: string) => string {
  const converterRev = useSyncExternalStore(
    subscribeScriptConverter,
    getScriptConverterRevision,
    () => 0,
  );

  useEffect(() => {
    if (mode === "original" || hasScriptConverter(mode)) return;
    void ensureScriptConverter(mode);
  }, [mode]);

  return useCallback(
    (text: string) => {
      void converterRev;
      return convertScriptText(text, mode);
    },
    [mode, converterRev],
  );
}

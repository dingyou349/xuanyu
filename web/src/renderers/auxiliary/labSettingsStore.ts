export { createSharedPageSettingsStore as createLabSettingsStore } from "../../platform/sharedPageSettingsStore";

/** Flatten saved options, preserving zero/false, before applying one lab's choices. */
export function auxiliaryLabBaseRequest(source: Record<string, unknown>): Record<string, unknown> {
  const options = source.options && typeof source.options === "object" && !Array.isArray(source.options)
    ? source.options : {};
  const request: Record<string, unknown> = { ...options, ...source };
  for (const key of ["options", "transformKind", "transformPlanet", "transformShift", "transformHouse", "transformVariant", "zodiacVersion"])
    delete request[key];
  return Object.fromEntries(Object.entries(request).filter(([,value]) => value !== undefined));
}

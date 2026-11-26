import { definePageSettings, validateSettingValue } from "./acg/pageSettingsStore.js";

type SettingSpec = { label: string; def: unknown; oneOf?: readonly unknown[]; type?: string };
const EVENT = "horosa:auxiliary-lab-settings";

/** Shared validated choices for a page and its headless AI/export consumer. */
export function createSharedPageSettingsStore<T extends object>(
  key: string,
  schema: Record<keyof T, SettingSpec>,
  migrateSaved?: (saved: Partial<T>) => Partial<T> | undefined,
) {
  const persisted = definePageSettings(key, schema);
  let volatile: { raw: string | null; value: T } | null = null;
  const raw = () => {
    try { return typeof localStorage === "undefined" ? null : localStorage.getItem(key); }
    catch { return null; }
  };
  const readState = (): { value: T; migration?: Partial<T> } => {
    if (volatile && volatile.raw === raw()) return { value: { ...volatile.value } };
    volatile = null;
    if (!migrateSaved) return { value: persisted.load() as T };
    const saved = persisted.loadSaved() as Partial<T>;
    const migration = migrateSaved(saved);
    const value = { ...(persisted.defaults() as T), ...saved, ...migration };
    return { value, migration };
  };
  const read = (): T => {
    const { value, migration } = readState();
    if (migration) persisted.save(migration);
    return value;
  };
  const announce = () => {
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(EVENT, {detail:{key}}));
  };
  const save = (patch: Partial<T>): T => {
    const valid: Record<string, unknown> = {};
    for (const [name, value] of Object.entries(patch)) {
      const spec = schema[name as keyof T];
      if (spec && validateSettingValue(spec, value).ok) valid[name] = value;
    }
    const { value, migration } = readState();
    const next = { ...value, ...valid } as T;
    persisted.save({ ...migration, ...valid });
    // Private mode and quota failures retain one shared in-memory value. A
    // page and headless computation must not silently diverge in this case.
    volatile = JSON.stringify(persisted.load()) === JSON.stringify(next) ? null : {raw:raw(),value:next};
    announce();
    return next;
  };
  const reset = (): T => {
    volatile = null;
    const value = persisted.reset() as T;
    announce(); return value;
  };
  const subscribe = (listener: () => void) => {
    if (typeof window === "undefined") return () => {};
    const local = (event: Event) => {
      if ((event as CustomEvent).detail?.key === key) listener();
    };
    const external = (event: StorageEvent) => {
      if (event.key !== null && event.key !== key) return;
      volatile = null; listener();
    };
    window.addEventListener(EVENT, local); window.addEventListener("storage", external);
    return () => {window.removeEventListener(EVENT, local);window.removeEventListener("storage", external);};
  };
  return {key,read,save,reset,subscribe,serialized:() => JSON.stringify(read())};
}

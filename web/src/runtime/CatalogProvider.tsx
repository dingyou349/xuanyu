import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { publicApi } from "../api";
import { COMPLETE_MODULE_DIRECTORY } from "../components/moduleForm/completeModuleDirectory";
import { CLIENT_STANDALONE_MODULES } from "../components/moduleForm/moduleConstants";
import type { ModuleDefinition } from "../types";

export interface CatalogContextValue {
  modules: ModuleDefinition[];
  notice: string;
  loading: boolean;
  refresh: () => Promise<void>;
}

const CatalogContext = createContext<CatalogContextValue | null>(null);

const OFFLINE_NOTICE = "模块目录暂不可用，已使用内置完整目录。";

function isValidDirectory(value: unknown): value is ModuleDefinition[] {
  return (
    Array.isArray(value) &&
    value.length >= 3 &&
    value.every(
      (item) =>
        item !== null &&
        typeof item === "object" &&
        typeof (item as { kind?: unknown }).kind === "string" &&
        typeof (item as { label?: unknown }).label === "string" &&
        typeof (item as { group?: unknown }).group === "string" &&
        Array.isArray((item as { optionFields?: unknown }).optionFields),
    )
  );
}

function mergeStandalone(modules: ModuleDefinition[]): ModuleDefinition[] {
  return [
    ...modules,
    ...CLIENT_STANDALONE_MODULES.filter(
      (standalone) => !modules.some((module) => module.kind === standalone.kind),
    ),
  ];
}

export interface CatalogProviderProps {
  children: ReactNode;
  /** Test/App override. Defaults to the complete in-repo directory. */
  initialModules?: ModuleDefinition[];
}

export function CatalogProvider({ children, initialModules }: CatalogProviderProps) {
  const [modules, setModules] = useState<ModuleDefinition[]>(
    () => initialModules ?? COMPLETE_MODULE_DIRECTORY,
  );
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const mounted = useRef(true);
  const generation = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    const run = generation.current + 1;
    generation.current = run;
    if (mounted.current) setLoading(true);
    try {
      const data = await publicApi<ModuleDefinition[]>("/modules");
      if (!isValidDirectory(data)) throw new Error("invalid module directory");
      if (!mounted.current || run !== generation.current) return;
      setModules(mergeStandalone(data));
      setNotice("");
    } catch {
      if (!mounted.current || run !== generation.current) return;
      // Never degrade to the old three-item baseModules fallback: the complete
      // local directory is the truthful offline source.
      setModules(COMPLETE_MODULE_DIRECTORY);
      setNotice(OFFLINE_NOTICE);
    } finally {
      if (mounted.current && run === generation.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo<CatalogContextValue>(
    () => ({ modules, notice, loading, refresh }),
    [modules, notice, loading, refresh],
  );

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export function useCatalog(): CatalogContextValue {
  const value = useContext(CatalogContext);
  if (!value) throw new Error("useCatalog must be used inside CatalogProvider");
  return value;
}

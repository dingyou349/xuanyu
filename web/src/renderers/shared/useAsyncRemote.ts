import { useContext, useEffect, useRef, useState } from "react";
import { TechniqueVisibility } from "../../pages/technique/TechniqueVisibility";

type State<T> = { key: string; result?: T; error?: string };

/** 跨技法通用异步计算 Hook：按请求键与页面可见性防过期回写。 */
export function useAsyncRemote<T>(key: string, enabled: boolean, load: () => Promise<T>, active = true) {
  const visible = useContext(TechniqueVisibility) && active;
  const [revision, setRevision] = useState(0);
  const requestKey = `${key}:${revision}`;
  const [state, setState] = useState<State<T> | null>(null);
  const cached = useRef<State<T> | null>(null);
  const current = useRef({ key: requestKey, enabled: enabled && visible });
  current.current = { key: requestKey, enabled: enabled && visible };
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    if (!enabled || !visible) return;
    if (cached.current?.key === requestKey) {
      setState(cached.current);
      return;
    }
    let cancelled = false;
    const finish = (next: State<T>) => {
      if (cancelled || current.current.key !== requestKey || !current.current.enabled) return;
      cached.current = next;
      setState(next);
    };
    const timer = setTimeout(() => {
      finish({ key: requestKey, error: "计算超时，请重试" });
      cancelled = true;
    }, 45000);
    const task = loadRef.current;
    Promise.resolve()
      .then(() => {
        if (cancelled || current.current.key !== requestKey || !current.current.enabled) {
          throw Error("计算已取消");
        }
        return task();
      })
      .then((result) => {
        finish({ key: requestKey, result });
        clearTimeout(timer);
      })
      .catch((error) => {
        finish({ key: requestKey, error: error instanceof Error ? error.message : String(error) });
        clearTimeout(timer);
      });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [requestKey, enabled, visible]);

  const value = enabled && state?.key === requestKey ? state : null;
  return {
    result: value?.result,
    error: value?.error,
    loading: enabled && visible && !value,
    visible,
    retry: () => setRevision((n) => n + 1),
  };
}

export function useArtsRemote<T>(key: string, enabled: boolean, load: () => Promise<T>, active = true) {
  return useAsyncRemote(key, enabled, load, active);
}

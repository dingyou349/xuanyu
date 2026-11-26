import { vi } from "vitest";

export function motionEnvironment() {
  let reduced = false;
  const onMotionPreference = new Set<() => void>();
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return query.includes("prefers-reduced-motion") && reduced;
    },
    addEventListener: (_type: string, listener: () => void) => {
      if (query.includes("prefers-reduced-motion")) onMotionPreference.add(listener);
    },
    removeEventListener: (_type: string, listener: () => void) => onMotionPreference.delete(listener),
  }));
  const frames = new Map<number, FrameRequestCallback>();
  let frameId = 0;
  let time = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(++frameId, callback);
    return frameId;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  return {
    frames,
    step(count: number) {
      for (let frame = 0; frame < count; frame++) {
        time += 1000 / 60;
        const callbacks = Array.from(frames.values());
        frames.clear();
        callbacks.forEach((callback) => callback(time));
      }
    },
    preferReducedMotion(next: boolean) {
      reduced = next;
      onMotionPreference.forEach((listener) => listener());
    },
  };
}

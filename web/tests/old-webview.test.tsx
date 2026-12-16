import { it, expect, vi } from "vitest";
import { bridgeCall } from "../src/bridge";
it("老版WebView没有randomUUID仍能完成异步桥接", async () => {
  vi.stubGlobal("crypto", {
    getRandomValues: (array: Uint8Array) => {
      array.fill(7);
      return array;
    },
  });
  vi.stubGlobal("XuanyuNative", {
    postMessage: (raw: string) => {
      const m = JSON.parse(raw);
      (window as any).XuanyuNative.onmessage({
        data: JSON.stringify({
          id: m.id,
          ok: true,
          data: { platform: "android" },
        }),
      });
    },
  });
  expect(await bridgeCall("getPlatform")).toEqual({ platform: "android" });
});

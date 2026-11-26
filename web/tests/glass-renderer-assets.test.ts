import { resolve } from "node:path";
import { build } from "vite";
import { describe, expect, it } from "vitest";

describe("glass packaged backgrounds", () => {
  it("emits all three bundled images and includes them in the offline shell", async () => {
    const result = await build({
      configFile: resolve("vite.config.ts"),
      logLevel: "silent",
      build: {
        write: false,
        minify: false,
        rollupOptions: { input: resolve("src/components/ui/liquid-glass/mount-glass-lens.ts"), preserveEntrySignatures: "strict" },
      },
    });
    const built = Array.isArray(result) ? result[0] : result;
    if (!("output" in built)) throw new Error("Expected a completed build");
    const images = built.output.filter((item) => item.type === "asset" && item.fileName.endsWith(".svg"));
    const worker = built.output.find((item) => item.type === "asset" && item.fileName === "sw.js");
    const scripts = built.output.filter((item) => item.type === "chunk").map((item) => item.code).join("\n");
    expect(images).toHaveLength(3);
    expect(worker?.type).toBe("asset");
    if (worker?.type !== "asset") throw new Error("Missing service worker");
    for (const image of images) {
      expect(scripts).toContain(image.fileName.split("/").pop());
      expect(String(worker.source)).toContain(image.fileName);
    }
  }, 60000);
});

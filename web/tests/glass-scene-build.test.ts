import { resolve } from "node:path";
import { build } from "vite";
import { expect, it } from "vitest";

it("背景 CSS 和 WebGL 共用三张打包图片，离线缓存收录全部图片", async () => {
  const result = await build({ configFile: resolve("vite.config.ts"), logLevel: "silent", build: {
    write: false, minify: false, rollupOptions: { input: {
      lens: resolve("src/components/ui/liquid-glass/mount-glass-lens.ts"),
      scene: resolve("src/components/ui/liquid-glass/integration.css"),
    }, preserveEntrySignatures: "strict" },
  } });
  const bundle = Array.isArray(result) ? result[0] : result;
  if (!("output" in bundle)) throw Error("Missing bundle");
  const assets = bundle.output.filter(item => item.type === "asset" && item.fileName.endsWith(".svg"));
  const css = bundle.output.flatMap(item => item.type === "asset" && item.fileName.endsWith(".css")
    ? [String(item.source)] : []).join("\n");
  const js = bundle.output.filter(item => item.type === "chunk").map(item => item.code).join("\n");
  const worker = bundle.output.find(item => item.type === "asset" && item.fileName === "sw.js");
  expect(assets).toHaveLength(3);
  expect(worker?.type).toBe("asset");
  if (worker?.type !== "asset") throw Error("Missing offline worker");
  for (const image of assets) {
    const filename = image.fileName.split("/").pop()!;
    expect(css).toContain(filename);
    expect(js).toContain(filename);
    expect(String(worker.source)).toContain(image.fileName);
  }
}, 60000);

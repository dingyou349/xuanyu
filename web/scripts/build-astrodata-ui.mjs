import path from "node:path";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { build } from "vite";
import { describeReleaseFile } from "./public-web-manifest.mjs";

const script = fileURLToPath(import.meta.url);
const web = path.resolve(path.dirname(script), "..");

export function buildAstrodataUi({ write = true } = {}) {
  return build({
    configFile: false,
    root: web,
    publicDir: false,
    define: { "process.env.NODE_ENV": '"production"' },
    resolve: { alias: { "@": path.join(web, "src") }, dedupe: ["react", "react-dom"] },
    plugins: [tailwindcss()],
    logLevel: write ? "warn" : "error",
    build: {
      write,
      outDir: path.join(web, "public", "astrodata"),
      emptyOutDir: false,
      sourcemap: false,
      lib: {
        entry: path.join(web, "src", "database", "AstrodataControls.tsx"),
        name: "AstrodataControls",
        formats: ["iife"],
        fileName: () => "controls.js",
        cssFileName: "controls",
      },
    },
  });
}

export function astrodataProduction() {
  return {
    name: "xuanyu-astrodata-production",
    apply: "build",
    async buildStart() {
      const [compiled, template] = await Promise.all([
        buildAstrodataUi({ write: false }),
        readFile(path.join(web, "public/astrodata/index.html"), "utf8"),
      ]);
      const output = [compiled].flat().flatMap(group => group.output);
      let html = template;
      for (const extension of ["js", "css"]) {
        const filename = `controls.${extension}`;
        const entry = output.find(file => file.fileName === filename);
        const marker = `="${filename}"`;
        if (!entry || html.split(marker).length !== 2) throw new Error(`名人库构建缺少唯一的 ${filename} 或 HTML 引用`);
        // This secondary build is complete. Keep the outer Vite CSS plugin
        // from rewriting its text after the content address has been chosen.
        const source = Buffer.from(entry.type === "chunk" ? entry.code : entry.source);
        const hashed = `controls-${describeReleaseFile(source).sha256.slice(0, 24)}.${extension}`;
        this.emitFile({ type: "asset", fileName: `astrodata/${hashed}`, source });
        html = html.replace(marker, `="${hashed}"`);
      }
      this.emitFile({ type: "asset", fileName: "astrodata/index.html", source: html });
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === script) await buildAstrodataUi();

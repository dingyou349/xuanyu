import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("portless Tauri development configuration", () => {
  it("loads built assets instead of starting a Vite or Tauri static server", () => {
    const config = JSON.parse(readFileSync(resolve(process.cwd(), "src-tauri/tauri.conf.json"), "utf8"));
    const pkg = JSON.parse(readFileSync(resolve(process.cwd(), "package.json"), "utf8"));
    const launcher = readFileSync(resolve(process.cwd(), "scripts/tauri-portless-dev.mjs"), "utf8");
    expect(config.build.devUrl).toBeUndefined();
    expect(config.build.frontendDist).toBe("../dist");
    expect(config.build.beforeDevCommand.script).toContain("vite.js build");
    expect(config.build.beforeDevCommand.wait).toBe(true);
    expect(pkg.scripts.dev).toContain("tauri-portless-dev.mjs");
    expect(pkg.scripts["tauri:dev"]).toContain("tauri-portless-dev.mjs");
    expect(launcher).toContain("--no-dev-server");
  });

  it("keeps the listener-based legacy browser tests out of the default test run", () => {
    const output = execFileSync(process.execPath, ["--input-type=module", "-e",
      "import {loadConfigFromFile} from 'vite'; const x=await loadConfigFromFile({command:'serve',mode:'test'},'vite.config.ts'); console.log(JSON.stringify(x.config.test?.exclude ?? []));"],
      { cwd: process.cwd(), encoding: "utf8", env: { ...process.env, XUANYU_RUN_LISTENING_TESTS: "0" } });
    const excluded = JSON.parse(output);
    expect(excluded).toContain("**/*.browser.test.ts");
    expect(excluded).toContain("**/*-browser.test.ts");
  });

  it("loads test projects only for test runs", () => {
    const output = execFileSync(process.execPath, ["--input-type=module", "-e", `
      import { loadConfigFromFile } from 'vite';
      const projects = async (options) => {
        const { config } = await loadConfigFromFile(options, 'vite.config.ts');
        return config.test?.projects?.map((project) => project.test.name) ?? [];
      };
      delete process.env.VITEST;
      const dev = await projects({ command: 'serve', mode: 'development' });
      const test = await projects({ command: 'serve', mode: 'test' });
      process.env.VITEST = 'true';
      const customMode = await projects({ command: 'serve', mode: 'custom' });
      const build = await projects({ command: 'build', mode: 'production' });
      const preview = await projects({ command: 'serve', mode: 'production', isPreview: true });
      console.log(JSON.stringify({ dev, test, customMode, build, preview }));
    `], { cwd: process.cwd(), encoding: "utf8" });
    expect(JSON.parse(output)).toEqual({
      dev: [],
      test: ["unit", "ui"],
      customMode: ["unit", "ui"],
      build: [],
      preview: [],
    });
  });
});

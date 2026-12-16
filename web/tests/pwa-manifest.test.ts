import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const webDir = path.resolve(import.meta.dirname, "..");

describe("PWA manifest & touch icon completeness", () => {
  it("keeps a single stable apple-touch-icon in web/index.html without dark/light media switching", () => {
    const html = fs.readFileSync(path.join(webDir, "index.html"), "utf8");
    const touchLinks = html.match(/<link\b[^>]*rel=["']apple-touch-icon["'][^>]*>/g) ?? [];
    expect(touchLinks).toHaveLength(1);
    expect(touchLinks[0]).toContain('href="/apple-touch-icon.png?v=5"');
    expect(touchLinks[0]).not.toMatch(/\bmedia=/);
  });

  it("populates manifest.webmanifest id, launch_handler, shortcuts, and valid 512x512 maskable PNG", () => {
    const raw = fs.readFileSync(path.join(webDir, "public/manifest.webmanifest"), "utf8");
    const manifest = JSON.parse(raw) as {
      id?: string;
      background_color?: string;
      theme_color?: string;
      launch_handler?: { client_mode?: string | string[] };
      shortcuts?: Array<{ name: string; url: string }>;
      icons?: Array<{ src: string; sizes?: string; purpose?: string; type?: string }>;
    };

    expect(manifest.id).toBeTruthy();
    expect(manifest.background_color).toBe("#0B0A09");
    expect(manifest.theme_color).toBe("#0B0A09");
    expect(manifest.launch_handler).toBeTruthy();
    expect(Array.isArray(manifest.shortcuts)).toBe(true);
    const shortcutUrls = (manifest.shortcuts ?? []).map((s) => s.url);
    expect(shortcutUrls).toEqual(
      expect.arrayContaining(["/#ai", "/#chart/input", "/#lidian"]),
    );

    const maskable = (manifest.icons ?? []).find(
      (i) => i.purpose?.split(/\s+/).includes("maskable") && i.sizes === "512x512",
    );
    expect(maskable).toBeDefined();
    expect(maskable!.src).toContain("icon-maskable-512.png");

    const pngPath = path.join(webDir, "public", maskable!.src.split("?")[0].replace(/^\//, ""));
    expect(fs.existsSync(pngPath)).toBe(true);
    const buf = fs.readFileSync(pngPath);
    // PNG signature + IHDR width/height = 512x512
    expect(buf.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    expect(buf.readUInt32BE(16)).toBe(512);
    expect(buf.readUInt32BE(20)).toBe(512);
  });
});

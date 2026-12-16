import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const check = process.argv[2] === "--check";
const root = fileURLToPath(new URL("../../", import.meta.url));
const web = join(root, "web");
const publicDir = join(web, "public");
const tauri = join(web, "src-tauri");
const sitePublicDir = join(root, "site", "public");
const darkIcon = join(publicDir, "icon.svg");
const lightIcon = join(publicDir, "icon-light.svg");
const cli = join(web, "node_modules", "@tauri-apps", "cli", "tauri.js");

function toFullBleed(iconPath) {
  const source = readFileSync(iconPath, "utf8");
  const fullBleed = source
    .replace(/(<rect id="tile"[^>]*?) rx="\d+"/, "$1")
    .replace(/ clip-path="url\(#tile-clip\)"/, "")
    .replace(/\s*<rect id="tile-bezel"[^>]*\/>/, "");
  if (fullBleed === source) throw new Error(`The source icon must have a rounded rect named tile: ${iconPath}`);
  return fullBleed;
}

function toMaskable(fullBleedSource, iconPath) {
  const maskable = fullBleedSource.replace(
    /<g id="artwork">/,
    '<g id="artwork" transform="translate(256 256) scale(0.8) translate(-256 -256)">',
  );
  if (maskable === fullBleedSource) throw new Error(`The source icon must contain <g id="artwork">: ${iconPath}`);
  return maskable;
}

const darkFullBleed = toFullBleed(darkIcon);
const lightFullBleed = toFullBleed(lightIcon);
const darkMaskable = toMaskable(darkFullBleed, darkIcon);

const tempRoot = realpathSync(tmpdir());
const prefix = "xuanyu-app-icons-";
const temporary = mkdtempSync(join(tempRoot, prefix));
const darkNative = join(temporary, "dark-native");
const darkInstall = join(temporary, "dark-install");
const darkMaskableOut = join(temporary, "dark-maskable");
const lightNative = join(temporary, "light-native");
const lightInstall = join(temporary, "light-install");
const android = join(tauri, "gen", "android", "app", "src", "main", "res");
const harmonyRes = join(root, "apps", "harmony", "AppScope", "resources");

function render(input, output, ...options) {
  execFileSync(process.execPath, [cli, "icon", input, "--output", output, ...options], {
    cwd: web,
    stdio: "inherit",
  });
}

// Tauri's ICNS encoder emits the same image blocks in arbitrary order.
function orderIcnsBlocks(bytes) {
  if (bytes.toString("ascii", 0, 4) !== "icns" || bytes.readUInt32BE(4) !== bytes.length) {
    throw new Error("Invalid generated ICNS header.");
  }
  const blocks = [];
  for (let offset = 8; offset < bytes.length;) {
    const length = bytes.readUInt32BE(offset + 4);
    if (length < 8 || offset + length > bytes.length) throw new Error("Invalid generated ICNS block.");
    blocks.push(bytes.subarray(offset, offset + length));
    offset += length;
  }
  return Buffer.concat([bytes.subarray(0, 8), ...blocks.sort(Buffer.compare)]);
}

try {
  const darkFullBleedPath = join(temporary, "dark-full-bleed.svg");
  const darkMaskablePath = join(temporary, "dark-maskable.svg");
  const lightFullBleedPath = join(temporary, "light-full-bleed.svg");
  writeFileSync(darkFullBleedPath, darkFullBleed);
  writeFileSync(darkMaskablePath, darkMaskable);
  writeFileSync(lightFullBleedPath, lightFullBleed);

  render(darkIcon, darkNative);
  render(darkFullBleedPath, darkInstall, "--png", "180", "--png", "192", "--png", "512");
  render(darkMaskablePath, darkMaskableOut, "--png", "512");
  render(lightIcon, lightNative);
  render(lightFullBleedPath, lightInstall, "--png", "180", "--png", "192", "--png", "512");

  const outputs = [
    [darkIcon, join(sitePublicDir, "favicon.svg")],
    [lightIcon, join(sitePublicDir, "favicon-light.svg")],
    // 官网主屏图标与统一黑金日冕视觉保持一致。
    [join(lightInstall, "180x180.png"), join(sitePublicDir, "apple-touch-icon.png")],
    [lightIcon, join(harmonyRes, "base", "media", "app_icon.svg")],
    [darkIcon, join(harmonyRes, "dark", "media", "app_icon.svg")],
    [join(darkNative, "icon.ico"), join(publicDir, "favicon.ico")],
    [join(darkNative, "32x32.png"), join(publicDir, "favicon-32.png")],
    [join(darkInstall, "180x180.png"), join(publicDir, "apple-touch-icon.png")],
    [join(darkInstall, "192x192.png"), join(publicDir, "icon-192.png")],
    [join(darkInstall, "512x512.png"), join(publicDir, "icon-512.png")],
    [join(darkMaskableOut, "512x512.png"), join(publicDir, "icon-maskable-512.png")],
    [join(lightNative, "icon.ico"), join(publicDir, "favicon-light.ico")],
    [join(lightNative, "32x32.png"), join(publicDir, "favicon-light-32.png")],
    [join(lightInstall, "180x180.png"), join(publicDir, "apple-touch-icon-light.png")],
    [join(lightInstall, "192x192.png"), join(publicDir, "icon-light-192.png")],
    [join(lightInstall, "512x512.png"), join(publicDir, "icon-light-512.png")],
  ];

  const desktopNames = [
    "32x32.png", "128x128.png", "128x128@2x.png", "icon.png", "icon.ico", "icon.icns", "StoreLogo.png",
    ...[30, 44, 71, 89, 107, 142, 150, 284, 310].map(size => `Square${size}x${size}Logo.png`),
  ];
  for (const name of desktopNames) {
    outputs.push([join(darkNative, name), join(tauri, "icons", name)]);
  }
  const lightDesktopPairs = [
    ["32x32.png", "32x32-light.png"],
    ["128x128.png", "128x128-light.png"],
    ["128x128@2x.png", "128x128@2x-light.png"],
    ["icon.png", "icon-light.png"],
    ["icon.ico", "icon-light.ico"],
    ["icon.icns", "icon-light.icns"],
  ];
  for (const [srcName, destName] of lightDesktopPairs) {
    outputs.push([join(lightNative, srcName), join(tauri, "icons", destName)]);
  }

  for (const density of ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]) {
    for (const name of ["ic_launcher.png", "ic_launcher_round.png", "ic_launcher_foreground.png"]) {
      outputs.push([join(lightNative, "android", `mipmap-${density}`, name), join(android, `mipmap-${density}`, name)]);
      outputs.push([join(darkNative, "android", `mipmap-${density}`, name), join(android, `mipmap-night-${density}`, name)]);
    }
  }

  const stale = [];
  for (const [generated, destination] of outputs) {
    const output = readFileSync(generated);
    const bytes = destination.endsWith(".icns") ? orderIcnsBlocks(output) : output;
    if (existsSync(destination) && bytes.equals(readFileSync(destination))) continue;
    if (check) stale.push(destination);
    else {
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, bytes);
    }
  }
  if (stale.length) throw new Error(`Stale icon assets:\n${stale.join("\n")}`);
  console.log(`${outputs.length} application icon assets ${check ? "verified" : "generated"}.`);
} finally {
  const resolved = realpathSync(temporary);
  if (dirname(resolved) !== tempRoot || !basename(resolved).startsWith(prefix)) {
    throw new Error(`Unexpected icon output path: ${resolved}`);
  }
  rmSync(resolved, { recursive: true, force: true });
}

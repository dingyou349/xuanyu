import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const siteRoot = path.resolve(here, "..");
const imagePath = path.join(siteRoot, "dist", "og-image.png");

let buffer;
try {
  buffer = await readFile(imagePath);
} catch {
  console.error("og-image.png is missing from dist. Place the reviewed 1200x630 asset in site/public/.");
  process.exit(1);
}

const pngSignature = "89504e470d0a1a0a";
if (buffer.subarray(0, 8).toString("hex") !== pngSignature) {
  console.error("og-image.png is not a valid PNG.");
  process.exit(1);
}
const width = buffer.readUInt32BE(16);
const height = buffer.readUInt32BE(20);
if (width !== 1200 || height !== 630) {
  console.error(`og-image.png must be 1200x630, received ${width}x${height}.`);
  process.exit(1);
}

console.log(`og-image.png valid: ${width}x${height}, ${Math.round(buffer.byteLength / 1024)} KiB`);

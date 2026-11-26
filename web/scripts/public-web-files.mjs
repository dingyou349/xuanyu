import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import path from "node:path";
import { ASTRODATA_PAGE, publicAssetPath } from "./public-web-manifest.mjs";

function checkoutPublicFiles(repoRoot, publicDir) {
  if (existsSync(path.join(repoRoot, ".git"))) {
    return execFileSync("git", ["ls-files", "-z", "--", "web/public/"], { cwd: repoRoot, encoding: "utf8" })
      .split("\0").filter(Boolean).map(name => name.slice("web/public/".length));
  }
  // A corresponding-source archive is already assembled from reviewed Git files.
  return readdirSync(publicDir, { recursive: true, withFileTypes: true })
    .filter(entry => !entry.isDirectory())
    .map(entry => path.relative(publicDir, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"));
}

export function publicWebFiles(repoRoot) {
  const publicDir = path.join(repoRoot, "web/public");
  return {
    name: "horosa-public-web-files",
    apply: "build",
    buildStart() {
      const root = realpathSync(publicDir);
      for (const name of new Set(checkoutPublicFiles(repoRoot, publicDir))) {
        if (!publicAssetPath(name) || name === ASTRODATA_PAGE || /^astrodata\/controls\.(css|js)$/.test(name)) continue;
        const source = path.join(root, name);
        const relative = path.relative(root, realpathSync(source));
        if (!lstatSync(source).isFile() || relative.split(path.sep).join("/") !== name) {
          throw new Error(`公网静态文件必须是发布目录中的普通文件 ${name}`);
        }
        this.emitFile({ type: "asset", fileName: name, source: readFileSync(source) });
      }
    },
  };
}

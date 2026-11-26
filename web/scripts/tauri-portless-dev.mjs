import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { desktopCargoEnvironment } from "./tauri-desktop-build.mjs";

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workspace = path.resolve(web, "..");
const cli = path.join(web, "node_modules", "@tauri-apps", "cli", "tauri.js");
const env = {
  ...desktopCargoEnvironment(web),
  HOROSA_DATA_DIR: process.env.HOROSA_DATA_DIR?.trim() || path.join(workspace, ".data"),
};

const child = spawn(process.execPath, [cli, "dev", "--no-dev-server", ...process.argv.slice(2)], {
  cwd: web,
  env,
  stdio: "inherit",
});
child.once("error", (error) => {
  console.error(`无法启动 Tauri：${error.message}`);
  process.exitCode = 1;
});
child.once("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});

import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const scanner = "ghcr.io/aquasecurity/trivy:0.76.2@sha256:8f6bb947dbc528902e11f2f5be52f7b519f6a39d5d148f41166f2040499768fb";
const composeFiles = [
  ["deploy/public-web/compose.yaml"],
  ["deploy/cloud-account/compose.yaml", "deploy/cloud-account/compose.admin.yaml"],
];
const digestRef = /^[a-z0-9][a-z0-9./:_-]*@sha256:[a-f0-9]{64}$/;

const scan = String.raw`
set -eu
export TRIVY_QUIET=true TRIVY_NO_PROGRESS=true TRIVY_CACHE_DIR=/tmp/horosa-trivy
platform="$1"
shift

trivy image --download-db-only --db-repository ghcr.io/aquasecurity/trivy-db:2 --skip-version-check --disable-telemetry --timeout 4m || exit 2
cat /tmp/horosa-trivy/db/metadata.json || exit 2
format='{{range .}}{{if .Vulnerabilities}}{{printf "%s (%s)\n" .Target .Type}}{{range .Vulnerabilities}}{{printf "  %s %s %s %s -> %s\n" .Severity .VulnerabilityID .PkgName .InstalledVersion .FixedVersion}}{{end}}{{end}}{{end}}'

status=0
for image do
  printf '\n%s [%s]\n' "$image" "$platform"
  if trivy image --scanners vuln --image-src remote --platform "$platform" --severity HIGH,CRITICAL \
    --skip-db-update --skip-version-check --disable-telemetry --timeout 4m --exit-code 10 \
    --format template --template "$format" "$image"; then
    printf 'No HIGH or CRITICAL findings\n'
  else
    case "$?" in
      10) if [ "$status" -eq 0 ]; then status=1; fi ;;
      *) status=2 ;;
    esac
  fi
done
exit "$status"
`;

function runDocker(args, options) {
  return spawnSync("docker", args, { cwd: root, encoding: "utf8", ...options });
}

export function verifyRuntimeImages(platform, run = runDocker) {
  if (!["linux/amd64", "linux/arm64"].includes(platform)) throw new Error("请指定生产镜像架构 linux/amd64 或 linux/arm64");
  const images = new Set();
  for (const files of composeFiles) {
    const result = run(["compose", ...files.flatMap(file => ["-f", file]), "--profile", "*",
      "config", "--no-env-resolution", "--no-interpolate", "--images"]);
    if (result.status !== 0) throw new Error("无法解析生产 Compose 镜像 " + files[0]);
    const refs = result.stdout.trim().split(/\s+/);
    if (refs.some(ref => !digestRef.test(ref))) throw new Error("生产镜像必须锁定 SHA-256 摘要 " + files[0]);
    for (const ref of refs) images.add(ref);
  }

  const result = run(["run", "--rm", "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
    "--entrypoint", "sh", scanner, "-c", scan, "audit", platform, ...[...images].sort()], { stdio: "inherit" });
  if (result.status === 0 || result.status === 1) return result.status;
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [, , flag, platform, ...extra] = process.argv;
    if (flag !== "--platform" || extra.length) throw new Error("用法 node deploy/public-web/verify-runtime-images.mjs --platform linux/amd64");
    process.exitCode = verifyRuntimeImages(platform);
    if (process.exitCode === 1) console.error("生产镜像有 HIGH 或 CRITICAL 公告待复核");
    if (process.exitCode === 2) console.error("生产镜像扫描未完整执行");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}

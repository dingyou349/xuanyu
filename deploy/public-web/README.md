# xuanyu.app 站点部署

官网位于 `/`，网页版位于 `/app/`。静态源站由独立的 Compose 项目运行，使用服务器回环地址 `127.0.0.1:18098`。Cloudflare 的 `horosa-api` 隧道通过一条精确匹配 `xuanyu.app` 的 Published application route 访问这个端口。网页登录使用 `https://api.xuanyu.app`，需要登录的云档案仍由账号接口校验。

## 构建和发布

在主工作区用准备发布的 `master` 构建。官网需将 `SITE_ORIGIN` 设为 `https://xuanyu.app` 后执行 `pnpm --filter horosa-site build`。复用 `site/dist` 和 `web/dist`。公网应用构建只复制纳入版本控制的静态资源，并排除名人数据库文件。WASM、独立名人库 HTML 和内容寻址控件、Web 壳及其他静态资源一起写入 `release-manifest.json`，供上线前后校验实际内容。

公网网页版使用同一 Rust 核心在 Web Worker 内排盘。正式发布运行 `pnpm release:build`，同一命令校验 Git 发布输入和共享边界，在本地 Rust 服务和 WASM 内核回放同一批择日记录、打包对应源码、构建 Web 和官网并校验产物。可以先用 `pnpm release:build --check-inputs` 检查未纳入发行提交的改动。生产账号配置读取 `web/.env.production`。

`web/.env.production` 随对应源码包公开。正式构建只接受账号 API 地址、现有云功能开关和公开的人机验证站点密钥，配置错误只报告行号。服务端凭据由云端机密文件提供。

对应源码包从发布提交读取 Git 文件，包含 Web 和官网构建源码、共享主题生成器、WASM 编译依赖及星历。打包前核对 Cargo 为当前 WASM 静态库生成的依赖清单，任何未纳入发布提交的依赖都会使打包失败。在解压后的源码目录使用锁定 Node 和 pnpm、Rust 及 Emscripten，执行 `pnpm install --frozen-lockfile` 和本节的 Web、官网构建命令可生成验证用产物。正式发布仍由发布库当前提交的 `pnpm release:build` 负责。

正式构建会在编译前后核对选定工作区文件与 Git 原始字节，检出时产生的换行转换也会导致失败。构建与回放统一使用提交中的星历文件，过滤本机星历目录覆盖配置。最终验收逐项比对源码包中的文件与发布提交，并报告完整 Git 提交和源码包文件数。保有该提交及同批 WASM 依赖清单的构建机可用 `pnpm release:verify --source-revision <40 位提交>` 复核，需 Python 3.10 或更新版本。普通源站与 HTTPS 回读使用 Node 核对已验收的发布清单和文件摘要。已有 WASM 产物时，可用 `python deploy/public-web/pack-browser-source.py HEAD --check-inputs` 核对源码选择，命令只读。

本地候选构建可先执行 `node scripts/abi/build-wasm.mjs`，再设置 `HOROSA_BROWSER_CALCULATION=1` 和 `HOROSA_BROWSER_SOURCE_URL=source/horosa-<Git 提交>-source.tar.gz` 并运行 `pnpm build`。正式命令还将同一次生成的对应源码文件摘要写入发布清单，临时源码包在核对后清理，交付文件保存在 `web/dist/source/`。浏览器发送给 Worker 的排盘参数保留在设备上。

Windows 构建可使用 Emscripten SDK 自带的 `emcc.bat` 路径，链接阶段会直接运行同目录的 `emcc.py` 并读取 `EMSDK_PYTHON`。也可用 `EMCC` 指定可直接执行的编译器。新模块通过 WebAssembly 格式、函数及内存导出校验后才替换固定产物。旧版 Binaryen 拒绝 `--enable-bulk-memory-opt` 时仍可使用通过校验的链接产物，正式构建随后运行计算回放。

部署目录为 `/opt/horosa/public-web`。将本目录的 Compose 和 Nginx 配置放在部署目录，将官网产物放入 `www/`，应用产物放入 `www/app/`。用 `docker compose -p horosa-public-web config --quiet` 校验并执行 `docker compose -p horosa-public-web up -d`。后续发布用同一部署目录，替换静态文件后重建该项目的 `web` 服务。发布物包含页面和构建后的公共资源。公开包中的名人星盘页使用现有的文件导入入口，Astro-Databank 批量数据库的发布以对应数据授权为准。

在服务器上验证源站和错误路由后，从 Cloudflare 隧道路由添加根域。Cloudflare 会在此 DNS 区域创建对应的代理记录。

正式构建将对应源码放入 `web/dist/source/`，并在 `site/dist/site-release-manifest.json` 记录官网文件清单和同批 Web 清单的 SHA-256。运行 `pnpm release:verify` 核对两边发布目录的文件字节数、SHA-256 和入口。官网路由取自官网共用路由表，校验同时核对预渲染、站点地图、静态资源和中英文首页的网页版入口。缺少文件、混用构建或额外产物都会失败。核验安装壳要嵌入的 Web 包时使用 `pnpm release:verify --root web/dist`。

`--candidate` 允许本地核验缺少源码包的候选。候选只可对回环地址做远端核验。若回环预览提供官网和应用两套产物，可用 `pnpm release:verify --candidate --url http://127.0.0.1:<端口>/app/ --all`。单独预览应用时传 `--root web/dist`。若产物使用自定义目录，传 `--root` 与 `--site-root` 可同时核对两套产物。

在生产主机上直接读回静态源站时，使用 `pnpm release:verify --url http://127.0.0.1:18098/app/ --static-origin --all`。该模式只接收 HTTP 回环地址，并在每次请求中发送固定的 `Host: xuanyu.app`。使用 HTTPS 公网地址执行第二次验收，核对 Cloudflare 对外使用的资源。[Nginx 请求路由](https://nginx.org/en/docs/http/request_processing.html)

发布新版本时，依据同批清单逐项安装资源，保留旧版哈希资源供仍打开的页面使用。先上传源码、计算文件和哈希资源，再更新官网页面和独立文档、主应用 HTML、Service Worker 和两份发布清单，最后写入 `app/version.json`。版本及两份发布清单使用 `Cache-Control: no-store`。运行 `pnpm release:verify --url https://xuanyu.app/app/ --all` 回读清单中全部资产、对应源码、官网目录路由和 404 页面。省略 `--all` 时仍回读全部官网文件和应用关键入口。HTML、Service Worker 或清单校验失败时暂停推广并核对构建来源。回退时同步恢复同批入口文件、官网和应用清单及版本文件。

回读开始时核对两份清单和应用版本，结束前再次核对官网固定地址、应用 HTML、Service Worker、名人库入口及其运行资源，最后复查清单和版本。切换期间发现差异时该次校验失败，在发布或回退结束后复跑。成功记录包含两份清单的 SHA-256、回读目标、源站模式和读取范围。

```sh
curl -fsS -H 'Host: xuanyu.app' http://127.0.0.1:18098/
curl -fsS -H 'Host: xuanyu.app' http://127.0.0.1:18098/app/
curl -fsS https://xuanyu.app/app/
curl -fsS -H 'Origin: https://xuanyu.app' https://api.xuanyu.app/api/v1/auth/oauth/providers
```

在浏览器检查官网入口、网页版布局、登录方式、星历加载和真实出盘，确认计算请求由 Worker 接收。正式构建使用 `node scripts/abi/smoke-browser.mjs --all-scans --release-root web/dist` 核对随包引擎与星历摘要，并从发布目录读取实际字节执行计算回放。报告的 `calculation.manifestSha256` 与同批 `manifestSha256.web` 一致。省略 `--release-root` 时，从构建目录和本机星历运行开发回归。

常用星历随排盘引擎按需加载。历史星历使用固定分组的静态资源文件，每次都检查同一份清单。浏览器按文件哈希复用资源，缓存独立于网页版本。每次打开新版本会尽量复用旧版的计算资源。排盘或找局遇到缺失的计算资源时，先显示本次下载量，等用户确认后再下载。全局设置可查看占用、主动下载缺失的资源以及移除计算缓存。排盘和找局使用独立的 Worker。安装包和下载项跟随官网的真实发布记录。

## 安装端验收

Windows IPC 冒烟使用固定目录里的隐藏诊断程序。准备通过完整校验的 `web/dist`，在主工作区用 PowerShell 编译并锁定程序散列。

```powershell
$tauriConfig = Get-Content -LiteralPath 'web/src-tauri/tauri.conf.json' -Raw | ConvertFrom-Json
$tauriConfig.app.windows[0] | Add-Member -NotePropertyName visible -NotePropertyValue $false -Force
$smokeConfig = @{ build = @{ beforeBuildCommand = $null }; app = @{ windows = $tauriConfig.app.windows } } | ConvertTo-Json -Depth 12 -Compress
pnpm --filter horosa-web tauri:build --no-bundle --debug --ci --config $smokeConfig -- -- --locked
$desktopHash = (Get-FileHash -LiteralPath 'target/debug/horosa.exe' -Algorithm SHA256).Hash.ToLowerInvariant()
pnpm test:reference -- run --profile full --gate webview-ipc --desktop-webview-sha256 $desktopHash
```

门禁启动独立的 WebView2 与合成档案环境，核对实际进程、Microsoft 发布者签名、回环监听、嵌入 Web 版本与 `web/dist` 一致，以及 785 项回放。运行后回收本次进程与临时资料。固定证据为 `target/workspace-test-artifacts/release-assurance-desktop-ipc.json`，统一测试报告带有同一次证据的 SHA-256。该门覆盖 Windows 诊断包，签名安装、系统授权回跳与文件选择另用交付版本验收。[Microsoft WebView2 运行时文档](https://learn.microsoft.com/en-us/microsoft-edge/webview2/reference/win32/webview2-idl?view=webview2-1.0.2420.47)

Android 和鸿蒙在正式打包前使用同一个校验器，核对已同步目录与当前 `web/dist` 的完整清单和每个文件。HTML 只接受确定的原生配置注入。账号 API 和应用版本来自经散列校验的 Web 对应源码包，应用版本须与工作区一致。正式 `assembleRelease` 及 release `assembleHap` 会再逐文件读取安装包内的 Web 资源。复核已生成的安装包时，指定同批的 `web/dist` 和安装包即可。

```sh
python scripts/sync-web-assets.py --release --api-base https://api.xuanyu.app
python scripts/sync-web-assets.py --verify-native android --package path/to/release.apk
python scripts/sync-web-assets.py --verify-native harmony --package path/to/release.hap
```

成品校验的最后一行 JSON 记录应用版本、Web 发布版本、Web 文件数，以及每个安装包的长度和 SHA-256。`webManifestSha256` 可与同批公开 Web 校验的 `manifestSha256.web` 核对。

两种安装包齐备后，可以用统一回归入口一次核对并保留两端的日志和结果。将正式 Web 验收中的清单摘要和最终交付文件的 SHA-256 写入同一份 JSON。相对路径以该 JSON 所在目录为基准。

```json
{
  "version": 1,
  "webRoot": "web",
  "webManifestSha256": "<正式 Web 清单的 64 位小写 SHA-256>",
  "android": { "file": "xuanyu.apk", "sha256": "<APK 的 64 位小写 SHA-256>" },
  "harmony": { "file": "xuanyu.hap", "sha256": "<HAP 的 64 位小写 SHA-256>" }
}
```

```sh
pnpm test:reference -- run --profile full --gate native-package-assets --native-package-plan /path/to/plan.json
```

报告记录验收计划、两端校验状态，以及通过校验的应用版本、Web 清单和安装包摘要。任一文件缺失、未完整校验或与计划不符时，命令退出非零，已有安装包的校验结果仍会保留。此入口用于核对指定的发行成品，可以按门单独运行。

用平台 SDK 验证安装包的签名及发布证书，记录安装包摘要、设备系统和 WebView 版本。安装同一摘要的文件后，核对断网启用随包星历、占星与八字出盘、择日找局和本机档案。Android 与鸿蒙以各自原生入口读取安装包资源。[Android 验签工具](https://developer.android.com/tools/apksigner)、[鸿蒙验签工具](https://gitee.com/openharmony/docs/blob/master/en/application-dev/security/hapsigntool-guidelines.md)、[Android WebViewAssetLoader](https://developer.android.com/reference/androidx/webkit/WebViewAssetLoader)、[DevEco Hvigor 任务 API](https://developer.huawei.com/consumer/cn/doc/doccenter-deveco-studio/ide-hvigor-api/)

## 发布安全核对

从发布提交运行下列检查，记录命令、锁文件散列、日期和退出状态。前两项分别查阅生产 JavaScript 依赖和 Rust 依赖的已知公告。公告命中后用实际目标平台的依赖树及启用特性核对影响。参见 [pnpm audit](https://pnpm.io/cli/audit)、[RustSec](https://rustsec.org/) 和 [Trivy 镜像扫描](https://trivy.dev/docs/latest/guide/target/container_image/)。

```sh
pnpm audit --prod --audit-level high --registry=https://registry.npmjs.org/
cargo audit
node deploy/public-web/verify-api-boundary.mjs
node deploy/public-web/verify-runtime-images.mjs --platform linux/amd64
```

第三项包含 19 项公网只读检查。验证 Web、Tauri、Android 和鸿蒙的登录预检，以及未知与不透明来源的拒绝响应。通过 GitHub 入口核对仅网页授权预检可以使用跨域凭据。同步核对匿名账号、云档案、AI 对话、两代管理路径和内部探针的状态与隐私响应头。检查仅发送 GET 和 OPTIONS。账号归属、异常恢复和写入限额在合成数据环境执行。将结果和部署时实际使用的 Web 清单、入口文件及应用版本一起登记。

本机 HTTPS 连接超时时，可改用部署锁定的 Linux Node 镜像重新执行同一组请求。以下命令在 Bash 中运行，结果仍属于公网只读核查。

```sh
node_image=$(docker compose -f deploy/cloud-account/compose.yaml config --no-env-resolution --no-interpolate --images | grep '^node:' | head -n 1)
docker run --rm --cap-drop ALL --security-opt no-new-privileges --read-only --user 1000:1000 \
  --mount "type=bind,source=$PWD/deploy/public-web/verify-api-boundary.mjs,target=/tmp/verify-api-boundary.mjs,readonly" \
  --entrypoint node "$node_image" --dns-result-order=ipv4first /tmp/verify-api-boundary.mjs
```

第四项从官网、云服务及管理后台的 Compose 读取锁定摘要，按生产服务器使用的架构去重扫描。结果记录数据库更新时间、各镜像和已知高危或严重公告。退出码 `0` 表示本次扫描无这两级命中，`1` 表示有命中，`2` 表示扫描未完整执行。扫描在临时容器内读取公开镜像仓库，适用于未登录 Docker Scout 的验证环境。

# 玄语（xuanyu）

## GitHub 公开源码

本仓库提供玄语 0.3.0 的 Web、官网、桌面和服务端源码。玄语在星阙基础上移植了排盘、玄学史及相关参考逻辑，并开发了移动端界面、Rust 计算和账号、AI 服务。本次公开整理于 2026-11-26。代码采用 AGPL-3.0-only，第三方材料遵循各自的许可。完整声明见 [LICENSE](LICENSE) 和 [OPEN_SOURCE_NOTICES.md](OPEN_SOURCE_NOTICES.md)。

名人星盘批量数据库、玄学史离线数据和部分旧版字体、牌面素材需要另行核实再分发权限。这个源码版本保留相关功能的代码和数据结构。名人库可使用已有导入入口，玄学史的离线样例为空，部分盘面的专用字形和牌图可能缺失。完整本机数据包和依赖私有对拍数据的测试需要另行准备有权使用的输入。

公开检出可运行 `pnpm typecheck` 检查 Web 源码。备齐对拍输入后，可用 `pnpm typecheck --project tsconfig.test.json` 将 Web 测试纳入类型检查。

独立新工程，当前本地构建版本 0.3.0。原 Windows 客户端只用于读取和导入固定核心快照；其更新不会自动替换本工程的核心、网站或 App 资源。完整迁移按 [已确认架构](docs/proposals/2026-10-01-horosa-multi-platform-architecture.md) 分批完成。

## 当前 Web 开发运行

Web 开发可直接使用浏览器；排盘与本机档案由 Rust 服务处理，账号和 AI 对话由 Node 服务连接 PostgreSQL 处理。Tauri 安装包的本地计算使用 Rust；Spring 不需要打入 Tauri 安装包。Web 开发服务及本地数据库会监听回环端口。

前后端分工、独立 API 入口和联调说明见 [前后端协作与本机 API 交接](docs/architecture/2026-11-08-frontend-backend-handoff.md)。该入口默认监听 `127.0.0.1:8092`，可使用 `./scripts/start-backend-gateway.ps1` 和 `./scripts/stop-backend-gateway.ps1` 管理。

开发和测试需要 Node.js 26.13.1 或更新的 Node 26 LTS 版本，以及仓库指定的 pnpm 版本。Windows 上安装依赖后，从仓库根目录打开 PowerShell 7。首次运行或更新 Rust 计算核心后先构建服务。

日常开发在主工作区的 `master` 分支就地修改，使用 Git 保留版本历史。Rust 服务和 Tauri 共用 `target/`，Web 和官网每次构建分别更新 `web/dist/`、`site/dist/`。

```powershell
./scripts/build-rust-service.ps1
pnpm dev:web
```

打开 `http://127.0.0.1:5173/`。Windows 本机的 Vite 开发和构建预览会检查网关及 Rust 就绪状态，复用已有服务，自动启动缺少的服务并在掉线后重新检查。Rust 默认使用工作区的 `.data/horosa.db`。按 Ctrl+C 结束前台预览时，随 Web 启动的进程也会退出。使用 `HOROSA_GATEWAY_TARGET` 和 `HOROSA_GATEWAY_RUST_ORIGIN` 指定其他本机端口，或设置 `HOROSA_WEB_AUTOSTART=0` 改为手动管理。

需要账号或服务端 AI 时，可另行启动 Node 和 PostgreSQL。数据库使用独立持久卷。

```powershell
./scripts/start-ai-postgres.ps1
# 首次创建本地数据库时初始化账号、会话和 AI 对话表；不会替换已有表。
./scripts/initialize-ai-postgres.ps1
./scripts/start-ai-node.ps1
```

如果同一地址此前运行过生产预览，离线 Service Worker 可能继续提供旧页面。打开 `http://127.0.0.1:5173/?dev=1` 一次，开发页面会注销本项目的旧离线服务；缓存、档案和登录数据不会被清除。已打开的旧标签需要重新加载才能显示当前源码。

已有的 `HOROSA_API_TARGET`、`HOROSA_ACCOUNT_API_TARGET`、`HOROSA_PREDICT_TARGET` 和 `HOROSA_ACCOUNT_HTTPS_PROXY` 仍作为显式旧版代理配置生效；指定账号目标后，账号请求会直接由 Vite 代理到该目标。需要本机 API 都走网关时不要设置这些旧目标，而应通过网关的 `HOROSA_GATEWAY_RUST_ORIGIN`、`HOROSA_GATEWAY_ACCOUNT_ORIGIN` 和 `HOROSA_GATEWAY_PREDICT_ORIGIN` 配置本机服务。选择旧版 `HOROSA_API_TARGET` 时，未另指定预测目标会继续使用原有的 19089 端口。

配对停止命令是 `./scripts/stop-backend-gateway.ps1`、`./scripts/stop-rust-service.ps1`、`./scripts/stop-ai-node.ps1`、`./scripts/stop-ai-postgres.ps1`；PostgreSQL 停止时保留数据卷。启动脚本若使用自定义 Rust 端口或数据目录，停止时须传入相同参数。

AI PostgreSQL 脚本沿用 `horosa-ai-chat` Compose 项目名，并在启动或停止前核对容器、工作区和数据卷归属。归属不明或已有数据库的凭据丢失时会停止操作并保留数据；本地 Docker 端点和恢复说明见 [本地 AI PostgreSQL](deploy/ai-postgres/README.md)。

### AI 模型和云数据库

在本机的 `.data/ai-provider.env` 中填写 `HOROSA_AI_BASE_URL`、`HOROSA_AI_API_KEY` 和 `HOROSA_AI_MODEL`，格式见 [环境文件示例](deploy/ai-provider.env.example)。三项需同时填写；配置在服务端读取，修改后重启 Node 服务生效。未填写时可使用本机规则模式，不能把它当成大模型。开发环境若需临时连接公网 HTTP，在 `HOROSA_AI_ALLOWED_HTTP_BASE_URL` 中填入与 `HOROSA_AI_BASE_URL` 完全相同的地址；密钥和内容会明文传输。换用 HTTPS 时更新地址并清空该项，生产环境始终要求 HTTPS。

Node 的账号、登录会话和 AI 对话目前使用同一个 PostgreSQL；日后切云需要迁移这些相关表并保留账号 ID 和服务端签名密钥，不能只迁移对话表。可通过 `HOROSA_AI_DATABASE_URL`、`HOROSA_AI_DATABASE_USER`、`HOROSA_AI_DATABASE_PASSWORD` 配置目标，必要时用 `HOROSA_AI_DATABASE_CA_FILE` 指定 CA；远程连接校验证书。云数据库和正式部署仍需单独验证。

## 参考核心与本地服务

当前 Web 使用上面的 Rust、Node 与网关链路。旧 Spring 服务及其构建、启动和专属对拍入口已退役；`scripts/stop-local.ps1` 与 `scripts/stop-ai-bff.ps1` 仍可用于按登记身份停止过去由对应启动器托管的进程。不要把历史 `8088` 验证记录当成当前服务的验证结果。

对需要 Java / Python 原始核心的数值对照，可先使用 `./scripts/setup-local.ps1 -CoreSource <已验证的核心目录>` 导入，再执行 `./scripts/start-local.ps1 -CoreOnly`，结束后使用 `./scripts/stop-local.ps1`。该参考核心仅监听 `127.0.0.1:19089` 和 `19099`，不启动 Web、网关或 Spring；需要 Java 17+ 和 Python。参考核心默认验证导入快照的完整性。相关脚本会核验已登记进程和端口归属，不能接管未知进程。

Rust 服务可在工作区根目录运行 `cargo run -p horosa-service`；长期后台运行使用 `build-rust-service.ps1`、`start-rust-service.ps1` 与 `stop-rust-service.ps1`。脚本默认关闭 Rust 增量编译，并使用仓库 `target/`。临时网页预览先进入 `web/`，再执行 `python ../scripts/run-owned.py --replace port-5174 -- node.exe ./node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5174 --strictPort`；结束后确认本次进程和端口已释放。

Rust 后台服务按端口复用 `.data/logs/rust-service-<端口>.out.log` 和 `.data/logs/rust-service-<端口>.err.log`，启动时覆盖同端口的上次日志。

需要后台保留能热更新的开发预览时，从仓库根目录执行 `./scripts/start-web-preview.ps1 -Development -Port 5188`。网关使用其他端口时可传入 `-GatewayOrigin`，结束预览用 `./scripts/stop-web-preview.ps1 -Port 5188`。省略 `-Development` 时启动 `web/dist/` 的构建预览。

Node 日常开发入口 `pnpm cloud:dev` 使用 `tsx watch` 直接监听 TypeScript 源码；它只转译、不执行类型检查。Windows 临时服务应通过前台托管器运行，例如准备好对应环境变量并选定空闲端口后执行：

```powershell
$env:PORT = '18091'
python scripts/run-owned.py --replace port-18091 -- node.exe backend/cloud-node/node_modules/tsx/dist/cli.mjs watch backend/cloud-node/src/main.ts
```

结束时按 Ctrl+C，检查 `18091` 及本次进程已经释放。长期服务使用上面的 `start-ai-node.ps1` / `stop-ai-node.ps1`；不要让测试端口抢占已有实例。

## 目录与验证

| 目录 | 用途 |
| --- | --- |
| `web/` | React 网页、离线资源及桌面客户端 |
| `rust/` | 本地计算和 SQLite 档案服务 |
| `backend/cloud-node/`、`backend/gateway/` | 账号、AI、支付边界和本机统一网关 |
| `scripts/` | 启停、契约与结构检查、测试和历史数值对照 |
| `docs/verification/` | 不含秘密的验证记录 |

```powershell
pnpm check:contract                    # 契约快照及生成客户端
pnpm test:contract                     # 前端契约测试
pnpm test tests/tauri-portless-config.test.ts  # Web 单文件测试
pnpm test:tech xuanshi                   # 玄学史相关测试
pnpm typecheck                         # Web 类型检查（增量缓存）
pnpm typecheck:cloud                   # Node 源码及非数据库测试类型检查
pnpm cloud:test                        # Node 非数据库测试
pnpm build:check                       # Web 生产模式构建检查（内存输出）
pnpm build                             # Web 生产构建
node scripts/test-technique.mjs --changed --plan
pnpm test:health -- -- tests/astrodata-dev.test.ts  # 前端指定测试的健康汇总
pnpm test:maintain -- scan             # 测试盘点与工作区变更计划
pnpm test:maintain -- report           # 历史失败、跳过及待复核问题
```

Web 数据库页面开发时直接从源码加载控件，改动会触发刷新；生产和 Tauri 仍生成离线控件。按改动选择测试可能漏掉动态依赖、资源、文本扫描和后端，应根据改动补充对应检查；筛选和分片说明见[快速测试记录](docs/verification/2026-11-13-fast-test-feedback.md)。

从根目录运行 `pnpm dev:web`、`pnpm build`、`pnpm test` 或 `pnpm typecheck` 即可。直接执行 Web 包的其他脚本时，可以用 `pnpm --dir web test:unit` 这样的写法。测试文件发现由 Vitest 按需加载，预览和构建直接使用 Vite 应用配置。

日常开发按改动选择验证范围，复用现有预览和增量类型缓存。提交钩子提供暂存范围与共享层提示。浏览器复核、发布验收和历史问题复跑见[测试管理与维护](docs/agents/testing.md)。

数据库集成测试不会在 `pnpm cloud:test` 默认执行：它们会重置指定的专用测试库，并可能要求不同的测试数据库地址。确认隔离环境及对应测试文件的要求后，设置 `HOROSA_RUN_PG_TESTS=1`，再显式运行目标测试；不要将测试地址指向开发或用户数据库。`pnpm typecheck:cloud:all` 也包含这些集成测试；当前已记录其中一处测试断言与模型接口不一致，详见[依赖升级验证](docs/verification/2026-11-13-dependency-upgrade.md)。离线契约和结构快照不能代替运行时或真实数据库测试。

## 发布与功能范围

当前 Web 的业务接口、数据边界和待迁移项以[前后端协作说明](docs/architecture/2026-11-08-frontend-backend-handoff.md)及各模块测试为准。旧 Android、鸿蒙及 Spring 兼容链路不再作为当前 Web 的验收目标；历史版本的材料和验证记录仅供追溯。

官网和网页版已发布到 [xuanyu.app](https://xuanyu.app/)，构建和路由见 [公网网站部署](deploy/public-web/README.md)。微信与支付宝代码包含下单、通知验证、查单和退款边界，真实收款仍需商户配置及独立联调。

原项目及运行时的许可、版权与第三方说明须随复用组件保留；快照包含来源 `project/THIRD_PARTY_NOTICES.md`。客户端安装包状态以官网 [下载页](https://xuanyu.app/download/) 为准。

## 开源项目引用与致谢 (Open-Source Attribution & Credits)

本项目在开发演进中深度借鉴、引用并移植了 **「星阙 (XingQue)」** 开源项目的架构设计、数理模型与核心技术成果，特此致以由衷的敬意与鸣谢：

- **开源项目地址**：[Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows](https://github.com/Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows)
- **核心贡献者致敬**：
  - 最早的星阙由 **郑大哥** 一手创建，**荀爽-Herakleios（爽哥）** 参与辅助设计并公开发布；
  - **Horace-Maxwell** 在原星阙基础上改良打造了十项全能的 Windows 工作站，完成了 26 门主技法、离线运行时打包与多模型 AI 分析等关键提升；
  - **kentang2017** 长期公开开源的传统术数 Python 算法库为底层推演提供了坚实基石。

**核心移植与技术继承**：
1. **中国玄学史 (XuanShi) 模块移植**：
   - 完整移植并重构了星阙端「中国玄学史」体系，收录 7,921 条重大玄学事件（二十四史天文志与野载志怪）、27,196 条历代天象记录、3,469 位先贤宗师列传、50 篇经典公案秘录、12 大经典术数流变百科与 22 朝代编年图谱，并实现 100% 离线脱机秒开与一键联动排盘。
2. **名人星盘数据库 (Astrodata)**：
   - 借鉴星阙将 Astro-Databank 与客户端 SQLite WASM 架构融合的设计，收录并本地化了 59,199 份权威名人案例库，支持纯离线检索与一键导入多技法排盘工作台。
3. **多技法排盘与数理模型借鉴**：
   - 继承与融合了星阙中的 Swiss Ephemeris 天文高精度星历、四柱八字神煞大运流年流月流日、紫微斗数三方四正、印度吠陀占星、七政四余（果老星宗）天盘、六壬神将、奇门遁甲置闰拆补等经典数理模型。

详见独立开源声明与协议文档：[OPEN_SOURCE_NOTICES.md](OPEN_SOURCE_NOTICES.md) 与官方合规体系文档：[docs/legal/README.md](docs/legal/README.md)。


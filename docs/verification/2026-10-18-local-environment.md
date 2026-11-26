# 2026-10-18 本机验收环境搭建记录（Java 17 + 固定核心 + 后端 JAR）

> 目的：把「网页/安卓/鸿蒙 客户端 + Spring Boot 后端 + 固定核心（Java 19099 / Python 19089）」
> 完整跑起来，让带后端的技法、账号、存档、AI 配置等验收条件可用。
> 本文件按仓库 `.gitignore` 为本地文件（`/docs/` 不入库），环境事实可与代码一起复核。

## 1. 运行环境事实

| 项 | 值 |
|---|---|
| JDK | `C:\Program Files\Java\jdk-17`，`java version "17.0.10" 2024-01-16 LTS` |
| Maven | `.tools/apache-maven-3.9.9/bin/mvn.cmd`（依赖走本机 `~/.m2` 缓存，3.4 GB，无需联网） |
| Python | `C:\Users\mi\AppData\Local\Programs\Python\Python311\python.exe`（3.11.9） |
| Node / pnpm | Node 22.20.0 / pnpm 11.7.0 |
| 固定核心快照 | `.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30`，`import-core.py --verify` 通过（14,942 文件） |
| 后端 JAR | `backend/target/local-runtime/build/horosa-mobile-backend.jar`（103 MB，Spring Boot 3.5.6 / Java 17） |
| 本地管理员 | `admin@horosa.local`，密码在 `.data/admin-access.json`（不入库） |

启动方式（仓库既有脚本，本机已跑通）：

```powershell
./scripts/setup-local.ps1          # 首次：导入核心 + 依赖 + 构建（本机核心已导入，可跳过）
./scripts/start-local.ps1          # 构建独立后端 JAR + 构建网页 + 启动 4 个进程
./scripts/stop-local.ps1           # 按 PID/启动时间/可执行路径核对后停止
```

`start-local.ps1` 启动后的进程（写入 `.data/owned-processes.json`）：

| 名称 | 端口 | 说明 |
|---|---|---|
| core-python | 19089 | 固定核心 Python（`core-runner.py`，只监听回环） |
| core-java | 19099 | 固定核心 Java（`horosa-core.jar`，只监听回环） |
| api | 8088 | Spring Boot（`/api/v1/*`） |
| web | 5173 | Vite（dev 模式；`-ProductionWeb` 时用 `vite preview`，需先 `npm --prefix web run build`） |

日志：`.data/logs/`、`.data/logs/core/`。

## 2. 本次为「能跑起来」修掉的两个环境级问题

### 2.1 `start-local.ps1` / `setup-local.ps1` 的 pnpm 解析缺陷（会直接阻断启动）

```powershell
# 旧：Get-Command 传多个候选名返回数组，.Source 变成 "a b c" 拼串，& 无法执行
$pnpmCmd = (Get-Command 'pnpm.cmd','pnpm.ps1','pnpm' -ErrorAction SilentlyContinue)?.Source
# 新：只取第一个可用命令
$pnpmCmd = (Get-Command 'pnpm.cmd','pnpm.ps1','pnpm' -ErrorAction SilentlyContinue | Select-Object -First 1)?.Source
```

本机 `C:\Program Files\nodejs` 下同时存在 `pnpm.cmd` / `pnpm.ps1` / `pnpm` 三个 shim，必然触发；
表现为 Maven 构建成功后报 `术语 '... pnpm.cmd ... pnpm.ps1 ... pnpm' 不会被识别`，启动中止。
**注意**：这只在「网页生产构建」步骤触发，所以很容易被误判成前端构建失败。

### 2.2 `verify-modules.py` 的有符号零（signed zero）假失败

真实核心对某些纬度返回 `-0.0`，后端经 Jackson 往返后输出 `0.0`。两者数值相同
（IEEE-754 `-0.0 == +0.0`），但 JSON 文本不同，原脚本对 39 个模块做严格 hash 比较时会
把 `qizhengkin` 判红。修法：`digest()` 前把 `-0.0` 归一为 `0.0`（只动零的符号，
其余数值仍逐位比较；原始响应仍原样保存到 `.data/verification/modules/`）。

## 3. 本次为「真实后端可用」修掉的一处前端契约缺陷

**现象**：接上真实后端后，网页模式所有排盘都返回 `400 {"code":"INVALID_INPUT","message":"请求参数不正确"}`；
此前只有内置离线引擎能跑，所以从未暴露。

**根因**：后端 `ModuleInput.validate` 对 `params` 做严格白名单
（`date/time/zone/latitude/longitude/gender/hsys/zodiacal/options`，且 `options` 只允许该
kind 的 `optionFields`），而前端把内部字段 `lat`/`lon`/`cityName`/`place` 原样发给了后端。
Tauri 原生路径走 Rust，不受该白名单约束，因此原生端一直正常。

**修法**（`web/src/api.ts`）：只在 **HTTP 出口** 收敛 `/charts/calculate` 的 payload——
保留白名单字段、按 `COMPLETE_MODULE_DIRECTORY` 的 `optionFields` 过滤 `options`、
把 `gender` 归一成 `male|female`；Tauri 原生路径与离线兜底仍使用完整 body。

**回归锁**：`web/tests/api-chart-payload-contract.test.ts`（3 例）断言：
①`lat/lon/cityName/place` 不下发；②未声明选项的技法（bazi）不下发 `options`，
奇门只保留 `qimenMode/qijuMethod/school`；③性别归一。

同时修掉真实核心版本号（64 位指纹）在结果页把版本胶囊撑出卡片的显示问题
（`ResultPanel` 长版本显示前 16 位 + `…`，完整值放 `title`；离线引擎短版本原样显示）。

## 4. 验收结果（2026-10-18 22:2x，本机）

| 检查 | 命令 | 结果 |
|---|---|---|
| 后端健康 | `GET /api/v1/health` | `status=UP`，`coreConfigured=true`，`coreVersion=90269b7e…` |
| 模块目录 | `GET /api/v1/modules` | 39 项（与固定矩阵一致） |
| 三类固定样例全字段 hash | `python scripts/verify-core.py --api http://127.0.0.1:8088` | astrology / bazi / ziwei 三例 `sameResult/sameVersion/saved` 全 true |
| 39 类模块全字段 hash | `python scripts/verify-modules.py --api http://127.0.0.1:8088` | **39/39 ok**（含 `qizhengkin`；见 §2.2） |
| 网页真实排盘 | `scripts/audit/ui-probe.mjs` + `flows-backend.json` | 八字/占星/奇门/紫微 结果页均渲染真实核心数据（例：太阳摩羯 10°28′ House10、月亮水瓶 28°47′ House11、上升白羊 15°14′；八字农历己巳年腊月初五、大雪后第 26 天） |
| 移动端布局 | 同上（390×844） | 真实数据下 `horizontalOverflow=false`，无越界 |

截图：`.artifacts/env/flow/01-portal.png … 05-ziwei.png`；原始日志 `.artifacts/env/*.log`；
39 模块对比报告 `docs/verification/module-comparison.json`（本地生成）。

## 5. 复现与排障

```powershell
# 停止（按记录核对进程，不按进程名批量杀）
./scripts/stop-local.ps1
# 重启（核心已导入，无需再传 -CoreSource）
./scripts/start-local.ps1
# 只起核心（不构建后端/网页）
./scripts/start-local.ps1 -CoreOnly
# 已有独立后端包时跳过构建
./scripts/start-local.ps1 -SkipBuild -BackendJar backend/target/local-runtime/build/horosa-mobile-backend.jar
```

排障要点：
- 端口占用会直接报错（19089/19099/8088/5173 任一被占用即中止）。
- `Wait-HorosaHttp` 会等 `http://127.0.0.1:8088/api/v1/health`、核心 `healthz`/`horosaIdentity`。
- 网页 dev 模式下 `/api` 由 Vite 代理到 8088（见 `web/vite.config.ts`）；`/predict` 代理到 19089。
- 后端 AI 需要真实服务商配置（见 README）；未配置时 AI 显式不可用，不影响其余验收。
- 支付渠道未配置属预期（不虚构已付款权益）。

## 6. 仍未覆盖

- 安卓/鸿蒙真机与模拟器（需构建 APK/HAP；本机已有 `Pixel_2_API_30`，见 README）。
- 生产部署（HTTPS 网关、Postgres、备份迁移）。
- 真机 safe-area / 100dvh 行为（Chrome 同源；ArkWeb/WKWebView 需真机复验）。

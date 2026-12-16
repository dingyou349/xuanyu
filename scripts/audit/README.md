# 审计脚本与移动端布局探针

本目录包含通用审计工具和按技法、版本命名的对照脚本。本节介绍无需后端或
Playwright、基于本机 Chrome（headless）和 CDP 的移动端布局探针。

## 本地后端的活动版本回放

参考端更新先运行 `pnpm backend:sync plan`。本地改动可用 `pnpm backend:sync dev --file <仓库内路径>`，或用 `--since <提交>` 纳入该提交以来的工作区变更和未跟踪文件。加 `--run --candidate <服务程序>` 执行选中回放。有状态入口使用独立的有状态套件，人工复核项会单独列出。[后端同步与维护方案](../../docs/architecture/backend-reference-sync.md)

Windows 在主工作区运行，复用已有的 Rust 服务程序和星阙发行版录制。默认完整回放；`--source-id` 可重复传入，单独复查指定入口。工具在本机 18901 端口启动临时服务，校验进程、程序摘要及合成数据库路径，结束后回收服务和数据库。

```powershell
python -B scripts/audit/replay-active-techniques.py --prepare-only
python -B scripts/audit/replay-active-techniques.py --candidate target/debug/xuanyu-server.exe
```

`scripts/audit/manifests/backend-active-release.json` 指定参考提交、原始清单和录制摘要。`techniqueReplay` 将该发行版的源码位置与当前逐入口审核的范围关联。新增入口、路由变更、重复登记、缺少录制或超出预期的用例数，都会在本地对照时报出。管理或有状态接口单独审核；有状态回放使用 `reference-stateful`。提供 `--candidate-sha256` 可限定所有分批回放使用同一可执行文件。每个版本的验收输入按内容摘要复用；日常回放只保存差异详情。完整工作流使用活动版本清单固定的输入摘要，专项仍可重放历史版本。

升级时先用 `reference-backend-inventory.py` 的版本差异检查确认受影响入口，再从原版服务重录、复核状态码和完整回包。更新来源清单和录制后审阅范围与组合输入摘要，再运行全量。命令、验收范围和原始证据见[星阙 3.15 后端核对记录](../../docs/verification/2026-11-28-backend-v315-recapture.md)。

录制器从[唯一参考目录](../../AGENTS.md#后端技法结果的唯一参考标准)读取 `HOROSA_PROJECT_DIR.txt`，核对计划中的源码路径和 Git 提交。干净检出缺少指针时，使用该目录下 `local/workspace` 中唯一包含 Java、Python 和 UI 源码的项目。活动回放逐份核对录制与库存的来源路径，指定目录在本机时还核对该提交以来受 Git 跟踪的源码和运行文件。离线回放验证固定版本的录制。参考进程和运行包身份沿用各录制的核对记录。

## 前置

1. 启动 dev server（仓库根目录）：
   ```powershell
   cd web; pnpm dev     # http://127.0.0.1:5173
   ```
2. Chrome 默认路径 `C:\Program Files\Google\Chrome\Application\chrome.exe`，
   可用 `--chrome` 或环境变量 `XUANYU_CHROME` 覆盖。

## 单次探针：ui-probe.mjs

```powershell
node scripts/audit/ui-probe.mjs --url "http://127.0.0.1:5173/" --width 390 --height 844 `
  --shot ".artifacts/audit-2026-10-18/home-390.png"

# 点击后截图（按可见文字找按钮，多个用 || 分隔）
node scripts/audit/ui-probe.mjs --url "http://127.0.0.1:5173/" --init-file scripts/audit/force-offline.js `
  --click-text "排四柱八字" --clickWait 6000 --shot out.png

# 自定义量测脚本
node scripts/audit/ui-probe.mjs --url ... --eval-file my-measure.js
```

参数：

| 参数 | 说明 |
|---|---|
| `--url` | 目标地址（hash 路由可直接写 `#techniques`） |
| `--width/--height` | 视口 CSS px（默认 390×844） |
| `--wait` | load 后额外等待 ms（默认 2500） |
| `--shot/--full` | 截图路径 / 整页截图 |
| `--click` | CSS 选择器点击，`||` 分隔多个 |
| `--click-text` | 按可见文字点击（多个用 `||`） |
| `--clickWait` | 每次点击后等待 ms |
| `--eval/--eval-file` | 自定义返回值（替换默认量测） |
| `--init-file` | 页面脚本执行前注入（见下「强制离线」） |
| `--steps-file` | 多步流程（见下） |
| `--desktop` | 关闭移动仿真（`mobile:false`，纯 CSS 断点测量） |
| `--dsf` | deviceScaleFactor（默认 2，截图是 2 倍图） |

默认量测输出字段：

- `viewport`：**用 `documentElement.clientWidth`**（不要用 `window.innerWidth`——移动仿真下 `innerWidth`
  会被溢出内容抬高，实测 390 → 462）。
- `horizontalOverflow` / `scrollWidthDelta`：页面级滚动宽度差。
  ⚠ 一旦全站加了 `overflow-x: clip`，该值会**恒为 0 而掩盖真实越界**，
  验收应看 `offenders` 里 `scroller === null` 的条目（见 sweep 的 `realOverflow`）。
- `offenders`：越过视口的元素（selector/左右边界/position/最近的裁切祖先）。
- `fixedBars` / `smallTargets`：fixed/sticky 条与 <32px 触控目标。

### 强制离线模式

`scripts/audit/force-offline.js` 把 `window.XUANYU_API_BASE_URL` 指向必然拒绝连接的端口，
使 `publicApi` 走 `platform/offlineCalculationEngine`：

- 模块目录变成 `COMPLETE_MODULE_DIRECTORY` 全量 61 项（而不是后端不可用时的 3 项兜底）；
- 八字/紫微/奇门/六爻/太乙/六壬等已移植本地引擎可真实出盘。

用途：**无后端也能验收工作台与结果页布局**。仅用于本地审计，不改变产品行为。

## 批量扫描：sweep.mjs

```powershell
node scripts/audit/sweep.mjs --out .artifacts/sweep.json
node scripts/audit/sweep.mjs --widths 360,390,430 --routes "#chart/input,#techniques,#ai" --out ...
node scripts/audit/sweep.mjs --widths 768 --desktop --out ...
```

`rows[].realOverflow` 才是缺陷判据：排除「在横滑/裁切容器内」与「装饰性 fixed 层」
（`liquid-glass-orb` / `liquid-glass-ambient-stage`）。

## 多步流程：--steps-file

```json
[
  { "name": "portal", "shot": "out/01.png" },
  { "name": "bazi", "clickText": "排四柱八字", "after": 7000, "shot": "out/02.png" },
  { "name": "back", "clickText": "返回门户", "after": 2000 }
]
```

每步可选：`wait`（点击前）、`clickText` / `click`、`after`（点击后等待）、`eval`、`shot`、`full`。
`measure`（默认对带 `shot`/`measure` 的步骤量测）。

示例见 `scripts/audit/flows-result-pages.json`。

## 回归基线（2026-10-18 收口）

| 检查 | 命令 | 期望 |
|---|---|---|
| 横向越界 | `sweep.mjs --widths 360,390,430`（10 路由） | `defects 0/30` |
| 平板 | `sweep.mjs --widths 768 --desktop`（8 路由） | `defects 0/8` |
| 触控目标 | `ui-probe --url ...#direction` | `smallTargetCount = 0`（星运工作台） |
| 触控目标 | `#xuanshi` / `#profile` / `#techniques` | ≤ 8 / ≤ 2 / ≤ 3 |

产物目录约定：`.artifacts/audit-<date>/`（截图 + 量测 JSON，均不入库）。

## 星运对照脚本

`direction-<技法>-<检查内容>-<版本>.mjs` 按技法、检查内容和参考版本区分；
较早脚本的命名不完全遵循此格式。浏览器探针共用
[`lib/browser-session.mjs`](lib/browser-session.mjs)，参考服务客户端共用
[`lib/reference-client.mjs`](lib/reference-client.mjs)。脚本以仓库根目录为工作目录，
运行前应阅读对应验证记录中的参考版本、服务地址和环境变量；部分脚本还依赖本机参考工程。

黄道星释的主要入口原 `v3.13` 对照探针（`direction-zr-*-v313*.mjs`）已清理，需要时可由 Git 历史找回。

布局、图形、标题、单选项等其他探针及其实际验证范围见
[验证记录索引](../../docs/verification/README.md)。对照脚本需要参考端和本端服务；
默认地址及输出变量以脚本和记录为准，不能把缺少参考环境的跳过视为通过。

新生成的截图、原始响应和对照 JSON 放在 `.artifacts/`，可复现脚本和有限验证摘要保留在 Git。
历史记录可能指向其他本机或隔离工作树路径，保留原记录，不假定这些数据在新检出中存在。

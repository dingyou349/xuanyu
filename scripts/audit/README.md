# 审计脚本与移动端布局探针

本目录包含通用审计工具和按技法、版本命名的对照脚本。本节介绍无需后端或
Playwright、基于本机 Chrome（headless）和 CDP 的移动端布局探针。

## 前置

1. 启动 dev server（仓库根目录）：
   ```powershell
   cd web; pnpm dev     # http://127.0.0.1:5173
   ```
2. Chrome 默认路径 `C:\Program Files\Google\Chrome\Application\chrome.exe`，
   可用 `--chrome` 或环境变量 `HOROSA_CHROME` 覆盖。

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

`scripts/audit/force-offline.js` 把 `window.HOROSA_API_BASE_URL` 指向必然拒绝连接的端口，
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

黄道星释的主要入口：

| 范围 | 脚本 | 说明 |
|---|---|---|
| 后端运期 | [`direction-zr-backend-v313.mjs`](direction-zr-backend-v313.mjs) | 固定样本的参考服务与本端原生结果对照；包含本机参考工程路径。 |
| 浏览器及 AI | [`direction-zr-v313-browser.mjs`](direction-zr-v313-browser.mjs) | 对照运期树、基点和 AI 快照；覆盖范围受运行参数限制。 |
| AI 选择覆盖 | [`direction-zr-coverage-v313.mjs`](direction-zr-coverage-v313.mjs) | 读取浏览器探针保存的选择记录，再与参考树核对；需先运行浏览器探针。 |
| 树的键盘与交互 | [`direction-zr-tree-keyboard-v313.mjs`](direction-zr-tree-keyboard-v313.mjs)、[`direction-zr-tree-interaction-v313.mjs`](direction-zr-tree-interaction-v313.mjs) | 分别检查键盘操作，以及鼠标、悬停和滚动。 |
| 切页保留 | [`direction-zr-revisit-v313.mjs`](direction-zr-revisit-v313.mjs) | 对照切离并返回星释时的状态。 |

布局、图形、标题、单选项等其他探针及其实际验证范围见
[验证记录索引](../../docs/verification/README.md)。对照脚本需要参考端和本端服务；
默认地址及输出变量以脚本和记录为准，不能把缺少参考环境的跳过视为通过。

新生成的截图、原始响应和对照 JSON 放在 `.artifacts/`，可复现脚本和有限验证摘要保留在 Git。
历史记录可能指向其他本机或隔离工作树路径，保留原记录，不假定这些数据在新检出中存在。

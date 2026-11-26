# 与星阙桌面端逐功能比对 · 第 4 轮：盘样式切换的 UI/数据闭环（七政四余）

- 时间：2026-10-19（Asia/Shanghai）
- 本轮目标：验证「同一技法内选项切换（盘样式）后 UI 是否跟着变、数据是否齐」——以用户点名的**七政四余 4 种星盘样式**为第一例。

## 一、桌面端：4 种星盘样式确实各自一套 UI（已截图）

用 `scripts/audit/xq-steps-qizheng-styles.json` 在桌面端逐一切换「星盘样式」并截图：

| 样式 | 桌面端 UI |
|---|---|
| **Moira圆盘** | 多层同心圆：28 宿/七政/神煞/宫位环 + 右栏 6 页签（概览/星曜/宫限/神煞/格局/相位） |
| **Horosa原盘** | 12 宫方盘：每宫叠宿/星/神煞，中宫十信息块（时区/经纬/真太阳/农历/四柱…），完全不同于圆盘 |
| 天星择日 | 另一套盘面（择日导向的方盘/列表） |
| **坚七政** | kinastro 引擎独立盘（四兽周天盘） |

截图：`.artifacts/xq-desktop/qizheng-style-{0..3}.png`
（截图中桌面端右栏「起盘与流年」显示：本命时间 2026/10/19 05:01:13、本命四柱 丙午 戊戌 丙寅 辛卯、真太阳时 05:13:26、真太阳到出没 06:05:21 / 落 17:27:27、命度 天秤 10度45分、身度 摩羯 27度41分 等。）

## 二、本仓：结构上「切换会换 UI」，但 Moira 数据层仍为「未取数」

用 `scripts/audit/ours-qizheng-wheel-styles.json` 在移动端设定样式→切到「轮盘天象」并截图：

| 样式 | 本仓 UI | 判定 |
|---|---|---|
| Moira圆盘 | 单层圆盘（28 宿 + 七政 + 少量宫位），顶部 `命度: 未取数 / 命主: 未取数 / 真太阳: 未取数` | ⚠️ 结构在、数据缺 |
| Horosa原盘 | 12 宫方盘（宿/星分布与桌面端同构），中宫信息块显示 `时区 未取数 / 经度 未取数 / 纬度 未取数 / 真太阳 未取数 / 四柱 未取数 / 立命 未取数 / 神煞 未取数` | ⚠️ 结构在、数据缺 |
| 天星择日 / 坚七政 | 各自盘面存在（后续轮次逐档截图核对） | 待核 |

截图：`.artifacts/env/ours-qizheng-wheel-{0..3}.png`

## 三、根因（分两层，必须分开修）

1. **样式切换本身已接线**：本仓 qizheng 有 `QiZhengMoiraWheel / QiZhengClassicWheel(方盘) / QiZhengVerticalWheel / QiZhengWheel` 四套组件，
   `QiZhengSettingsSidebar` 的「星盘样式」4 档与桌面端一致（上一轮已核）。切样式→换组件 ✅。
2. **Moira 数据层缺失（核心口径）**：
   - 本仓 `qizhengkin` 在 Web 走固定核心 `/charts/calculate?kind=qizhengkin`，后端 catalog 为 `module("qizhengkin", …, "/qizhengkin/pan")`，**optionFields 为空**；
     实测：带 18 个七政选项（宿度制/命度/罗计…）直接请求核心会 400 `INVALID_INPUT`（前端 api.ts 会在出口剥离这些选项 → 按默认口径算）。
   - 核心返回的 `result.qizheng` 含 `chart/planets/houses/bazi/mansions/mingGong/…`，
     但**不含 Moira 规则层的 命度宿/身度宿/庙旺/化曜/神煞/格局**（`nativeCapabilities.ts:117` 早已如实登记：
     「未交付：庙旺/化曜/神煞/格局（原版 Java Moira 规则层 QizhengMoiraRuleService + moira_s.prop），面板继续显式「未取数」」）。
   - 因此命名层/结构层能对齐，**数值层**在 Web 模式仍缺（桌面端由 Java Moira 规则层给出：命度 天秤10°45′、身度 摩羯27°41′、真太阳 05:13:26…）。

## 四、结论与下一轮拆解

- 用户点名「七政四余很多盘样式，切换后 UI 不同」：本仓 **盘式组件与选项集合已对齐**，切换会换组件/换盘面；
  差的是**每套盘面里的 Moira 数值**（Web 核心未提供，且七政选项当前无法下发核心）。
- 修复路径（需按顺序，且可回滚）：
  1. **后端七政选项契约**：给 `qizhengkin` 补 `optionFields`（宿度制/命度/罗计/报时星/分宫制等）并在 `ModuleArguments`
     映射到 Python `/qizhengkin/pan` 的真实参数名；改完重建 backend + 重启 + verify 回归。
  2. **Moira 规则层**：移植/接线原版 Java `QizhengMoiraRuleService`（庙旺/化曜/神煞/格局），或让核心 `/qizhengkin/pan`
     输出对应字段；面板已在等这些字段（`mingDuMansion/mingDuDegree/shenDuMansion/…`）。
  3. 每完成一项，用本轮同款脚本把「桌面端 vs 本仓」同盘同参截图对照，并把差异从「未取数」推进到真实值。
- 同类待办：印占盘面样式（中栏盘面 SBC/三旗盘 vs 本仓 行运/合盘）、紫微盘式/盘面显示、星运缺省本命基准。

## 五、可复跑

- 桌面端样式切换：`node scripts/audit/xq-desktop-probe.mjs --steps-file scripts/audit/xq-steps-qizheng-styles.json --out .artifacts/xq-desktop/qizheng-styles-report.json`
- 本仓样式切换：`node scripts/audit/ui-probe.mjs --steps-file scripts/audit/ours-qizheng-wheel-styles.json --url http://127.0.0.1:5173/`

# 渲染层降级文案清理 · 第二批（E4a-2 / task-35）

日期：2026-10-23　执行：teammate web-render　范围：`web/src/renderers/`、`web/src/ModuleResults.tsx`、`web/tests/`
上一批：`docs/parity/2026-10-23-renderer-degrade-cleanup.md`（task-28，七政 / western / india + 死路径）
本批目标：把「降级文案」从一个字符串习惯升级为**唯一出口 + 三分法**，并顺手接掉本批暴露的真缺口（宿盘网页通道）。

## 一、判定口径与唯一出口

新增 `web/src/renderers/degradeCopy.ts`（新文件，唯一文案出口，文件头注释固定口径）：

| 导出 | 语义 | 触发条件 |
| --- | --- | --- |
| `notFetched(detail)` | 「未取数：<缺什么>」 | 缺输入前提 / 后端本版未提供 / 端点未返回可校验数据 |
| `notProvided(capability)` | 「该功能本版未提供」 | 契约里确无此能力（不是没接线） |
| `fetchFailed(reason)` | 「取数失败：<后端真实原因>」 | 请求/HTTP/RPC/引擎算失败 |

此前两者的错配（把「调用失败」写成「未取数」）是本批主要清理对象；判据是**错误对象来源**而不是文案口味：来自 `catch`/`error` 状态 → `fetchFailed`；来自 `!input` / `!section` → `notFetched`。
当前 `fetchFailed(` 调用点 14 处、import 该模块的文件 8 个（`grep -rn 'fetchFailed(' web/src`）。

## 二、本批逐处改动（文件:行 → 处置）

| 文件:行 | 家族 | 类别 | 处置 |
| --- | --- | --- | --- |
| `web/src/renderers/media/MediaBoard.tsx:145` | 直播/媒体 | (c) 文案 | `未取数：{liveNotice}` → `fetchFailed(liveNotice \|\| "后端未返回原因")` |
| `web/src/renderers/admintools/AdminToolsBoard.tsx:129`、`:247` | 管理工具 | (c) | 两处 `未取数：{notice/serverNotice}` → `fetchFailed(...)`（:130/:250「后端未返回频道/备份目录」保留未取数） |
| `web/src/renderers/dice/DicePanel.tsx:398-403` | 骰子 | (c) 自相矛盾 + 分流 | 原 `未取数：天象盘取数失败——` 自相矛盾；改为按成因分流：`/返回结构不可用\|本命 chart 不可用/` → `notFetched(天象盘——…)`，否则 `fetchFailed(天象盘——…)`；:404/:411/:415 骰子盘同批改为 `fetchFailed`/`notFetched` |
| `web/src/renderers/babylon/BabylonPanel.tsx:207`、`:216` | 巴比伦 | (c) | 历象失败两处 → `setEphemNote(fetchFailed(...))` |
| `web/src/renderers/SuZhanPanel.tsx:99` | 宿占 | (c) | catch → `setStatus(fetchFailed(error))`（:129 快照失败改「快照生成失败：…」） |
| `web/src/renderers/deck/DeckPatternsTab.tsx:100`、`:120` | 占星牌组 | (c) 同一 error 态二分 | 新增 `degrade: "missing" \| "failed"`：缺盘参数 → `notFetched`，RPC 失败 → `fetchFailed` |
| `web/src/renderers/tarot/StarqueNativeInsights.tsx:492`、`:600`、`:681` | 塔罗 | (c) | 三处 `未取数：{probe/state/row.error}` → `fetchFailed(...)` |
| `web/src/renderers/liuyao/LiuYaoGuaCiPanel.tsx:198` | 六爻 | (c) | `经文未取数：{slot.error}` → `经文{fetchFailed(slot.error)}` |
| `web/src/renderers/zeri/QizhengZeriPanel.tsx:17-19`、`gates()`、原 :223-225/:253-255 | 七政择日 | (c) 死分支 | 删 `const nativeOk = true`、`if (!nativeOk) return "需后端：qizheng/election/…"` 与两个 `: !nativeOk ? <ZeriNotFetched/>`（永不触发）；docstring 改述网页端经 `/api/v1/predict/native` 调同一内核 |
| `web/src/renderers/AuxiliaryChartBoard.tsx:99` | 辅助盘 | (c) 过期说明 | 「需后端 /predict/dice…未接入」→ 说明骰子盘已由 `web/src/renderers/dice/DicePanel.tsx:25/:33` 直连真值，本子页不重画示意盘 |
| `web/src/ModuleResults.tsx:712` | 结果分发 | (c) 静默 return null | 对被专用面板接管的 `astrology/bazi/ziwei/qizheng/qizhengkin` 改为可见降级块 `role="status"`：「该技法（{kind}）的结果由专用面板渲染…ModuleResults 只承接其余 kind」 |


## 二·补 改动清单（`git status`，未 commit）

- 修改 18：`web/src/ModuleResults.tsx`、`web/src/platform/suzhan/adapters.ts`、`web/src/renderers/{AuxiliaryChartBoard,SuZhanPanel}.tsx`、`web/src/renderers/admintools/AdminToolsBoard.tsx`、`web/src/renderers/babylon/BabylonPanel.tsx`、`web/src/renderers/deck/DeckPatternsTab.tsx`、`web/src/renderers/dice/DicePanel.tsx`、`web/src/renderers/liuyao/LiuYaoGuaCiPanel.tsx`、`web/src/renderers/media/MediaBoard.tsx`、`web/src/renderers/tarot/StarqueNativeInsights.tsx`、`web/src/renderers/zeri/QizhengZeriPanel.tsx`、`web/tests/{admintools-board,dice-panel,fenzhi-supan-real,media-board,renderer-degrade-cleanup,suzhan-panel}.test.ts(x)`。
- 新增 2：`web/src/renderers/degradeCopy.ts`、本文件。
- 规模：`git diff --stat`（18 个已跟踪文件）`+160 −53`；未 `git add`。

## 三、本批接掉的真实缺口（(a) 类：端点已存在、前端自行 fail-closed）

宿占的星历端点一直是「桌面可用、网页不可用」，原因是前端自己拦：

- 旧代码 `web/src/platform/suzhan/adapters.ts:135-137`：`if (!isTauri()) throw new Error("宿盘宿界与入宿度由原生星历引擎计算；网页预览不补造宿盘。")`；:154 只走 `invokeRustBackend("astro_predictive_native", …)`，而该函数在浏览器恒抛（`web/src/platform/tauriBridge.ts:212-214`）。
- 但同一端点在网页通道里早已放行并有服务端实现：`web/src/platform/tauriBridge.ts` 的 `WEB_PREDICTIVE_ENDPOINTS` 含 `"astro_predictive_native"`（:291 起），`invokeUniversalBackendRpc` 的 web 分支即 `POST /api/v1/predict/native {endpoint, method, params}`（:366-406）；服务端 `rust/horosa-service/src/lib.rs:491` 的 `predict_native` 分派同样含 `"astro_predictive_native"`（:1975 有用例）。
- 改后（`adapters.ts:157-160`）：`isTauri()` 时走 `invokeRustBackend`，否则走 `invokeUniversalBackendRpc("astro_predictive_native", { method: "harmonic", params })`，删除 fail-closed 抛错；docstring（:10-14）同步说明两条通道同源同引擎。
- 结果：网页/移动端首次能真取宿界与入宿（同一 `harmonic=1` 本命盘 + 八档宿界），失败时展示后端真实错误而不是「未取数」。

## 四、计数前后对比（口径：`grep -ro <词> web/src | wc -l`）

| 词 | 改动前 | 改动后 | 说明 |
| --- | --- | --- | --- |
| 未取数 | 1198 | 1190（−8） | 下降的是「调用失败被写成未取数」的错配；剩余 1190 中绝大多数是合法缺输入（缺日期/经纬度/段） |
| 取数失败 | 33 | 39（+6） | `degradeCopy` 1 处 + 引擎/RPC 失败路径改口令；运行时由 `fetchFailed()` 拼的另计（不计入字面量） |
| 未接线 | 53 | 53 | 本批未动（均为真实缺口，见 §6） |
| 未接入 | 82 | 81（−1） | AuxiliaryChartBoard 骰子说明过期句 |
| 白名单缺口 | 0 | 0 | 第一批已清零，本批保持 0 |
| `fetchFailed(` 调用点 | 0 | 14（8 文件） | 三分法唯一出口 |

按目录看未取数（文件数）：`renderers/zeri` 13、`renderers/vedic` 11、`renderers/astroClassical` 9、`renderers/qizheng` 8、`renderers/shusuan` 6、`renderers/tarot` 5、`renderers/liuyao` 5、`renderers/relative` 5、`xuanshi` 5、`renderers/qimen` 4。

## 五、测试与验证（实测输出）

1. 新增防回潮（`web/tests/renderer-degrade-cleanup.test.ts`，11 tests 全绿，144ms）：第 2 个 describe 锁 6 组不变量——degradeCopy 三标签与三函数存在；8 个已清理的「未取数：${error}」错配模式清零（`经文未取数：${slot.error}` 等）；`QizhengZeriPanel` 无 `const nativeOk`、无「需后端：qizheng/election/explain-at」；`ModuleResults` 无 `includes(chart.kind)) return null;` 且含「ModuleResults 只承接其余 kind」；宿盘 adapters 无「网页预览不补造宿盘」且同时含两条通道调用；`DeckPatternsTab` 含 `setDegrade("missing")`/`setDegrade("failed")`/`fetchFailed(error)`。
2. 组件级两条路径（取数失败显示真实错误 / 无数据显示缺什么）：
   - `web/tests/suzhan-panel.test.tsx`（12 tests）：新增「网页端经 predict/native 真取数并出盘」与「两条通道都失败 → `^取数失败：` 且含后端 HTTP 502 原文」；原「缺宿界/缺入宿」用例断言改为 `^取数失败：`（不再假装未取数）。
   - `web/tests/media-board.test.tsx`（10）、`web/tests/admintools-board.test.tsx`（6）：断言收紧为 `/^取数失败：/`，仍锁「无伪造频道行 / 无内置流地址」。
   - `web/tests/fenzhi-supan-real.test.tsx`（3）：原「非原生环境显式未取数」用例改写为「网页改走 predict/native 并出真实盘面（28 宿）」，并断言桌面命令在网页模式未被用于宿盘。
   - `web/tests/dice-panel.test.tsx`（17）、`web/tests/astro-deck-patterns-no-fabricated.test.tsx`（7）、`web/tests/zeri-five-panels.test.tsx`（18）：缺时地/缺盘参数仍显式未取数，失败路径带真实原因。
3. 定向回归批次（12 文件 / 135 tests，exit 0，32.5s）：
   `cd web && npx vitest run tests/suzhan-panel.test.tsx tests/fenzhi-supan-real.test.tsx tests/fenzhi-24-terms-and-supan.test.tsx tests/new-techniques-routing.test.tsx tests/ai-snapshot-shusuan-b.test.ts tests/media-board.test.tsx tests/admintools-board.test.tsx tests/dice-panel.test.tsx tests/astro-deck-patterns-no-fabricated.test.tsx tests/tarot-starque-original-ui.test.tsx tests/zeri-five-panels.test.tsx tests/renderer-degrade-cleanup.test.ts`
   → `Test Files 12 passed (12) / Tests 135 passed (135)`。
4. 类型检查：`cd web && npx tsc --noEmit` 本批全部改动后重跑 → `TSC_EXIT=0`、输出为空（0 诊断）。

## 六、逐家族定性（本批 8 家族 + 未动家族清单）

| 家族 | 处数 | 类别 | 结论 |
| --- | --- | --- | --- |
| 七政（qizheng） | 206 处未取数（含 selection/election 子面） | (c) 为主 | `nativeOk` 死门槛与两处永不触发的 not-fetched 分支已删；election 端点网页可用（第一批已改「取数失败」口径） |
| 直播/媒体（media） | 3 | (c) | 端点本仓不存在（`/live/getstreams` 等），文案保持「取数失败：需后端 …」，不伪造频道 |
| 管理工具（admintools） | 4 | (c) | 频道/备份目录端点缺失属 (b)，说明改为 fetchFailed 带真实原因 |
| 骰子（dice） | 23 | (c) | 骰盘/天象盘均真取数（`/api/v1/predict/dice`），仅缺时地与结构不符保留未取数 |
| 巴比伦（babylon） | 21 | (c) | `/astroextra/ephemeris` 失败改「取数失败」，缺历象原因保留未取数 |
| 宿占（suzhan） | 5 | **(a) 已接线** | 网页通道接通（§3）；剩余未取数均为缺盘型/缺农历四柱 |
| 塔罗（tarot/starque） | 24 | (c) | 三处原生洞察失败改「取数失败」；牌阵数据仍真取数 |
| 六爻（liuyao） | 37 | (c) | 经文侧车读取失败改「取数失败」；「无有效卦象」保留未取数 |
| 择日（zeri） | 47 | (c) | 七政择日死门槛已删；其余「缺 dateStr/timeStr/经纬度」为合法未取数 |
| 占星牌组（deck） | 3 | (c) | 同一 error 态已分流 missing/failed |
| western / india | 0 / 0 | — | 第一批已清（`白名单缺口`=0，三面板报真实错误） |

## 七、遗留缺口与后续批次

1. 未接线 53 处仍是真实缺口（非文案）：`web/src/platform/zeri/shims/` 5 文件、`web/src/renderers/shusuan/` 4、`web/src/renderers/luopan/` 4、`web/src/renderers/zeri/` 2、`web/src/components/moduleForm/` 2（按文件数）。需逐条确认后端端点后再决定「接线 / 明说不提供 / 删」。
2. 未接入 81 文件（多为子面板级「未移植」）：`renderers/help` 3、`platform/admintools` 3、`renderers/shusuan` 2、`platform/media` 2 等，属下一批「功能移植」而非文案问题。
3. 宿盘网页通道接通后，仍缺「国外/移动端同源代理是否部署 `/api/v1/predict/native`」的端到端证据（本批只到前端契约层，运行期需 Lead 在 m0.sh 环境验证）。
4. `web/tests/dice-panel.test.tsx:145` 等用例以字符串 `"未取数"` 作为**输入数据**占位，未来若统一改成 null 语义应一并改；不影响本轮。
5. 本批未触碰 `web/src/shell/`、`web/src/App.tsx`（web-shell 域）与 `rust/`；未 `git add/commit`。

## 附：复跑记录

```
$ cd web && npx tsc --noEmit 2>&1 | tail -30; echo TSC_EXIT=${PIPESTATUS[0]}
TSC_EXIT=0            # 无诊断输出

$ cd web && npx vitest run <12 files，见 §5.3>
 Test Files  12 passed (12)
      Tests  135 passed (135)

$ cd web && npx vitest run tests/renderer-degrade-cleanup.test.ts
 Test Files  1 passed (1)
      Tests  11 passed (11)
```
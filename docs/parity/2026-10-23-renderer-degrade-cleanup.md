# E4a 渲染层降级文案清理（第一批：七政 / western / india + 死路径 + 死分支）

- 任务：task-28（E4a），执行者 web-render，日期 2026-10-23，只读基线 `docs/parity/2026-10-22-ui-technique-parity-audit.md`
- 范围：`web/src/renderers/qizheng/`、`web/src/renderers/vedic/`（india 家族）、`web/src/direction/`、`web/src/components/result/`、`web/src/ModuleResults.tsx`、`web/src/platform/calcBridge.ts`、`web/src/runtime/CalculationGateway.ts`
- 纪律：未改后端/契约/rust；未 git add/commit；未碰 `web/src/shell/`（web-shell task-29 域）。

## 0. 结论摘要

1. 全库「未取数」出现次数 **1213 → 1198（−15）**：七政 214 → 206（−8），india/vedic 97 → 90（−7）；「未接线」**57 → 53（−4）**。降幅只覆盖本轮三家族里**语义错误**的部分，其余 1183 处经逐条判定属 (b)「真实缺省/真实契约缺口」，不清零（理由见 §4）。
2. 七政数据链本来就是真取数，不是过期接线：`web/src/ResultPanel.tsx:642-650` 把 chart/result 传入 `QiZhengStudio`，`web/src/renderers/qizheng/QiZhengStudio.tsx:59-72` 从 `result || chart?.result` 归一化后取 `qizheng.chart/dasha/electional/zhangguo/sections`，缺段才显示占位 → 属 (b)。此前真正错的是把「原生调用失败」写成「未取数」，本轮按语义拆开。
3. 死路径成立并已删除：`web/src/platform/calcBridge.ts`（144 行，自称「前端唯一的技法计算入口」）唯一引用者是 `web/src/runtime/CalculationGateway.ts`（107 行，:102 导出），而后者全库无生产调用方，仅被 `web/tests/design-runtime.test.tsx` 引用。真实计算链路是 `web/src/hooks/useTechniqueCalculation.ts:201/277/321` 的 `publicApi("/charts/calculate")`（`web/src/api.ts:17` base=+/api/v1），未受影响。
4. 死分支成立并已删除：`web/src/ModuleResults.tsx:785-792` 的 `kind === "india"` 分支不可达——`web/src/ResultPanel.tsx:652` 的 ModuleResults 渲染条件显式排除 india，india/vedic/jyotish 在 `web/src/ResultPanel.tsx:270-292` 走全屏 VedicStudio。
5. 新增 5 条 grep 型防回潮测试 `web/tests/renderer-degrade-cleanup.test.ts`，直接读源码锁死：死路径文件不存在、india 死分支不存在、七政/india 原生失败必须报「取数失败：…端点」、含糊措辞「未接线（未取数）」「>未取数。<」不得回潮。
6. 验证实测：`cd web && npx tsc --noEmit` → exit 0，无任何诊断输出；定向 11 个测试文件 / 86 tests 全 passed（见 §6）。

## 1. 三种处置口径（本轮判定标准）

| 类别 | 定义 | 处置 | 例 |
|---|---|---|---|
| (a) 文案过期 | 后端已实现/已放行，前端仍说没接线 | 接真实调用，或改成真实错误提示 | 七政 election 端点早已在 `web/src/platform/tauriBridge.ts:323-328` 放行且在 `rust/horosa-service/src/lib.rs:497-499` 实现，前端却把失败写成「未取数」 |
| (b) 后端确实没有 | 契约/原生结果真缺该段该字段 | 改成如实说明「缺哪个字段/哪个端点」，保留占位 | `QiZhengStudio.tsx:82` 宿度恒 star 制在契约无对应系统；`QiZhengMoiraPanel.tsx:1351` 神煞缺省 |
| (c) 死代码 | 分支/模块/路径无调用方 | 删除并同步注释与测试 | calcBridge+CalculationGateway、ModuleResults india 分支 |

「未取数」本身不是禁忌词：**缺数据说未取数、调用失败说取数失败**；不得用「未取数」掩盖「请求打了但失败」，也不得用「未接线」掩盖「数据只是本次没返回」。

## 2. 本轮家族 × 处置表

| 家族 | 处置前（出现次） | 本轮处置 | 处置后 | 类别 | 证据（file:line） | 测试锁定 |
|---|---|---|---|---|---|---|
| 七政 qizheng | 未取数 214 | 8 处「原生调用失败」改「取数失败：…」；2 处「未接线」措辞修正；1 处裸「未取数。」补来源；2 处注释改写 | 206 | (a)(b) | `qizhengElectionRpc.ts:80/85/90/94/98`、`QiZhengElectionDynamicPanel.tsx:109/131`、`QiZhengElectionSnapshotPanel.tsx:114`、`QiZhengPickWheel.tsx:316/723`、`QiZhengStudio.tsx:264/378`、`QiZhengMoiraPanel.tsx:1351` | `renderer-degrade-cleanup.test.ts` 第 3/4 组；`qizheng-election-rpc.test.tsx`、`qizheng-ancient-native.test.tsx` |
| india / vedic | 未取数 97 | 7 处 `india/tajaka`、`india/prashna/*` 原生调用失败改「取数失败：原生端点 …」 | 90 | (a) | `VedicExtraPanels.tsx:734/743`、`VedicUnifiedPrashnaPanel.tsx:186/210/254/302/307` | `renderer-degrade-cleanup.test.ts` 第 5 组；`vedic-prashna-*.test.tsx`、`vedic-tajaka-horary-native.test.tsx` |
| western（direction + components/result） | 未取数 5（direction）/8（components/result） | 逐条核对：均为真实性守卫/注释或紫微八字快照文本，无过期断言；三块 western 面板 P1-2 已改真实错误 | 不变 | (b) 保留 | `AstroDirectBoard.tsx:179`、`AstroOriginalDerivedPanel.tsx:23`、`AstroOriginalPrimaryEvent3DSphere.tsx:940`、`AstroPrimaryDirectionTable.tsx:175`、`ZiWeiStudio.tsx:667-677` | 既有 western-*-native / ai-snapshot 用例 |
| 死路径 calcBridge | 2 文件 251 行 | 删除 `calcBridge.ts`+`CalculationGateway.ts`，移除 `design-runtime.test.tsx` 的 import 与 normalizeError 用例（被测代码已删） | 0 | (c) | 真实链路：`useTechniqueCalculation.ts:201/246/277/321`、`api.ts:17/179/235/247` | `renderer-degrade-cleanup.test.ts` 第 1 组；`design-runtime.test.tsx`(4 tests) |
| 死分支 ModuleResults india | 9 行 | 删 `ModuleResults.tsx:785-792` 与 `VedicStudio` import（文件 1009 → 1001 行） | 0 | (c) | `ResultPanel.tsx:270-292`（全屏 VedicStudio）、`ResultPanel.tsx:652`（排除 india） | `renderer-degrade-cleanup.test.ts` 第 2 组；`native-vedic-varga`、`new-techniques-routing` |

## 3. 改动文件清单（含行号）

源码：
- `web/src/ModuleResults.tsx`：删除 `import { VedicStudio } ...` 与 india 分支（原 :785-792）。
- `web/src/platform/calcBridge.ts`、`web/src/runtime/CalculationGateway.ts`：整文件删除（git status 显示 ` D`）。
- `web/src/renderers/qizheng/qizhengElectionRpc.ts:62/80/85/90/94/98`：错误前缀与文件头注释改为「取数失败」+保留真实原因。
- `web/src/renderers/qizheng/QiZhengElectionDynamicPanel.tsx:109/131`、`QiZhengElectionSnapshotPanel.tsx:114`：同上。
- `web/src/renderers/qizheng/QiZhengPickWheel.tsx:316`（electionData 透传事实）、`:723`（`择日动星：未取数`，删除「未接线」字样）。
- `web/src/renderers/qizheng/QiZhengStudio.tsx:264`（拣星盘缺省说明）、`:378`（神煞注释去掉「未接线」）。
- `web/src/renderers/qizheng/QiZhengMoiraPanel.tsx:1351`：裸「未取数。」→「未取数（原生 qizheng.chart 与契约 shensha 均未返回神煞）」。
- `web/src/renderers/vedic/VedicExtraPanels.tsx:734/743`、`VedicUnifiedPrashnaPanel.tsx:186/210/254/302/307`：india 原生调用失败改「取数失败」。

测试：
- 新增 `web/tests/renderer-degrade-cleanup.test.ts`（72 行，5 tests，读 `src/` 源码做 grep 断言）。
- `web/tests/design-runtime.test.tsx`：删除对已删模块的 import 与 normalizeError 用例（−10 行）。
- `web/tests/qizheng-election-rpc.test.tsx`、`web/tests/qizheng-ancient-native.test.tsx`：断言从「未取数」改为「取数失败」，仍断言完整真实错误串与端点。

## 4. 后续批次清单（本轮未动，按目录出现次数排序）

| 目录 | 未取数(出现次) | 未接入 | 判定与建议 |
|---|---|---|---|
| `web/src/renderers`（除 qizheng/vedic） | 988 | 56 | 最大头；`SuZhanPanel.tsx` 27、`XiaoChengTuPanel.tsx` 24、`babylon/` 23、`astroClassical/` 17、`acg/` 16 等，多为逐字段缺省，需按面板逐条判 (a)/(b) |
| `web/src/platform` | 116 | 21 | 多为 hint/错误串（如 `planetarium/sevenLayers.ts:101-164`、`horary/index.ts:47/59`），含少量 (a) 过期端点文案 |
| `web/src/components` | 19 | 5 | 紫微/八字 AI 快照文本，基本 (b) |
| `web/src/ai` | 17 | 0 | AI 快照缺字段提示，基本 (b) |
| `web/src/planetarium` | 11 | 0 | 图层 hint，基本 (b) |
| `web/src/xuanshi` | 9 | 0 | 待判 |
| `web/src/direction` | 5 | 0 | 本轮已核，全部 (b) |
| 其他（`hooks` 3 等） | 3 | 0 | 七政契约段通知 `useTechniqueCalculation.ts:253/259` 属 (b) |

未接入 82 处分布：renderers 56 / platform 21 / components 5；占位 81、暂不支持 2，均未在本轮范围。

## 5. 语义规则（后续批次照此执行）

1. 请求发出但失败（HTTP 非 2xx / 信封 ResultCode≠0 / 返回结构不可校验 / 传输异常）→ `取数失败：<端点或来源>：<真实原因>`，不得写「未取数」。
2. 请求成功但本次结果缺该段/该字段 → `未取数（<缺什么，精确到字段或段>`），保留占位，不得编造数值。
3. 前端根本没接该能力 → 必须点名缺哪个端点/能力（如「宿度恒 star 制在契约无对应系统」），禁止只写「未接线」「占位」。
4. 契约/端点已放行却仍写「未放行/白名单缺口」→ 按 (a) 清理（P1-2 已清理三块 western 面板）。
5. 删除任何分支前必须 grep 全库引用 + 检查测试是否直接 render 该 kind。

## 6. 验证实测

```
cd web && npx tsc --noEmit
→ exit code 0，stdout 空（0 诊断）

npx vitest run tests/renderer-degrade-cleanup.test.ts tests/design-runtime.test.tsx \
  tests/qizheng-election-rpc.test.tsx tests/qizheng-ancient-native.test.tsx \
  tests/vedic-prashna-panel.test.tsx tests/vedic-prashna-unified-native.test.tsx \
  tests/vedic-tajika-horary-native.test.tsx tests/vedic-kp-horary-native.test.tsx \
  tests/native-vedic-varga.test.tsx tests/new-techniques-routing.test.tsx \
  tests/predict-kinds-native-routing.test.tsx
→ Test Files  11 passed (11) / Tests  86 passed (86)
```

grep 前后对比（出现次数，`grep -ro` 计数口径；宿主无 ripgrep）：
| pattern | 处置前 | 处置后 | 说明 |
|---|---|---|---|
| 未取数 | 1213 | 1198 | −15 = 七政 8 + india 7 |
| 未接线 | 57 | 53 | −4（七政措辞/注释） |
| 取数失败 | 0（本轮前仅 western 少量） | 33 | 新增语义正确前缀 |
| 白名单缺口 | 0 | 0 | P1-2 已清零，本轮回归 |
| 未接入 | 82 | 82 | 未在本轮范围 |
| 占位 | 79 | 81 | +2 来自并发 web-shell 新增文件（`web/src/shell/`），非本任务改动 |

## 7. 风险与约束

1. 计数口径：宿主无 ripgrep，以上为 `grep -ro` 出现次数，与 E2 审计「1068 处」（行数口径）不可直接对齐；E4a 起点全库 `未取数`=1213 是本轮唯一可比基线。
2. 并发写：`git status` 同时显示 web-shell 未跟踪文件（`web/src/shell/GlobalSettingsDialog.tsx` 等）与 `web/src/App.tsx`/`TopBarActions.tsx` 修改、`backend/cloud-node/migrations/`、`scripts/audit/` 等第三方改动；本任务只提交自己的 11 个源码/测试文件，未触碰上述文件。
3. 「占位」+2 与「未取数」全库差值说明：并发 agent 改动会污染全库计数，后续批次建议按目录分别取基线，不要用全库单值验收。
4. 七政 206 处保留项中仍有个别短语需要二次打磨（如 `QiZhengMoiraPanel.tsx:470/736` 快照与角标的「神煞未取数」），本轮未改以免动 AI 快照 golden；需与 ai-snapshot 用例一起评估。
5. 删除 `CalculationGateway` 同时删掉 `normalizeError`（唯一调用点为测试），若后续需要统一错误归一化，应在真实调用链（`api.ts`）里重建，而不是恢复死模块。
6. 全量 vitest/m0.sh 由 Lead 负责；本轮只跑定向集合（86 tests），覆盖面为七政/india/ModuleResults 分发相关。

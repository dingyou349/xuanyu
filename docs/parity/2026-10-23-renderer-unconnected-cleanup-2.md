# E4a 第四批：写域外 22 处「未接线」收口

范围：`web/src/{ai,platform,components,planetarium,renderers/zeri}`（任务 task-47 写域：web/src/platform、web/src/components、web/src/ai、web/tests、docs/parity）。
口径：每处只落三类结论之一，**「未接线」不得作为最终文案**。

## 1. 三类口径与判定依据

| 类别 | 文案/实现 | 触发条件 | 判定依据 |
| --- | --- | --- | --- |
| (a) 真接线 | 走 `platform/tauriBridge` 既有通道（`isTauri()` → Tauri invoke；否则 `invokeUniversalBackendRpc` → POST `/api/v1/predict/native`） | 端点确实存在（Rust 分派 + 前端白名单双证） | `web/src/platform/tauriBridge.ts:288-360` 白名单、`:368-406` web 分支；`rust/horosa-service/src/lib.rs:491` predict_native 分派 |
| (b) 未取数 | `renderers/degradeCopy.ts` 的 `notFetched(detail)`（缺输入前提/缺数据段，写明缺什么） | 能力在，但本次调用拿不到可用数据 | 面板真实缺参或后端未返回该段 |
| (c) 本版未提供 | `notProvided(capability)` 或「该功能本版未提供：<能力>（原版 <参考路径> 未随包）」 | 参考工程有、本仓无对应实现 | 必须在文案里给出参考侧 file:line |

## 2. 22 处逐处处置

### A. AI 工作区（2 处）
| 位置（改后） | 原文案 | 类别 | 处置 |
| --- | --- | --- | --- |
| `web/src/ai/AiAdvancedPanel.tsx:54` | 「未接线能力不提供可点击开关」 | (c) | 「本版未提供的能力不提供可点击开关」 |
| `web/src/ai/AiAdvancedPanel.tsx:187` | `<h3>未接线能力（需原生 / 后端）` | (c) | 「本版未提供的能力（需原生 / 后端）」；常量 `UNWIRED_CAPABILITIES`→`UNSUPPORTED_CAPABILITIES`（:12-13 注释写明参考工程有、本仓无），7 项禁用态保持不变 |

### B. 能力表 nativeCapabilities（5 处）
| 位置（改后） | 原假声明 | 类别 | 处置（当前文案要点） |
| --- | --- | --- | --- |
| `web/src/platform/nativeCapabilities.ts:201` | 「北斗七星尚无本地生产者」 | (b)+(c) | 北斗已由 chart3d 产出：`platform/planetarium/planetariumState.ts:375-385`（beidou 段 `swe_fixstar_ut` 七星；`rust/horosa-service/src/lib.rs:582` chart3d_state 含南北交点与北斗）→ 改为「未取数：二十八宿统一历元口径；3D 视图 AI 快照本版不提供」 |
| `:206` tongshefa | 「AI 快照文本…未接线」 | (b)+(c) | AI 快照已接入：`renderers/TongSheFaPanel.tsx:591-597 saveManticSnapshot` → 只剩「存档控件/占问草稿本版未提供（`components/tongshefa/TongSheFaMain.js:1247-1248`）」+「导出式分段本版未提供（`utils/aiExport.js:668`）」 |
| `:207` xianqin | 「事盘存档回写未接线；域外农历月桥未接线」 | (b) | 存档已接入（`renderers/xianqin/XianQinCaseArchive.tsx:7,60`）→ 只剩「域外（BC/万年后）农历月桥未取数（缺域外农历月换算）」 |
| `:208` yizhangjing | 「事盘存档回写尚未接入」 | (b)+(c) | 存档已接入（`renderers/yizhangjing/YiZhangJingCaseArchive.tsx:7,58`；后端 `rust/horosa-service/src/lib.rs:92-106 /api/v1/archives`）→ 「占问时刻地点草稿本版未提供」 |
| `:209` xiaochengtu | 「AI 快照文本与设置持久化未接线」 | (b)+(c) | AI 快照已接入（`renderers/XiaoChengTuPanel.tsx:219-235 buildXiaoChengTuSnapshotText + saveTechniqueSnapshot`）→ 只剩「设置持久化本版未提供（`utils/techniqueMountSettings.js` 未随包；原版 `XiaoChengTuMain.js:205` 明注不写 localStorage 默认）」 |

### C. 择日 shim 族（11 处 / 5 文件）
| 文件（改后行） | 原状 | 类别 | 处置 |
| --- | --- | --- | --- |
| `web/src/platform/zeri/shims/electionScan.js:18` | `failClosed()` 对非 Tauri 一律抛「需后端…移动端暂未接线」 | (a) | 删除 `isTauri` 分流与 `failClosed`；`nativeCall` catch 改 `throw e`（:41 透传真实错误）；`invokeUniversalBackendRpc` 见 :17,:38；India 两函数真接 `indiaelectionscan/scan|explain`（:83）；删除零引用且无端点的 `fetchQizhengElectionScan/Explain` |
| `web/src/platform/zeri/shims/astroAiSnapshot.js` 原 :6,:9 | 「astroAiSnapshot…未接线」 | (c) | 两函数文案改「该功能本版未提供：astroAiSnapshot（原版 utils/astroAiSnapshot.js 2,146 行未随包），快照不产该段」；仍 fail-closed（调用方 try/catch） |
| `kentangCache.js` 原 :1,:3,:6,:9 | 「未随包…未接线」 | (c) | 4 个导出统一「该功能本版未提供：<能力>（原版 utils/kentangCache.js 未随包）」；文件头说明产品路径不触该网络件 |
| `kentangServiceRoot.js` 原 :1,:3 | 同上 | (c) | 「该功能本版未提供：kentang 服务端点装配（原版 integrations/kentang/serviceRoot 未随包）」 |
| `request.js` 原 :1,:3 | 同上 | (c) | 「该功能本版未提供：utils/request 本地服务通道（原版 utils/request.js 未随包）」；注释指向本仓真实通道 `invokeUniversalBackendRpc` |

### D. 平台入口/服务注释（3 处）
| 位置（改后） | 原状 | 类别 | 处置 |
| --- | --- | --- | --- |
| `web/src/platform/babylon/index.ts:7` | 「…依赖后端，移动端未接线 → shim 取用即抛「需后端」」 | (a) | 改「经 universal_backend_rpc 取数（桌面 Tauri invoke / 网页 POST /api/v1/predict/native 同一通道，白名单 `tauriBridge.ts:291`），失败 fail-closed 不估算」 |
| `web/src/platform/babylon/shims/requestUnavailable.js:19-21` | `if (!isTauri()) throw` | (a) | 删闸门：`/astroextra/ephemeris` 一律 `invokeUniversalBackendRpc`（:21）；未知路径 :27 改「该功能本版未提供：巴比伦链路 <path>」 |
| `web/src/planetarium/planetariumService.ts:48` | 注释沿用「未接线 / Rust 无生产者」 | (b) | 改「交点/北斗按 chart3d 实际来源写；旧口径『Rust 无生产者』已过期」 |

### E. 技法目录/常量（2 处）
| 位置（改后） | 原状 | 类别 | 处置 |
| --- | --- | --- | --- |
| `web/src/components/moduleForm/completeModuleDirectory.ts:331` | xianqin coverageNote「事盘存档回写未接线」 | (b) | 改「演禽盘与事盘存档已由本地纯历法引擎实算…；域外（BC/万年后）农历月桥未取数」 |
| `web/src/components/moduleForm/moduleConstants.ts:96,:158` | tongshefa/xiaochengtu 同类假声明 | (b)+(c) | 与能力表同口径（AI 快照已接入；存档控件/草稿/设置持久化本版未提供） |

## 3. (a) 真接线的证据链

1. **择日扫描（含印度分册）**：前端白名单 `web/src/platform/tauriBridge.ts:319-321`（`electionscan/scan|explain|conditiontypes`）、`:303-305`（`indiaelectionscan/*`）；web 分支 `:368-406` POST `/api/v1/predict/native`；Rust 分派 `rust/horosa-service/src/lib.rs:491`，`:883-886` india、`:905-925` 西占 electionscan → 端点真实存在，旧 shim 的 `isTauri` 闸门属自设 fail-closed。
2. **巴比伦历象**：白名单 `tauriBridge.ts:291` `astroextra/ephemeris`；`requestUnavailable.js:21` 直连 universal RPC → 网页/移动端同通道，失败抛「端点 /astroextra/ephemeris 未返回结果」（:23）。
3. 两处都保留 fail-closed：取不到就报错，绝不估算（测试锁定）。

## 4. 计数前后（`grep -ro <词> web/src | wc -l`）

| 词 | 本批前 | 本批后 | 说明 |
| --- | --- | --- | --- |
| 未接线 | 22 | **0** | 本批唯一硬指标；`git diff` 删除行命中 22 次，新增行 0 次 |
| 未取数 | ~1190 | 1192 | 新增 5 行（`git diff` 统计）为 (b) 类如实缺口，非回潮 |
| 未接入 | 82 | 78 | 本批未直接改该词；差值含并发代理改动，口径仅供趋势 |
| 白名单缺口 | 0 | 0 | 上批已清零，本批保持 |
| 该功能本版未提供 | — | 11 | 5 个 zeri/babylon shim + `renderers/degradeCopy.ts` 口径表 |

## 5. 测试与验证

- 新增 `web/tests/platform-unconnected-cleanup.test.ts`（8 tests，node:fs 只读巡检）：全库「未接线」=0；`electionScan.js` 无 `isTauri(` 调用/无 `failClosed`/无 `需后端` 文案且含 `indiaelectionscan/scan`、`invokeUniversalBackendRpc`、已删 `fetchQizhengElectionScan`；`requestUnavailable.js` 无 `isTauri` 且含 universal RPC；5 个 shim 文案含「该功能本版未提供」并指回原版路径；能力表无「北斗七星尚无本地生产者」「事盘存档回写」且含 `beidou 段 swe_fixstar_ut`、「事盘存档已接入」；目录/常量同口径（xianqin 复用 `sharedEntry`）；AI 面板无 `UNWIRED_CAPABILITIES`。
- 断言同步（未放宽）：`web/tests/electionscan-shim.test.ts`（网页模式经 universal RPC 真取数；桥/网络异常 `rejects.not.toThrow(/需后端/)` + 断言后端原文；新增印度端点用例）、`babylon-ephemeris-wired.test.tsx`（`env.tauri=false` 仍真取数并断言 `data.Result.lunarPhases.length===4`；失败场景改 rpc `mockRejectedValue` 真实传输错误）、`zeri-scan-workbench.test.tsx`（点「找局」上屏「本地预测服务不可达」+ `electionscan/scan`，不含「需后端」）、`zeri-original-source-parity.test.ts`（不再 blanket fail-closed）、`module-coverage-honesty.test.ts`（锁「域外（BC/万年后）农历月桥未取数」且 `not.toMatch(/事盘存档回写/)`）、`ai-workspace-ui.test.tsx`（标题 + 「本版未提供的能力（需原生 / 后端）」）。
- 金标 fixture 同步：`web/tests/fixtures/zeri-original-source-oracle.json` 的 `meta.shims[].sha256` 5 条与 `meta.stubbed[].reason` 文案按新 shim 内容更新（sha 冻结机制见 §6）。
- 实测命令与输出尾部：
  - `cd web && npx tsc --noEmit 2>&1 | tail -20; echo TSC_EXIT=${PIPESTATUS[0]}` → `TSC_EXIT=0`（无诊断）。
  - 定向批次一（15 文件）：`platform-unconnected-cleanup, electionscan-shim, babylon-ephemeris-wired, zeri-scan-workbench, zeri-original-source-parity, module-coverage-honesty, ai-workspace-ui, native-capability-consistency, module-registry-single-source, babylon-panel, babylon-original-source-parity, zeri-board, zeri-five-panels, zeri-subtab-routing, renderer-degrade-cleanup` → `Test Files 15 passed (15) / Tests 166 passed (166)`，37.70s。
  - 定向批次二（16 文件）：`planetarium-{beidou,bsc5-catalog,layers,nodes,original-source-parity,real-ephemeris,scene-real-layers,web-channel}, mundane-panel, aux-acg-subchart, new-techniques-routing, ai-snapshot-{eastern,shusuan-b,mantic}, calendar-almanac-ui, xianqin-case-archive` → `Test Files 16 passed (16) / Tests 180 passed (180)`，26.59s。

## 6. 遗留与风险

1. **shim sha 冻结机制**：`zeri-original-source-parity.test.ts:189-192` 用 `meta.shims[].sha256` 逐字节冻结 shim；本批手改了 fixture 的 5 条 sha 与 `meta.stubbed` 文案。若重跑 `scripts/generate-zeri-oracle.cjs` 会回退元数据 → 需同步更新生成脚本中对「fail-closed shim」的描述，否则再次漂移（生成器不在本任务写域）。
2. **同类词未收口**：`尚未接入` 仍有 10 处（`components/moduleForm/moduleConstants.ts:186` 风水纳气盘/罗盘三针、`platform/mundane/nativeConstants.ts:13`、`platform/nativeCapabilities.ts:286` 正观派、`renderers/LiuRenDial.tsx:396`、`renderers/shusuan/ShaoziNativePanel.tsx:526`、`ShuSuanOptionsPanel.tsx:554`、`ShuSuanBoard.tsx:64,442`、`renderers/tarot/TarotLensStage.tsx:459`）——多为真实缺口的旧措辞，尚未统一到 notFetched/notProvided，建议下一批按同一三分法收敛。
3. **网页端实可用性未在本仓实测**：electionscan / indiaelectionscan / astroextra/ephemeris 三族需后端 `/api/v1/predict/native` 真正部署（`scripts/ci/m0.sh` 由 Lead 跑）；前端只保证通道与错误透传正确。若后端未部署，网页端表现为「本地预测服务不可达（<endpoint>）：<detail>」，属预期 fail-closed。
4. **`未接入` 78 处**分布在 `platform/zeri/shims` 之外的目录（`renderers/help`、`platform/admintools` 等），不在本任务 22 处清单内，未动。
5. 本批未 `git add` / `commit`；未触碰 `web/src/shell/**`、`web/src/styles/**`、`web/src/renderers/sanshi/**`、`design/{workbench,techniqueMenu}.ts`、`web/src/App.tsx`、`rust/`、`backend/`。

## 7. 复跑清单

```bash
cd web
npx tsc --noEmit 2>&1 | tail -20; echo TSC_EXIT=${PIPESTATUS[0]}   # 期望 TSC_EXIT=0
npx vitest run tests/platform-unconnected-cleanup.test.ts tests/electionscan-shim.test.ts \
  tests/babylon-ephemeris-wired.test.tsx tests/zeri-scan-workbench.test.tsx \
  tests/zeri-original-source-parity.test.ts tests/module-coverage-honesty.test.ts \
  tests/ai-workspace-ui.test.tsx
cd .. && grep -ro "未接线" web/src | wc -l   # 期望 0
```

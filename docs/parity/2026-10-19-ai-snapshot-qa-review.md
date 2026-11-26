# 2026-10-19 AI 快照移植件与接线 QA 复核（反造假 + 完整性）

- 复核人：audit-frontend-parity（QA 复核单；**未改任何业务代码**，只写本报告）
- 复核时刻：2026-10-19 01:20 (+08:00)。**工作区当时仍在并行开发**（task-19/20/23/24/25/26 均有新写入），本报告记录的是该时刻的快照结论；复跑前请以最新 mtime 为准。
- 范围：`web/src/ai/original/**`（93 个非 `.d.ts` 文件）＋全仓 `saveTechniqueSnapshot(...)` 调用点（38 处 / 29 文件）＋ `tests/ai-snapshot-*`（23 文件 / 294 项）。
- 判定口径：**P0**＝造假/加载失败/数据污染；**P1**＝用户可见功能缺失或不可用；**P2**＝已声明边界/一致性风险；**P3**＝登记与可维护性改进。

## 0. 结论摘要

1. **P0 = 0。** 未发现「常量/示例值/固定文案被当快照正文」；未发现「空/缺数据仍落库」；未发现加载失败（最终态 `tsc` 与快照测试全绿）。
2. 反造假机制**真实存在且多处生效**：真实结果守卫、空文本不覆盖、原版「无数据」占位句过滤（证据见 §1.3）。这是本轮最强的正面结论。
3. **P1 = 1 项（含 3 个键）：`lingqi`（灵棋经）、`xiaoliuren`（小六壬）、`xiaochengtu`（小成图）**。三者都在 `ORIGINAL_MOUNTABLE_TECHNIQUES`（AI 挂载目录）中被列出，但**全仓无任何 `saveTechniqueSnapshot` / `registerAiSnapshot` / wrapper 调用**产出这三键 → AI 面板选择它们时**永久显示缺失**。
   - `lingqi`：`mantic/lingqiSnapshot.ts` 已逐字移植却**全库无 import**（纯接线缺口）；
   - `xiaochengtu`：`renderers/XiaoChengTuPanel.tsx`（35KB，批次 6 已收口本地引擎）**无快照钩子**；
   - `xiaoliuren`：仅 `OtherDivinationSourcePanel.tsx`（Rust RPC，非 Tauri fail-closed）**无快照钩子**。
   均非造假，属"引擎/面板完成但未接线"。
4. 头部登记：**所有逐字 builder 移植件均有「原版路径 + sha256 + 归一化/取数层替换」登记**；缺项集中在 persist/shim/adapter/re-export 层（15 个），无一个是逐字 builder（明细 §2）。
5. 测试基线（最终态）：`tsc --noEmit` **exit 0**；`ai-snapshot-*` **23 文件 / 294 项全绿**。过程中两次中间态红（3 项 + 4 项）均定位为**并行 WIP 中间态**，隔离复跑为绿（记录 §3.2）。
6. 已知边界（均已如实登记，非造假）：`geomancy` builder 有而未接线；`huangji` adapter 明确不接线；`astroEgyptLines` 诚实返回 `[]`；数术 `fendjing/beiji/nanji/chunzi` 无数据源不写键；`sixyao` 为同构改写非逐字。

## 1. 反造假与完整性（对应复核单第 1 项）

### 1.1 扫描方法

- 调用点枚举：`saveTechniqueSnapshot(` 全仓 38 处真实调用（29 文件，已剔除注释与 `techniqueSnapshots.ts` 自实现）。
- **第二参数（正文）字面量检查**：`saveTechniqueSnapshot(..., "…"|'…')` → **0 处**（脚本输出「空=无字面量快照正文」）。
- **占位串检查**：正文表达式含 `未取数|暂无|无数据|示例|占位|—` → **0 处**。
- 常量/示例值扫描：`ai/original/**` 内 `示例|样例|占位|写死|假数据|mock|demo|sample|fixture|TODO|placeholder` 全量命中→逐条判读，**均为原版兜底句/口径说明或"禁止占位"的注释**（如 `mantic/index.ts:94-145` 是过滤器实现；`astroEgyptLines.ts:15` 是"绝不返回占位文本"声明）。
- 写死数值扫描：builder 内非插值的年份/度数字面量命中 7 处，**全部为原版文案常量**，例如
  - `astro/astroAiSnapshot.ts:363` `'容许度12°30′'`（原版空亡口径选项标签）
  - `astro/germanySnapshot.ts:449` `'[90°中点盘]'`、`:464`/`:507` 盘基说明
  - `UranianDialStyle.ts:42,67` 盘式注释；`eastern/AstroConst.ts:63` `'Aldebaran 15°Tau'`
  无一处是"写死星曜度数/农历/表格行当结果"。

### 1.2 逐项判定（通过项）

| 项 | 判定 | 证据（文件:行） |
|---|---|---|
| 快照正文只能来自真实结果（28 落库点） | **通过** | 38 处调用第二参数全部为 builder 返回值或由真实结果对象派生（`text/content/verbatimText/snapshotText/build*(…)`） |
| 空文本不覆盖旧快照 | **通过** | `ai/techniqueSnapshots.ts:65-73`（trim 后空 → 返回 null 且不写），各调用点均未绕过 |
| 原版「无数据」占位句不落库 | **通过** | `mantic/index.ts:94-143`（`NO_DATA_PLACEHOLDERS` / `hasRealValue()` / `KEY_INPUT_GUARDS`） |
| 「未取数」错误文本不落库 | **通过** | `renderers/SuZhanPanel.tsx:143`（`startsWith("未取数")` 直接 return） |
| 缺字段骨架句不落库 | **通过** | `renderers/qizheng/QiZhengMoiraPanel.tsx:92`（正则过滤 `暂无 kinastro 数据`） |
| 逐字/字段对齐双路径如实标注 | **通过** | `components/result/ZiWeiStudio.tsx:120-144`（`meta.verbatim` + `fallbackReason`，无 houses 不写） |
| 原生结果不完整不落库 | **通过** | `shusuan/adapters-b.ts:40-61`（六项最低要求）、`astro/primaryDirectPersist.ts:89-104`、`astro/primaryDirChartPersist.ts:45-68` |
| 双源事件表（须两路都真实） | **通过** | `direction/AstroSwissEventTimelinePanel.tsx:77-86`（ingresses+transitAspects 双守卫；食相显式写"本机后端未提供（未查询），本段不输出占位表。"，来自 `astro/ephemerisSnapshot.ts:160`，属**诚实缺省**而非伪造） |
| 缺任一真实盘不落库（返照/推运族） | **通过** | `direction/AstroSolarLunarReturnOriginalPanel.tsx:164-169`、`AstroTrueSolarArcTransitPanel.tsx:95-101`、`AstroReturnTimelineOriginalPanel.tsx:55-59`、`AstroTermDistributionsPanel.tsx:83-87`、`AstroSwissOriginalPanels.tsx:155-160` |
| 无真实 timeline 不产正文 | **通过** | `predictive/decennialsSnapshot.ts:298-332`（异常/空 list → `''`）＋ `direction/AstroDecennialsOriginalPanel.tsx:88-95`（仅 `original` 存在时落库） |
| 无真实本命/结果不落库（八字/印占/七政/演禽/一掌经/择时/皇极轨策/宿占） | **通过** | `BaZiResultStudio.tsx:102-112`、`VedicStudio.tsx:118-133`、`QiZhengMoiraPanel.tsx:86-98`、`XianQinPanel.tsx:324-334`、`YiZhangJingPanel.tsx:763-775`、`zeri/zeriPanelBits.tsx:73-97`、`GuiceCompleteSourcePanel.tsx:84-94`、`SuZhanPanel.tsx:142-146` |
| 面板无真实结果时 metadata 仍可溯源 | **通过** | 各调用点 meta 均带 `tab/source/builder` 等（如 `xianqin:333`、`yizhangjing:772`、`zeri:91`） |

### 1.3 问题项

#### P1-1 三个可挂载键零接线：`lingqi` / `xiaoliuren` / `xiaochengtu`
- 共同证据：
  - AI 挂载目录来源为 `ORIGINAL_MOUNTABLE_TECHNIQUES = CHART ∪ CASE`：`src/ai/originalTechniqueRegistry.ts:313-315`；三键分别在 `:121`（标签）/`:215`、`:208`、`:209`（CASE 清单）中被登记，并由 `src/aiTechniqueContext.ts:213` 转成 `ORIGINAL_SNAPSHOT_TECHNIQUES`（AI 面板可选项）。
  - 全仓快照产出路径（38 处 `saveTechniqueSnapshot` + 各 wrapper：`saveManticSnapshot`/`saveMiscSnapshot`/`saveCalendarTabSnapshot`/`saveShusuan*`/`saveManticPanelResultSnapshot` + 28 处 `registerAiSnapshot`）中，**三键均为 0 次**（逐文件 grep 验证）。
- 分项：
  - **`lingqi`（P1）**：`web/src/ai/original/mantic/lingqiSnapshot.ts`（135 行，头注含原版路径/符号）**全库无 import**（`Select-String 'lingqiSnapshot'` 仅命中本文件自身）；`renderers/LingQiJingBoard.tsx` 无任何 snapshot 钩子。builder 已就绪，属**纯接线**。
  - **`xiaochengtu`（P1）**：`renderers/XiaoChengTuPanel.tsx`（本地引擎逐字随包、面板可达）无 `registerAiSnapshot`/`saveTechniqueSnapshot`；`ai/original/` 下亦无 xiaochengtu builder（原版 builder 属面板内组装，需按 `mantic/panelResultSnapshots.ts` 模式补 adapter）。工作量 S–M。
  - **`xiaoliuren`（P1，受限）**：仅 `renderers/OtherDivinationSourcePanel.tsx`（Rust `cnyibu/interpretation-history` 起课；非 Tauri 显式拒绝），无快照钩子；接线只能在 `isTauri()` 分支内落库。S。
- 影响：AI 分析面板选这三项时永远显示缺失；用户已排出的局不进解读上下文（功能缺失，非造假）。
- 建议（按优先级）：
  1. `lingqi`：在 `LingQiJingBoard` 拿到真实十二棋结果后 `saveTechniqueSnapshot("lingqi", buildLingqiSnapshotForCase(payload,opts), {tab:"lingqi"})`（builder 已有）；验收新建 `tests/ai-snapshot-lingqi.test.tsx`（真实局落库含原版段头；空局不写不覆盖）。
  2. `xiaochengtu`：仿 `mantic/index.ts` 的「真实结果守卫 + 原版 builder」模式接 `XiaoChengTuPanel`；验收 `tests/ai-snapshot-xiaochengtu.test.tsx`。
  3. `xiaoliuren`：在 `OtherDivinationSourcePanel` 的 Rust 成功分支落库；验收 `tests/ai-snapshot-xiaoliuren.test.tsx`（非 Tauri → 不写）。
- 量：合计约 S + S–M + S。

#### P1-1 修复记录（2026-10-19 01:35 · 已闭合，待 Lead 复核）

| 键 | 移植件（来源 / sha256 / 抽取区间） | 面板接线（真实结果闸门） | 测试 | 提取校验 |
|---|---|---|---|---|
| `lingqi` | `ai/original/mantic/lingqiSnapshot.ts`（原版 `components/lingqi/lingqiSnapshot.js` sha256 `266362B3…4790`；依赖补齐：`lingqi/lingqiJing.js` 整文件 `738D8255…5E43`、`lingqi/lingqiT2S.js` 整文件 `434084BC…8817`、`lingqi/lingqiCastSlice.js` 抽 `core/lingqiCast.js:83-124,137-154` `25F50600…AE6D`） | `renderers/LingQiJingBoard.tsx` 新增 effect：仅 `guaData`（Rust 回包经 `fromNativeLingqi` 且 counts 与棋面一致）非空时 `saveTechniqueSnapshot("lingqi", buildLingqiSnapshotText({counts,…}), {tab,builder,source})`；注家/课断/断诗开关按界面入文；`timeLines` 仅用真实 chart params 的「起卦时间」行 | `tests/ai-snapshot-lingqi.test.tsx` 5 项（真实 125 卦→七段+真实卦名 `大通`+繇辞；开关生效；空/非法棋数→空串；面板落库；空盘不覆盖） | 8 段全部 **BYTE-IDENTICAL** |
| `xiaochengtu` | `ai/original/mantic/xiaochengtuSnapshot.ts`（原版 `components/xiaochengtu/XiaoChengTuMain.js:59-150` sha256 `63F9FC43…17AB`；依赖走本仓已随包 `platform/xiaochengtu/{xiaochengtuPan,xiaochengtuConst}.js`，经 adapter 取 `LUOSHU_ROWS/klineOpt`） | `renderers/XiaoChengTuPanel.tsx` 新增 effect：仅 `buildXiaoChengTuView` 产出真实 `view.pan/view.qi` 时落库；`yongGong/piKoujing/askEvent/kline` 随界面真实值；**timeLines 恒 []**（小成图起卦不吃占时，原版注释同） | `tests/ai-snapshot-xiaochengtu.test.tsx` 5 项（真实盘七段+九宫天盘逐宫一致+履之晋；异文口径变化；K 线段仅股市；面板落库且逐字节等于 builder；未起卦不覆盖） | 区间 **BYTE-IDENTICAL** |
| `xiaoliuren` | `ai/original/mantic/xiaoliurenSnapshot.ts`（原版 `components/xiaoliuren/XiaoLiuRenMain.js:29-93` sha256 `F2CC995E…E0DE`；依赖 `xiaoliuren/xiaoliurenConst.js` 整文件 `60F1B4F3…9C10`、`xiaoliuren/xiaoliurenKe.js` 整文件 `7407F61E…28A6`） | `renderers/OtherDivinationSourcePanel.tsx` Rust 成功分支：取真实回包 `chuan`（缺失则退 `analysis.chuan`），**仅 3 传**才落库；`nums` 取用户三数、`school` 取本次请求、`timeLines` 空且 `numsFrom='manual'`；非 Tauri 分支不写 | `tests/ai-snapshot-xiaoliuren.test.tsx` 5 项（真实三传六段+九神断语+拜解；道门九宫；空 ke→空串/空三传⇒原版骨架语义；面板落库且逐字节等于 builder；非原生零 RPC 零写入、缺三传不覆盖） | 区间 **BYTE-IDENTICAL** |

- 回归：三面板相关 6 个测试文件 **139 项全绿**（lingqijing-board / xiaochengtu-panel / xiaochengtu-golden / xiaochengtu-original-source-parity / guice-xiaoliuren-seasonal-native / ai-snapshot-mantic）；新增 3 文件 **15 项全绿**。
- 备注：`xiaoliuren` 的「空数组仍产骨架」是原版 builder 自身语义（只判 `Array.isArray`），已在移植件保持原样、由面板 `length===3` 闸门拦截；测试显式锁定该边界，防止后续「顺手改判」造成与原版分叉。

#### P2-1 `ziwei` 的「字段对齐回退」状态不进上下文
- 证据：`ZiWeiStudio.tsx:139-144` 写入 `meta.verbatim=false / fallbackReason:"verbatim-unavailable"`；但 AI 上下文渲染 `techniqueSnapshots.ts:189-197` 只用 `module/label/content`，**不读 meta**。
- 影响：当紫微走回退排版时，AI/用户无法得知该段不是原版逐字版（内容仍是真实字段，故非造假）。
- 建议：`renderTechniqueSnapshotSection` 在段首按 meta 标注「（字段对齐版）」；或在 `originalTechniqueLabel` 后追加来源标记。（该文件不在本 QA 单允许改动范围，仅建议。）

#### P2-2 已声明边界（复核确认「如声明所述」，无需修复但应保持登记）
| 键/件 | 事实 | 证据 |
|---|---|---|
| `geomancy` | builder 逐字在，但本端无地占引擎/面板 → 不接线（AI 永久 missing） | `mantic/index.ts:34-44`（明示「不声明已接线」）、`geomancySnapshot.ts` |
| `huangji` | adapter 在但明确「没有接到面板，`saveTechniqueSnapshot('huangji') 不接线`」 | `eastern/huangjiAdapter.ts:12-22` |
| `astro` 的 `[埃及历]` 段 | `buildEgyptSectionLines` 未移植，诚实返回 `[]`（段头不产出） | `astro/astroEgyptLines.ts:1-22` |
| 数术 `fendjing/beiji/nanji/chunzi` | 无数据源（原版「经计算服务」未移植）→ 不写键 | `shusuan/index.ts:18-27` |
| `sixyao` | 非逐字 builder，属「同构改写」由 `LiuYaoNativeBoard` 组装（键仍为 `sixyao`，经别名解析） | `mantic/index.ts:26-33`、`originalTechniqueRegistry.ts:229-230,264-266` |

#### P2-3 测试隔离/并发窗口期红（过程性，已恢复）
见 §3.2。建议：批次收口前固定跑一次 `ai-snapshot-*` 全量，避免 WIP 中间态与全量绿混淆。

#### P3-1 `NO_DATA_PLACEHOLDERS` 仅登记 1 条
- 证据：`mantic/index.ts:98` 只含 `"暂无地占数据"`；其他键依赖各自输入守卫。
- 建议：把各 builder 的「无数据/占位句」集中登记（jinkou/灵棋经等接线时先补登记，防未来接线漏过滤）。

#### P3-2 采用 `registerAiSnapshot` 的面板：正文为面板内组装（非逐字 builder）
- 证据示例：`direction/AstroTrueSolarArcTransitPanel.tsx:79-88`（按真实 `data.positions/aspectsToNatal` 拼行）；`ZodiacalReleaseAiSnapshot.tsx:59-64`（走 builder，属正常）。
- 判定：**通过**（数值均来自真实结果，无硬编码），但建议在 meta/注释标 `builder` 名以便溯源。

## 2. 移植件头部登记（对应复核单第 2 项）

### 2.1 统计（93 个文件）

- **满足三项（原版路径 + 64 位 sha256 + 归一化/取数层替换声明）：78 个**。
- **缺其中任一项：15 个**（逐个人工判读，**无一是逐字 builder**）：

| 文件 | 缺项 | 性质判读 | 处理建议 |
|---|---|---|---|
| `astro/astroSnapshotPersist.ts` | sha256 | 持久化桥（接线层，非移植件）；头注已说明"逐字移植的 buildAstroSnapshotContent" | P3：补原版 `saveAstroAISnapshot` 行号 + `astroAiSnapshot.ts` 的 sha |
| `astro/germanySnapshotPersist.ts` | sha256 | 同上（germany 落库处） | P3：同上 |
| `astro/primaryDirectPersist.ts` | sha256 | 同上（primarydirect 落库处） | P3：同上 |
| `astro/primaryDirChartPersist.ts` | sha256 | 同上 | P3：同上 |
| `astro/momentShim.ts` | sha256/归一化词 | 最小 moment 等价 shim（非逐字，行为等价已说明） | P3：补一行"替换事实"关键词 |
| `astro/memoShim.ts` | sha256/归一化词 | `memoEnabled()` 恒 false 的性能开关 shim | P3：补登记行 |
| `astro/helperShim.ts` | sha256 | `randomStr` 等价 shim（不参与任何文本） | P3：补"非逐字、不影响正文"关键词 |
| `astro/perfFlags.ts` | sha256 | 性能开关 shim | P3：同 memoShim |
| `astro/deferredStorage.ts` | sha256 | 写盘节流 shim | P3：同上 |
| `misc/save.ts` | 路径/sha/归一化 | 落库薄包装（key 路由） | P3：指向 `misc/keys.ts` 登记的 builder 来源 |
| `predictive/panelAdapters.ts` | sha256/归一化词 | 形状映射适配层；头注明示「不是原版逻辑，只做形状映射」 | 通过（形状层无需 sha）；P3：可引用所适配 builder 的 sha |
| `predictive/predictiveBase.ts` | 64 位 sha（仅截断 `FA6C9129…82EA`） | 纯转出层（单一实现） | **P3（建议补全 64 hex）**：`predictiveBase.ts:6` |
| `shusuan/adapters-b.ts` | sha256 | 面板结果→原版模型 adapter；头注有路径与逐字移植件位置 | P3：补 `canpingLocal/heluoLocal/zhengchuanSnapshot` 的 sha 引用 |
| `mantic/jinkouMap.ts` | 自身 sha256 | 字段映射 adapter；引用 `jinkouDoc.ts` 的 sha | P3：补所引文件 sha 值 |
| `mantic/panelResultSnapshots.ts` | 自身 sha256 | 面板结果→快照 adapter（task-26，新）；引用四个 builder 头注 | P3：补所引 builder sha |

### 2.2 判定
**无「逐字移植件缺登记」**；缺项全部落在 persist / shim / adapter / re-export 层，属登记颗粒度问题（P3），不影响可复核性——因为每个 builder 头部三项齐全，且 `eastern/index.ts:105-179`、`misc/keys.ts:29-177`、`shusuan/keys.ts`、`mantic/index.ts:5-27` 还有机器可读的 sha 汇总表。

## 3. 命令验证（对应复核单第 3 项）

### 3.1 `tsc --noEmit`
- 时间 2026-10-19T01:08；结果 **exit 0，0 错误**。
- 备注：复核开始时曾见他人 WIP 错误 `components/result/ZiWeiStudio.tsx(109,55) timeAlg`（紫微批次），复核期间已由 owner 修复；最终态无错误。

### 3.2 `vitest run tests/ai-snapshot-*`（--maxWorkers=2）
| 轮次 | 时间 | 文件/用例 | 结果 | 说明 |
|---|---|---|---|---|
| 第 1 轮（21 文件） | 01:12–01:14 | 21 / 275 | 3 失败 | 全部在 `tests/ai-snapshot-shusuan-b.test.ts`（`canpingModelFromNative` 返回 null）。**隔离复跑该文件 20/20 绿**；`shusuan-a+shusuan-b` 26/26 绿 → 判定为当时 `adapters-b.ts` 正在被并行改写（mtime 00:38–00:44）的中间态 |
| 第 2 轮（23 文件） | 01:16–01:18 | 23 / 294 | 4 失败 | 新增文件 `tests/ai-snapshot-mantic-panels.test.tsx`（task-26 新落盘）4 项红（等待 `loadTechniqueSnapshot(key)` 非空超时：`ai-snapshot-mantic-panels.test.tsx:95`），同时该批次把 `panelResultSnapshots.ts` 接入 `ModuleResults.tsx:44`，属接线进行中 |
| 第 3 轮（最终态） | 01:18–01:20 | 23 / 294 | **全绿（exit 0）** | 以上两轮红均随并行批次落定而消失 |

- 结论：快照测试体系**无稳定失败**；失败仅出现在并行 WIP 的中间态，且隔离复跑可证。
- 另：**本批新增的 `decennials` 亦在最终态全绿**（`tests/ai-snapshot-decennials.test.tsx` 39 项含金标/接线/空态）。

## 4. 建议汇总

| 级别 | 项 | 建议动作 | 量 |
|---|---|---|---|
| P0 | 无 | — | — |
| P1 | 三键零接线：`lingqi` / `xiaochengtu` / `xiaoliuren`（§1.3 P1-1） | 各补真实结果后落库 + 新建金标测试；`lingqi` 纯接线 | S / S–M / S |
| P2 | ziwei 回退态不进上下文（§1.3 P2-1） | 段首标注来源（逐字/字段对齐） | S |
| P2 | 已登记边界（geomancy/huangji/埃及段/数术四键/sixyao） | 保持登记；后续任务按清单收口 | — |
| P2 | 并发窗口期红（§3.2） | 批次收口前固定全量跑一次 | — |
| P3 | 15 个 persist/shim/adapter 登记颗粒度（§2.1） | 补 sha/关键词/引用，尤其 `predictiveBase.ts:6` 截断 sha 补全 | S |
| P3 | `NO_DATA_PLACEHOLDERS` 单条 | 集中登记各 builder 无数据句 | S |
| P3 | registry 路径手写文本面板 | meta 标 `builder` 名 | S |

## 5. 附：本轮证据文件索引

- 反造假守卫：`ai/techniqueSnapshots.ts:61-101,189-197`；`ai/original/mantic/index.ts:94-160`；`renderers/SuZhanPanel.tsx:124-146`；`renderers/qizheng/QiZhengMoiraPanel.tsx:86-98`；`components/result/ZiWeiStudio.tsx:96-145`；`components/result/BaZiResultStudio.tsx:97-112`；`renderers/vedic/VedicStudio.tsx:109-133`；`renderers/GuiceCompleteSourcePanel.tsx:84-94`；`direction/AstroSwissEventTimelinePanel.tsx:62-87`；`direction/AstroSolarLunarReturnOriginalPanel.tsx:161-175`；`ai/original/predictive/decennialsSnapshot.ts:298-332`。
- 孤儿/未接线：`ai/original/mantic/lingqiSnapshot.ts`（无 import）；`renderers/XiaoChengTuPanel.tsx`、`renderers/LingQiJingBoard.tsx`、`renderers/OtherDivinationSourcePanel.tsx`（均无 snapshot 钩子）；`ai/original/eastern/huangjiAdapter.ts:12-22`；`ai/original/astro/astroEgyptLines.ts:1-22`；`ai/original/mantic/index.ts:34-44`。
- 接线拓扑（用于区分「未接」与「经 wrapper 接」）：`saveManticSnapshot`（`liureng/sixyao/sanshiunited/taiyi/tarot/feigong/jinkou/qimen/tongshefa`）、`saveMiscSnapshot`（`babylon/calendar/dice-otherbu/election/horary/mundane/relative/fengshui`）、`saveCalendarTabSnapshot`、`saveJieqiSnapshot`、`saveShusuanSnapshot(s)`、`saveManticPanelResultSnapshot`（`ModuleResults.tsx:60`，task-26 四键）。
- 登记表：`ai/original/eastern/index.ts:105-179`；`ai/original/misc/keys.ts:29-177`；`ai/original/shusuan/keys.ts`；`ai/original/mantic/index.ts:5-27`。
- 测试：`tests/ai-snapshot-decennials.test.tsx`（39 项）；`tests/ai-snapshot-shusuan-b.test.ts`；`tests/ai-snapshot-mantic-panels.test.tsx`（并发窗口期新增）。

---

**复核结论：可以接受进入下一批次。** 无 P0（无造假、无加载失败）；唯一 P1 是「`lingqi` / `xiaochengtu` / `xiaoliuren` 三键已登记可挂载却零接线」的缺口（合计约 S+S–M+S），其余为已声明边界与登记颗粒度改进（P2/P3）。

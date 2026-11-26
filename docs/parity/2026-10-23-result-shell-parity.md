# 结果页外壳一致性审计（E12 建立 → E13 落地三标准）

> 2026-10-23 · 40 个契约 kind 的结果页六项（标题 / 面包屑 / 工具条 / 加载态 / 空态 / 错误态）· 只读审计 + 公共件落地。
> E12：统一外壳（12 kind）→ E13：三标准模板级落地（标题取菜单名 / 工具条统一 / 面包屑派生）+ 再迁 16 kind = 28/40 走 `ResultShell`，12 条写域外豁免登记在 `adoption.ts`。

## 1 口径

- **标题**：E13 起唯一真值源是 `web/src/design/techniqueMenu.ts` 的菜单名（`TechniqueMenuItem.label` + 子页签 `TechniqueSubtab.label`），由 `renderers/result-shell/menuMeta.ts` 的 `kindLabelForKind` 解析，面板禁止自绘 h1/h2；`platform/aiExport.ts` 的 `aiExportKindLabel` 也复用同一函数（不再查 `TECHNIQUE_METADATA`）。
- **面包屑**：由 `ResultShell` 从路由（`routes/appRoute.ts` 的 `readRoute`/`routeHash`）与菜单表派生，`breadcrumbForKind(kind, route)` 输出「首页 / 技法 / 分组 / 主菜单 / 子页签」；全部 hash 由 `routeHash` 生成，禁止手写字符串（门禁：`result-breadcrumb` 字面量只允许出现在 `renderers/result-shell/` 内）。
- **工具条**：迁移 kind 一律由 `ResultShell.tools` 交给 `ResultToolbar`（复制结论 / 导出 TXT / 重算）；面板提供 `onRecalculate` 才可用重算，否则按 `degradeCopy` 三分法（未取数 notFetched / 本版未提供 notProvided / 取数失败 fetchFailed）文字说明；归档按钮（`aiExport.ts`）与 AI 快照共用同一文档构造。
- **加载态**：取数中提示，契约用 `role="status"`；**空态**：取到响应但缺段（文本含「未取数」）；**错误态**：请求/计算失败，契约用 `role="alert"` 直出后端原文。
- **分类**：A=ResultPanel 全屏特判；B=ResultPanel 统一顶舱（result-unified-deck）；C=面板自绘外壳（technique-sub-panel + sub-panel-banner）；D=组合/兜底面板（kinastro 主壳）。表中外壳列只区分 `ResultShell` 与「自绘」。
- **证据口径**：40 行由 `.artifacts/result-shell-scan.mjs` 现读源码生成（输入取 `.artifacts/renderer-dod.json` 的 kind 与面板解析结果 + `adoption.ts` 的迁移集合，不手抄）；「status n · 未取数 m」= `role="status"` 次数 / 「未取数」出现次数；alert 列为 `role="alert"` 次数。
- **面板 file:line 的已知偏差**：calendar / nongli 由 ModuleResults 内的本地 `Calendar` 组件（ModuleResults.tsx:584）渲染外壳，真正带 banner 的面板是 CalendarAlmanacBoard.tsx:552，表中按后者记。

## 2 40 kind 六项现状

| kind | 入口 (file:line) | 面板 (file:line) | 标题 | 工具条 | 加载/空态 | 错误态 | 面包屑 | 外壳 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| astrology | web/src/ResultPanel.tsx:597 | web/src/components/result/AstroResultStudio.tsx:135 | title 属性 | ResultShell.tools | 1/0 | 0 | shell 派生 | ResultShell |
| bazi | web/src/ResultPanel.tsx:615 | web/src/components/result/BaZiResultSection.tsx:25 | title 属性 | ResultShell.tools | 0/0 | 0 | shell 派生 | ResultShell |
| ziwei | web/src/ResultPanel.tsx:631 | web/src/components/result/ZiWeiStudio.tsx:113 | title 属性 | ResultShell.tools | 0/10 | 0 | shell 派生 | ResultShell |
| qimen | web/src/ModuleResults.tsx:768 | web/src/ModuleResults.tsx:561 | 319 | - | 1/1 | 0 | 无 | 自绘 |
| lingqijing | web/src/ModuleResults.tsx:950 | web/src/renderers/LingQiJingBoard.tsx:30 | title 属性 | ResultShell.tools | 1/0 | 1 | shell 派生 | ResultShell |
| taiyi | web/src/ModuleResults.tsx:795 | web/src/renderers/taiyi/TaiYiNativeBoard.tsx:173 | title 属性 | ResultShell.tools | 3/32 | 1 | shell 派生 | ResultShell |
| jinkou | web/src/ModuleResults.tsx:796 | web/src/renderers/JinKouBoard.tsx:23 | title 属性 | ResultShell.tools | 0/0 | 0 | shell 派生 | ResultShell |
| wangji | web/src/ModuleResults.tsx:961 | web/src/renderers/mundane/WangJiBoard.tsx:63 | title 属性 | ResultShell.tools | 1/1 | 0 | shell 派生 | ResultShell |
| wuzhao | web/src/ModuleResults.tsx:969 | web/src/renderers/LiuYaoBoard.tsx:82 | title 属性 | ResultShell.tools | 0/3 | 1 | shell 派生 | ResultShell |
| taixuan | web/src/ModuleResults.tsx:953 | web/src/renderers/mantic/ManticNativeSourcePanel.tsx:188 | title 属性 | ResultShell.tools | 2/5 | 0 | shell 派生 | ResultShell |
| jingjue | web/src/ModuleResults.tsx:953 | web/src/renderers/mantic/ManticNativeSourcePanel.tsx:188 | title 属性 | ResultShell.tools | 2/5 | 0 | shell 派生 | ResultShell |
| shenyishu | web/src/ModuleResults.tsx:953 | web/src/renderers/mantic/ManticNativeSourcePanel.tsx:188 | title 属性 | ResultShell.tools | 2/5 | 0 | shell 派生 | ResultShell |
| shaozi | web/src/ModuleResults.tsx:937 | web/src/renderers/ShuSuanBoard.tsx:84 | title 属性 | ResultShell.tools | 1/7 | 0 | shell 派生 | ResultShell |
| tieban | web/src/ModuleResults.tsx:937 | web/src/renderers/ShuSuanBoard.tsx:84 | title 属性 | ResultShell.tools | 1/7 | 0 | shell 派生 | ResultShell |
| fendjing | web/src/ModuleResults.tsx:937 | web/src/renderers/ShuSuanBoard.tsx:84 | title 属性 | ResultShell.tools | 1/7 | 0 | shell 派生 | ResultShell |
| beiji | web/src/ModuleResults.tsx:937 | web/src/renderers/ShuSuanBoard.tsx:84 | title 属性 | ResultShell.tools | 1/7 | 0 | shell 派生 | ResultShell |
| nanji | web/src/ModuleResults.tsx:937 | web/src/renderers/ShuSuanBoard.tsx:84 | title 属性 | ResultShell.tools | 1/7 | 0 | shell 派生 | ResultShell |
| chunzi | web/src/ModuleResults.tsx:937 | web/src/renderers/ShuSuanBoard.tsx:84 | title 属性 | ResultShell.tools | 1/7 | 0 | shell 派生 | ResultShell |
| xianqin | web/src/ModuleResults.tsx:934 | web/src/renderers/xianqin/XianQinPanel.tsx:288 | title 属性 | ResultShell.tools | 1/6 | 0 | shell 派生 | ResultShell |
| qizhengkin | web/src/ResultPanel.tsx:216 | web/src/renderers/qizheng/QiZhengStudio.tsx:52 | title 属性 | ResultShell.tools | 0/36 | 0 | shell 派生 | ResultShell |
| geomancy | web/src/ModuleResults.tsx:891 | web/src/renderers/mantic/GeoMancyBoard.tsx:57 | title 属性 | ResultShell.tools | 1/3 | 0 | shell 派生 | ResultShell |
| liureng-gods | web/src/ModuleResults.tsx:974 | web/src/renderers/liureng/LiuRenNativeBoard.tsx:51 | title 属性 | ResultShell.tools | 0/16 | 0 | shell 派生 | ResultShell |
| india | web/src/ResultPanel.tsx:274 | web/src/renderers/vedic/VedicStudio.tsx:27 | title 属性 | ResultShell.tools | 1/1 | 0 | shell 派生 | ResultShell |
| germany | web/src/ModuleResults.tsx:812 | web/src/renderers/AuxiliaryChartBoard.tsx:295 | title 属性 | ResultShell.tools | 0/12 | 0 | shell 派生 | ResultShell |
| analysis | web/src/ModuleResults.tsx:962 | web/src/renderers/astro/AstroAnalysisBoard.tsx:71 | title 属性 | ResultShell.tools | 1/2 | 0 | shell 派生 | ResultShell |
| harmonic | web/src/ModuleResults.tsx:760 | web/src/direction/AstroOriginalDerivedPanel.tsx:25 | 无 | - | 5/1 | 2 | 无 | 自绘 |
| draconic | web/src/ModuleResults.tsx:760 | web/src/direction/AstroOriginalDerivedPanel.tsx:25 | 无 | - | 5/1 | 2 | 无 | 自绘 |
| relocation | web/src/ModuleResults.tsx:760 | web/src/direction/AstroOriginalDerivedPanel.tsx:25 | 无 | - | 5/1 | 2 | 无 | 自绘 |
| secondary | web/src/ModuleResults.tsx:756 | web/src/direction/AstroSwissOriginalPanels.tsx:116 | 64 | 66 | 2/0 | 6 | 无 | 自绘 |
| synastry | web/src/ModuleResults.tsx:859 | web/src/renderers/SynastryBoard.tsx:90 | title 属性 | ResultShell.tools | 1/0 | 0 | shell 派生 | ResultShell |
| composite | web/src/ModuleResults.tsx:837 | web/src/renderers/AuxiliaryChartBoard.tsx:295 | title 属性 | ResultShell.tools | 0/12 | 0 | shell 派生 | ResultShell |
| profection | web/src/ModuleResults.tsx:755 | web/src/direction/AstroClassicalDerivedOriginalPanels.tsx:122 | 35 | 77 | 7/0 | 0 | 无 | 自绘 |
| solararc | web/src/ModuleResults.tsx:747 | web/src/direction/AstroTrueSolarArcTransitPanel.tsx:38 | 117 | 121 | 2/0 | 3 | 无 | 自绘 |
| solarreturn | web/src/ModuleResults.tsx:751 | web/src/direction/AstroSolarLunarReturnOriginalPanel.tsx:67 | 185 | 188 | 4/0 | 3 | 无 | 自绘 |
| lunarreturn | web/src/ModuleResults.tsx:753 | web/src/direction/AstroSolarLunarReturnOriginalPanel.tsx:67 | 185 | 188 | 4/0 | 3 | 无 | 自绘 |
| planetaryarc | web/src/ModuleResults.tsx:749 | web/src/direction/AstroPlanetaryArcNativePanel.tsx:27 | 85 | 88 | 3/0 | 3 | 无 | 自绘 |
| zodiacalrelease | web/src/ModuleResults.tsx:758 | web/src/components/result/WesternTimeLordsPanel.tsx:111 | 219 | 222 | 0/0 | 1 | 无 | 自绘 |
| nongli | web/src/ModuleResults.tsx:788 | web/src/ModuleResults.tsx:584 | title 属性 | ResultShell.tools | 1/1 | 0 | shell 派生 | ResultShell |
| calendar | web/src/ModuleResults.tsx:788 | web/src/ModuleResults.tsx:584 | title 属性 | ResultShell.tools | 1/1 | 0 | shell 派生 | ResultShell |
| chart3d | web/src/ModuleResults.tsx:778 | web/src/SpaceChart.tsx:148 | 602 | 633 | 4/19 | 0 | 无 | 自绘 |

## 3 现状小结

- **外壳 28/40**：E12 的 12 个（qizhengkin、india、astrology、bazi、ziwei、taiyi、liureng-gods、calendar、nongli、analysis、wangji、geomancy）+ E13 的 16 个（jinkou、lingqijing、wuzhao、taixuan、jingjue、shenyishu、shaozi、tieban、fendjing、beiji、nanji、chunzi、xianqin、germany、composite、synastry）走 `ResultShell`；余 12 个因渲染出口不在 E13 写域（`renderers/**`）登记为豁免，见 §4。
- **标题 28/40 由壳承载**：迁移 kind 的 `<h1>/<h2>` 已清零（源码扫描门禁），标题统一由 `ResultShell.title`（缺省=菜单名）输出；未迁的 12 个仍自绘 h2/h3（direction/ 8 个、qimen、chart3d、zodiacalrelease 中的自绘行保留在表中「标题」列）。
- **面包屑 28/40**：迁移 kind 全部由 `breadcrumbForKind` 派生（0 处手写字符串）；豁免 12 个暂无（无壳即无挂载点）。
- **工具条 28/40**：迁移 kind 全部 `tools={{ kind }}`；其余 12 个的参数控件仍在上层输入表单或面板内自带按钮（`horosa-pd-toolbar` 等），属未迁面。
- **加载态**：40 个 kind 中 31 个面板含 `role="status"`；仍无 status 的 9 个（bazi、ziwei、jinkou*、wuzhao*、qizhengkin、liureng-gods、germany*、composite*、zodiacalrelease）—— 带 * 者已迁壳，状态由 `ResultShell.state` 的调用方可选提供，当前面板未接，弱网下看不出「在算」。
- **错误态**：仅 12 个 kind 有 `role="alert"`（lingqijing、taiyi、wuzhao、harmonic/draconic/relocation(2)、secondary(6)、solararc(3)、solarreturn(3)、lunarreturn(3)、planetaryarc(3)、zodiacalrelease(1)）；其余 28 个失败时抛给上层统一报错或静默 —— **六项里最大的不一致**，`ResultToolbar` 的复制/导出失败提示是 E13 新增的最小兜底。

## 4 收敛方案（E13 已落地部分）

- **三标准公共件** `web/src/renderers/result-shell/`：
  - `menuMeta.ts`（新增）：菜单/路由 → 标题与面包屑的唯一映射，`kindLabelForKind`、`menuGroupForKind`、`menuMatchForKind`、`breadcrumbForKind`、`safeReadRoute`。
  - `ResultToolbar.tsx`（新增）：复制结论 / 导出 TXT（`platform/aiExport`）/ 重算三动作 + 三分法降级说明 + `role=status|alert` 的行内反馈；`canExport` 才出按钮，否则出「未取数」说明。
  - `ResultShell.tsx`（增强）：board 根顺序=面包屑→banner→toolbar→状态→children；新增 `tools`、`breadcrumb`、`bodyClassName`、`bodyStyle`，`title` 缺省取菜单名；deck/fullscreen 各自插入面包屑与工具条行。
  - `ResultStates.tsx`：三态唯一出口（`正在取数…` / `未取数：该盘结果没有可渲染的数据段。` / 后端原文）。
  - `adoption.ts`：`ADOPTED_KINDS` 28 条 + `EXEMPT_KINDS` 12 条（含 owner 文件与理由）+ `verifyAdoption(files, opts)`；28+12=40 与契约 `rust/horosa-contract/src/lib.rs:253-299` 对齐，既未迁移也未豁免即红。
- **E13 迁移 16 kind**（全部写域内 `web/src/renderers/**`）：jinkou、lingqijing、wuzhao、taixuan/jingjue/shenyishu（ManticNativeSourcePanel 一份壳服务 3 kind）、shaozi/tieban/fendjing/beiji/nanji/chunzi（ShuSuanBoard 一份壳服务 6 kind）、xianqin、germany/composite（AuxiliaryChartBoard）、synastry。
- **豁免 12 kind（写域外，需另开任务扩写域）**：qimen（`web/src/ModuleResults.tsx:561` 本地 `function Qimen`）、chart3d（`web/src/SpaceChart.tsx:148`）、harmonic/draconic/relocation（`direction/AstroOriginalDerivedPanel.tsx:25`）、secondary（`direction/AstroSwissOriginalPanels.tsx:116`）、profection（`direction/AstroClassicalDerivedOriginalPanels.tsx:122`）、solararc（`direction/AstroTrueSolarArcTransitPanel.tsx:38`）、solarreturn/lunarreturn（`direction/AstroSolarLunarReturnOriginalPanel.tsx:67`）、planetaryarc（`direction/AstroPlanetaryArcNativePanel.tsx:27`）、zodiacalrelease（`components/result/WesternTimeLordsPanel.tsx:111`）。
- **后续批次（本任务不做）**：①扩写域后迁上述 12 个（先 direction 8 个）；②把 12 个 kind 的 `role="status"` 换成 `ResultStates`；③失败静默的 28 个 kind 补 `role="alert"`。

## 5 测试与验证

- `web/tests/result-shell.test.tsx`（11 例）：三变体 DOM 契约 —— board 顺序 crumb/banner/toolbar/body、state 例 alert 索引、title 缺省=菜单名、`breadcrumb={false}`/`tools={false}` 关闭、fullscreen 面包屑在 section 内、deck 面包屑是 `container.firstElementChild`。
- `web/tests/result-shell-adoption.test.tsx`（7 例）：`verifyAdoption` 0 错、`ADOPTED_MIN≥28`、`ADOPTED_KINDS+EXEMPT_KINDS≥40`、豁免 owner 文件真实存在且以 `web/src/` 开头、4 条负例（删 `<ResultShell` 标签 / 删 `variant` / 删面板文件 / 追加假 kind）证明防回退会红。
- `web/tests/result-shell-standards.test.tsx`（5 例，源码扫描）：①迁移面板无 `<h1/<h2`；②E13 面板都含 `tools={{…}}` 且工具条用 degradeCopy 三支之一与 `degradeCopy.ts` 三导出；③`result-breadcrumb` 字面量只在 `renderers/result-shell/`；④`aiExportKindLabel = kindLabelForKind` 且 aiExport 不再引 `TECHNIQUE_METADATA`；⑤迁移面板都从 `result-shell/ResultShell` 导入。
- 面板回归：`npx vitest run` 19 个受影响文件（含 liuyao/shusuan/auxiliary-chart/lingqijing/synastry/xianqin/design-workbench/renderer-degrade-cleanup 与三份 shell 测试）= **19 文件 137 测试全过**。
- 验收：`cd web && npx tsc --noEmit`（EXIT 0）；`node scripts/audit/renderer-dod.mjs --write` 重新生成 `2026-10-23-renderer-dod-board.md`（138 行）后 `--check` 输出 `CHECK OK: 8 门全通过，看板未漂移`。

## 6 风险与遗留

1. **豁免占 30%（12/40）**：`EXEMPT_KINDS` 的 owner 是硬编码路径，一旦扩写域把某面板迁走，必须同步删豁免并把 kind 移入 `ADOPTED_KINDS`，否则 `verifyAdoption` 会报「既未迁移也未豁免」/「已迁移仍在豁免」。
2. **deck 变体的面包屑是兄弟节点**：`variant="deck"` 不在外层包 section，面包屑只能作为 `container.firstElementChild` 挂载，若上游给 deck 面板加了包裹容器会打断该测试与布局。
3. **标题依赖菜单表覆盖**：`kindLabelForKind` 对不在 30 主菜单里的 13 个 kind（analysis/harmonic/draconic/relocation/secondary/composite/profection/solararc/solarreturn/lunarreturn/planetaryarc/zodiacalrelease/nongli）回落到 `TECHNIQUE_METADATA[kind].name`，两条真值源仍未合并。
4. **状态语义仍混**：9 个 kind 无 `role="status"`、28 个无 `role="alert"`；`ResultStates` 与 `ResultToolbar` 已就绪但未全量替换，失败静默的 kind 仍是可用性缺口。
5. **工具条能力上限**：`ResultToolbar` 只在面板传 `chart`/`conclusionText` 时可导出，28 个迁移 kind 里多数未接 `onRecalculate`，重算是「本版未提供」文案而非真按钮。
6. **calendar/nongli 双入口**：ModuleResults 本地 `Calendar`（ModuleResults.tsx:584 起）与 CalendarAlmanacBoard 各一套外壳/状态文案，换壳只统一了后者，前者仍是遗留。
7. **B 类 deck 是整段 JSX 转 props**：等价性靠既有 ResultPanel 测试与类名锁定，后续改 deck 结构必须同步 `ResultShell`，否则 astrology/bazi/ziwei 一起漂移。

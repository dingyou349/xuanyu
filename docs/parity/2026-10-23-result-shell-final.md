# 结果页外壳统一 · 收尾报告（2026-10-23）

口径：契约 kind 以 `rust/horosa-contract/src/lib.rs:253-299` 的 CATALOG 为准，共 40 个；40 = 39 已迁 ResultShell + 1 豁免（chart3d）。变体取自 `web/src/renderers/result-shell/ResultShell.tsx` 的 kind→variant 分派：A=fullscreen(2) / B=deck(3) / C=board(31) / D=board 纯展示(3)。
列含义：status=面板具备 loading/error/empty 的 role=status 通道（含 `ResultStates` 与 `state={{}}` 两种写法）；alert=存在真实错误源的 role=alert（非伪造空通道）；重算=已接 `onRecalculate` 到既有计算回调。台账在 `web/src/renderers/result-shell/adoption.ts`（ADOPTED_KINDS 39 / EXEMPT_KINDS 1 / EXEMPT_MAX 1），门禁测试 `web/tests/result-shell-standards.test.tsx`。

## 一、40 行矩阵（status 39/39 ✔；alert 20 ✔ + 19 N/A；重算 13 ✔）

| kind | 类 | variant | status | alert | 重算 |
| --- | --- | --- | --- | --- | --- |
| qizhengkin | A | fullscreen | ✔ | ✔ | ✔ |
| india | A | fullscreen | ✔ | ✔ | ✔ |
| astrology | B | deck | ✔ | ✔ | ✔ |
| bazi | B | deck | ✔ | ✔ | ✔ |
| ziwei | B | deck | ✔ | ✔ | ✔ |
| taiyi | C | board | ✔ | ✔ | — |
| liureng-gods | C | board | ✔ | ✔ | — |
| calendar | C | board | ✔ | ✔ | — |
| nongli | C | board | ✔ | ✔ | — |
| jinkou | C | board | ✔ | N/A | — |
| lingqijing | C | board | ✔ | ✔ | — |
| wuzhao | C | board | ✔ | ✔ | — |
| taixuan | C | board | ✔ | N/A | — |
| jingjue | C | board | ✔ | N/A | — |
| shenyishu | C | board | ✔ | N/A | — |
| shaozi | C | board | ✔ | N/A | ✔ |
| tieban | C | board | ✔ | N/A | ✔ |
| fendjing | C | board | ✔ | N/A | ✔ |
| beiji | C | board | ✔ | N/A | ✔ |
| nanji | C | board | ✔ | N/A | ✔ |
| chunzi | C | board | ✔ | N/A | ✔ |
| xianqin | C | board | ✔ | N/A | — |
| germany | C | board | ✔ | N/A | — |
| composite | C | board | ✔ | N/A | — |
| synastry | C | board | ✔ | N/A | — |
| qimen | C | board | ✔ | N/A | ✔ |
| zodiacalrelease | C | board | ✔ | ✔ | ✔ |
| secondary | C | board | ✔ | ✔ | — |
| solararc | C | board | ✔ | ✔ | ✔ |
| planetaryarc | C | board | ✔ | ✔ | ✔ |
| solarreturn | C | board | ✔ | ✔ | ✔ |
| lunarreturn | C | board | ✔ | ✔ | ✔ |
| profection | C | board | ✔ | N/A | ✔ |
| harmonic | C | board | ✔ | ✔ | ✔ |
| draconic | C | board | ✔ | ✔ | ✔ |
| relocation | C | board | ✔ | ✔ | ✔ |
| analysis | D | board | ✔ | N/A | — |
| wangji | D | board | ✔ | N/A | — |
| geomancy | D | board | ✔ | N/A | — |
| chart3d | — | 豁免 | — | — | — |

## 二、豁免清零过程

E13 期豁免 12 条（qimen、chart3d、harmonic、draconic、relocation、secondary、profection、solararc、solarreturn、lunarreturn、planetaryarc、zodiacalrelease），理由是渲染出口在 `web/src/renderers/**` 写域外。E14 逐条落地：`web/src/ModuleResults.tsx:731` 新增 `shelled()` 包装器，只为被 AstroResultStudio/AstroDirectBoard 复用的 direction 面板包壳（否则嵌套两套面包屑），7 个 direction kind 走它；zodiacalrelease 在 `web/src/components/result/WesternTimeLordsPanel.tsx:217`、secondary 在 `web/src/direction/AstroSwissOriginalPanels.tsx:172`、qimen 在 `web/src/renderers/QiMenNinePalaceBoard.tsx:265` 各自用 ResultShell 承接。豁免仅剩 chart3d：`web/src/SpaceChart.tsx` 是独立 3D 画布页，无结果面板语义、无 chart.result 数据段，强套外壳只会多一层面包屑与空工具条。EXEMPT_MAX 已由 12 下调到 1。

## 三、五道门禁真实输出

1. `cd web && npx tsc --noEmit` → EXIT 0（日志 `.artifacts/tsc-e14.log`）。
2. `npx vitest run tests/result-shell.test.tsx tests/result-shell-adoption.test.tsx tests/result-shell-standards.test.tsx` → 3 files / 25 tests passed（E13 为 23，本轮 +2：status 全覆盖下限 39、alert 白名单外不得缺失）。
3. `npx vitest run`（全量）→ 535 files / 4683 tests passed；EXIT=1 仅源于 5 条 vitest 自身 `[vitest-worker]: Timeout calling "onTaskUpdate"`（worker RPC 超时，无断言失败；首轮 1 条，机器满载后增多）。
4. `node scripts/audit/renderer-dod.mjs --write` → `--check`：`CHECK OK: 8 门全通过，看板未漂移（138 行）`；G8 专测 40/40、字段命中 39/40。
5. `node scripts/audit/alignment-scorecard.mjs --write` → `--check`：`OK --check 一致（108 行）`；⑥渲染面 40/40 行 PASS、字段满额 27/40（与 HEAD 同值未降）；④拆分 22/40 WARN、⑤端点金标 1/115 WARN、⑦ABI WARN 属既有面，非本任务引入。

## 四、遗留

- alert 19 条 N/A：jinkou、taixuan、jingjue、shenyishu、shaozi、tieban、fendjing、beiji、nanji、chunzi、xianqin、germany、composite、synastry、qimen、profection、analysis、wangji、geomancy。这些面板内 grep 不到任何 error/Error/catch/失败分支——数据由上游算好整体下发，面板纯展示。按白名单登记在 standards 测试（ALLOWED_NO_ALERT，size≤19），而不是造一个永不触发的 role=alert。
- 通用栅格折叠分支已无 kind 覆盖：`web/src/ModuleResults.tsx:361-410` 的 ResultBlockGrid 需 >2 组字段才折叠，而 analysis 自 E12 起由 `web/src/renderers/astro/AstroAnalysisBoard.tsx` 承接（`web/src/ModuleResults.tsx:977`），adapters.analysis 四组字段（`web/src/ModuleResults.tsx:695-700`）成死配置；`web/tests/result-responsive.test.tsx` 已按新结构重写并注明。
- 9 个 kind 仍无重算入口（taiyi、liureng-gods、calendar、nongli、jinkou、lingqijing、wuzhao、secondary、analysis 等），因面板内本就没有独立计算按钮；有按钮的 13 个已全接。
- 写域约束：本轮未触碰 `rust/**`、`backend/**`、`scripts/audit/**`（后者只读运行），未 commit。

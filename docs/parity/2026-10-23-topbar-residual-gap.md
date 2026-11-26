# 顶栏 33 项对表与残留缺口（E4b）

参考实现：`.data/pc-build-spike/src/components/homepage/PageHeader.js`（下表中 `:NNN` 均指该文件行号）。
我们的实现：`web/src/shell/TopBarActions.tsx`（550 行），经 `web/src/shell/AppShell.tsx:133` 的 `{header}` 插槽注入；接线在 `web/src/App.tsx:1053-1070`。
判定口径：**已有**（1:1 可用）/ **本轮补齐**（本次新增）/ **替代实现**（能力等价但形态不同）/ **部分**（有近似出口，语义不等价）/ **不提供**（无对应能力，附理由）。

## 一、33 项逐条对表

| # | 参考行为（PageHeader.js） | 我们的现状（文件:行号） | 判定 |
|---|---|---|---|
| 1 | :671 主按钮「新命盘」，派发新建命盘动作 | `web/src/shell/TopBarActions.tsx:350-352` → `App.tsx:1062`（`onNewChart={startNewChart}`） | 已有 |
| 2 | :672 主按钮右侧下拉：重算 / 保存 / 打开命盘列表 | `TopBarActions.tsx:353-374`（重算当前 :365-371 / 存为命盘 :372 / 命盘列表 :373） | 已有（文案为「重算当前·存为命盘」） |
| 3 | :680 「当前模块」按钮，点开模块导航 | `TopBarActions.tsx:324-347`（`aria-label="导航：切换技法与页面"` :328，label=当前 `kindLabel` :343）；`App.tsx:1056 onOpenPicker` → `App.tsx:1493-1502 TechniquePicker`；键盘等价物 `App.tsx:287-301`（⌘K / Ctrl+K，输入框内不抢键） | 本轮补齐 |
| 4 | :687 AI 导出下拉（复制 / 导出多格式 / 导出设置） | `TopBarActions.tsx:377-421`：复制判读文本 :399、导出 TXT :400、导出 Word :401、导出 PDF :402、复制全部判读 :411、导出全部 TXT :417；状态回执 :422-426 | 已有且超出（多两条「全部判读」出口） |
| 5 | :690 设置下拉（帮助 / 全局设置 / 会员 / 管理员 / 关于） | `TopBarActions.tsx:477-501`：操作手册 :490、我的设置 :491、全局设置 :494、会员与订单 :498、管理工具 :499（仅 ADMIN，`App.tsx:1069`）、关于星阙 :500 | 已有 |
| 6 | :693 独立「帮助」图标按钮，单击直开帮助 | 无独立图标；入口为设置下拉「操作手册」`TopBarActions.tsx:490` + 页面内帮助入口，落到 `web/src/renderers/help/HelpSheet.tsx`（149 行） | 替代实现 |
| 7 | :701 亮色纸色切换（宣纸 / 素白） | `TopBarActions.tsx:442-475`（`role=menuitemradio` :455-471，`aria-label="外观配色：…"` :460，暗色下禁用并提示 :472-474）；数据源 `web/src/shell/appearance.ts:23 PAPER_TONES`、键 `horosa.paper.tone` :14 | 已有 |
| 8 | :705 昼夜主题切换 | `TopBarActions.tsx:430-440`（`aria-label="切换昼夜外观"` :434，`aria-pressed` :436） | 已有 |
| 9 | :713 账户下拉（登录 / 我的档案 / 退出） | `TopBarActions.tsx:503-539`：未登录「登录 / 注册」:535 + 会员 :536；已登录「我的档案」:529 + 会员 :530 + 退出 :531；仅桌面渲染（:503） | 已有 |
| 10 | :729 帮助弹层底部「知道了」关闭按钮 | `web/src/renderers/help/HelpSheet.tsx:132-134` 只有右上 × 关闭（`aria-label="关闭"`），无底部按钮 | 部分 |
| 11 | :749 AI 导出设置弹窗「取消」 | 无导出设置弹窗（导出即导出，无中间态） | 不提供 |
| 12 | :750 同弹窗「保存」（持久化导出偏好） | 无导出偏好持久化；`localStorage` 里无对应键 | 不提供 |
| 13 | :760 导出格式分段 v1 / v2（新旧导出排版） | 无版本开关；`web/src/platform/aiExport.ts` 单套排版 | 不提供 |
| 14 | :767 导出附截图勾选 | 无 canvas 截图管线；导出为文本 / Word / PDF 文本版 | 不提供 |
| 15 | :778 图例 v2 勾选 | 无图例开关 | 不提供 |
| 16 | :790 技法多选（约 73 项，按域分组 + 搜索） | 无多选；以「复制全部判读 / 导出全部 TXT」覆盖同一诉求（`TopBarActions.tsx:411`、:417 → `web/src/shell/aiExportAll.ts:29 buildAllSnapshotsDocument`） | 替代实现 |
| 17 | :802 技法多选「全选」 | 无 | 不提供 |
| 18 | :803 技法多选「清空」 | 无 | 不提供 |
| 19 | :804 导出偏好「恢复默认」 | 导出无偏好，故无重置项；`GlobalSettingsDialog.tsx:128` 的「恢复默认」只作用于日界点 / 晚子时 / 择日快照 | 不提供 |
| 20 | :817 导出按段落勾选（分段导出） | 整篇导出，无段落级选择 | 不提供 |
| 21 | :843 星曜后天显示「宫位」（showHouse）全局开关 | 无全局开关；宫位显示归各技法自己的参数面板，默认值见 `web/src/renderers/astroSettings/astroSettingsConstants.ts:102,124`（`showHouses: true`） | 不提供（全局） |
| 22 | :850 星曜后天显示「宫主」（showRuler） | 同上，仅快照字段 `web/src/ai/original/predictive/predictiveAiSnapshot.ts:33 showRuler: 1` 有默认值，无用户开关 | 不提供（全局） |
| 23 | :863 占星注释（astroMeaning） | 无该开关；注释文案随技法渲染器内置（`web/src/renderers/AstroWheel.tsx:86` 只读 settings.showHouses） | 不提供 |
| 24 | :878 全局设置弹窗底部「完成」 | `web/src/shell/GlobalSettingsDialog.tsx:92-97`（props）、完成按钮 `data-testid="global-settings-done"` :133；挂载 `TopBarActions.tsx:544` | 本轮补齐 |
| 25 | :886 全局设置·日界点分段（23 点 / 24 点算第二天） | `GlobalSettingsDialog.tsx:145-159`，写入 `globalSetup.dayBoundary`（键 `web/src/shell/globalSettings.ts:31 GLOBAL_SETUP_STORAGE_KEY`、类型 :38、写入 :110 `writeGlobalSettings`）；摘要 :201 | 本轮补齐 |
| 26 | :897 全局设置·时间算法分段（真太阳时等） | 不做全局开关：`timeAlg` 属技法级参数（`web/src/renderers/shusuan/HeluoNativePeriodPanel.tsx:300` 为参数面板证据），全局强推会覆盖用户单技法选择 | 不提供（有理由） |
| 27 | :908 全局设置·晚子时分段（次日 / 今日日干起子时） | `GlobalSettingsDialog.tsx:161-176`，写 `globalSetup.lateZiHourMode` | 本轮补齐 |
| 28 | :919 择日 AI 快照·命中清单上限（10-500，回退 60） | `GlobalSettingsDialog.tsx:179-185`（spinbutton「命中清单最多列出（段）」），夹取在 `globalSettings.ts` 的 `GLOBAL_SETTINGS_LIMITS` | 本轮补齐 |
| 29 | :920 择日 AI 快照·前 N 段附判读树（0-20，回退 3） | `GlobalSettingsDialog.tsx:187-193`（spinbutton「前 N 段附判读树（段）」） | 本轮补齐 |
| 30 | :932 关于弹窗底部「完成」 | `web/src/components/AboutModal.tsx:610-630`（按钮「知悉并关闭」:630） | 已有（文案不同） |
| 31 | :950 关于弹窗·用户协议与隐私政策链接 | `AboutModal.tsx:194`「法律声明与隐私政策」页签、:405「查看完整法律免责与隐私规范 →」、:563「最终用户许可协议与服务条款」——合并为页内页签，无独立外链 | 部分 |
| 32 | :952 关于弹窗·官方下载渠道链接 | `AboutModal.tsx` 内无「下载」字样（全文检索仅 :139 版本号、:593 检查更新文案） | 不提供 |
| 33 | :957 检查更新（拉取版本清单 / 提示升级） | 无桌面桥：`web/src/platform/bridge.ts:70-113 bridgeCall` 白名单仅 `getPlatform / pay / openExternal / archive*`，无 updater 类型；`AboutModal.tsx:593` 仅文案提及 | 不提供 |

## 二、本轮补齐的 5 组能力（含落点）

1. **模块导航按钮 + ⌘K**：`TopBarActions.tsx:324-347`；`hint` 标注快捷键 :329-331；`App.tsx:1056` 注入 `onOpenPicker`，`App.tsx:287-301` 监听 `keydown`（`metaKey||ctrlKey`、排除 `altKey`、`INPUT/TEXTAREA/SELECT/contentEditable` 让键），选中后 `App.tsx:1497-1500 autoStartTechnique`。无 handler 时不渲染空按钮（`TopBarActions.tsx:324`）。
2. **全局设置弹窗 4 项 + 恢复默认 / 完成**：`web/src/shell/GlobalSettingsDialog.tsx`（210 行，`NumberField` :52、footer :120-141、摘要 :201）；状态层 `web/src/shell/globalSettings.ts`（`globalSetup` 键 :31、事件 `horosa:global-settings-changed` :33、读 :96 `readGlobalSettings`、写 :110 `writeGlobalSettings`（未知键合并保留）、重置 :141、摘要 :146；夹取上限 :52 `GLOBAL_SETTINGS_LIMITS`，复用 `web/src/platform/zeri/zeriSnapshotPrefs.js` 常量）。入口 `TopBarActions.tsx:492-497`。
3. **复制全部判读**：`TopBarActions.tsx:409-414`（`run(() => void copyEverySnapshot())`）→ `web/src/shell/aiExportAll.ts:56 copyAllSnapshots`；0 快照只提示（`TopBarActions.tsx:302-305` 同款分支）。
4. **导出全部 TXT**：`TopBarActions.tsx:415-420` → `aiExportAll.ts:64 downloadAllSnapshots`（文件名 `星阙-全部判读-YYYYMMDD-HHmm.txt`，正文含「快照数量：N 段」，工具函数 :17 `stamp`、:34 `renderTechniqueSnapshotSection`）；结果回执 `data-testid="topbar-export-status"` :422-426。
5. **设置下拉新入口**：`TopBarActions.tsx:492-497`（「全局设置」+ hint「日界点 · 晚子时 · 择日快照上限」），原 4 项（:490、:491、:498、:499、:500）保持。

## 三、本版不提供的 13 项（判定汇总）

- **AI 导出设置弹窗整套（:749、:750、:760、:767、:778、:802、:803、:804、:817）**：参考实现允许「选技法 / 选格式版本 / 附截图 / 选段落」再导出。本仓导出数据源是**已保存的判读快照**（`web/src/ai/techniqueSnapshots.ts`），不是可重算的实时渲染树，因此没有「选技法批量重排」的语义；截图需 canvas 管线（当前无）。已用「复制全部判读」「导出全部 TXT」覆盖「一次带走多段」的主诉求。
- **星曜后天宫位 / 宫主 / 占星注释（:843、:850、:863）**：这三项在参考实现是全局渲染开关；本仓对应能力落在技法的 result 参数面板（`astroSettingsConstants.ts:102,124`、`AstroWheel.tsx:86`），全局开关会与面板状态打架。
- **时间算法（:897）**：`timeAlg` 是技法级参数（`HeluoNativePeriodPanel.tsx:300` 等 141 处 `timeAlg` 引用），全局强制会覆盖用户单技法选择。
- **检查更新 / 官方下载渠道（:957、:952）**：无 updater 桥（`bridge.ts:70-113` 类型白名单不含检查更新），也没有发布清单端点；Web 端由浏览器缓存与站点部署决定版本。

## 四、验证（本轮实测，2026-10-23）

- `cd web && npx tsc --noEmit` → 空日志，`EXIT:0`（改动后重跑一次，含新增测试）。
- `cd web && npx vitest run tests/topbar-actions.test.tsx tests/topbar-residual.test.tsx` → `Test Files 2 passed (2)`、`Tests 18 passed (18)`。
- 回归：`npx vitest run tests/app.test.tsx tests/design-shell.test.tsx tests/design-responsive.test.tsx` → `Test Files 3 passed (3)`、`Tests 16 passed (16)`。
- 新增用例覆盖：导航按钮（回调 / 缺省不渲染）、全局设置四项读写与夹取、`globalSetup` 未知键保留、`GLOBAL_SETTINGS_EVENT` 广播次数、重置回默认、0 快照只提示不写剪贴板、有快照复制全文含 `◆`、导出走 `URL.createObjectURL` + anchor click、合并文档标题与文件名。

## 五、按行取证说明

- 参考实现行号取自 `.data/pc-build-spike/src/components/homepage/PageHeader.js`（33 项：:671、:672、:680、:687、:690、:693、:701、:705、:713、:729、:749、:750、:760、:767、:778、:790、:802、:803、:804、:817、:843、:850、:863、:878、:886、:897、:908、:919、:920、:932、:950、:952、:957）。
- 我们的行号为本轮改动落地后实测（`TopBarActions.tsx` 现 550 行、`App.tsx` 现 1544 行；文件行号会随后续改动漂移，复查时以 `aria-label` / `data-testid` 锚点检索）。
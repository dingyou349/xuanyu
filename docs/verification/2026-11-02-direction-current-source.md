# 星运当前来源与界面有限验证（2026-11-02）

本记录覆盖本次星运工作台的本地离线改动及有限验证。最终联合回归 68 个文件、689 项通过，TypeScript 检查通过；构建结果与环境限制见下文。该结果不代表全部技法逐项参考对照或真实设备验收。

按本次范围，仅处理本地离线流程；云端新保存协议不纳入本次交付或验收。相关 Java、Node 与契约试验修改已从本次改动撤出，留在被忽略的 `.artifacts/deferred-cloud-save/`。

## 改动范围

本次整理星盘的共用外观，将原工作台的常用操作接入全局顶栏，并接通星运中的档案切换。星运入口、档案切换和手动重排由 App 持有的控制器请求完整原生本命盘；可信父盘只作为初始参数来源，技法、保存和 AI 出口使用当前计算。成功计算有独立 `calculationId`，快照与保存草稿按来源约束；重算中或失败时不使用旧结果。

星运进入 AI 时，App 隐藏并保留技法页和工作台，使返回时保留会话；可见性上下文用于关闭附着在页面外层的浮层，返回桌面后工具重新接入顶栏。独立审查本地改动未发现新增 P0–P2 问题；审查结论限于当时检查的范围。

相关设计和计划见[当前来源设计](../superpowers/specs/2026-11-02-direction-current-source-design.md)与[实施计划](../superpowers/plans/2026-11-02-direction-current-source.md)。自动化用例覆盖档案身份、请求先后顺序、重试、往返 AI、快照与保存链，以及星释、波斯向运和行星弧的部分会话状态。部分集成用例使用受控回包或测试替身，这些结果不等同于真实服务和浏览器端到端验证。

## 阶段性自动化回归

最终联合验证之前，以下两批在 `web/` 中使用本地 Vitest 运行，分别为 **7 个文件 69 项**和 **14 个文件 128 项**通过，共 21 个不同文件、197 项。范围包括来源门禁下的刷新返回值、星释会话、运期和快照，以及相关面板回归；不应与其他可能重叠的中途批次相加。

```powershell
node node_modules/vitest/vitest.mjs run --configLoader runner `
  tests/direction-refresh-source-gate.test.tsx tests/direction-balbillus-snapshot-refresh.test.tsx `
  tests/direction-agepoint-v313.test.tsx tests/direction-distributions-v313.test.tsx `
  tests/direction-zr-invalid-source.test.tsx tests/direction-prenatal-v312.test.tsx `
  tests/direction-return-timeline-original.test.tsx

node node_modules/vitest/vitest.mjs run --configLoader runner `
  tests/direction-zr-session-v313.test.tsx tests/direction-zodiacal-release-v312.test.tsx `
  tests/direction-year129-snapshot-refresh.test.tsx tests/direction-yearsystem129-v313.test.tsx `
  tests/direction-decennials-original-windows-golden.test.tsx tests/direction-keypoints-v312.test.tsx `
  tests/direction-lunation-v312.test.tsx tests/direction-lunation-v313.test.tsx `
  tests/direction-planetary-ages-v312.test.tsx tests/direction-balbillus-v313.test.tsx `
  tests/direction-classical-balbillus-triplicity-original-golden.test.tsx `
  tests/direction-timelord-ai-source.test.tsx tests/ai-snapshot-minor.test.ts `
  tests/ai-technique-snapshot-store.test.ts
```

另一次 AI 会话保留专项运行 **1 个文件 7 项通过**，覆盖星释经 AI 往返、AI 中换档、隐藏浮层及桌面工具恢复等场景。测试使用受控原生回包：

```powershell
node node_modules/vitest/vitest.mjs run tests/direction-ai-session-retention.test.tsx
```

## 最终自动化验证

冻结本地实现后的联合回归为 **68 个文件、689 项全部通过**，无跳过或失败，退出码为 0；实际文件数以 Vitest 的 68 个测试文件为准，JSON 中项目汇总的 suite 数不作文件数使用。范围包含所有本次修改或新增的本地测试，以及档案保存、AI 快照和导出等直接相关回归。以下批次与阶段性回归有重叠，不累加测试数。

另行执行 `tests/ai-v312-pair-ui.test.tsx`，2 项通过；该文件较早在并发运行中超过 6000ms 超时，隔离复跑的普通发送场景约 5.3 秒，因此保留其负载敏感限制。既有云 DTO 的本地元数据兼容性测试 `tests/cloud-dto.test.ts` 为 13 项通过，只验证不向现有请求泄漏本地 `calculationId`，不包含云服务或新协议验收。生成产物守卫的 Node 单测 11 项通过。

<details>
<summary>联合回归复现命令（从 web 目录执行）</summary>

```powershell
$taskTests = @(
  'tests/ai-export.test.ts'
  'tests/ai-snapshot-registry.test.tsx'
  'tests/ai-snapshot-zr-panel.test.tsx'
  'tests/ai-snapshot-zr.test.ts'
  'tests/ai-technique-snapshot-prompt.test.ts'
  'tests/ai-technique-snapshot-store.test.ts'
  'tests/ai-v312-pair-context.test.ts'
  'tests/archive-ui-save.test.tsx'
  'tests/astro-classical-panels.test.tsx'
  'tests/astro-wheel-presentation.test.tsx'
  'tests/auxiliary-six-houses-board.test.tsx'
  'tests/babylon-panel.test.tsx'
  'tests/design-responsive.test.tsx'
  'tests/design-workbench.test.tsx'
  'tests/direction-active-profile-direct-calc.test.tsx'
  'tests/direction-agepoint-v313.test.tsx'
  'tests/direction-ai-chart-handoff.test.tsx'
  'tests/direction-ai-session-retention.test.tsx'
  'tests/direction-auto-classical-settings-v313.test.tsx'
  'tests/direction-auto-natal-year-v313.test.tsx'
  'tests/direction-balbillus-snapshot-refresh.test.tsx'
  'tests/direction-classical-balbillus-triplicity-original-golden.test.tsx'
  'tests/direction-current-source-exports.test.ts'
  'tests/direction-decennials-original-windows-golden.test.tsx'
  'tests/direction-display-settings-ui.test.tsx'
  'tests/direction-distributions-v313.test.tsx'
  'tests/direction-ephemeris-navigation.test.tsx'
  'tests/direction-firdaria-ai-source.test.tsx'
  'tests/direction-givenyear-board.test.tsx'
  'tests/direction-legacy-ayanamsa-editor-v313.test.tsx'
  'tests/direction-location-loading-v313.test.tsx'
  'tests/direction-original-three-panels.test.tsx'
  'tests/direction-parent-source-cache.test.tsx'
  'tests/direction-persian-session-v313.test.tsx'
  'tests/direction-planetary-arc-display-v312.test.tsx'
  'tests/direction-prenatal-extra-returns-native.test.tsx'
  'tests/direction-prenatal-v312.test.tsx'
  'tests/direction-primary-swiss-sky-geometry.test.tsx'
  'tests/direction-radix-consumer-v313.test.tsx'
  'tests/direction-radix-controller.test.tsx'
  'tests/direction-radix-native-rebuild.test.tsx'
  'tests/direction-real-natal-guards.test.tsx'
  'tests/direction-reference-wheel-sectors-v313.test.tsx'
  'tests/direction-refresh-source-gate.test.tsx'
  'tests/direction-retained-layout.test.ts'
  'tests/direction-return-display-sync.test.tsx'
  'tests/direction-return-global-options.test.tsx'
  'tests/direction-return-original-double-wheel.test.tsx'
  'tests/direction-return-single-palette-v313.test.tsx'
  'tests/direction-return-tab-persistence.test.tsx'
  'tests/direction-return-timeline-original.test.tsx'
  'tests/direction-snapshot-source.test.ts'
  'tests/direction-solararc-v312.test.tsx'
  'tests/direction-su27.test.tsx'
  'tests/direction-swiss-original-real-ephemeris-progressions.test.tsx'
  'tests/direction-timed-revisit-v313.test.tsx'
  'tests/direction-zodiacal-release-v312.test.tsx'
  'tests/direction-zr-ai-live.test.tsx'
  'tests/direction-zr-invalid-source.test.tsx'
  'tests/direction-zr-session-v313.test.tsx'
  'tests/direction.test.tsx'
  'tests/help-entry-wired.test.tsx'
  'tests/local-archive.test.ts'
  'tests/module-results-wheel-presentation.test.tsx'
  'tests/pc-archive.test.ts'
  'tests/star-workbench-fallback-radix.test.ts'
  'tests/subtabs-strip.test.tsx'
  'tests/workbench-topbar-integration.test.tsx'
)
node node_modules/vitest/vitest.mjs run --configLoader runner @taskTests --maxWorkers=2 `
  --reporter=default --reporter=json --outputFile=../.artifacts/current-source-runtime/offline-final-tests.json
```

</details>

类型检查 `node node_modules/typescript/bin/tsc --noEmit` 退出码为 0。

生产构建在现有正式配置下转换 **4712 个模块**并完成，退出码为 0，用时约 1 分 41 秒。Vite 保留动态/静态导入共用模块及大资源包提示。

常规命令 `node node_modules/vite/bin/vite.js build --configLoader runner --outDir ../.artifacts/direction-current-source-build/final-20261102` 本次失败于 esbuild 删除大 CSS 输入临时文件，Windows 返回 `Access is denied`。单独的 >1 MiB CSS 转换也复现错误，改临时目录仍失败；具体权限、句柄或安全软件原因未确定。

最终成功运行使用忽略目录中的临时 Node 包装器，只让 esbuild 写入随机输入临时文件的操作返回失败，触发库自带的管道输入回退。相同输入仍交给相同 esbuild 服务及 CSS 压缩选项；不修改项目配置、依赖或 ACL。包装器报告拦截 1 次。该结果应理解为使用环境适配后的正式配置构建通过，不能写成原始命令无条件通过：

```powershell
node ../.artifacts/current-source-runtime/build-with-esbuild-pipe.mjs build --configLoader runner `
  --outDir ../.artifacts/direction-current-source-build/final-pipe-20261102
```

包装器与构建产物均在被忽略的 `.artifacts/`，不随仓库提供。包装器仅在启动 Vite 的本进程内替换 `fs.writeFile`：当文件位于 `os.tmpdir()` 且文件名匹配 `^esbuild-[a-f0-9]{64}$` 时，通过原异步回调返回 `EACCES`；其他写入转发原函数。最后导入原 `node_modules/vite/bin/vite.js` 并透传命令行参数。该做法避免创建受影响的输入临时文件，未删除现有文件，也没有关闭压缩。

## 布局探针与实页观察

较早[星释切页会话记录](2026-11-02-zodiacal-release-session.md)中，最终样式的 Chromium 探针因浏览器进程退出而没有结果。后续在本环境重新运行 `node scripts/audit/direction-retained-layout.mjs`，报告无失败：320、390、768、1440px 四种视口均显示当前面板、隐藏保留面板和失效来源面板；320、390、768px 下两个移动切换按钮测得高度均为 44px。1440px 下这两个移动按钮不显示。

该脚本是在 Chromium 中使用项目样式和独立 HTML 夹具测量，不连接实际应用或后端。原始报告位于被忽略的 `.artifacts/direction-retained-layout/report.json`，不保证随仓库提供。

实际应用在 390px 视口的星释就绪截图可见全局顶栏、星盘及运期列表的起始部分，位于被忽略的 `.artifacts/current-source-runtime/mobile-zr-390.jpg`。切换档案时观察到旧结果立即消失且相关按钮禁用；新档案就绪状态曾短暂出现，随后热更新触发重新计算。另存的 `.artifacts/current-source-runtime/profile-switched-zr.jpg` 显示的是加载状态，不能作为最终稳定就绪状态的证据。截图和该次观察不足以证明全部移动交互、稳定完成后的数据或其他视口均正确。

最终代码稳定后，实际桌面页面已显示好友档案的星释运期。选择灵点、展开第一段 L1 并选中 L2 摩羯（1999-08-13），进入 AI 后浏览器返回，界面仍保留该基点、展开和选中状态，桌面工具入口也在顶栏。截图保存在被忽略的 `.artifacts/current-source-runtime/desktop-zr-ai-return.jpg`。该次检查未采集网络请求计数，不能据此独立证明往返零请求；零重复请求由受控集成测试覆盖。

## 本地服务观察

实际页面的 5173 前端仍连接原有 8090 服务。新构建的服务单独在 8095 通过健康检查，真实 `astro.chart` 请求返回 32 个星盘对象；这不代表 5173 已连接新服务。自动策略拒绝停止或替换 8090 服务及新增 5174 前端。参考端 8003、19099、19089 的检查请求均返回 HTTP 200，参考页面已实际打开；这不构成全模块对照通过。

本记录不覆盖全部星运技法的逐选项参考对照、真实手机、原生选择菜单或 Tauri 壳；旧版固定样本对照与其限制仍以[星释切页会话记录](2026-11-02-zodiacal-release-session.md)为准。

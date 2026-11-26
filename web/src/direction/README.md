# 星运目录说明

本目录承载星运工作台及各技法的界面、选项和会话状态。入口
[`AstroDirectBoard.tsx`](AstroDirectBoard.tsx) 由 [`App.tsx`](../App.tsx) 挂载，负责选择技法、传递命盘并协调各面板；具体技法行为放在相应面板及其辅助文件中。

## 当前命盘来源

[`useDirectionRadix.ts`](useDirectionRadix.ts) 由 App 持有，首次进入、切换档案和手动重排均通过原生完整占星计算产生当前本命盘。初始命盘须同时通过出生信息核验与 `initialProfileKey` 档案归属匹配，且只提供参数和标题，计算结果必须重新获取；参数归一化集中在 [`directionRadixParams.ts`](directionRadixParams.ts)。工作台接收该控制器并调用其重排方法，不再自行维护自动盘或手动盘。星运来源的 AI、保存和导出也使用此控制器的就绪结果。

每次请求开始时当前结果和星运快照立即失效；只有当前档案的最新请求可以发布结果。每次成功计算带有独立身份，星运快照读写按该身份校验，以防相同参数重算或旧请求迟到时混用内容。普通模块保留原有快照行为。

星运进入 AI 时，App 隐藏并保留技法页与工作台；可见性上下文关闭页面外层浮层，回到桌面星运后工具重新接入顶栏。离开星运及其 AI 上下文时结束该会话。本次保存范围为本地离线，云端新协议未纳入本次交付。

## 推运切换的完整盘复用

[`directionCalculationCache.ts`](directionCalculationCache.ts) 在当前成功本命的计算代次内，有界复用桌面与手机推运双轮所需的完整原生盘，并合并相同在途请求。仅完整实际参数与方法都相同时命中；换档、重排、离开会话或卸载立即失效，失败与空盘不缓存。聚合推运与普通无代次模块仍走真实请求。首次取盘仍可能需要一秒以上，有限计时见[性能验证记录](../../../docs/verification/2026-11-02-direction-technique-performance.md)。

完整盘的 Rust 装配另省去未被占星响应使用的 91 年八字小运中间计算，公开八字与完整占星返回字段保持原样；原生计时、结果对照和运行版本限制见[首次计算验证](../../../docs/verification/2026-11-02-direction-first-open-performance.md)。

完整排盘返回的本命坐标记录实际请求中的角分或度分秒，控制器发布同一份参数；取整前的档案坐标另作种子来源核验，避免界推运误报不一致。农历计算仅在一次请求内复用相同公历年的历法数据，细节和有限验证见[坐标与农历优化记录](../../../docs/verification/2026-11-02-direction-latitude-and-lunar-reuse.md)。

## 现有分工

- 顶层 `Astro*Panel.tsx`、设置与辅助文件实现各技法；例如
  [`AstroPrimaryDirectionTable.tsx`](AstroPrimaryDirectionTable.tsx) 负责主限表。
- [`components/`](components/) 存放主限表的工具栏、筛选、分页等组件及双盘组件。
- [`panels/`](panels/) 聚合推运、星历与返照面板的导出，由
  [`techniquePanels.tsx`](techniquePanels.tsx) 对外转出。
- [`cities/`](cities/) 存放返照地点选择使用的城市数据、匹配、坐标和时区辅助代码；
  [`ReturnLocationPicker.tsx`](ReturnLocationPicker.tsx) 还会按需加载完整城市数据。

## 黄道星释的数据路径

[`AstroZodiacalReleaseOriginalPanel.tsx`](AstroZodiacalReleaseOriginalPanel.tsx) 管理运期树、基点、盘面和 AI 输出选择；
[`ZodiacalReleaseAiSnapshot.tsx`](ZodiacalReleaseAiSnapshot.tsx) 提供命盘适配与快照接线。
工作台用 [`useRetainedTechniqueSource.ts`](useRetainedTechniqueSource.ts) 保留已访问技法的表单会话，
目前用于星释、波斯向运和行星弧；来源失效时，旧结果和请求不可继续使用。
运期树与快照使用 [`zrSnapshot.ts`](../ai/original/predictive/zrSnapshot.ts) 的共享逻辑，
通过 [`tauriBridge.ts`](../platform/tauriBridge.ts) 请求原生 `western/timing/compute` 的 `zr-level`；整宫盘也由原生接口获取。
快照写入和失效由 [`techniqueSnapshots.ts`](../ai/techniqueSnapshots.ts) 管理。

修改某个技法时优先复用其选项、数据和快照逻辑，让工作台协调面板，避免在其他面板重复实现计算或存储。
相关组件测试位于 [`web/tests/`](../../tests/)，可从
[`direction-zodiacal-release-v312.test.tsx`](../../tests/direction-zodiacal-release-v312.test.tsx) 和
[`direction-zr-session-v313.test.tsx`](../../tests/direction-zr-session-v313.test.tsx) 入手。
对照脚本与有限验证范围分别见 [审计工具](../../../scripts/audit/README.md)和
[验证记录索引](../../../docs/verification/README.md)；记录不代表整个星运模块已完成。

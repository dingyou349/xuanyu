# 非塔罗技法切换时误报“网络计算失败”修复

日期：2026-10-11

## 用户反馈

在统一塔罗单页面后，选择塔罗以外的部分技法时提示“计算失败，请检查网络后重试”。

## 查证结果（实际代码）

1. `web/src-tauri/src/lib.rs` 的 `calculate_chart` 返回 `Result<Value, String>`；`metaphysics_engine.rs::compute_traditional` 对尚未实现的真实算法会返回文字 `Native Rust technique '...' is not yet implemented`，明确不返回虚构结果。
2. Tauri `invoke` 可以将 Rust `Err(String)` 作为 **非 JavaScript Error 对象（字符串）**拒绝 Promise。
3. `web/src/App.tsx` 的表单计算和 `useTechniqueCalculation.ts` 的切换技法计算，以前都采用 `error instanceof Error ? error.message : "计算失败，请检查网络后重试。"`，把这种有效的原生错误吞掉并谎报网络故障。
4. 原生计算确切范围：`astrology/natal`、`bazi`、`ziwei`、`india`、`fenzhi`、`lingqijing`（后两项同时有独立端呈现流程）；`qimen`、`taiyi`、`liuren` 等还有原版 Rust 算法未移植的部分。前端完整技法菜单并不代表每个项目都能原生计算。
5. 此问题不是 `TarotSpreadBoard` 强行接管全部技法请求：`ModuleResults` 仍然按 `chart.kind` 分流，`publicApi` 原生端只调用 Rust。报错原因与显示路径能够从现有代码确定，但缺少用户的具体失败技法、运行日志，**不能判断此次失败属于哪一个具体技法的哪一项参数**。

## 修改

- `tauriBridge.ts`：集中将 Tauri 原生字符串、`message`、`error` 形式的 rejection 转成 `Error`，保留真正失败详情，且不在本地原生出错时静默使用离线演示数据。
- 新增 `techniqueCalculationErrorMessage`：把“原版 Rust 算法尚未实现”改成准确中文提示，明确不是网络故障；其余实际参数、接口或网络报错保留具体原因；未知错误不再宣称网络必然故障。
- `App.tsx`：表单排盘失败也使用此归因器。
- `useTechniqueCalculation.ts`：从塔罗切换其他技法时，使用真实模块标签展示具体失败原因，并补齐 `CLIENT_STANDALONE_MODULES` 的模块查找兜底；独立风水/六爻/节气/灵棋/天文馆不必因模块目录异步初始化暂未完成就失去入口。
- 没有修改既有 Rust 计算逻辑、没有引入模拟计算、没有宣称尚未完成的技法已可原生排盘。

## 验证

- 原生字符串失败、对象型失败、已实现占星/八字/紫微/印度路由、未移植奇门拒绝、独立技法直接切换等 16 个 Vitest 用例通过。
- 既有技法导航与快捷栏 8 个用例通过（为减轻较慢的端到端 UI 载入，单独运行并设置单测 15 秒超时）。
- Rust 单测 `native_traditional_techniques_never_return_fixture_success` 1/1 通过，证明未实现技法仍拒绝返回演示数据。
- 类型检查 `tsc --noEmit` 通过；`vite build` 通过，原有 Vite 大文件分包/混合导入警告仍在。

## 后续

如果用户再次选中某一技法，界面应直接显示真实原因。例如「奇门遁甲」若对应原生算法未移植，就提示“原生 Rust 算法尚未移植完成，目前不能计算；并非网络故障”，而不是“请检查网络”。缺少算法必须继续移植真正的 Rust 原版技法并以星阙原始输出验收；不能通过仅调整前端错误文字伪装成功。
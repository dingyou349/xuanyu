# 后端来源清单专项静态复核

本记录核对原静态映射中缺少测试源的条目，以及曾标为 partial 的 27 个来源锚点。它只登记静态来源、测试文件和具体待复核差异，不是原版等价性或运行结果证明；实现和夹具可能在后续批次变动，重新使用结论前须对当前版本复核。

## 测试源登记

`reference-backend-inventory.json` 使用 `update-backend-inventory-evidence.py --enrich-only` 为六个旧映射追加了已存在的测试文件：Germany 中点 Java/Python、主限推运盘 Java/Python、Java 小限与日弧。附记区分完整来源响应、历史金标和仅检查星体位置的测试；不把测试文件存在误记为已经在本次执行。其他三个原先缺测试源的条目此前已登记。清单目前没有 `identifiedWithoutTestSource`，但这不意味着全部源协议已验证，也不意味着其测试均已运行。

2026-11-17，本代理运行 `python -B -X utf8 -m unittest scripts.tests.test_reference_backend_inventory -v`，4/4 通过；`python -B -X utf8 scripts/audit/reference-backend-inventory.py --check` 退出码 0，核对 258 个锚点（Python 126、Java 132）。该次登记没有改变 `verified` 状态，也没有刷新既有证据哈希。其余实际运行及最后哈希复核由主代理汇总。

## 从源码发现、待来源复录的协议差异

以下是审查时的具体输入和静态推论，不以目录为空或缺报告判断功能缺失。所有示例均需在修复前录制对应真实来源，并在修改后验证完整结果；本代理未运行这些来源或 Cargo 测试。

- **Calc 的 Java/Python 请求不同。** `CalcController` 对坐标转换的 `type` 缺省为 -1，对方位的 `coordType` 缺省为 0；`webcalc.py` 直接读取对应键，缺失返回 `{"err":"param error"}`。目前 `calc/cotrans` 接受 `{"lat":12,"lon":120}` 并按 Java 默认计算。26 条来源样本录制前由 `forwarded()` 做了 Java 参数归一化，不能验证 Python 直接缺省输入。
- **天文馆 Java 白名单与 Python 不同。** `PlanetariumController` 转发 `includeTrails`，但不转发 `trailDays`、`trailStep`、`trails` 或 `includeOuter`；Python `PlanetariumSrv` 支持这些。基础生日请求加 `starLimit:0, includeTrails:1, trailDays:1`，Java 转发后应使用默认 ±45 天，直接 Python 和当前本机计算使用 ±1 天。目前两来源同映射到 `planetarium/state`；既有完整夹具为 Python 直接录制。
- **推运公元纪年类型。** Python `PerChart` 对 `ad` 调用 `int`；Java `PredictiveController` 经 `ConvertUtility.getValueAsInt` 并按值加负日期前缀。`ad:false` 或 `0.0` 都指向公元前；本机共享 `chart_parameters::chart_time` 仅提取整数或整数字符串，以上值按缺省处理。`predict/zr`、`predict/pd` 和 `predict/td` 的计算链使用该函数。可用 `date:"0500/01/01", ad:false` 及 `ad:0.0` 的合成盘做对照。
- **Java 小限与日弧空目标。** `PredictiveController` 传 `datetime:null`，源 Python 调用 `getProfection` / `getSolarArc` 生成 99 年数组；清单所列现有 `astro_predictive_native` 方法走 `target_moment`，缺目标报错。仅日期目标 `datetime:"2026/01/01"` 由源按午夜处理，现有适配需要同时拆出日期与时间。新 Python 平面路由的样本不自动证明 Java 白名单和转换。
- **Germany 嵌套参数。** Java 控制器只转发白名单，Python `GermanyAstroSrv` 的 `PerChart` 消费平铺数据；本机 `germany_flat` 内调用的星盘构造会展开嵌套 `options`。基础盘附 `options:{"zodiacal":1,"siderealAyanamsa":"lahiri"}` 时，静态路径显示参考忽略嵌套、本机底盘会采用恒星黄道；还应核对本机外层虚星计算口径。既有 41 组 Germany 来源样本不覆盖这个例子。
- **主限嵌套参数。** Python `PerChart` 顶层未传 `pdYears` 时默认为 100，Java 控制器仅转发平铺白名单；现有本机 `predict_pd` 支持嵌套 `pd`，且计算归一化会展开 `options`。基础盘仅加 `options:{"pdYears":1}` 应区分工作台便捷协议和原平铺来源语义。
- **测天完整回包。** 审查时现有 `mingother/cetian/ai-mount` 仅产出所需三段，不能作为参考 `CeTianSrv.pan` 的完整 `Result` 协议证明；独立完整入口和来源回归已交由并行批次处理。

此前另发现现代关系盘 Python 根请求古典选项与 Java 类型/公元前转换差异，已交实现批次；历法 Java 宫制转换和超大整数字面量的静态风险由独立复核记录。应分别复录验证，不能借用其他语义入口的金标。

## 其余复核边界

奇门平面入口及皇极典籍、心易、地占目录均有可达的独立实现与完整字段来源测试，不因原标记为 partial 而判定缺失。Chart3D 的 Java/Python 已分入口；七政 Moira、六壬行年、基础八字和 Java 历法样本均记录各自范围。若 Java 录制文件标 `sourceBuildVerified=false`，该文件只能证明所记录运行服务的行为，不能证明 jar 从清单源码构建。256 项相位上限及对无效七政盘的本机校验均为已记录的本机边界，不能声称是原版无限协议的逐字等价。


## 收尾清单复核

最终库存仍为 258 个来源锚点（Python 126、Java 132），200 identified、58 out-of-scope，不自动提升 verified。导入与摘要刷新后，库存工具专项 4/4 和源码漂移检查退出 0；测试收集 2,111 文件、归属问题 0。日志为 `.scratch/backend-technique-completion/final-inventory-tools.log`、`final-inventory-source-check.log`、`final-collection.log`。来源锚点、测试文件存在及静态收集不等于全部运行等价。

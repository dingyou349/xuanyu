# 七政 Moira 原生规则对照

## 来源与实现

本批对照参考工程 Java 的 `QizhengMoiraRuleService`、`MoiraPropRuleEngine` 和 `CivilDateParts`，以及它们实际读取的 `moira_s.prop`。参考源码 SHA-256：

| 来源 | SHA-256 |
| --- | --- |
| `QizhengMoiraRuleService.java` | `e1a1e88f0ceb350b8fbef5323282f6b15bd9b660a8e79b15762d3bc4c732f5e7` |
| `MoiraPropRuleEngine.java` | `98299120e677c8d1b8ab6a7775f0d3b30a11c30cad9c769ff1f0480d4ef917a4` |
| `CivilDateParts.java` | `e2fe70a3f48822c19e3cac3bed5543d5fbf93ae17b5d0ccf7c78a0e22bf34b82` |
| `moira_s.prop` | `21e984d7590b9358c480b9e535dbf4184d50e9d91d7ca9ac37285f6ac31a747c` |
| `QizhengMoiraController.java` | `842aeda35a47bda57f612a1697632dac8a7a9b3fac0482d49a1402cc88a0aaf6` |

仓库中 `rust/horosa-qizheng/resources/moira_s.prop` 与参考资源字节一致。`qizheng_moira::analyze` 现在读取该 UTF-16BE 资源，按原版展开并计算格局 DSL 的规则引用、别名、排斥与排序，并使用命盘及流年数据计算虚实、本命／流年化曜、神煞和星曜状态。原版实际加载 1,997 个属性键和 547 条展开格局规则。盘面度数字样、入垣／升殿／落陷、命宫名称、摘要与快照也按来源调整；固定格局和固定空结果已移除。

接口保持 `analyze(chart_obj: &Value, params: &Value, transit_chart_obj: Option<&Value>, transit_params: Option<&Value>) -> Result<Value, String>`。调用方应遵守参考控制器的请求边界：`chartObj` 必须是对象，非对象的 `params`、`transitChartObj` 和 `transitParams` 视为空对象。HTTP、Tauri 对此边界的校验由主代理在入口批次验证。

## 参考记录与验证

`scripts/backend-moira-oracle/record.py` 和 `BackendMoiraOracleProbe.java` 编译并执行上述**未修改的参考 Java 源码**，优先加载参考资源；输入均为合成命盘，不连接用户数据。完整输入、原版回包及来源哈希记录在 `rust/horosa-qizheng/test-data/backend-moira-original-oracle.json`。Rust 运行时不依赖 Java 或 Python。

124 个原版回包包括 120 组确定性合成盘、空盘、缺星曜、缺农历和根层八字回退；覆盖 60 甲子、命身宫模式、昼夜、冬季、公元前、黄赤坐标、本命与流年变化。样本实际命中 372 个不同规则名；这不是对全部 547 条展开规则每个真假分支的穷举。

`rust/horosa-qizheng/tests/backend-moira-original.rs` 分别逐字段核对盘面、虚实／化曜／神煞、格局及摘要快照，浮点数容差为 1e-9。实现前主代理执行 RED：4 项均失败，分别暴露度数格式、空虚实、固定一条格局及错误摘要。首轮编译修正了一个闭包参数类型推断错误后，主代理执行：

```powershell
$env:CARGO_INCREMENTAL='0'
cargo test --offline -p horosa-qizheng --test backend-moira-original -- --nocapture
```

结果退出码 0，4 项测试全部通过，用时 14.54 秒，覆盖 124 组 Java 原版回包。整个七政 crate 与服务／IPC 入口验证由主代理继续执行，不以本专项结果替代。

## 控制器参数与空盘边界

随后新增 15 个控制器输入，使用有效合成命盘，分别覆盖 `params`、`transitChartObj`、`transitParams` 的缺失、`null`、数组和数字，以及三者同时为非对象。录制器编译运行原版 `QizhengMoiraController`，仅将 `TransData` 的请求和响应存储替换为测试桩；主代理已执行录制，退出码 0，共 139 组，旧 124 组请求与回包均经守护确认未变化。回包确认非对象 `params` 与 `transitParams` 按空对象处理。新增的第 5 项 Rust 核心对照测试尚待主代理运行。

空盘参考样本仍保留原 Java 核心行为：内核使用默认零度并返回规则结果。按本项目真实数据要求，外部 HTTP／RPC 必须另行拒绝缺少有效命度、身度坐标的请求，而非将该内核回退视为成功盘；外部校验和错误响应由主代理实施验证。坐标校验应遵循实际选用顺序：黄仪 `lon` 存在时优先取它，其次其他场景的 `ra`、`lon`，再考虑有效星座与宫内度数；存在但为 `null` 或非有限值不能悄悄回退为零。


## 当前实际 Java HTTP 最终回包

2026-11-17 补录 `cycle-000`、`cycle-060`、`cycle-119` 和 `controller-all-null` 四个旧样例的原输入，直接调用运行参考包 `/qizheng/moira`。清单位于 `scripts/audit/manifests/backend-moira-java-final.json`，通用录制器为 `scripts/audit/record-full-repair-java.mjs`；完整请求、原始响应、解密文本、来源和运行 jar 候选哈希保存在 `rust/horosa-qizheng/test-data/backend-moira-java-final.json.gz`。压缩文件 SHA-256 为 `2ed4ecf2314b30e3c5b7ae1b6371760af1f3cd12ea9100956aefbad44e055892`，内容 SHA-256 为 `cae562312447b69db4833f9e42c3d86e7505725d9b28a9b71affa5877d0ad5d7`。四条均 HTTP 200、ResultCode 0，输入、来源和运行 jar 候选前后未变；每条完整 Result 与原来独立编译源码探针的期望在 1e-9 精度下无差异。

`business_and_observability_endpoints.rs` 校验旧夹具和新实录 SHA、按序 ID、原输入、解密文本及全树，再将四条最终信封分别与 `/api/v1/qizheng/moira` 和 `/api/v1/predict/native` 比较。原来缺月亮的两个星体输入改为明确的 400/INVALID_INPUT 约束，保留无效盘回归；原先有效的独立 Moira 业务测试仍保留。此处使用本项目的严格外部输入边界，不将参考内核的零度回退当作有效盘。

实测 `cargo test --offline -p horosa-service --test ai_qizhengkin_mount_v313 --test business_and_observability_endpoints --test predict_native_secondary_source --no-fail-fast -- --test-threads=1 --nocapture` 退出 0：2、5、2 项全部通过，日志 `.scratch/backend-technique-completion/service-current-qizheng-and-secondary.log`。这四条现在是实际 Java HTTP 最终回包证据；其他 135 条仍按原记录区分源码内核或控制器测试桩，不自动扩充为 HTTP 覆盖。运行 jar 与仓外源码的构建关联仍未确认，`sourceBuildVerified=false` 和 `processArtifactIdentityVerified=false` 均保留。

# 参考技法的共享路由与协议验证

## 范围

这批路由将已实现的领域函数接入同一共享分发层 `horosa_service::reference_techniques`，供版本化 HTTP、`predict/native` 与 Tauri 的本机 RPC 复用。接口的计算结果来自各领域库；路由不生成替代计算结果。注册范围是：

- `calc/azimuth`、`calc/cotrans`；
- `ziwei/luck`、`ziwei/rules`、`common/inversebazi`；
- `astroextra/ashtakoota`、`predict/td`、`planetarium/state`、`cetian/texts`；
- `qizhengelection/pan`、`eclipses`、`azimuthsearch`；
- `qizhengelectionscan/scan`、`explain`、`conditiontypes`；
- `predict/zr`、`predict/pd`、`qimen/pan`、`liureng/runyear`、`qizheng/moira`；
- `chart3d/state`（Java 口径）和 `chart3d/python/state`（Python 口径）。

七政六个入口同时支持 `qizheng/election/{pan,eclipses,azimuth-search,scan,explain,conditiontypes}`。`ziwei/rules`、`cetian/texts`、条件类型以及下文两个 common 资料目录同时提供 GET。路由仅显式注册这些路径，未识别路径保留 404，未授权的 `predict/native` 端点保留 403。请求体和本机参数必须为 JSON 对象。

## 协议边界

版本化 `/api/v1/*` 和已有本机入口使用本项目的 `{ResultCode, Result}` 信封。原 Python 的 `/predict/td`、`/planetarium/state`、`/astroextra/ashtakoota` 成功返回裸结果；本批只声明版本化本机协议，不将其称为原未前缀 Python wire 接口。Java 及其他 Python 入口原始信封及各领域实现的独立参考范围见对应的 `backend-*` 验证记录。

参考 `webqizhengelectionsrv.py` 的三个盘面操作发生异常时返回 HTTP 200、`ResultCode: -1` 和各自的固定失败文本；参考 `webqizhengelectionscansrv.py` 的 scan/explain 返回结构化 `{err, detail}` 时同样使用 `-1`。本批共享 `envelope` 保留上述含义；无效 JSON 或非对象在本机协议入口返回 400。scan 保留原参考的 `ping` 短路。参考 scan/explain 与 ashtakoota 的 `_payload` 先复制请求体再覆盖查询参数，因此相同键以查询参数为准。

版本化直接路由与 `/api/v1/predict/native` 共用 4 个许可，在读取请求体前拒绝超额请求；两者请求体上限分别为 1 MiB 和 8 MiB，读取超时为 15 秒。计算在 `spawn_blocking` 中运行，闭包持有许可直至结束，即使客户端取消等待也不会提前释放。`predict/pd`、`chart3d/state` 和 `chart3d/python/state` 的相位集合超过 256 项会明确拒绝；此上限是本机资源边界，不声称原版有相同限制，也不会静默截断或去重。Tauri 通用入口使用自己的受限后台执行池。

## 独立样本和测试

`rust/horosa-service/src/reference_techniques_tests.rs` 通过真实 Axum router 和 native gateway 请求，对照各领域已有参考源录制文件，分别验证十五个成功结果：

- `rust/horosa-western/test-data/backend-calc-coordinates-original.json`、`backend-term-direction-original.json`、`backend-planetarium-state-original-oracle.json`；
- `rust/astrostudycn/test-data/backend-ziwei-luck-original.json`、`backend-ziwei-rules-original.json`；
- `rust/horosa-bazi/test-data/backend-inverse-bazi-original.json`；
- `rust/horosa-india/test-data/ashtakoota-original.json.gz`；
- `rust/horosa-cnyibu/test-data/backend-cetian-texts-original.json`；
- `rust/horosa-qizheng/test-data/backend-qizheng-state-original-oracle.json`、`backend-qizheng-scan-original.json`。

完整来源路径和哈希、具体天文计算误差及数据边界由这些样本及相应领域报告保存。入口测试逐字段比较结果；天文浮点沿领域测试允许的误差，星图总耗时只要求非负有限值，扫描采样次数允许已记录的最多两点差，其余字段仍比较。测试还覆盖每个入口的非对象拒绝、业务无效输入、目录 GET、七政失败信封、query 覆盖 body、ping、未知入口、体积上限和取消后并发恢复。

## 实际运行结果

生产路由实现前，主代理在主工作区使用现有 `target/` 串行运行：

```powershell
& .scratch/backend-technique-completion/cargo-task.ps1 test --offline -p horosa-service --lib reference_techniques_tests '--' --test-threads=1 --nocapture
```

当时 8 项全部失败，退出码 1：首个计算和目录请求得到 404，阻塞 body 的并发测试也未进入新路由，符合路由尚未注册的预期。随后另加入七政 native 风格别名用例；别名没有单独的实现前 RED 运行记录。

主代理接线后，2026-11-16 以同一命令复跑，退出码 0，9 项测试全部通过，用时 18.05 秒。该次覆盖版本化 HTTP 与 `predict/native` 的十五个来源成功样本、七政同义路径和上述异常、查询及并发边界。Tauri 命令及真实桌面应用运行时仍需单独验证。十五个入口各抽取至少一项来源成功样本不能替代各领域对完整样本集的比较，也不覆盖全部非法类型或所有星历可用范围。

## 八字、资料目录与历法扩展

在首批通过后，新增 `/bazi/birth`、`common/pithy`、`common/naying`、`gua/desc`、`gua/meiyi`、`wangji/classic`、`wangji/xinyi`、`geomancy/catalog` 的入口测试与共享分发。八字和资料分别使用 `backend-bazi-birth-original.json.gz` 的原 Java 运行回包，以及 `backend-reference-catalogues-original.json.gz` 的 Java/Python 运行回包。主代理先运行相同的路由测试命令，退出码 1，13 项中原先 9 项通过、新增 4 项因新入口 404 失败；接线后在含历法待接线测试的 16 项运行中，这 13 项全部通过。两项不接受参数的 Java 资料目录允许 GET；地占目录源代码先合并 query 再合并 body，冲突时 body 优先。心易计算失败保留 HTTP 200、`ResultCode: -1`；卦资料缺参及错误类型在本机入口使用项目的 400 错误结构，而原 Java 分别有 810001/9999 错误码及 HTTP 500。

历法入口测试分别引用 `calendar-reference-original.json` 的三个 Python 源录制结果和 `calendar-java-reference-candidate.json` 的三个 Java 运行时结果。Java 候选样本的 `sourceBuildVerified` 为 false，尚不能证明运行字节码与指定源码完全一致。两者的年节气结果形状不同；Java 使用 `jieqi/year`，Python 年表使用 `jieqi/python/year`，Python 出生与农历使用 `jieqi/birth`、`jieqi/nongli` 和明确的 `jieqi/python/*` 同义入口。历法接线前主代理运行上述命令，16 项中前述 13 项通过，新增 3 项因路由 404 失败，退出码 1。

## 七个后续入口及最终专项

后续七个端点的版本化 HTTP 和 `predict/native` 分别比较真实来源或已标明候选的完整回包：黄道释放、主限、奇门、六壬行年、七政 Moira，以及 Python/Java 两种 3D 星盘。Java 3D 运行样本与指定源码的构建身份未确认，不能当成源码构建证明。领域来源、原始请求和各自局限分别记录在 `backend-zodiacal-release.md`、`backend-qimen-reference.md`、`backend-liureng-runyear.md`、`backend-qizheng-moira.md`、`backend-pd-*` 和 `backend-chart3d-*` 中。

2026-11-16 主代理按上述路由命令完成最终串行复跑：**21 项通过、退出码 0，用时 69.8 秒**。这次包含七个后续入口的来源对照、上述并发共享、请求体超时和相位上限；不是全仓验证。Tauri native command wrapper 的独立专项 **8 项通过、退出码 0，用时 0.23 秒**，涵盖共享分发、参数和工作线程限额，但不等于真实桌面应用打包或设备运行；真实 TCP 与持续服务的端到端验证仍待总验收。

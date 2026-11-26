# 七政择日分钟扫描与逐叶解释

## 来源与接口

对照只读参考工程 `astropy/astrostudy/qizheng_election_scan.py`、`election_scan.py`、`election_scan_kernel.py` 与 `astropy/websrv/webqizhengelectionscansrv.py`。具体版本及十个相关源码和守卫的 SHA-256 均记录在 `rust/horosa-qizheng/test-data/backend-qizheng-scan-original.json` 的 `meta.sourceHashes`。核心扫描文件当前哈希为 `cf032f03a760677a80940ff3a9d00b9079681f1b231670f7c9b8226458928517`，参考服务外壳哈希为 `c0fbc0d6d70d824604aeacdc236bb52adaa33af2518279eb5b9575ac052ff897`。

`horosa-qizheng/src/qizheng_scan_api.rs` 提供 `conditiontypes() -> Value`、`scan(&Value) -> Value`、`explain(&Value) -> Value`，返回参考服务的 `Result` 内容；调用方依有无 `err` 包装 `{ResultCode, Result}`。扫描接收 `startDate`、`startTime`、`endDate`、`endTime`、`zone`、坐标及条件树，正常返回分钟对齐的 `intervals`、`truncated` 和 `stats`；解释接收本地 `t` 并返回 `tree`。旧 JD 输入的 `qizheng_election_dynamic` 返回形态保留。此模块不运行 Python 代理：复用 Rust 区间内核、真实 Swiss 会话、原版表和民用历。

参考 `QizhengScanContext` 的宿界开关仅实现 2、3。数值 `0` 因 Python `or 2` 回退到 2，数值 `1` 与字符串 `"0"` 返回 `invalid_conditions`；不声称存在独立的 0 或 1 算法。支持 11 个原版叶类型、`all`/`any`/`not`/`xor`、最多 93 天和最多 1000 个输出真区间。旧的 24 叶人为限制已移除，深度超过 32 或单组超过 128 个子节点仍为本机防护限制，与参考端不同。

日期按 1582-10-15 起格里历、此前儒略历和历史纪年转换，拒绝公元 0 年和改历缺口。固定偏移支持小时与分钟；显式空 `zone` 时参考端的民用日期显示按 UTC，而采样与分钟栅格的帮助函数默认 +08，本实现分别处理。节点、月孛、焦伏角与字符串参数遵循已录制的参考分支。星历缺失时拒绝降级，按原服务返回 `internal`，不会制造成功结果。旧 JD 1500000–3000000 限制已移除，实际可计算范围由打包 Swiss 数据决定。

## 独立参考记录

`scripts/backend-qizheng-scan-record-oracle.py` 从原始参考路径直接导入未修改的扫描、历法、真实坐标守卫和 `pyswisseph 2.10.03`，产出 `backend-qizheng-scan-original.json`；没有替换扫描函数或天文结果。重录需保留参考路径、项目 `.artifacts/qizheng-original-python` 中的现有 wheel，以及参考 flatlib 和星历文件。录制 68 组真实扫描（54 成功、14 原版结构化错误）、29 组解释，以及星历缺失、解释求值异常和无效上下文的单独来源记录。实际覆盖 11 条件在宿界 2/3、四类组、输入模式 0/1/2/3、数值和字符串形态、昼夜及上升宫、不同偏移、儒略历闰日、1582 改历、公元前、扩展年份、跨度精确 93 天和超限一秒。

年限抽样时，参考 Swiss 的 `get_current_file_data(0)` 分别指向 `seplm30.se1`、`seplm12.se1`、`sepl_18.se1`、`sepl_48.se1`、`sepl_96.se1`；这些文件和本机 `web/src-tauri/resources/ephe/` 对应文件 SHA-256 一致。另比对 `seplm06.se1`、`sepl_12.se1`、`semo_18.se1` 也一致。`-20000` 的参考 Swiss 实际因缺少 `seplm204.se1` 抛异常；参考服务捕获异常作为失败，而非用近似成功替代。

## 验证与剩余范围

新增测试逐行比较分钟结果、截断和宿界，解释树及结构化错误精确对照。参考与本机 `evalPoints` 在已验证输出一致的情况下容许最多 2 个采样点差，沿用先前 206 组原版 Swiss 金标记录的浮点二分采样差；该计数不被改写为参考值。既有区间、瞬时判定、解释、分钟行与 206 组 Swiss 全链金标继续保留。

主代理串行执行以下命令，`CARGO_INCREMENTAL=0`，工作区 clang-cl 工具链与现有 `target/`：

```powershell
& .scratch/backend-technique-completion/cargo-task.ps1 test --offline -p horosa-qizheng --no-fail-fast '--' --test-threads=1 --nocapture
```

解释求值异常回归加入前的实测结果：退出码 0，41 项单元测试及 5 项集成测试通过，文档测试 0 项。新增异常分支已实测 RED；修复后的最终复跑由主代理队列执行，结果以本次交接记录为准。

HTTP、本机 RPC/Tauri 注册及入口级端到端测试由主代理完成，本报告不宣称其已接入。参考侧全部极端输入、超大条件树和缺失星历的每一种异常未穷举；测试覆盖不能证明任意时刻和星历数据均可用。

## 最终原生复跑

2026-11-16 主代理串行运行完整 `cargo test --offline -p horosa-qizheng --no-fail-fast -- --test-threads=1 --nocapture`，包括最后的解释异常修复：42 项单元测试、5 项盘面集成测试全部通过，退出码 0。HTTP/Tauri 入口验证继续单独跟踪。

## 参数结构和原版真值补充

独立复核发现条件 `params` 为 `[]`、`""`、`false` 或数字 `0` 时，原版以空字典求值，而 Rust 扫描写入内部区间时会 panic，可能连带污染 Swiss 会话锁。另有真值参数和字符串零角度被错误套用默认值的问题。新增录制调用未修改的原版函数，覆盖 25 种参数结构（包括可选参数、必填参数、嵌套组和短路）及 40 组条件值、焦伏角的扫描和解释。发生未捕获异常的样例同时记录原始异常及参考服务外壳的错误结果。

新测试对公开扫描和解释接口使用 `catch_unwind`，并与真实参考结果精确比较；它用于验证本机逻辑不会触发 panic，而非在生产请求中捕获 panic。主代理在修复前实测参数 `[]` 导致 panic、`day_night.value=true` 把参考空区间错误算成全天窗，均已观察到 RED。修复后允许空值回退、保留非空非对象按原版阶段报错、匹配 Python 真值和字符串 `"0"` 的角度语义。主代理串行运行完整 `horosa-qizheng` 包测试，44 项单元测试及 5 项盘面集成测试通过、退出码 0；以上结果发生在无方向度分坐标的新增回归之前。

后续独立复核又确认参考 `flatlib.geopos.toFloat` 将无方向坐标交给 `flatlib.angle.strSlist`，接受 `26:04`、`-26:04:10` 这类度分秒；参考 `flatlib-ctrad2/flatlib/angle.py` 的 SHA-256 为 `f180be086fc155c19124c21aa3cfec191d9ea68c4a4cbe92ac4fa7c205d3b8b2`。补充录制 5 例无方向坐标的成功、越界和畸形结果。修复前主代理实跑 RED：`26:04` 被错误标记为无法解析。现按参考的整数分段和符号规则解析，并返回原版范围错误格式。

本次最终工作区输入下，主代理使用上述离线串行命令完成完整 `horosa-qizheng` 复跑，退出码 0；45 项单元测试全部通过（2.83 秒），5 项盘面集成测试全部通过（0.83 秒）。这轮包含参数结构、真值、字符串零角度和无方向度分秒回归。

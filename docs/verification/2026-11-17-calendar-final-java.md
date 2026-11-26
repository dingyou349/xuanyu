# 月历最终 Java 回包与批量缓存

2026-11-17 使用旧月历金标全部 24 个原始请求，经现有公共参数映射，实际调用当前运行包的 Java `/calendar/month`。完整原始密文、解码信封、输入与源码/运行包散列见 `rust/horosa-contract/test-data/backend-calendar-final-java.json.gz`；录制输入清单为 `scripts/audit/manifests/backend-calendar-final-java.json`。录制器 `scripts/audit/record-full-repair-java.mjs` 不读取本机结果作为期望，没有修改参考源码、清理缓存或重启参考服务。

24/24 HTTP 200、ResultCode 0，录制完整，输入、源码和运行包在录制前后未变。当前最终 Result 与旧金标全部 24 例**逐字段零差异**。这是 Java 直连回包，未执行已经退役的旧 PC BFF 宿主；`sourceBuildVerified=false` 和 `processArtifactIdentityVerified=false`，运行包与所列源码的构建关联仍未证实。

| 文件 | SHA-256 |
| --- | --- |
| 旧 `calendar.json.gz` | `f94dd23e08d5b0196803012f3243f637890a03c5ab24a547ea023b02b1ff39c6` |
| 当前完整 Java 录制 | `5fa9c3d12417df8bfd3f9b7a307b954efcadd446377fbad6873a8146d74c2914` |
| 完整输入清单 | `bd8d0c7abc5523b8c748d02f110292d0b545a4bcf8226dec584d35bf25235572` |

## 原因和修复

参考 `CalendarHelper.getMonthDays` 分别为正序 38 日、倒序 6 日建立独立 `NongliBatchContext`。`NongliHelper.getNongLi` 从真实太阳时加一天再递归计算，会再次应用太阳时校正，并将原始农历日记录写入按日期和时区建立的缓存。后续同日读取会覆盖 birth、jdn、日柱和时柱，但保留首次缓存的星期、交节天数和用事等字段。

此前本机逐日独立计算，遗漏了缓存和预取顺序。修复前，两个入口的完整对照均在 b21 的 `days/35/dayOfWeek` 实际失败（参考 6、本机 0）；旧表另有 b22、b23 的同类差异。新增批次上下文保留原始日字段及其纯派生值，重现月末递归的完整返回与日柱覆盖行为，两个序列独立缓存；旧契约的换日选项也按 `CalendarHelper` 显式使用 false。极端地点使递归不能前进时返回明确计算错误，避免递归耗尽栈。

当前 `NongliBatch` 只用于两条月历入口，不改变单次农历、八字或其他计算入口。旧金标没有重录，没有按用例 ID 或日期硬编码结果。

## 测试生命周期与实际执行

`rust/horosa-contract/tests/calendar_reference_api.rs` 固定新旧 SHA，逐一校验 24 个 ID、原始请求、HTTP 状态、完整最终 Result，再从 Java 兼容 API 与旧工作台契约分别严格比较全部键、数组长度、顺序和数值。仅将数值相同的 JSON 形式（如 1 与 1.0）视为相等，没有数值容差或字段例外。

- 修复前：退出 101，两个完整结果用例均失败，日志 `calendar-final-java-red-3.log`；最初来源身份断言的整数/小数形式错误另存 `calendar-final-java-red.log`，不计为产品失败证据。
- 修复后：完整月历套件退出 0，17/17 通过，测试耗时 130.67 秒，另编译 13.29 秒；覆盖 24 例双入口、公元前、历法改革、Java 类型转换、Python 年表及选定盘。日志 `calendar-final-java-green.log`。

原活动例外登记已按原字节和 SHA 归档到 `docs/testing/archive/calendar-weekday-anomalies/`。contract、BFF、C ABI 的登记调用及字段跳过参数一并删除，所有月历字段恢复正常比较。后续入口验证记录追加于下方；上述领域专项不代替真实 HTTP、WebView IPC 或完整 workspace 验收。


## 修复后实际运行

| 范围 | 结果 | 日志（`.scratch/backend-technique-completion/`） |
| --- | --- | --- |
| 两个月历入口修复前完整对照 | 退出 101，0/2；均在同一个来源星期字段实际失败 | `calendar-final-java-red-3.log` |
| calendar reference API 完整能力 | 退出 0，17/17，130.67 秒；包含两入口全部 24 份最终 Result，以及改革、公元前和参数转换回归 | `calendar-final-java-green.log` |
| contract 月历旧金标 | 退出 0，1/1，24/24 完整结果，53.97 秒 | `calendar-contract-no-exceptions-green.log` |
| C ABI 定向月历及协议 | 退出 0，4/4，24/24 金标并核对 ABI/library 字节，112.23 秒 | `calendar-abi-no-exceptions-green.log` |
| BFF 定向月历及比较器/负例 | 退出 0，4/4，24/24、3/3 负例拒绝，53.09 秒 | `calendar-bff-no-exceptions-green-2.log` |

旧例外文件按原字节及 SHA 归档到 `docs/testing/archive/calendar-weekday-anomalies/`，契约、BFF、C ABI 均已移除登记和字段跳过参数。退役的是维护三条例外的自检，两套完整最终回包比较接替其边界覆盖。移除时一次误删同文件后续辅助函数和负例，导致 BFF 编译错误；恢复其原始实现后才得到上述 4/4，不将第一次编译错误计作运行完成。

服务已按原端口 8090、18091 配对停服、复用 `target/` 重建并恢复。第一次重建被 Windows PowerShell 的原生 stderr 错误处理打断，finally 已恢复旧服务；改为保留原生退出码和独立 stdout/stderr 后构建退出 0，实际编译 8.32 秒。新实例分别为 11652、43560，程序 SHA-256 为 `157457f5d6c54f6238cc1ddba5f3e03fa20e1b14c49572221ec1b9dbfdfa0112`。这些是本次进程快照，后续使用前须重新核对身份。实际 TCP 全树对照另记，不由构建成功推断。


## 新程序的真实 HTTP 对照

`check-backend-techniques-tcp.py` 钉死本文件的新旧夹具 SHA、全部 24 个 ID 和输入，在当前 8090 实例上分别调用直接月历、统一网关和旧 BFF：三组各 24/24 通过。数值按数学值精确比较，无容差；保留完整键、数组长度、身份及顺序。BFF 只排除原先约定的 `calculatedAt` 和 `coreVersion`，没有星期字段例外。机器报告保留实际请求、完整回包及比较路径。

包含其他协议与玄学史的本次总数为 128/128，退出 0，日志与机器报告为 `.scratch/backend-technique-completion/final-tcp-calendar.log`、`final-tcp-calendar-report.json`。运行前后 PID、启动时间和程序摘要一致；另一次 `reference-final` 61/61 已在同一程序版本上通过，属于其他最终回包的相邻回归，不增加这 24 个独立月历输入的数量。

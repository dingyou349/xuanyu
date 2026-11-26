# 参考端最终 HTTP 回包录制

本批建立实际运行端的对照资料，不代表产品回归已经通过。参考浏览器 `http://127.0.0.1:8004/#/` 的已发生资源请求包含 `http://127.0.0.1:9999/chart`；运行链、缓存与产物身份边界见 [运行链核对](2026-11-17-reference-runtime-route.md)。没有重启、清空缓存或修改参考服务。

## 录制与完整性

录制器为 `scripts/audit/record-reference-final-backend.mjs`。先运行 `--manifest`，确认计划为 25 条，再运行：

```powershell
node scripts/audit/record-reference-final-backend.mjs --output rust/horosa-contract/test-data/reference-final-jdn-pc-analysis-astrology.jsonl
```

2026-11-16 18:46 UTC 完成，进程退出 0；计划、开始、收到响应、成功解码均为 25，传输及解码错误为 0，录制前后源码与候选产物快照未变。23 条响应状态为 200，另两条 JDN 原版错误状态为 500；错误响应完整保留，不能称为 25 条成功业务结果。

JSONL 的 SHA-256 为 `2c4beb72aaf8eefe87434f1ca1b66164aa0855a56e76ea3081e3f8fd04661701`。逐例保留原请求、发送体、请求前检查点、状态与非敏感响应头、原始响应字节及其摘要、完整解码原文和 JSON、完成记录。签名及凭据不落盘。`decodedText` 保留数字原文，便捷的 `decodedJson` 不能证明超过 JavaScript 安全整数范围的精确值。

## 实际范围

| 请求组 | 数量 | 来源及边界 |
| --- | --- | --- |
| JDN | 13 | 实际 `/jdn/date` 和 `/jdn/num`，包含数字文本、大小写、查询参数、改革日、缺省时间、错误日期与时区 |
| analysis | 9 | 将旧 PC 测试的原始 `params` 直发实际 `/astroextra/analysis`；这是最终 Java payload，不是参考 PC operation 包装器回包 |
| astrology | 3 | 三条原历史 BFF 输入经已核对的参数映射发送实际 `/chart`；该路径也是参考 UI 消费的后端入口 |

`sourceBuildVerified=false` 与 `processArtifactIdentityVerified=false` 保留在 manifest：已记录候选 jar、源码与旧输入的哈希，尚未证明进程实际加载字节与该源码构建完全对应。这不否定对当前实际服务回包的观察，也不能提升为源码构建证明。Java 已启用本地缓存；录制未改变缓存策略。

## 补充录制：本命全套与历史占星

在同一运行链上，使用现有录制器分别核对原本命夹具的 25 个输入，以及历史占星夹具的 14 个输入。每组均先查看 manifest，再串行录制到新的文件：

```powershell
node scripts/audit/record-reference-final-backend.mjs --suite astrology-all --manifest
node scripts/audit/record-reference-final-backend.mjs --suite astrology-all --output rust/horosa-contract/test-data/reference-final-astrology-all.jsonl
node scripts/audit/record-reference-final-backend.mjs --suite historical-astrology-all --manifest
node scripts/audit/record-reference-final-backend.mjs --suite historical-astrology-all --output rust/horosa-contract/test-data/reference-final-historical-astrology-all.jsonl
```

- `astrology-all` 于 2026-11-16 18:54 UTC 完成，退出码 0。计划、开始、响应、解码均为 25，错误为 0；25 条均为 HTTP 200、`ResultCode=0`。输入按旧本命 fixture 顺序，以逐项核对的 Java 参数请求 `/chart`。
- `historical-astrology-all` 于 2026-11-16 19:07 UTC 完成，退出码 0。计划、开始、响应、解码均为 14，错误为 0；14 条均为 HTTP 200、`ResultCode=0`。其中 12 条来自 BCE 占星 fixture，另两条来自历史共享 fixture 的占星输入。

两组的完成事件均为 `complete: true`，录制前后记录的源码及候选运行包快照一致。补充录制继续保留逐条完整请求、状态、原始响应字节和完整解码原文；下列 gzip 是对应 JSONL 的无损压缩。仓库提交 gzip，提取器和 Rust 守卫直接读取它们；本机未压缩录制保留在原位置，不作为重复产物提交。表中的 JSONL 数值用于校验解压后的原始字节，前述命令是当时实际执行的录制命令。

| 套件及文件 | 字节数 | SHA-256 |
| --- | ---: | --- |
| 本命 JSONL 解压内容 | 40,344,219 | `5190cd83e1f3da44199d0432fa3613efc2df6dbc6f948a50fdea7edde4942137` |
| [本命 JSONL gzip](../../rust/horosa-contract/test-data/reference-final-astrology-all.jsonl.gz) | 15,146,948 | `c8e47cef9a8ff8bf46d4154ff3e98995c07d6cc880fc23b0e258d738f3236bba` |
| 历史占星 JSONL 解压内容 | 22,736,595 | `15069c7b87a21bcf61f53ef196ccec20514b83d4020df51d4bb9c3076b0c3da2` |
| [历史占星 JSONL gzip](../../rust/horosa-contract/test-data/reference-final-historical-astrology-all.jsonl.gz) | 8,479,266 | `fec5d12b373627127ed699b9cd3ad902b4de34958cef48f78408410cbbe187f8` |

历史 BCE 请求保留了原 fixture 记录的 `_su28Rev`。两条历史共享占星请求使用 fixture 保存的完整 `sourceRequest`；原生成器临时使用的缓存修订值未保存，因而不能声称这两条复刻了历史 HTTP 请求的全部字节。本次记录的实际发送体与最终回包是对应这次请求的证据，没有清理缓存或重启服务。

两组 manifest 仍标记 `sourceBuildVerified=false`、`processArtifactIdentityVerified=false`：已记录候选运行包和源码摘要，但尚未证明运行进程加载的全部字节来自所记录的源码构建。两组覆盖的是这些具体输入；其中 25 个本命输入不能代表所有参数组合，也不能替代全部后端的最终验收。

## 后续裁定

这些资料用于观察产品失败，再修复对应实现或维护有来源依据的旧预期。当前已识别的宫头赤道坐标、恒星黄道虚点、JDN 协议与两个 analysis 点的微小数值差异均需分别验证；录制完成本身不是这些差异已修复、全部字段已对齐或完整后端验收通过的证据。旧夹具及直接 Python 诊断来源保留。


## 当前程序的最终回放

2026-11-17 在重新构建的 Rust 服务上实际执行 `reference-final` 门：61/61、退出 0，输入快照未变。13 条 JDN、25 条完整本命、14 条历史占星、9 条 Java 分析按完整状态、精确十进制数字及数组顺序比较；分析和占星经已审阅的本机 PC operation 映射验证外层协议。该映射不改变来源种类，九条分析仍为 `java-direct`，不是旧 PC BFF 宿主回包。

报告为 `.scratch/backend-technique-completion/reference-final-calendar-report.json`，原始运行目录为 `.artifacts/reference-test-workflow/runs/2026-11-17T01-32-45.478Z-8dd8c49d-83a4-4494-85bd-e38e8e81c00c/`。运行前后核对实际监听身份，程序 SHA-256 为 `157457f5d6c54f6238cc1ddba5f3e03fa20e1b14c49572221ec1b9dbfdfa0112`。本段替代此前“尚需修复”的当前进度判断，但保留原失败及来源记录；它仍不证明全部后端、参考 jar 构建关联或所有参数组合等价。

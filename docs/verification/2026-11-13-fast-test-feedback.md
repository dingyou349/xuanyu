# 快速测试与耗时记录

本页记录 2026-11-13 在 Windows 主工作区的一次实施与样本测量。它们是迭代反馈，不是完整验收；本次没有运行数据库测试。

## 2026-11-25 构建与日常回归复测

本机使用 Node 26.13.1、Vitest 5.1.0 和 16 个逻辑 CPU。

| 范围 | 调整前 | 调整后 |
| --- | ---: | ---: |
| Web 生产打包，同配置内存输出 | 28.58 秒 | 8.47 秒 |
| 44 文件 Web 回归样本，8 和 12 个 worker | 90.87 秒 | 67.62 秒 |
| `test:changed --plan`，同一工作区各五轮中位数 | 1.30 秒 | 0.24 秒 |
| 八字农历 1 文件 5 项，监听首次与同进程重跑 | 41.72 秒 | 22.34 秒 |

Web 生产构建使用 Vite 的 Oxc 压缩器，保留清除 `console` 与 `debugger`、禁用 sourcemap 的规则。两次打包均生成 648 项，JS gzip 总字节数为 9,249,959 和 9,250,151。含计算引擎的公网构建在内存中另核对版本文件、HTML 标记、离线 worker 和 WASM。`pnpm build:check` 与 Tauri 开发仍可按配置关闭压缩。已有发布目录及源码压缩包均保留。

并发样本沿用此前仍存在的 44 个文件，两轮各运行 524 项，均有 510 通过和 14 失败。表中并发时间用于观察吞吐量，先跑 8 worker、后跑 12 worker，未重置模块及系统缓存。

类型检查与 `pnpm build:check` 通过，38 项工具测试、68 项离线与发布配置等定向 Web 回归通过。Web unit 全组 1,301 项通过、6 项失败，来自帮助控件登记和结果面板规范的源码扫描，用原先的 8 worker 复跑仍有同样的 6 项失败。这轮测量覆盖 Web，完整工作区、Rust/Tauri 发布与数据库验收另行记录。

## 2026-11-15 本机并发复核

本机为 Ryzen 7 5800H、16 个逻辑 CPU、63.8 GiB 内存，测量前约有 36 GiB 可用。此前 1438 文件回归耗时 5328.93 秒（88.8 分钟）的直接限制是临时排障脚本固定了 --maxWorkers=1。现已移除该限制；项目配置继续使用 75% 可用 CPU，在本机对应 12 个 worker。

固定 48 文件样本覆盖真实历法、DOM、AI、导航及源码校验，共 517 项检查。三组的文件和用例标识摘要相同，全部通过，文件隔离保持开启。

| workers | Vitest 耗时 | 平均占用逻辑 CPU | 进程峰值内存 |
| --- | --- | --- | --- |
| 8 | 82.64 秒 | 8.24 | 4.53 GiB |
| 12 | 69.28 秒 | 10.89 | 5.99 GiB |
| 16 | 76.62 秒 | 10.45 | 6.76 GiB |

选择本次样本中最快的 12 个 worker。每组只测一次，顺序为 8、12、16，未清空操作系统和模块缓存；样本结果不代替完整回归，也不保证其他机器具有相同比例。原始 JSON、日志和资源采样在 .artifacts/test-performance-workers-{8,12,16}.*，汇总为 .artifacts/test-performance-comparison.json。

统一技法／改动／全量入口已支持显式 --workers 1..64，并将其传给 Vitest；省略时继承项目配置，不再由临时执行器强制串行。入口回归先确认参数未被支持而失败，修复后四项全部通过，包含默认、全量、技法、related 及非法参数拒绝。

```powershell
# 完整前端：本机默认 12 workers，可显式覆盖。
pnpm test:full
node scripts/test-technique.mjs --full --workers 12

# 日常迭代按技法或已知范围运行，使用同一并发预算。
node scripts/test-technique.mjs --tech direction --workers 12
node scripts/test-technique.mjs --changed --workers 12 --plan
```

完整 UI 项目的 1438 文件以 12 workers 实测耗时 1070.47 秒（约 17.8 分钟），测试进程平均占用 11.00 个逻辑 CPU、峰值内存 6.27 GiB。文件集合与此前 88.8 分钟的回归完全相同；用例由 9853 增至 9857，原有 369 个跳过项的身份和次数逐项保持一致。没有关闭文件隔离或加入路径筛选。原始结果见 .artifacts/test-repair-ui-final-current.*，覆盖及资源对照见 .artifacts/test-repair-verification-summary.json。

该轮为 9480 通过、8 失败、369 跳过（1405 文件通过、2 文件失败、31 文件跳过）。8 项失败来自印度并列分盘的古典存储键登记遗漏及其历史来源检查；通过生成器补齐后，两份失败文件和相关存储／来源检查共 5 文件、31 项全部通过。后续 unit 项目 80 文件、1342 项通过（8.74 秒），源码及测试类型检查通过。修复后未重复整轮 UI；整轮结果与后续定向结果分别保留，不将它们合成为一次全绿运行。

前后整轮耗时同时受到失败修复及未控制的缓存／机器负载影响，不能把全部差值归因于并行；上面的固定样本用于选择 worker 数。中断的单 worker 记录仍保留为 .artifacts/test-repair-ui-serial-interrupted.*，不将中断结果视为通过。

Vitest 官方说明见 [maxWorkers](https://vitest.dev/config/maxworkers.html) 和 [性能说明](https://vitest.dev/guide/improving-performance.html)。

## 日常选择

```powershell
# 先确认范围；关键词按路径匹配，不是语义或依赖分析。
node scripts/test-technique.mjs --tech ai --focus chat --plan
node scripts/test-technique.mjs --tech direction --focus solararc

# 以某个提交为基线，包含基线至工作区的已跟踪改动及未跟踪文件。
node scripts/test-technique.mjs --changed --base HEAD~1 --plan
node scripts/test-technique.mjs --changed --base HEAD~1

# 显示完整 Vitest 分项、最慢文件和最慢用例；两次结果及中位数都保留。
node scripts/test-timing.mjs --repeat 2 --workers 1 --top 5 -- tests/ai-case-technique-cache.test.ts
```

`--focus` 只过滤本技法表匹配到的路径，可叠加 `--related` 让 Vitest 从过滤后的源码和测试反查静态依赖。它可能遗漏不同名文件、动态导入、资源、源码文本扫描和跨端影响；`--plan` 应先供人检查。改动模式遇到已删除的源码或测试，以及已识别的资源、配置、测试 setup、依赖锁文件或 `web/scripts` 变化会回退前端全量；已退役 `pc-ui` 的删除不再单独触发全量。`--base` 是 Git 提交或引用，不指定时使用 `HEAD`；它与工作区的所有变化比较，而非仅比较两个已提交版本。后端、契约、浏览器等验证仍需单独选择。

计时脚本强制提供测试筛选条件，打印真实退出状态与 Vitest 的 transform、setup、collect、tests、environment 等分项，并从 JSON 报告列出慢文件和慢用例；空结果、报告无效或任一轮失败均返回非零。文件区间在并行时不能相加。每次都启动新的 Vitest 进程，无法保证操作系统缓存为冷或热；请在机器负载相近时多次比较，也不要将一次测量当作全项目收益。中间 JSON 仅存放于本次创建的系统临时目录，读取后移除。

## 分片

```powershell
pnpm --filter horosa-web test:shard 1/4
pnpm --filter horosa-web test:shard 2/4
pnpm --filter horosa-web test:shard 3/4
pnpm --filter horosa-web test:shard 4/4
```

每条命令只运行一片；必须运行并检查全部四片的进程退出码，才能称为全前端套件。缺少编号直接报错，不再默认只运行 1/4。可在编号后附加测试筛选或 `--maxWorkers=2`，但加筛选后结果只是子集。接入现有 CI 时应把四片设为独立任务并让最终门禁依赖全部任务，同时分别运行类型、后端和其他适用检查；本次没有配置或执行远程 CI。Vitest 3.2.7 在本机的 `list --filesOnly --shard=...` 未体现分片，不能用其输出证明分片覆盖，应核对实际运行报告。

## 本机样本

Node 22.20.0，Vitest 3.2.7，Windows 10.0.26300；可用 CPU 数 16。测试前后机器负载和系统缓存没有严格控制，以下每个组合只运行一次，除特别注明外不能证明长期提速。

| 测试 | 配置 | 墙钟或 Vitest 耗时 | 结果 |
| --- | --- | --- | --- |
| `ai.test.tsx`，修改前 | 1 worker | Vitest 109.83 秒，测试执行 100.04 秒 | 12 项失败，等待旧入口 |
| `ai.test.tsx`，修改后 | 1 worker | Vitest 52.21 秒，测试执行 41.80 秒 | 12 项通过；旧结果为失败，两次不能作为同等工作量的严格性能对比 |
| `ai.test.tsx` + `ai-lifecycle.test.tsx`，修改后 | 1 worker | 墙钟 82.73 秒 | 17 项通过 |
| 同上 | 2 workers | 墙钟 49.81 秒 | 17 项通过；与上一行相比约快 40%，仅作样本 |
| 4 个轻量 AI 文件 | 1 worker，不分片 | 墙钟 19.89 秒 | 16 项通过 |
| 相同 4 文件 | 1 worker，串行两片 | 12.69 + 14.26 秒 | 两片各 2 文件，共 16 项通过；串行多了启动成本 |
| `ai-case-technique-cache.test.ts` | 1 worker，重复两次 | 墙钟 11.96 / 12.10 秒；用例本身约 0.28 秒 | 每次 4 项通过；collect 约 5.3–5.5 秒 |
| `direction --focus solararc` | Vitest 默认 worker | Vitest 19.21 秒 | 3 文件、23 项通过 |
| `ai --focus chat` | Vitest 默认 worker | Vitest 15.67 秒 | 4 文件、14 项通过 |

AI 两份旧集成测试现在显式启用被测云端功能、打开设置抽屉，并模拟服务端准入状态；保留了共享确认、提交、取消、账号切换和迟到响应的断言。太阳弧加载测试改为检查新骨架屏的忙碌状态和无效输入后的消失。上述结果不覆盖此前其他失败，也不代表全部前端、PC、后端或数据库检查已通过。

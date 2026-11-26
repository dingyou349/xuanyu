# 全量测试流程优化验证（2026-11-16）

## 结果

- 最终命令：`node scripts/test-maintenance/cli.mjs run --suite web --full --workers 8`
- 运行目录：`.artifacts/test-maintenance/runs/run-1794781982877-a6b854f6-ce96-451a-a076-992fb290573f`
- 覆盖：1435 个默认 Web 测试文件；监听端口浏览器测试和 PostgreSQL 集成测试仍按项目约定排除。
- Vitest：11256 个用例，10872 通过，15 失败，369 跳过；进程退出码 1。修正分类后的完整健康摘要见 [web-health-corrected.json](../../.scratch/test-runtime-optimization/web-health-corrected.json)。原摘要保留供追溯。
- Vitest Duration：1065.65 秒；包含前后指纹采集的维护入口完整墙钟：1071.908 秒（约 17.9 分钟）。历史 4 worker 运行完整墙钟1836.28秒（约30.6分钟），当前用例数量也有变化，此比较不是同源码受控 A/B。本次线程池运行保持 UI/Node 测试的原有 realm 语义，默认 8 worker。
- 最终合并八字套件的 18 个测试和 55 条断言链通过；八字金标不变。

## 实施

- `web/vitest.projects.ts` 使用 TypeScript AST 和实际相对依赖图分类，忽略注释、字符串和 type-only 导入；内容哈希缓存只缓存语法分析，不缓存测试通过结果，缺失依赖在补齐后可恢复为 Node。
- `web/vitest.runtime.ts` 依据 CPU/内存给出有界 worker，默认上限 8，显式 `--maxWorkers` 仍有效。
- Web 默认使用 Vitest threads；VM 试验在 204 项样本上较快，但会破坏 ReadableStream 与跨 realm 行为，已回退并保留专项证据。
- 持久 reporter 写入 `.artifacts/test-maintenance/runs/run-*/progress.ndjson`，记录计划、项目、活动文件、用例状态、耗时、结束原因；中断、pending、部分结果不会认证为通过。watch 每轮使用独立目录，canonical 用例名与 JsonReporter 一致。
- 维护账本与 timing/health 工具保留 JSON、文件耗时和原始失败，不删除临时证据；Node 98 项工具门禁和 Python 137 项门禁均已通过，最终针对性回归 58 项通过，类型检查通过，令牌生成检查和 UI sharing guard 通过。
- 三个八字矩阵套件合并为 `web/tests/bazi-offline-oracle.test.ts`，只在同一隔离文件内按完整 JSON 输入共享真实计算结果；来源分段和迁移清单保留，失败不进入缓存。

## 已知结果与边界

最终 15 个失败用例包含 AI模型确认、命盘笔记、八字时间步长、数算、塔罗、时区界面契约以及一处 Bazi 来源 SHA 断言不符（10.265ms，非超时）。未在任务前配置上逐项复现，因此不将它们统称为既有问题；当前全套未通过。没有通过更新金标或批量 skip 处理。369 个跳过按套件现有 skip/条件执行语义保留，具体名单见健康摘要；默认全量不覆盖真实设备触摸、PostgreSQL 集成和监听端口浏览器专项。

健康线索最初用 `/timeout/i` 误命中堆栈 `runWithTimeout`；已用行为回归复现并改为只分析错误正文，匹配超时完整词及 TimeoutError/ETIMEDOUT；重新生成摘要。此修复仅影响失败分类，不更改11256项运行结果；修改后健康工具与账本测试通过。

预览服务仍保持：项目 5173、参考端 8004、Rust readiness 8090/health/ready、网关 8092/health/live；本轮未修改账号/AI 数据库配置。

首次直接从仓库根目录运行 Vite 构建会因入口目录错误失败；随后在 `web/` 工作目录复用 `web/dist` 成功，构建耗时 29.52 秒。输出包含既有大 chunk 和 dynamic import 警告，但生成完成。

恢复线程池后，另用维护入口复跑20个在VM池失败而在最终全量通过的文件：314项全部通过、27.01秒，事件 event-1794783640304-11b8b5b4-79e5-4e24-b119-7811b840ca96；账本可据当前指纹记录实际复测，完整范围仍因15项失败保持未通过。

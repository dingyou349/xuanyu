# cloud-node 数据库迁移

本目录保存 PostgreSQL 迁移文件。已应用的迁移应保留原样；结构调整通过新迁移完成，并同步维护相关代码和测试。`schema-baseline.json` 保留旧服务退役前提取的 9 表、87 列基线，用于离线对照根目录下的两份历史 SQL 迁移。其 `historicalSources` 仅供追溯。

在仓库根目录执行：

```powershell
node scripts/audit/schema-parity.mjs --check
node --test scripts/tests/schema-baseline.test.mjs
pnpm --filter @horosa/cloud-node exec vitest run test/schema-migrations.test.ts
```

这些命令解析迁移并比较基线，不连接数据库，也不证明实际数据库已迁移。检查默认不写报告；明确需要生成 `.artifacts/schema-parity.json` 时才加 `--write-report`。`console/` 和 `ai/` 等子目录还有其他迁移，它们的执行和数据库集成验证以当前初始化脚本及相应用例为准。

PostgreSQL 集成测试会重置指定的专用测试库，不应指向开发或用户数据库；运行前请按每个测试的地址校验准备独立环境。已存在的库应先核对现有迁移记录和数据，不能仅凭离线检查直接执行初始化 SQL。

# 玄语后端

| 运行边界 | 说明 |
| --- | --- |
| Rust 计算与本机档案 | [本机 API 与服务分工](../docs/architecture/2026-11-08-frontend-backend-handoff.md)、[独立服务资源打包](../docs/deployment/native-service-resources.md) |
| Go 账号、云档案、AI 及商业接口 | [Go 云端部署](../deploy/cloud-go/README.md)、[PostgreSQL 迁移](cloud-go/migrations/README.md)、[云端账号部署](../deploy/cloud-account/README.md) |
| 本机统一网关 | [路由与探针](../docs/architecture/2026-11-08-frontend-backend-handoff.md#本机服务与启动) |
| 可选 Skill 技法桥接 | [四技法试点说明](skill-bridge/README.md) |

在本机开发时，从[项目 README](../README.md#四从源码启动网页版)启动所需服务。账号 API 与本机 SQLite 使用不同的数据边界，修改接口时同步[契约及客户端](../docs/contract/README.md)。旧 Spring 操作说明已归档至[历史记录](../docs/archive/backend/SPRING-ARCHIVE.md)。

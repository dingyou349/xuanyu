# Web API 契约

`openapi.v1.json` 是维护中的 API 快照，最初从现已退役的 Spring 服务提取。当前 Web 通过本机统一网关（默认 `http://127.0.0.1:8092`）访问 Node 和 Rust；网关的实际路由边界见[前后端协作说明](../architecture/2026-11-08-frontend-backend-handoff.md)。该快照不覆盖全部 Rust 计算和本机档案接口。

操作、路径和历史通配代理的数量见 [OpenAPI 快照](openapi.v1.json) 中的 `x-contract.counts`。`x-pc-source-surface` 保留 162 条历史端点台账，逐项与 `endpoint-ledger.v1.json` 对照。`x-source`、控制器名称及行号是历史出处，不指向当前实现；`opaque` 表示字段没有在本契约中细化。

修改接口时：

1. 更新当前服务实现与有意义的行为测试，并审阅所需契约变更。
2. 修改 `openapi.v1.json`，同步其计数和请求、响应约定；涉及历史端点台账时同步对应快照。
3. 在仓库根目录运行 `pnpm gen:client` 重新生成 `web/src/platform/contract/api.v1.ts`，再运行 `pnpm check:contract`、`pnpm test:contract` 以及相应的服务测试。

`check:contract` 校验 operationId、路径参数、请求及响应、计数、冻结台账和客户端生成物是否一致。它是离线结构校验，不能证明当前 Node/Rust 的每个接口都实现了契约，更不能证明真实数据库或支付渠道已验证；使用对应的服务测试和冒烟测试检查运行行为。

前端可使用生成客户端中的 `API_OPERATIONS`、`API_PATHS`、`resolveApiPath`、`apiRequest` 和 `apiJson`。生成文件不要手改；默认请求走项目传输层，同源部署不需要直接指定 `CONTRACT_SERVER`。需要更精确的数据类型时，在业务层验证并收窄 `OpaqueJson`。

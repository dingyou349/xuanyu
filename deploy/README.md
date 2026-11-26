# 部署边界

玄语官网与网页版使用独立静态源站，见 [公网网站部署](public-web/README.md)。下面的示例用于配置独立 Windows 计算核心和业务网关。

1. 在独立服务器安装 Java 17+、PostgreSQL，并按 `backend/README.md` 设置生产配置。核心仅绑定私网或回环地址，不能把旧核心的全部路由公开。生产关闭演示商品，后台管理员配置真实商品。
2. 固定 Java 与 Python 核心产物和 fingerprint，在 `.runtime` 中保持只读。当前导入包括 Windows Python 和扩展，不能直接拿到 Linux 运行；Linux 部署需要单独构建同一版本的 Linux 运行时，并重新进行全部 39 类固定结果、版本与存档对照。不要把桌面源目录作为服务运行依赖。
3. 为网站单独运行 `npm --prefix web ci` 和 `npm --prefix web run build`。网站以相对 `/api/v1` 访问同源后台。原生资源另行构建并随安装包发布，详见两个应用目录的 README。
4. 将 `.env.example` 中的变量安全注入服务进程。它只是配置清单，Spring Boot 和启动脚本不会自动读取 `.env`。管理员密码、核心签名键与商户私钥只放服务端；商户私钥文件由运行服务的账号读取。
5. 设置 `HOROSA_DOMAIN`、`HOROSA_WEB_ROOT`、`HOROSA_API_UPSTREAM`，执行 `caddy validate --config deploy/Caddyfile`，再由服务管理器运行 Caddy。配置使用独立 `/api/*` 路由和静态网页 fallback，依据 [Caddy 官方 SPA 配置说明](https://caddyserver.com/docs/caddyfile/patterns#single-page-apps-spas)。当前环境没有 Caddy，未声称该网关已通过运行验证。
6. 将支付商户后台通知地址配置为真实 HTTPS `/api/v1/payments/{provider}/notify`，完成应用 / 商户绑定、回调验签、实际付款、漏通知查单和退款测试。公开应用需补齐开发者账号、图标、服务与隐私说明和安装包签名。

生产数据库当前使用 JPA `ddl-auto=update` 创建初始结构；发布前应把已审阅的结构变更固定为迁移版本，备份并验证恢复，再进入维护发布流程。H2 本地数据不能作为生产备份策略。生产健康检查应覆盖 API、核心真算和 PostgreSQL；核心升级先在预发布用固定样例对照，保留旧 fingerprint 和兼容的 `/api/v1`。

后台 `HOROSA_CORS_ALLOWED_ORIGINS` 显式配置真实网站的 HTTPS 来源以及两个 App 来源 `https://appassets.androidplatform.net,https://horosa.local`。TLS 网关到后台是 HTTP，网站的 HTTPS `Origin` 也需要明确允许。应用包内网页与 API 不同源，不能在生产统一开启所有域或 `null` 来源。鸿蒙固定来源由随包资源拦截提供，尚需签名后的实际设备验证。

PC 本命档案的源码工作台由 Web 主应用的 React 运行时加载；生产资源与主应用一起构建，无需单独的 `/pc` 静态目录或子页面路由。

## AI 服务配置

0.2.0 由服务端发送兼容 `chat/completions` 请求。通过受保护的服务环境设置 `HOROSA_AI_BASE_URL`、`HOROSA_AI_API_KEY`、`HOROSA_AI_MODEL`，可选公开标签 `HOROSA_AI_PROVIDER_LABEL` 和输出参数 `HOROSA_AI_TOKEN_LIMIT_FIELD=max_tokens|max_completion_tokens`。URL 使用 HTTPS 且不能包含用户信息、查询或片段；不跟随重定向。生产 profile 拒绝回环 HTTP，即使开发标志已设置。密钥仅属于 API 进程，不能注入网页构建、核心进程或原生资源。

PowerShell 7 本地启动器可读取忽略的 `.data/ai-provider.json`，格式和优先级见根 README；生产服务管理器应显式注入环境，不自动读取该文件或 `.env`。仅本地兼容样例允许显式 `allowLoopbackHttp=true`。配置缺失时提交返回 `503 AI_NOT_CONFIGURED`，不创建虚假历史；部分或格式错误的配置导致启动器安全拒绝。真实服务商仍需验证 TLS、模型、输出参数、限额与计费。用户必须预览并确认发送事实，失败重试必须显式新提交。

当前交付用独立回环兼容服务、同一接受过审查的 JAR 和独立文件 H2 验证请求、任务持久化、追问、隔离、取消与重启；没有调用真实云模型。任务执行器是单 API 实例的两线程、容量 16 队列。生产多实例调度和故障恢复另需设计；不能把本地文件 H2 或样例输出作为生产推理、数据库迁移或公网部署验收。完整归属见 [0.2.0 验证记录](../docs/verification/modules-ai.md)。

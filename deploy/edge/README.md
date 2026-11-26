# deploy/edge —— B8-13 按路径灰度骨架（未部署）

这不是可直接上线的配置，而是把「切换 / 回滚」收敛到**一个环境变量 + 一个清单文件**的骨架；
本机没有运行 caddy，也没有对任何真实域名验证过（见文末）。

## 文件

| 文件 | 作用 |
| --- | --- |
| Caddyfile.gray | 站点入口：`import` 路由清单 → `handle` 兜底回 Spring |
| routes-off.conf | HOROSA_EDGE_MODE=off：不切任何路径（回滚态，等价 deploy/Caddyfile:9-11） |
| routes-split.conf | HOROSA_EDGE_MODE=split：按前缀把订单/支付/鉴权切到 cloud-node |

## 三个开关（设计稿 §10.2，docs/superpowers/specs/2026-10-22-b8-rust-node-backend-design.md:764-780）

| HOROSA_EDGE_MODE | 本仓库现状 | 说明 |
| --- | --- | --- |
| off | 可用（routes-off.conf） | 全部流量回 Spring 8088 |
| split | 可用（routes-split.conf） | 逐前缀切 Node 8091；一个前缀一行，删行即回滚 |
| shadow | **未实现** | 需要「同一请求打两个上游 + 比对」的中间件，当前无代码读取该值；轮子见 scripts/shadow-parity（离线双跑，不是线上影子） |

## 切流顺序（只切已通过双跑对拍的域）

1. 先 `/api/v1/payments/*`（渠道回调已有入库幂等，失败可人工对账）→ 2. `/api/v1/orders*` + `/api/v1/me/entitlements` + `/api/v1/products` → 3. `/api/v1/auth/*`（**最后**，令牌一旦由 Node 签发就要保持 JWT_SECRET 两边一致）。
每切一个前缀，观察 15 分钟错误率与 5xx，再切下一个。

## 回滚

- 单域：删 routes-split.conf 里对应 `handle` 块 → `caddy reload`。
- 全量：`HOROSA_EDGE_ROUTES=routes-off.conf` → reload（**一行**）。
- 数据：两组进程共用同一个 Postgres（设计稿 §10.3），回滚不需要数据迁移；但 Node 写入的订单/权益必须 Spring 能读——
  这要求 Spring 侧 `spring.jpa.hibernate.ddl-auto=validate`（当前 application.yml:20 仍是 `update`，**未改**）。

## 前置条件（缺一不可，全部未在本机验证）

1. 两组进程指向同一 Postgres，且 migrations 已跑过（`node-pg-migrate` **未安装**，见 backend/cloud-node/migrations/README.md）。
2. cloud-node 以 `NODE_ENV=production` 启动（src/config.ts requireProductionSettings 会在缺 JWT/核心配置时直接退出）。
3. 支付配置两组一致（微信 v3 key / 支付宝私钥），否则切过去第一个回调就 503。
4. 真实网关与证书轮换尚未触达（出站只在假 transport 上验证过）。

## 未验证项

- 没有 caddy / 没有真实域名 / 没有容器：上述配置**一次都没被 caddy validate 或 reload 过**。
- `import {$HOROSA_EDGE_ROUTES:routes-off.conf}` 的相对路径依赖 caddy 工作目录（生产应以绝对路径挂载）。
- 未实现灰度观测（Vary / X-Horosa-Edge 响应头、按路径 QPS/错误率面板）；设计稿 §10.2 提到但本仓库没有代码。

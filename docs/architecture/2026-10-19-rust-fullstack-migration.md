# 架构决策：后端全栈 Rust 化（运行时零 Java/Python）

- 决策时间：2026-10-19
- 决策人：用户（明确要求：后端算法用 Rust 实现，不依赖 Python/Java 环境）
- 配套约束：旧核心**不得**作为对拍 oracle 运行；一致性只以仓库内已入库的原版金标 / fixture 为准。

## 一、目标终态

1. **运行时零 Java/Python**：不启动 `horosa-core.jar`、不启动 `astropy` Python 服务、不依赖 JRE/CPython。
2. **计算引擎 Rust**：所有排盘技法由 Rust crate 实现（复用现有 `web/src-tauri/src` 已移植模块，抽取为独立 `horosa-engine` crate）。
3. **BFF Rust**：现 Spring Boot BFF 的 API 契约（`/api/v1/*`）由 Rust（axum/tokio）承接，响应结构保持兼容，前端零改动或最小改动。
4. **一致性底线**：每个技法在迁移前后对**仓库内原版金标**逐字段通过；缺金标先补金标，不造值、不近似。

## 二、阶段

### 阶段 A：Rust BFF 骨架（不改算法）
- 新建 `server-rs`（axum）实现现有公开 API 子集：`/health`、`/modules`、`/charts/calculate`、`/predict/pd`、`/predict/native`；
- 计算先由 `horosa-engine` crate 提供；未迁移技法返回明确的「未实现（迁移中）」错误码，**不回落 Java/Python**；
- 前端 dev 代理切到新端口（保留旧 BFF 可回滚，但生产路径默认新服务）。

### 阶段 B：技法迁移（按金标就绪度排序）
优先级（已有 Rust 移植与金标者优先）：
1. 奇门（含综合/金函）、太乙、六壬基础、六爻；
2. 八字、紫微、七政、印占；
3. 数算族（邵子/铁板/鬼谷/北极/南极/蠢子/河洛/参评数）、荆诀/太玄/五兆/神易数/万化仙禽；
4. 塔罗/风水/择日/分至/天文馆/黄历/3D。

每技法验收：
- 输入夹具固定（日期/时区/经纬/选项）；
- Rust 输出与 `docs/parity/**` 中已入库金标逐字段相等；
- 前端对应页签在浏览器实测有真实数据（console-probe 抓 200 + 行/盘非空）。

### 阶段 C：下线旧运行时
- 删除 `.runtime/core` 依赖、`backend/`（Spring）与 Java/Python 启动脚本；
- `start-local` 只启动 Rust 服务 + web；
- 全量回归：前端测试、Rust goldens、浏览器逐页签冒烟。

## 三、风险与对策

| 风险 | 对策 |
|---|---|
| 技法数量大、逐字移植成本高 | 以金标驱动，先做有金标/已移植的；无金标技法先补金标再移植 |
| 现有 Rust 移植位于 Tauri crate，依赖桌面环境 | 抽为 `horosa-engine` 纯 lib crate（无 Tauri 依赖），CLI/服务共用 |
| 前端契约漂移 | BFF 契约测试：同一请求体/响应字段快照，前后端各自跑 |
| 精度差异 | 只与入库金标对比；禁止以旧核心在线对拍 |

## 四、立即执行的第一步（下一轮）

1. 建 `horosa-engine` crate：把 `web/src-tauri/src` 中与 Tauri 无关的算法模块抽离（先奇门 + 太乙）；
2. 建 `server-rs`（axum）：实现 `/health`、`/modules`、`/charts/calculate`（先只接奇门/太乙，其余 501）；
3. 用现有奇门/太乙金标跑 Rust 验收；浏览器把 `/api` 代理指向新服务验证；
4. 旧 Java/Python 服务不再启动（保留代码目录但不参与运行）。

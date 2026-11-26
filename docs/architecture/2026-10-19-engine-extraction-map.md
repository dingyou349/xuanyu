# horosa-engine 抽取地图（阶段 A 进行中）

- 时间：2026-10-19
- 目的：把 `web/src-tauri` 里的纯计算能力抽成独立 `horosa-engine` crate，供 `rust/server-rs` 使用（零 Java/Python）。

## 一、现状盘点

| 项 | 事实 |
|---|---|
| Rust 源码 | `web/src-tauri/src/**` 共 **186 个 .rs / 约 3.62MB** |
| crate 名 | `horosa_lib`（`name = "horosa"`，crate-type 含 lib） |
| 依赖 | `serde_json`（float_roundtrip/preserve_order/arbitrary_precision）、`serde`、`tauri 2.0.0-rc.2`、`chrono`、`sha2`；dev: `flate2` |
| 计算入口 | `lib.rs:482 fn calculate_chart(kind, name, params) -> Result<Value,String>`（当前**私有**，Tauri command 包装） |
| 模块 | `astro_engine`、`ephemeris`、`astro_predictive_original`、`india_*`、`calendar_engine`、`qimen_native_*`、`qimen_jinhan_native`、`xuanshi` 等（见 `lib.rs` 的 `pub mod`） |

## 二、抽取方案（最小改动、可编译优先）

1. **把 `calculate_chart` 改为 `pub fn`**（签名不变），作为引擎唯一分发入口；
2. 新建 `rust/horosa-engine`：
   - 依赖 `horosa_lib = { path = "../../web/src-tauri" }`（先复用，避免复制 3.6MB 代码产生双源）；
   - 暴露 `pub fn calculate(kind:&str,name:&str,params:Value)->Result<Value,String>` 转发 `horosa_lib::calculate_chart`；
3. `rust/server-rs` 依赖 `horosa-engine`：`/api/v1/charts/calculate` 对**已实现 kind** 返回真实结果，
   未迁移 kind 仍 501；
4. 后续再去 `tauri` 依赖化：给 `horosa_lib` 加 `default-features`/feature `headless`，
   把 `tauri::Builder` 隔离到 `main.rs` 壳层，让 `lib` 目标不链接 GUI（阶段 B 收尾）。

## 三、验收（每步都要有）

- `cargo build`（engine + server 两 crate）；
- 引擎侧：对奇门/太乙各取 1 组**入库金标 fixture**，断言 `calculate()` 输出与金标逐字段相等；
- 服务侧：`POST /api/v1/charts/calculate {kind:"qimen"}` 返回 200 且含九宫/盘面；
  未迁移 kind 返回 501；
- 全程不启动 Java/Python，不以其输出对拍。

## 四、当前阻塞与下一步

- 本步需要改 `web/src-tauri/src/lib.rs` 的可见性并新增两个 crate 依赖；编译会拉入 `tauri` 依赖链（Rust 侧，允许；但构建时间较长）。下一轮直接执行：
  1) `calculate_chart` → `pub`；
  2) 建 engine crate 并编译；
  3) server-rs 接 `/charts/calculate`（qimen/taiyi 白名单）；
  4) 用金标 fixture 跑第一组断言。

## 五、阶段 A 首个阻塞（2026-10-19 实测）

- 尝试：`calculate_chart` 改 `pub` + 新建 `rust/horosa-engine`（`path` 依赖 `web/src-tauri`，package 名 `horosa`）。
- 结果：`cargo check` 在**上游 `horosa` lib 本体**失败（2× E0255 名称冲突 + 17 warnings）；
  该失败发生在 `horosa` crate 自身，与本仓 engine 门面无关——说明 `horosa_lib` 目前只能在
  Tauri 的构建配置/目标下（或特定 feature/target 组合）编译，不能直接作为独立 lib 依赖复用。
- 处理：本轮已回滚 engine crate 与 `pub` 改动，保持工作树可构建；下一轮必须先解决
  `horosa` lib 独立编译（查 E0255 冲突点，或给 lib 加 `headless` feature 隔离 tauri/平台代码）。

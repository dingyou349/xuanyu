# 契约批次作业规范（Lead 下发，所有 family 共用）

工作区 `C:\Users\mi\Desktop\Horosa\horosa-mobile`。目的：把旧后端 BFF 契约逐字段还原为 Rust（运行时零 Java/Python）。

## 1. 验收唯一真值
`rust/server-rs/tests/goldens/<kind>.json.gz`（旧 Spring BFF + 固定核心离线录制）。
判定：对象键集合相同、数组长度与元素相同、数值按 f64 相等（仅 `-0.0==0.0`、`1==1.0`）、字符串精确、忽略 `calculatedAt`/`coreVersion`；非 200 用例比对错误类别（400→`ContractError::InvalidInput`，500→`ContractError::Engine`）。
**禁止**按金标倒推常量、禁止近似/占位/编造；算法必须对回参考源码行，并在注释写 provenance。

## 2. 现成基础设施（Lead 已写好，禁止修改）
- `contract/goldens.rs`：`pub fn assert_kind(kind:&str, f: fn(&Validated)->Result<Value,ContractError>)`，一行跑完该 kind 全部金标用例并打印 `x/y 例逐字段一致`。
- `contract/mod.rs`：`validate()` → `Validated{module,params,options}`；`java_args(v)` → Java/Astro 系端点公共入参（`date/time/zone/lat "39n54"/lon "116e24"/gender:bool/hsys/zodiacal/ad:1` + options 平铺）；`engine_params(v)` → params+options（给 `horosa_lib` 引擎）。
- 范例：`contract/analysis.rs`（19/19）、`contract/secondary.rs`（16/16）、`contract/jinkou.rs`（27/27）。

## 3. 构建与自测
```
cd rust\horosa-engine
$env:PATH="C:\Users\mi\.cargo\bin;$env:PATH"; $env:CARGO_TARGET_DIR="$env:TEMP\horosa-engine-target2"; $env:CARGO_INCREMENTAL="0"; $env:CARGO_PROFILE_TEST_DEBUG="0"
cargo test --offline <kind_filter>
```
每个 kind 写：
```rust
#[cfg(test)] mod tests {
    #[test] fn <kind>_golden() {
        crate::contract::goldens::assert_kind("<kind>", super::<kind>);
    }
}
```
（`<kind>` 是指向你自己写的 `fn <kind>(v:&Validated)->Result<Value,ContractError>` 的 fn 指针。）

## 4. 参考源码
- Python 旧核心：`.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/project/{astropy,vendor}`（先 `grep -rl` 定位 srv/包）。
- Java 旧核心完整源码：`.data/pc-core-build-spike/source/**`（`astrostudy/**` = 占星/历法/预测；`astrostudycn/**` = 八字/紫微/六壬；含单测可转 Rust 断言）。
- 既有 Rust 移植（先 grep 确认，勿重写）：`web/src-tauri/src/*.rs`（196 个模块，多为源码逐字移植）、`rust/kintaiyi`、`rust/kinjinkou`。
- 前端 JS 口径**不是**旧核心口径，除了原版本就前端实现的技法（六爻）外不得使用。

## 5. 写权与协作
- 每人只改自己的宿主文件（Lead 指定），**禁止**改 `contract/mod.rs`、`rust/server-rs/tests/bff_goldens.rs`、其他 family 文件、任何 `Cargo.toml`、`web/src-tauri` 既有模块。
- 需要新 crate（如 `rust/kinwangji`）：可自建目录+源码+测试，但**不要**改 `rust/horosa-engine/Cargo.toml`；用 `send_message` 通知 lead 加 path 依赖。
- 每完成一个 kind 用 `send_message` 报 lead 一行：`kind x/y`。

## 6. 交付
1) 宿主文件里 `pub fn legacy(kind:&str, v:&Validated)` 覆盖你负责的全部 kind；
2) 每 kind 一个 golden 测试全绿；
3) 最终回复：改动文件清单、每 kind `x/y`、复跑命令、仍存差异的**精确原因**（不要含糊）。

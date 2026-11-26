# 跨平台核心交付（WASM + 胶水语言）设计

- 日期：2026-10-23
- 授权：用户明确「可以适当添加胶水语言，用 WASM 等方式实现跨平台，以精度为第一前提，不一定要用纯 Rust」
- 状态：P0 设计 + 可行性（本文件）；P1–P4 见 §7

## 1. 结论

计算核心仍以 Rust 为**唯一算法实现**，但不再要求「纯 Rust 单体」：

1. **一份算法源码**（`rust/` 22 crate，161,687 行）编到所有目标；
2. **每端一层薄胶水**（≤200 行，各语言），只做 ABI 与生命周期，不做任何算法；
3. **精度以金标为唯一真值**：任何目标端都必须与 `rust/server-rs/tests/goldens/`（39 kind / 1,168 例）**逐字节相等**才算「该端支持该 kind」；不相等就记 FAIL 并在矩阵里声明不支持，**不白名单、不放宽比较器**。

一句话：**跨平台靠「同一份 C/Rust 源码 + 同一条比较口径」，不靠「每种语言各写一遍」。**

## 2. 目标矩阵（现状 → 目标）

| 端 | 产物 | 现状 | 胶水语言 | 落点 |
|---|---|---|---|---|
| 云（Linux） | 可执行 | ✅ `rust/server-rs` axum 8090 | Rust | 不变 |
| 桌面（Win/mac/Linux） | `cdylib` | ✅ `web/src-tauri`（`Cargo.toml:11` staticlib/cdylib/lib） | Rust（Tauri command） | 不变 |
| 浏览器 | `.wasm` + TS | ❌ 无 wasm 目标（grep 0 命中） | **TS**（wasm-bindgen / emcc 导出） | P1 |
| Android | `.so` + JNI | ⚠️ 仅 Tauri cdylib，壳是 WebView | **Kotlin**（JNI 胶水 150 行内） | P2 |
| HarmonyOS | `.so` + NAPI | ❌ 无 | **ArkTS + NAPI C 薄层** | P3 |
| iOS（未来） | `xcframework` | ❌ 无工程 | **Swift** | 暂不做 |

## 3. 分层（把平台依赖压成可替换的 port）

```
horosa-astro-core    纯 Rust 算法（历法/干支/排盘/星占/六壬/紫微…），零平台依赖
  ├─ horosa-ephe-swe    native：cc 编 vendor/swisseph 9 个 .c（现有 rust/horosa-ephe）
  └─ horosa-ephe-wasm   浏览器：同一份 C 源码用 emcc 编到 wasm（见 §5 精度）
horosa-core-abi      新增：C ABI 门面（`horosa_calculate_json`），只做 JSON in/out + 内存管理
胶水（各端，≤200 行）
  axum(Rust) | Tauri(Rust) | TS+wasm | Kotlin/JNI | ArkTS/NAPI | Swift
```

边界规则（硬）：
- `horosa-astro-core` 内**禁止**直接 `use` 平台 API（文件/线程/时间/网络）；需要时走 `horosa-ephe` 的 port trait。
- 胶水层**禁止**出现任何断言、换算、取整、格式化；只允许「读请求字符串 → 调 ABI → 回传响应字符串」。
- wire format 零变更：ABI 出入参就是现有 `POST /api/v1/charts/calculate` 的 request/response JSON 文本（与 `docs/contract/openapi.v1.json` 同一形状）。

## 4. ABI 设计

新增 crate `rust/horosa-core-abi`（crate-type = `cdylib` + `staticlib` + `rlib`）：

```c
uint32_t horosa_abi_version(void);                    // 语义化版本号，胶水启动时校验
const char *horosa_calculate_json(const char *req);   // 返回 malloc 的 UTF-8 JSON；失败返回 {"error":...}
void horosa_free_string(const char *ptr);             // 释放上面返回的指针
```

约束：
- 出入参都是 **UTF-8 JSON 文本**，不引入新编码；数字原样透传（保尾零/大整数，禁止二次 parse→stringify）。
- 单次调用不持有全局可变状态（swisseph 的会话锁封在 `horosa-ephe` 内部）。
- 错误以 JSON body 返回（同 `{code,message}`），不 panic 跨 FFI 边界（`catch_unwind`）。

## 5. 精度政策（第一前提）

**真值**：`rust/server-rs/tests/goldens/`（39 kind / 1,168 例，由 legacy 栈录制且已与参考工程对齐）+ `scripts/conclusion-assertions/expected*.json`（188 + 779 例结论值）。

**验收**：每个目标端跑同一套用例，**逐字节相等**才算支持。比较语义与 `rust/server-rs/tests/bff_goldens.rs` 完全一致（排除 `calculatedAt`/`coreVersion`，`-0.0==0.0`，`1==1.0`）。

**红线**（所有端一致）：
1. 禁止 `f64`→`f32` 中间量；禁止 fast-math / `-ffast-math` / `-Ofast`。
2. 超越函数统一走 `horosa-numeric` 门面（`sin/cos/tan/atan2/pow/exp`），**由我们提供实现并各端共用**，不直接调 CRT/musl。
3. JSON 数值格式化只用 `ryu`（Rust）/ 同一 `rawJson`（Node）/ 同一 `JSON.stringify` 替换（wasm 侧）；禁止平台 `printf %g`。
4. 禁止依赖 `HashMap` 迭代序；需要 Java 语义顺序时沿用 `rust/astrostudycn/src/java_hashset.rs` 范式。
5. 时间/时区不做平台 `localtime` 调用（现有实现已是纯 arithmetic，保持）。

**已知冲突与处置**：native 用 MSVC，wasm 用 musl-libm，末位可能不同；一旦出现差异：
- 优先 **两侧统一实现**（把该函数换成 `horosa-numeric` 的同一份代码，native 也启用）——这是首选，因为它同时缩小了与参考的偏差面；
- 若统一后仍差，且差异跨越秒边界，则该 kind 在 wasm 端标 `UNSUPPORTED`，在 `docs/parity/cross-target-matrix.md` 逐 kind 登记，**不许静默降级**。

## 6. 构建与产物

| 目标 | 命令 | 产物 |
|---|---|---|
| native cdylib | `cargo build -p horosa-core-abi --release` | `horosa_core_abi.dll/.so/.dylib` |
| Android | `cargo ndk -t arm64-v8a -t armeabi-v7a build -p horosa-core-abi --release` | `libhorosa_core_abi.so` |
| wasm | `cargo build -p horosa-core-abi --target wasm32-unknown-unknown --release` + `emcc` 链接 swisseph 目标文件 | `horosa-core.wasm` + `horosa-core.js`（MODULARIZE） |
| Harmony | 同上 cdylib（OHOS clang target）+ NAPI 薄层 | `libhorosa_core_abi.so` + `libhorosa_napi.so` |

本机实测可用工具链：`rustup target list --installed` 含 `wasm32-unknown-unknown` / `aarch64-linux-android` / `x86_64-linux-android`；`emcc` = `C:/emsdk/upstream/emscripten/emcc`；`ANDROID_NDK` = `C:/Users/mi/AppData/Local/Android/Sdk/ndk/28.0.12433566`；Harmony SDK 未安装（P3 需另装）。

## 7. 阶段

- **P0（本轮）**：本文件 + `horosa-core-abi` crate + native 自测（同 39 例）。
- **P1**：wasm 产物 + 浏览器侧 TS 胶水 + **39 例 native/wasm 逐字节 diff**（先 39，再扩到 1,168）。产出 `docs/parity/cross-target-matrix.md`。
- **P2**：Android JNI 胶水（Kotlin）+ NDK 交叉编译，端到端跑 39 例（模拟器或设备）。
- **P3**：HarmonyOS NAPI 胶水（ArkTS），需先装 DevEco/OHOS SDK。
- **P4**：把跨端门禁接进 `scripts/ci/m0.sh`（native 必跑，wasm 必跑，Android/Harmony 可为 opt-in）。

## 8. 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| musl vs MSVC libm 末位差 | wasm 与 native 秒级分歧 | `horosa-numeric` 统一实现；逐例 diff 驱动 |
| swisseph 需要星历文件 | wasm 无文件系统 | 编入 Moshier 模式或把 `.se1` 打进 weread FS；两轮 sha256 比对确认 |
| wasm 体积 | 浏览器首屏 | 分 target 裁剪（只带用到的 kind），gzip 后发布 |
| OHOS SDK 缺失 | P3 无法验证 | 先交 ABI + NAPI C 薄层骨架，SDK 到位再联调 |
| ABI 过早固化 | 后续改动成本 | 版本号 + 只增不改；ABI 只透传 JSON，语义变更不影响 ABI |

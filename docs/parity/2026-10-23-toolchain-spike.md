# 2026-10-23 工具链 spike：WASM / Android NDK / HarmonyOS（task-61）

> 状态：S1 通过（wasm 与 native 逐位相同）；S2 通过（Android arm64+arm32 编 C，Rust 全 workspace 交叉编过）；S3 通过（HarmonyOS 原生 clang 与 Rust target 均可编），HAP 打包与真机运行属未验证项。
> 产物根：.artifacts/toolchain-spike/；可复跑脚本：scripts/abi/spike-wasm-swisseph.ps1、scripts/abi/spike-android.ps1。
> 纪律：未修改 rust/ 下任何生产代码，未改金标，未 git commit；本轮结束时 8088/8090/8091/19089/19099/5173 均无监听。

## 0. 一句话结论

用 emcc 把 rust/horosa-ephe/vendor/swisseph 的 9 个 .c **原样**编到 wasm32，与 MSVC x86-64 原生编译的结果在 %.17g 精度下**逐字节相同**（stdout sha256 一致）；同一份 C 与整个 Rust workspace（代表 crate：horosa-contract）也能用 Android NDK 28 与 HarmonyOS SDK 的原生 clang **交叉编译通过**。因此「WASM 交付核心」在本轮暴露的最高风险点（跨目标浮点一致性）**没有出现**；剩余风险转移到运行期能力面（.se1 星历文件、Harness 宿主、HAP 打包）。

## 1. S1：Swiss Ephemeris 的 wasm / native 数值一致性

### 1.1 做法

- 探针源码由脚本生成：.artifacts/toolchain-spike/spike_swisseph.c（每次运行 scripts/abi/spike-wasm-swisseph.ps1 会重写，内容一致）。
- 只用 Moshier 星历：swe_set_ephe_path("__no_ephe_files__") + SEFLG_MOSEPH。依据是 vendor 目录内 **没有任何 .se1/.se2 文件**（本轮实测：rust/horosa-ephe/vendor/swisseph 只有 .c/.h 与 Makefile 等），即 swisseph 的 .se1 数据不在本仓 vendor 内。
- 编译标志（两端都刻意关掉会改变末位的优化）：
  - wasm：emcc -O2 -fno-fast-math -ffp-contract=off -sEXIT_RUNTIME=1（-ffp-contract=off 禁止 FMA 合并，避免 x87/fma 路径差异）
  - native：cl /O2 /fp:precise（MSVC 严格 IEEE，不做 fast-math 重排）
- 采样点：1984 立春（swe_solcross_ut 315°）、2024 立春、2024 冬至（270°）、1990-01-01T12:00Z 太阳黄经/黄纬/距离，末尾打印 swe_version。

### 1.2 实测结果（两端输出逐字节相同）

    S1 1984-lichun jd=2445735.1380172702 utc=1984-02-04T15:18:45
    S2 2024-lichun jd=2460344.8521769242 utc=2024-02-04T08:27:08
    S4 2024-dongzhi jd=2460665.8892839402 utc=2024-12-21T09:20:34
    S3 sun 1990-01-01T12:00Z jd=2447893 lon=280.81425544575518 lat=1.198568251736384e-05 dist=0.98332808317307852
    SWISSEPH_VERSION=2.10.03

- wasm_sha256 = 8B5296D62F6697B57B13CE42F4DEDD301C36280132BA06EC4BB4E1255F172BE1
- native_sha256 = 8B5296D62F6697B57B13CE42F4DEDD301C36280132BA06EC4BB4E1255F172BE1
- 比对方式：Compare-Object 无差异 ⇒ 脚本输出 RESULT=BYTE_IDENTICAL，退出码 0。

编译产物体量：wasm 352,727 B + glue js 63,271 B（emscripten 3.x 单文件 runtime）；native exe 642,048 B。**0 个编译错误、0 个 stub、0 个 -D 宏补丁**。

### 1.3 与 legacy 金标的关系（重要，避免误读）

2024 立春 UT 08:27:08 → +08:00 == 16:27:08，与 legacy 金标 jieqiTime 完全一致；1984 立春 UT 15:18:45 → +08:00 == 23:18:45，比旧金标 23:18:44 多 1 秒。该 1 秒差**不是** libm/编译器差异（否则 wasm 与 native 不会逐位相同），而是求解流程差异：legacy 的 BirthJieQi.approach 每步把 jd 经 fromJD 量化往返后重算 delta，判据带 0.0003°≈26 秒，整秒落到哪一侧取决于流程而非浮点后端。故本 spike 的结论只主张「跨目标浮点结果一致」，不主张「与 legacy 逐秒一致」——后者由 A 类边界修复单独负责。

### 1.4 可复跑

    pwsh -File scripts/abi/spike-wasm-swisseph.ps1            # 退出码 0 = 逐字节相同
    pwsh -File scripts/abi/spike-wasm-swisseph.ps1 -Clean     # 清理后重建

## 2. S2：Android NDK 交叉编译

工具链：C:/Users/mi/AppData/Local/Android/Sdk/ndk/28.0.12433566（toolchains/llvm/prebuilt/windows-x86_64）。

### 2.1 C 侧（swisseph 9 个 .c）

| 目标 | 命令要点 | 结果 |
| --- | --- | --- |
| arm64-v8a | --target=aarch64-linux-android21 -O2 -fPIC -shared | **OK** libspike_arm64.so 555,888 B，ELF64 / DYN / **AArch64** |
| armeabi-v7a (API21) | --target=armv7a-linux-androideabi21 | **失败**：fseeko/ftello「unavailable: introduced in Android 24」共 6 处，全在 vendor/swisseph/swejpl.c:717/728/729/759/764/795（完整报错 .artifacts/toolchain-spike/android/arm32-api21-errors.txt） |
| armeabi-v7a (API24) | --target=armv7a-linux-androideabi24 | **OK** libspike_arm.so 582,532 B，Machine **ARM** |

结论：Android 侧唯一硬约束是 **minSdk ≥ 24**（swisseph 的 JPL 星历文件读取用 fseeko/ftello，bionic 到 API24 才有）。arm64 无此问题（off_t 天然 64 位）。

**现配置已满足，不需改代码**：`apps/android/app/build.gradle.kts:4-5` 当前是 `compileSdk=36 / minSdk=26 / targetSdk=36`，已高于 24 —— 该约束不构成落地阻塞。

### 2.2 Rust 侧（整个 workspace）

- rustup 已装 target：aarch64-linux-android、armv7-linux-androideabi、i686-linux-android、x86_64-linux-android（另含 aarch64-unknown-linux-ohos，本轮新增）。
- cargo-ndk **未安装**，且不需要：手动给三个环境变量即可（脚本已固化）：
  CARGO_TARGET_AARCH64_LINUX_ANDROID_LINKER=<ndk>/.../aarch64-linux-android21-clang.cmd、CC_aarch64_linux_android 同值、AR_aarch64_linux_android=<ndk>/.../llvm-ar.exe，CARGO_TARGET_DIR 指向 .artifacts 避免污染 rust/target。
- 实测（在仓库根 Cargo.toml 上执行，连带编 horosa-bazi / horosa-qimen / horosa-india / horosa-western / horosa-qizheng / kinperchart 等依赖）：

    cargo build -p horosa-contract --target aarch64-linux-android --release
    => Finished release in 1m 08s / 二次 62.3s, EXIT 0
    => libhorosa_contract.rlib 18,681,796 B

首次冷编 69 秒、二次 62 秒（全部依赖 + 24 条 horosa-contract 警告），说明 workspace 交叉编译是**分钟级**，不是阻塞项。

## 3. S3：HarmonyOS SDK 现状 + NAPI 薄层

### 3.1 SDK 完整性（实测）

| 项 | 实测值 / 路径 | 判定 |
| --- | --- | --- |
| DevEco Studio 自带 SDK | C:/Program Files/Huawei/DevEco Studio/sdk/default/sdk-pkg.json：apiVersion **24**、displayName HarmonyOS 6.1.1、version 6.1.1.125 | 齐全 |
| 独立 OHOS SDK | C:/Users/mi/AppData/Local/OpenHarmony/Sdk/{10,11,12,13,15,20,23} | 多版本并存，可用 |
| 原生 clang | .../openharmony/native/llvm/bin/clang.exe，OHOS (dev) clang 15.0.4（Host Target x86_64-w64-windows-gnu） | 齐全 |
| NAPI 头文件 | .../native/sysroot/usr/include/napi/native_api.h（153,439 B）+ common.h（2,685 B） | **在** |
| ArkUI/ACE 头 | .../native/sysroot/usr/include/{arkui,ace} | 在 |
| CMake 工具链 | .../native/build/cmake | 在 |
| hvigor | C:/Program Files/Huawei/DevEco Studio/tools/hvigor/{bin/hvigorw*, hvigor, hvigor-ohos-plugin} | 在（不在 PATH） |
| ohpm | .../tools/ohpm/bin/ohpm.bat，版本 **6.1.2.285** | 在（不在 PATH） |
| node | .../tools/node/node.exe，**v18.20.1** | 在 |
| hdc | .../openharmony/toolchains/hdc.exe，Ver **3.2.0d** | 在 |
| 模拟器 | C:/Users/mi/AppData/Local/Huawei/Emulator6.1（含 .emu_config）+ tools/emulator | 已装 |

### 3.2 编译实测（新增能力证据）

- C 侧：HarmonyOS clang 一把过 ——
  **OHOS_CC_EXIT=0**，libspike_ohos_arm64.so **557,712 B**（--target=aarch64-linux-ohos -O2 -fPIC -shared，同一份 9 个 .c）。
- Rust 侧：rustup target add aarch64-unknown-linux-ohos 成功（下载 rust-std），并以该 clang 作为 linker/CC/AR 交叉编 workspace ——
  **OHOS_CARGO_EXIT=0**，62.1s（二次 59.7s），libhorosa_contract.rlib **18,678,980 B**。
- 结论：**Harmony 侧不需要额外安装任何东西**（原生 libc 头 + NAPI 头 + clang + hvigor + ohpm 全在），缺的只是工程脚手架与 HAP 打包流程验证。

### 3.3 Stage 工程结构（从本机样例 C:/Users/mi/DevEcoStudioProjects/MyApplication 实证）

    <root>/
      AppScope/app.json5                       # 应用级配置（bundleName、icon、versionCode）
      build-profile.json5                      # 签名/产品/模块装配
      hvigorfile.ts, oh-package.json5          # 构建脚本 + 依赖
      products/default/src/main/module.json5   # HAP 模块声明（1,348 B，本机样例）
      entry/src/main/ets/...                   # ArkTS 页面（Stage 模型 UIAbility）
      entry/src/main/cpp/                      # NAPI：CMakeLists.txt + napi_init.cpp（需新建）
      entry/src/main/resources/rawfile/        # web assets / 星历文件落地点

要点：Stage 模型下 NAPI 的 .so 由 hvigor 调 OHOS clang + CMake 产出，入口在 module.json5 的 abilities/extensionAbilities 与 entry/build-profile.json5 的 externalNativeOptions（abiFilters: ["arm64-v8a"]）。本机样例 oh_modules 已存在（依赖已装），但本轮**未跑** hvigorw assembleHap，故「HAP 能打出来」仍是未验证项（见 §5）。

### 3.4 需要暴露的 ABI 函数（对齐 docs/architecture/2026-10-23-cross-platform-core-delivery.md:49-51）

设计稿 §4 定义三个 C ABI 函数，NAPI 薄层只做「字符串进出 + 内存所有权」的搬运，不做任何排盘逻辑：

| C ABI（horosa-core-abi） | 语义 | NAPI 导出建议 | 备注 |
| --- | --- | --- | --- |
| uint32_t horosa_abi_version(void) | 语义化版本，胶水启动时校验 | abiVersion(): number | 同步返回；启动先比一次，避免 .so 与 ArkTS 侧错配 |
| const char *horosa_calculate_json(const char *req) | 入参 UTF-8 JSON，返回 malloc 的 UTF-8 JSON；失败返回 {"error":...} | calculateJson(req: string): string | 必须在 native 侧一次性拷贝成 napi string 后立刻 free，避免跨线程持有 |
| void horosa_free_string(const char *ptr) | 释放上者返回的指针 | freeString(ptr: number): void（或干脆不导出，由 calculateJson 内部 free） | 推荐**不导出**：ArkTS 无指针类型，导出只会诱发误用；若导出则用 bigint/number 传递 |

ArkTS 侧建议骨架（entry/src/main/ets/core/horosaCore.ets）：

    import core from 'libhorosa_core.so';

    const EXPECTED_ABI = 1;
    export function abiVersion(): number { return core.abiVersion(); }
    export function calculate(req: object): object {
      const out = core.calculateJson(JSON.stringify(req));   // native 侧负责 free 输入缓冲
      const parsed = JSON.parse(out);
      if (parsed.error) { throw new Error(String(parsed.error)); }
      return parsed;
    }

    // 启动自检（在 AbilityStage.onCreate 或首页 aboutToAppear）
    if (abiVersion() !== EXPECTED_ABI) { throw new Error('horosa core ABI mismatch: ' + abiVersion()); }

配套 libhorosa_core.d.ts（放在同目录或 types/libhorosa_core/）：

    export const abiVersion: () => number;
    export const calculateJson: (req: string) => string;

    export default { abiVersion, calculateJson };

签名注意：NAPI 侧统一走 napi_string（UTF-8，napi_get_value_string_utf8 / napi_create_string_utf8），**不要**用 napi_value 递归搬 JSON —— 保持「一个字符串进、一个字符串出」才能在 Android(JNI)、Harmony(NAPI)、Web(wasm) 三端复用同一份胶水语义。

## 4. 对设计稿的直接含义

1. **WASM 优先可行**：swisseph 的 C 源码在 wasm32 下与 x86-64 逐位一致，且 9 个 .c 编译零改造 ⇒ Rust 侧只要把它当作普通 C 依赖（cc crate / 预编 .o）即可跨目标复用。
2. **三端胶水可共用一套 C ABI**：Android(NDK)、Harmony(OHOS clang)、Web(emcc) 均能编同一份 C；差异只在封装层（JNI / NAPI / JS）。
3. **唯一硬门槛是 minSdk 24**（Android 32 位）与 **.se1 星历文件的运行期读取**（WASM 侧需 FS 挂载或改 Moshier，见 §5）。
4. 体积初值：swisseph 单库 wasm 352 KB（gzip 后预计 120–150 KB，未实测），.so 侧 0.55 MB —— 相对 App 总体可接受。

## 5. 未验证清单（明确不主张）

- **S4-a：.se1 / SWIEPH 模式的 wasm 可行性未验。** 本 spike 是 Moshier 模式；生产链（legacy + 本仓 web/src-tauri/resources/ephe）走 SWIEPH + .se1。emcc 版要读 .se1 必须把文件塞进 MEMFS（emcc 的 --preload-file 或 --embed-file），或改 Moshier 并在金标上登记差异（需实测两者差多少角秒）。
- **S4-b：Moshier 与 SWIEPH 的数值差未测。** 若走 Moshier，必须用 1,168 例金标复跑一遍确认不越界（尤其 1 秒级的交节边界）。
- **S4-c：HAP 打包未跑。** 未执行 hvigorw assembleHap（本机样例工程可作模板），故「Stage 工程能打出 .hap 并在模拟器装上」未证。
- **S4-d：真机/模拟器运行未跑。** 未装到 Android 设备或 Harmony 模拟器上验证 .so 加载与 JNI/NAPI 调用。
- **S4-e：性能未测。** 未比 wasm 与 native 的单盘耗时（金标 1,168 例在 native 下约 14 分钟；wasm 通常慢 1.2–2×，未实测）。
- **S4-f：arm32 的 Rust 侧未单独验证。** 仅有 .so 层面证据（armv7 API24）与 cargo 的 aarch64 证据；armv7 Rust 交叉编译（armv7-linux-androideabi）本轮未跑。

## 6. 脚本与产物清单

| 文件 | 作用 |
| --- | --- |
| scripts/abi/spike-wasm-swisseph.ps1 | S1：生成探针 .c → emcc 编 wasm → MSVC 编 native → 两端跑 → Compare-Object + sha256；退出码 0/1 |
| scripts/abi/spike-android.ps1 | S2+S3：NDK 编 arm64/arm32(API21 预期失败,API24 通过) + OHOS clang 编 aarch64-linux-ohos + cargo 交叉编 aarch64-linux-android 与 aarch64-unknown-linux-ohos |
| .artifacts/toolchain-spike/spike_swisseph.c | 探针源码（4 个采样点 + 版本号） |
| .artifacts/toolchain-spike/build-native.bat | MSVC 编译脚本（vcvars64 + cl /O2 /fp:precise） |
| .artifacts/toolchain-spike/{wasm,native}.out.txt | 两端 stdout（sha256 相同） |
| .artifacts/toolchain-spike/spike_wasm.{js,wasm} | wasm 产物 352,727 B + glue 63,271 B |
| .artifacts/toolchain-spike/android/libspike_arm64.so | 555,888 B, ELF64 AArch64 |
| .artifacts/toolchain-spike/android/libspike_arm.so | 582,532 B, ARM（API24） |
| .artifacts/toolchain-spike/android/libspike_ohos_arm64.so | 557,712 B, aarch64-linux-ohos |
| .artifacts/toolchain-spike/android/arm32-api21-errors.txt | 6 条 fseeko/ftello API24 报错原始文本 |
| .artifacts/toolchain-spike/cargo-target/ | 交叉编译 target 目录（rlib 18.68 MB / 18.68 MB） |

复跑（幂等，约 2 分钟）：

    pwsh -File scripts/abi/spike-wasm-swisseph.ps1
    pwsh -File scripts/abi/spike-android.ps1
    pwsh -File scripts/abi/spike-android.ps1 -SkipCargo   # 只验 C 侧

## 7. 纪律与收尾证明

- git status（本轮）：唯一由本任务新增的是 scripts/abi/（未跟踪）与本文档；rust/ 下的 M 项（horosa-bazi、nongli_calendar.rs、goldens/*、bff_goldens.rs 等）是**其他成员**在 D4/A 类轨道上的改动，本任务未触碰（我只读取 vendor 的 .c，未写入 rust/）。HEAD=38a109d。
- 端口：Get-NetTCPConnection 复查 8088/8090/8091/19089/19099/5173 —— **无 LISTENING**（本轮未启任何服务栈，因此也无新进程需要停）。
- 残留进程：仅 node pid 44828，命令行是 dsh 的 billion-context 服务（.../billion-context/dist/index.js start --host 127.0.0.1 --port 18787），非本任务产物，未杀。
- 未执行 git add / commit。

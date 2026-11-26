# BFF 契约迁移台账（round 252：analysis 完成 + Java 源码映射）

- 时间：2026-10-19 19:35（Asia/Shanghai）
- 验收唯一真值：`rust/server-rs/tests/goldens/<kind>.json.gz`（旧 Spring BFF + 固定核心离线录制）
  + `cargo test --test bff_goldens`（`MIGRATED` 内 kind 必须 100%，报告写 `.artifacts/bff-golden-report.json`）

## 一、本轮成果：`analysis` 19/19 + `secondary` 16/16

| kind | 契约模块 | 结果 |
|---|---|---|
| `analysis` | `contract/analysis.rs` | **19/19 精确相等**（零容差） |
| `secondary` | `contract/secondary.rs` | **16/16**（15 例数值全等 + 1 例 400 语义由 server 层还原） |

`secondary` 修掉三处真实偏差（都是「移植公式写法不同」而非算法不同）：

1. **orb 差 1 ULP**：旧核心 `angle_distance(a,b)=abs(((a-b)+180)%360-180)`，
   Rust 原写法 `min(|norm(a)-norm(b)|, 360-…)` 在数学上等价但舍入不同；
   相位误差 `orb = abs(angle_distance - aspect)` 本身是相消相减，1 ULP 直接暴露。
   → `astro_direction_swiss_original::angular_difference` 改为逐位复刻 Python 写法，
     复用 `astroextra_engine::norm180`（`py_mod(v+180,360)-180`）。
2. **形状归一**：旧回包 `target/progressedDate` 只留 `{jd,datetime,date,time}`（`time` 为整秒），
   方法体去 `jd`，星位去 `speed`/`retrograde`（只留 `lonspeed`）。
3. **负 ageDays**：旧核心允许目标时刻早于出生（金标 b12 = `-9788.406597`），
   引擎默认拒绝 → 新增 `allowBackward` 内部开关，仅契约层放行（前端提示口径不变）。

### `java_args()`（后续 Java 系 kind 都复用）

旧 Spring `ModuleArguments.map` 对 Java 系端点（`/chart`、`/astroextra/*`、`/g ermany/*`、`/modern/*`、`/predict/*`、`/india/*`、`/nongli/*`）
看到的入参不是前端 params，而是：

```
date, time, zone,
lat: direction(latitude, true)  → "39n54"（分四舍五入 + n/s）
lon: direction(longitude, false) → "116e24"（e/w）
gender: bool (male=true),
hsys, zodiacal, ad: 1,
+ effective options 平铺到顶层（如 harmonic=9、relocationLatitude…）
```

`direction()` 已有单测锁定 Java 格式（含 `-0.0 → 0e00`）。

## 二、反向验证过的失败教训（本轮已回滚，勿重犯）

把 `harmonic`/`draconic` 直接接到 `western_six_techniques::compute` 会得到
`Engine("invalid object list")`：`derived(kind, p)` 吃的是 **Python chart dict**
（`objects` / `pars` / `angles` / `sunSpeed` / `moonSpeed` / `harmonic`），**不是出生参数**。
正确实现顺序：先建 Python 口径本命盘 dict → 再 `derived` → 再按旧 Spring 形状补 `chart` 外壳。
本轮为避免把 501 语义劣化成 500，已把这两个 kind 的临时接线 **回滚**（`has_legacy` 恢复为 5 个）。

## 三、Java 源码可用清单（`.data/pc-core-build-spike/source/`，共 811 个 `.java`）

这是「Java 独有」批（B6）的参考源，**优先于反编译**：

| 目标 kind | controller | model / helper |
|---|---|---|
| nongli | `astrostudycn/controller/NongliController.java` | `astrostudy/model/NongLi.java`、`astrostudy/helper/NongliHelper.java`(27KB)、`JdnHelper.java` |
| calendar | `astrostudycn/controller/CalendarController.java` | `astrostudycn/helper/CalendarHelper.java` |
| analysis ✅ | `astrostudy/controller/AstroExtraController.java` | `astrostudy/helper/AstroHelper.java` + Python `astroextra.py` |
| harmonic / draconic / relocation / secondary | 同上 `AstroExtraController.java` | 同上（注意 derived 需 chart dict） |
| germany | `astrostudy/controller/GermanyTechController.java` | `AstroHelper.java`（midpoints/tnp/houseFrames/declination） |
| synastry / composite | `astrostudy/controller/ModernChartController.java` | `AstroHelper.java` |
| profection / solararc / solarreturn / lunarreturn / planetaryarc / zodiacalrelease | `astrostudy/controller/PredictiveController.java`(11.7KB) | `AstroHelper.java` |
| india | `astrostudy/controller/IndiaChartController.java`(10KB) | `AstroHelper.java` |
| astrology | `astrostudy/controller/CalcController.java` | `AstroHelper.java` |
| bazi / ziwei | `astrostudycn/**` | `model/BaZi.java`(32KB)、`BaZiDirect.java`、`FateDirect.java`、`ZiWeiChart.java`(23KB)、`ZiWeiPattern.java`；`helper/BaZiHelper.java`(34KB)、`Gong12Helper.java`、`constants/StemBranch.java` |
| liureng-gods | `astrostudycn/controller/LiuRengController.java`(10KB) | `model/LiuReng.java`、`helper/LiuRengHelper.java`(14KB) |

另有 `astrostudycn/src/test/**` 的 Java 单测（立春窗口/纪元边界/南半球月柱/时间算法）可直接变成 Rust 单测断言。

## 四、`nongli` 金标字段谱（1990-01-01 12:00 +08:00，39n54/116e24）

```
dayInt 5, date "1990-01-01", bazi{…}, jieord 20, year "己巳", jiedelta "大雪后第26天",
monthGanZi "丙子", jieqiYearNaying "大林木", dayOfWeek 1, yearJieqi "己巳", leap false,
solarTime "1990-01-01 11:42:14", day "初五", yearNaying "大林木", ad 1, dayGanZi "丙寅",
chef "癸水用事", birth "1990-01-01 11:42:14", yearNayingElement "木", month "腊月", monthInt 12,
jdn 2447892.654328704, jieqiYearNayingElement "木", time "甲午", clockTime "1990-01-01 12:00:00",
direct{directTime "1998-05-05 00:53:28", directAge 8.338260030864198, directTimeJdn 2483810.0287962942, …},
jieqiTime/jieqi/moonJdn/moonTime/qimengYearGua = null, jieqiJdn 0.0
```

**关键结论**：此前标记「未取数」的 `directTimeJdn/directAge` 有确定值，且算法就在
`NongliHelper` + `FateDirect` 源码里 → 不再是阻塞项，属可移植项（`nongli` 与 `bazi` 共用）。

## 五、复跑清单
```powershell
# 契约全量（39 kind，MIGRATED 必须 100%）
cd rust\server-rs; $env:CARGO_TARGET_DIR="$env:TEMP\horosa-engine-target2"; cargo test --offline --test bff_goldens
# 单 kind 全量 diff（不建服务）
cd rust\horosa-engine; cargo run --offline --example dump_legacy -- ..\server-rs\tests\goldens\analysis.json.gz "$env:TEMP\analysis.json"
cd ..\..; python scripts\diff-legacy.py analysis "$env:TEMP\analysis.json"
```

## 六、口径收敛（本轮清理）

- `web/tests/fixtures/module-results.json` 是投影金标（数组前 3、文本前 500、省略大字段），
  仅作**历史留档**；验收门统一为 `rust/server-rs/tests/goldens/<kind>.json.gz`（逐字段全等）。
- 相应删除本轮临时新增的 `scripts/verify-bff-module-contract.py` 与其说明文档，
  避免出现第二套「更宽松」的验收口径误导后续批次。


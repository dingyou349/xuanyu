# 契约批次进度快照（round 306，随时可复跑）

> 验收唯一真值：`rust/server-rs/tests/goldens/<kind>.json.gz` → `cargo test --test bff_goldens`（`MIGRATED` 内必须 100%）
> 单 kind 自测：`contract/goldens.rs::assert_kind("<kind>", fn)`；全量 diff：`dump_legacy` + `scripts/diff-legacy.py`

## 一、已 100%（12 / 39）

| kind | 例数 | 状态 | 宿主文件 / 说明 |
|---|---|---|---|
| qimen | 132 | ✅ MIGRATED | `contract/qimen.rs` |
| chart3d | 24 | ✅ MIGRATED | `contract/chart3d.rs` |
| taiyi | 60 | ✅ MIGRATED | `contract/taiyi.rs` + `rust/kintaiyi` |
| jinkou | 27 | ✅ MIGRATED | `contract/jinkou.rs` + `rust/kinjinkou` |
| analysis | 19 | ✅ MIGRATED | `contract/analysis.rs`（首证「Python 内核 + Spring 外壳」可 f64 逐位相同） |
| secondary | 16 | ✅ MIGRATED | `contract/secondary.rs`（`angular_difference` 复刻 Python 1 ULP 口径、`allowBackward`） |
| zodiacalrelease | 28 | ⏳ 待接线 | `contract/astro_predictive.rs` |
| fendjing | 12 | ⏳ 待接线 | `contract/shusuan_kinastro.rs` |
| shaozi | 12 | ⏳ 待接线 | 同上 |
| nanji | 12 | ⏳ 待接线 | 同上 |
| jingjue | 17 | ⏳ 待接线 | `contract/kin_python.rs`（MT19937 位级复刻） |
| taixuan | 17 | ⏳ 待接线 | 同上（cnlunar 节气压缩表 + 低位在前解压） |

「待接线」= 契约实现已逐字段绿，只等 Lead 在 `contract/mod.rs` 加 dispatch + `has_legacy`、在 `bff_goldens.rs` 加 `MIGRATED` 并跑全量。

## 二、在途（按剩余差异排序）

| kind | 现况 | 精确阻塞 |
|---|---|---|
| **india** | 非 chart 段 **8/8** | 仅缺 `chart` 键（`kinperchart::chart_obj` Phase-2）。金标已重录（清除 Spring 跨日缓存伪差，commit `0099eb5`，双自检通过） |
| **nongli** | 4/12 | ① `directTimeJdn` 1 ULP（4 例，4.7e-10，double 求和分组）② `dayOfWeek` 跨日口径已修待验 ③ b08 夏至需 24 气接口（旧核心走 astropy 节气服务，须先验同源）④ `guolaoGods` 同桶插入序 ⑤ 1 例 `yearNaying` 跨立春取法 |
| **calendar** | 未跑 | 复用 nongli builder，nongli 对齐后快验 |
| **profection** | 除富化外全对 | 31 个 id/顺序、所有 lon 逐位相等、`mansion.idx`/`date`/`lots`/`aspects` 全对；剩 12 个富化键 + `su`（28 宿不等分表）+ `antiscia` 1 ULP |
| **solararc / planetaryarc** | 结构就绪 | `result.chart.objects` 缺 19 个富化键（`enrich_chart_objects`，必须「先旋转后富化」）；`natalChart.aspects` 需 Python 分组 dict 形状 |
| **astrology** | params/predictives/PlanetSign 已对 | 剩 `aspects`(dict 形状)/`mutuals`(同盘互容)/`surround`(1e-13) |
| **synastry / composite** | 装配逻辑已写 | 需 `PerChart` 对象级 `relocate_object/angle/house` + 「就地重算」的 `reinit` |
| **germany** | 15/19 | b08/b08-h2-sid/b09/b10 全为**非 +08:00 时区**用例，仅 `meridian.cusps`(+0.0061°≈1.46s ARMC)/`vertex`(+0.0015°) → 待验 ΔT 或经纬度字符串回转 |
| **bazi** | 0/8（b01 530 处） | 490 处 = `bazi_analysis.rs:494` 的 `gods.sort_by`（Java 不排序，已批准删）；余 `fourColumns` 元素序、`direction/smallDirection` 形状 |
| **ziwei** | 未开工 | `rust/astrostudycn`（Java 口径，勿用前端 JS 的 `ziwei_engine`） |

## 三、未开工（Python kin / 数算大件）

| kind | 阻塞 |
|---|---|
| shenyishu(12) | `vendor/shenyishu` 依赖 sxtwl（C 扩展）出四柱 → 换 `compute_ui_calendar` 并核 23 点/晚子时 |
| geomancy(18) | `astrostudy.geomancy.*` 整包 + 3.9MB 金标文本表 |
| wangji(12) | `kinwangji`(wanji/jieqi/history/classics/xinyi) + cn2an，2.3MB 金标 |
| wuzhao(32) | 最大件：`kinliuren` 地轉天盤（纯旋转 `zip(new_zhi_list(时支), sky_pan_list()[0])`）+ `wuzhao_classics.py`(1336 行) + `wuzhao_leizhan.py`(1011 行)；`rust/kinwuzhao/PORTING.md` 台账可直接续写 |
| tieban(12) | 需独立 crate `rust/kintieban`（两张表 1.3MB+795KB，内联会炸编译） |
| beiji/chunzi/xianqin/qizhengkin | 同族续做（fendjing/shaozi/nanji 已绿） |

## 四、共享 crate 与纪律

- `rust/kinperchart`（`PerChart` 全装配）：`receptions/decl_parallel` 已验证与金标逐字段相等（`astro_engine.rs:803` 即 Windows PerChart 逐字移植）；**`mutuals` 必须新移植** flatlib 尊贵表 + `Chart.getMutuals`（同盘互容，≠ 合盘 `_computeMutuals`）；`aspects/immediate/sign` 必须移植 `flatlib/tools/chartdynamics.py` + `flatlib/aspects.py`（moiety 容许度），输出 `{body:{Applicative/Separative/Exact/None/Obvious}}`；`chart_obj` 26 键 Phase-2；`relocate/reinit` 必须对象级、就地重算。
- `rust/astrostudycn`（bazi/ziwei Java 口径）：已加 path 依赖；当前任务是回绿（`four` 作用域）。
- **并发纪律**：日常测试各自私有 `CARGO_TARGET_DIR`（`%TEMP%\he-<family>`），共享验证用公共 `%TEMP%\horosa-engine-target2`；落盘前 `cargo build --offline -p horosa-engine` 必须 `Finished`（7 路并发，红一次全体停摆）；`LNK1104` = 残留进程持有 exe，先杀同名进程。

## 五、已知必须修的共享引擎缺陷（契约层禁止补偿）

1. `astro_engine::get_chinese_su` 用等分 360/28，旧核心用**二十八宿不等分**宿度表 → 临界点给不同宿（`Sun@303°` 我们「斗」、金标「女」）；
2. `astro_engine::calc_antiscia` 写法差：Python `norm(360 - lon + 180)` vs 本仓 `norm(180 - lon)` → 1 ULP；
3. `bazi_analysis.rs:494` 神煞排序（已批准删除）；
4. `bazi_calendar.rs` 缺 6 键（`nongliMonth/timezi/season/tiaohou/ad/adjustJieqi`）→ Tauri 八字 UI 一直吃 null（已修复：只增不改 + `timeOffsetJDN` 改 `offset/3600.0/24.0`）。

## 六、复跑与「亚秒/取整」残差诊断（2026-10-19 补，astro_predictive 组）

**标准复跑**（astro 系必须单线程：`EphemerisSession` 持进程级 `SESSION_LOCK`，并行会互锁）：
```powershell
$env:CARGO_TARGET_DIR="$env:TEMP\he-astro"; $env:CARGO_INCREMENTAL="0"
cd rust\horosa-engine
cargo test --offline --lib astro_predictive -- --test-threads=1 --nocapture
```

**诊断亚秒残差：用本机 Python 直接复刻旧核心链路**（比读源码猜快一个量级）：
1. 本机 `python` 3.11.9 已装 `pyswisseph`；仓库 `.runtime/core/<sha>/project` 下的 `flatlib-ctrad2` 可直接 `sys.path.insert` 后 import。
2. 只复刻「时间→jd→取整→显示串」这一小段（不必跑整条 astropy 管线）：`swe.julday` → 时间链 → `flatlib.datetime.Datetime` 的取整/显示。
3. 已实证的典型根因（**通用**，不止返照）：`flatlib/datetime.py:253 getLocalGregoDate` 走 `sweJdnDate` 的
   `swisseph.jdut1_to_utc(localJD, geoflag)`，返回 `(y,m,d,h,mi,sec: **float**)`，而 `toCNString` 用 `'%02d' % sec`
   → **截断**小数秒（实测 `sec=32.81032472848892` 显示 `32`；手工 `Date/Time` 拆解会给 `33`，差 1 秒）。
   Rust 侧对应 `horosa_lib::ephemeris::EphemerisSession::ut1_to_utc(jd, gregorian)` + `second as u32`
   （先例：`web/src-tauri/src/astro_primary_direction_original.rs:257-272`）。
4. 同类「契约层 vs 旧 core」口径差速查：经纬度必须走**弧分级字符串**（`contract::direction`，151.21→`151e13`=151.2166667）；
   `swe_houses_ex` 只吃 `tjd_ut/lat/lon/hsys`+内置 ΔT，**不读星历文件**（`SEFLG_MOSEPH` 与 `SWIEPH` 的 houses 逐位相同，
   故 Moshier 只影响 `swe_calc_ut` 系行星/月亮黄经）。

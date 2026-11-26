# 全量 Rust 迁移状态快照（2026-10-20，round 256）

验收唯一真值：`rust/server-rs/tests/goldens/<kind>.json.gz` → `cargo test --test bff_goldens`
（`MIGRATED` 内 kind 必须 100%；报告写 `.artifacts/bff-golden-report.json`）

> 更新（2026-10-22）：本文是 2026-10-20 历史快照；当前 BFF 金标 779/779 全绿、39 个 kind 有金标文件（`lingqijing` 无），契约 catalog 40 kind。

## 一、已入册（25 / 39 kind，549 例逐字段全绿，commit `b339ffe`）

| 家族 | kind（例数） |
|---|---|
| 传统术数 | qimen 132、taiyi 60、jinkou 27 |
| 基础排盘 | ziwei 12、bazi 8 |
| 占星技术 | india 8、analysis 19、germany 19 |
| 推运合盘 | secondary 16、profection 16、solararc 16、planetaryarc 22 |
| 历法 | chart3d 24、nongli 12、calendar 12、zodiacalrelease 28 |
| 数算 | fendjing 12、shaozi 12、nanji 12、beiji 12、xianqin 12 |
| 易筮 | jingjue 17、taixuan 17、shenyishu 12、wangji 12 |

## 二、剩余 14 个 kind

| 阻塞 | kind（例数） |
|---|---|
| `kinperchart::chart_obj()` 缺 12 键 | astrology 19、synastry 12、composite 12、solarreturn 16、lunarreturn 16（75 例） |
| 未开工（Python kin 族） | geomancy 18（依赖面勘查中）、wuzhao 32 |
| 未开工（数算/Java） | chunzi 12、qizhengkin 12、tieban 12（独立 crate）、liureng-gods 12（Java 批） |

> `auxiliary-gong12`/`-pithy`/`-guasym` 是前端辅助面板，不在 39 金标矩阵内。

## 三、`chart_obj()` 剩余 12 键（当前最大单点，一次解锁 5 kind）

`fixedStars → fixedStarSu28 → stars → signsRaDoubingSu28 → su28Adjust → su28Virtual → beidou → beiji → timerStar → dayerStar → sunRiseTime → sunSetTime`

已就绪：14 键（含 `antiscias` 3/4 项逐位、`orientOccident` 19/19、`displayCoord`）；六张表已转录
（`su28.rs`/`stars.rs`/`dayer.rs`，含「反误修」断言：67 条不去重、`SuDeg` 和=365.25、`beiji` 跳过 Polaris、双星期基差恒 1）。

## 四、已固化的口径铁律（新增 kind 必须逐条反证，禁止套用）

1. **逐 kind 节气边界**：`taixuan`=日期粒度 ｜ `shenyishu`=sxtwl 交节时刻 ｜ `wangji`=`jq()` 交节时刻（b03 1984-02-04 23:30 三例对照，年/月柱相反）；
2. **字段级双口径**：同一响应 `raw`（ward-year 1989）与 `fullText`（原始年 1990）两套干支并存，按字段溯源、禁止统一；
3. **函数内不对称**：`display_pan` 的 `農曆`/干支用原始年，`節氣`/九卦/會運世用 ward-year；
4. **表级**：`gong_wangzhuai`（八卦级旺衰）≠ `shenyishu` 五行×季令表，各自对回各自金标；
5. **保真 vs 对齐**：繁简映射（`jieqi_name` 5 对、`shensha` 字形、`齋`类）属保真，金标未覆盖时也要按旧核心输出；
6. **副作用键**：`sunPos` 只在本命对象侧，`getAspects()` 之后复制的盘必须剥（`strip_sun_pos`）；
7. **禁忌**：不许按用例挑口径/微调阈值/填近似值；无法逐位对齐即报缺口并留痕。

## 五、契约门（fail-closed）

`rust/server-rs/src/lib.rs` 只认 `horosa_engine::contract::has_legacy(kind)` —— 未迁移 kind 一律
**501 `NOT_MIGRATED`**。曾有 `is_native_chart_kind` 旁路导致 `astrology` 以原生引擎形状返回 200
（与旧 BFF 契约不同形），已修复（`bab46ba`）。

## 六、复跑命令

```powershell
# 全量验收（39 kind，MIGRATED 必须 100%）
cd rust\server-rs
$env:CARGO_TARGET_DIR="$env:TEMP\horosa-engine-target2"; $env:CARGO_INCREMENTAL="0"
cargo test --offline --test bff_goldens

# 单 kind 自测（契约模块内）
cd rust\horosa-engine
cargo test --offline <kind>_golden -- --nocapture

# 亚秒/取整残差诊断：用 python + pyswisseph 复刻 Python 链路（详见
# 2026-10-19-contract-progress-snapshot.md 第六节）
```

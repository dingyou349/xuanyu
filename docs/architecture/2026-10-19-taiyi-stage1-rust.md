# 太乙神数阶段 1 完成：Rust 原生出数（346/346 金标）

- 时间：2026-10-19
- 前置：`2026-10-19-taiyi-oracle-functions.md`（阶段 1 顺序）、`2026-10-19-taiyi-dual-reference.md`（移植源判定）
- 结论：`taiyi-original-source-oracle.json` **346 组 / 25 函数逐字段全等**；太乙已作为 Rust 原生技法
  接入 `metaphysics_engine::compute_traditional` 与 `server-rs`，运行时不依赖 Java/Python。

## 一、模块映射（1:1 对应原版前端 core，逐字移植）

| 原版 JS（`web/src/platform/taiyi/`） | Rust（`web/src-tauri/src/`） | 金标组数 |
|---|---|---|
| `TaiYiCore.js`（常量表部分） | `taiyi_tables.rs`（**机械生成**，见下） | 由 findCal/calcTaiyiPan 反向校验 |
| `TaiYiCore.js`（排盘/年系/文案） | `taiyi_engine.rs` | `findCal` 144 + `calcTaiyiPan` 88 + `buildPalaceMarks` 4 + 年系 21 + 文案 21 |
| `taiyiSchool.js` + `dateStrSafe.js` | `taiyi_school.rs` | `applyTaiyiSchool` 8 |
| `taiyiDuanfa.js` | `taiyi_duanfa.rs` | 断法 10 函数 × 4 + `computeVictory` 4 |
| `taiyiGeju.js` | `taiyi_geju.rs` | `computeGeju` 4 |
| `taiyiShuli.js` | `taiyi_shuli.rs` | `computeTaiyiShuli` 4 |
| `taiyiNayin.js` | `taiyi_nayin.rs` | `computeTaiyiNayin` 4 |
| `TaiYiCore.js::buildTaiyiSnapshotLines` | `taiyi_snapshot.rs` | 4 |
| `compute.ts`（`buildTaiyiNongli` / `computeTaiyiPan`） | `taiyi_nongli.rs` | 端到端复算（见验证） |

接线（改动极小）：
- `web/src-tauri/src/lib.rs`：新增 9 个 `pub mod taiyi_*;`
- `web/src-tauri/src/metaphysics_engine.rs`：`"taiyi" => crate::taiyi_nongli::compute_taiyi(params)`
- `rust/server-rs`：**未改**——白名单早已含 `taiyi`，接线后自动返回真实盘面。

## 二、关键口径

1. **移植源 = 前端 JS，不是 Python kintaiyi**：金标 `fn` 名（`findCal`/`calcTaiyiPan`/`applyTaiyiSchool`…）
   即 JS 导出名（round 136 已判定）；`vendor/kintaiyi` 是另一份实现，字段/数值不同源，本轮不采用。
2. **常量表机械生成**：`scripts/generate-taiyi-rust-tables.py` 从 `TaiYiCore.js` 源码直接抽出
   `DI_ZHI/GONG16_ORDER/JIEQI_ORDER/SF_LIST(72)/SKYEYES_YANG|YIN(72)/FOUR_GOD|SKY_YI|EARTH_YI|ZHI_FU|OFFICER_BASE(36)/YANG_CAL|YIN_CAL(72×3)`
   与三张选项表，逐表断言条目数（禁止手改）。表值最终由 144+88 组金标反向校验。
3. **JS 数值语义原样保留**：`%` 截断取余 + `mod(v,m)` 归一、`parseInt(v,10)` 回落、
   `||` 空值回落（`''`/`0`/缺失同假）、`Math.floor/round` 等价写法。积数 `accNum` 用 `i64`
   （时计/分计可达 8.5e9，超过 i32）。
4. **太乙落宫恒由太乙数派生**（`num2gong(getTaiyiNum(...))`）：原版注释记录「旧阳遁落宫表阴遁曾照抄」
   已归正，移植照此口径，72 局全等。
5. **命法（style=5）**：`styleForPan=3 / tnForPan=0`，`methodLabel`/`methodSource` 固定「命法不适用」。
6. **农历四柱适配层**（`taiyi_nongli.rs`）：完全复用 `bazi_lunar::compute_ui_calendar`（本仓对
   lunar-javascript 1.7.7 的高保真移植），不另写历法。

   | 原版 lunar-javascript | Rust 取值 |
   |---|---|
   | `getYearInGanZhi()` | `nongli.yearGZByLunar` |
   | `getYearInGanZhiByLiChun()`（按日） | 同日期 `23:59:59` 的 `pillars.year`（Exact 口径） |
   | `getMonthInGanZhi()`（按日） | 同日期 `23:59:59` 的 `pillars.month` |
   | `getDayInGanZhi()` / `getTimeInGanZhi()` | `pillars.day` / `pillars.hour` |
   | `Math.abs(getMonth())` / `getDay()` | `nongli.monthNum` / `nongli.dayNum` |
   | `getPrevJieQi(false)` / `Math.max(1, dayDiff+1)` | `nongli.jieqi` / `nongli.jiedelta` |

   「日末 Exact == 当日按日比较」的依据：原版 `ByLiChun`/`MonthInGanZhi` 用日期串比较交界，
   `*Exact` 用时刻串；同一日 23:59:59 已越过当日任何交界。已用真实 lunar-javascript 1.7.7
   对 1900–2050 逐日/边界/随机点做 **165,456 + 23,840 组**实测，0 差异（见 teammate 报告，ad-hoc 未入库）。

## 三、验证链（可复跑）

1. **验收（真实 crate，权威）**——`rust/horosa-engine`：

   ```
   cargo test --offline --test taiyi_oracle        # 13 passed：346 组逐字段 + 函数面守卫
   cargo test --offline --test taiyi_nongli_parity # 6 passed：四柱适配 + 端到端 + fail-closed
   ```

   `taiyi_oracle.rs` 覆盖：`findCal 144`、`calcTaiyiPan 88`、`applyTaiyiSchool 8`、
   `buildPalaceMarks 4`、`buildTaiyiSnapshotLines 4`、年系 21、文案 21、断法 40、格局 4、胜负 4、
   数理 4、纳音 4，并用 `oracle_function_surface_is_complete` 锁定「346 组 / 25 函数」函数面
   （金标漂移或漏移植立即失败）。
2. **开发快速台**（不入库，`.artifacts/taiyi-port/harness`）：5 个 `cargo run --bin check_*`
   以 `#[path]` 直接挂载真实模块，秒级反馈，避免每次都重编 3.6MB 主 crate。本轮全部由它收敛到 346/346。
3. **BFF 冒烟（实测）**：`rust/server-rs` 起服务后

   ```
   POST /api/v1/charts/calculate
   {"kind":"taiyi","params":{"date":"1990-05-18","time":"16:30:25","style":3,"tn":0}}
   → 200；result.result.ok=true、engine="taiyi-original-source"、
     palaceMarks=28 / palace16=17 / branch12=12、taiyi=子(8)、kook=陽遁二十一局、accNum=8496525117
   POST 非法日期 → 500 {"code":"ENGINE_ERROR"}（fail-closed，不返回示例盘）
   ```
4. **回归**：`cargo test --offline -p horosa-engine` → 奇门契约金标 2 组 + 太乙 19 组全绿；
   `cargo build --offline -p horosa-server` 通过；`horosa` lib 警告数未增加（43 → 43）。

## 四、已知偏差与后续

| 项 | 现状 | 处理建议 |
|---|---|---|
| BFF 文本归一化 | `server-rs` 对非 qimen kind 做 `阳遁→陽遁 / 时→時 / 门→門` 等全局替换，太乙 `kook.text` 输出为繁体（引擎层为简体，金标同简体） | 若要逐字保真，按 kind 收敛替换白名单（本轮未改，属既有 BFF 行为） |
| `style/tn` 类型 | 引擎签名 `i64`；原版 `Number()` 允许小数/NaN→退化盘 | 入口已做「非数字回落缺省、小数截断」；金标全整数，无影响 |
| `applyTaiyiSchool.overrides` | 原版是 `Set` → `JSON.stringify` 恒 `{}`，金标即 `{}`；Rust 同样返回 `{}` | 需要真实名单时另加 pub fn（不要改金标结构） |
| `jinianOfPan` 异常语义 | 原版对「非空但不可解析的 dateStr」抛 TypeError；Rust 跳过覆盖不 panic | 入口已先做日期校验，实际不可达 |
| Python 独有面 | `taiyimishu.py`（秘数/格局文本）、`taiyi_life_dict.py`（命法数据）、史料文本**不在本金标内** | 阶段 2/3 若要做，须先补对应金标（禁止以 Python 在线对拍） |

## 五、复跑清单

```powershell
python scripts/generate-taiyi-rust-tables.py           # 重新生成常量表（应与提交一致）
cd rust/horosa-engine; cargo test --offline --test taiyi_oracle
cd rust/horosa-engine; cargo test --offline --test taiyi_nongli_parity
cd rust/server-rs; cargo build --offline -p horosa-server
```

# 玄语七政四余 · 十种择日瞬时判据原版批量对齐

日期：2026-10-12。开始时本地 master / origin/master：3947ace。遵循分组实现并只在本批末尾统一 Rust 全库的工作方式。

## 此次真实实施的原版函数

原版 Windows 星阙 `astropy/astrostudy/qizheng_election_scan.py` 的十个叶子求值器（各自独立的条件类型）：

| 对齐方法 | 原版函数 | 原版语义 |
|---|---|---|
| `body_in_gong` | `_eval_body_in_gong` | 曜星落地支宫命中给定集合 |
| `body_in_xiu` | `_eval_body_in_xiu` | 采用真实二十八宿归属，不按等分 360° 伪造 |
| `dignity` | `_eval_dignity` | 果老庙旺落陷原始表 |
| `dignity_seven` | `_eval_dignity_seven` | 星曜垣庙旺乐喜怒七态任一满足 |
| `deg_lord` | `_eval_deg_lord` | 实际所属宿的度主归属 |
| `speed_state` | `_eval_speed_state` | 逆/顺/留/迟/速及各行星留阈值、显式阈值 |
| `combust` | `_eval_combust` | 焦/伏/不伏焦，太阳与指定曜星黄经距离 |
| `day_night` | `_eval_day_night` | 原版太阳地平高度严格大于零定义昼 |
| `asc_gong` | `_eval_asc_gong` | 上升点所在地支宫 |
| `body_rel` | `_eval_body_rel` | 两曜星座差 0、6、4/8 = 同宫、对冲、三合 |

## 星阙源码独立 golden 的生成方法

`scripts/generate-rust-qizheng-election-snapshot-oracle.py` 直接读取原版 Python 文件并将上面十个 `_eval_*` 函数、它们的 `_dignity_of`、`_step_for`、`_lat_step`，以及 `election_scan.py` 的 `_find_flips`、`true_intervals`、`norm_intervals` 从**原始 AST 不作函数体改写编译运行**。本机普通 Python 无可用 `swisseph`，因此本次只提供固定、外部给定的同一时刻 `QizhengMoment` 数据适配对象，调用的是原版函数和原版区间内核，而不是自行编码结果或调用 Rust 生成测试答案。

对 64 组显式冻结的星曜位置、速度、宿位、太阳高度、上升宫、极端交界值分别试验十种判据及细分模式，生成 **1,664 条原版源码实际判断**。原版方法返回该微小固定区间的区间集合，独立真值根据原版返回区间是否覆盖中心时刻转为 Boolean；由于输入 moment 恒定，本测试**只断言单时刻叶子逻辑，不验证时间扫描切边、原版 Swiss 天体位置和时区格式化**。

冻结文件：`web/src-tauri/test-data/qizheng-election-snapshot-original-oracle.json`。原版常量独立提取到 `web/src-tauri/resources/qizheng-election-snapshot-source-tables.json`，供真实 Rust 运行，不从 golden 获取答案。

原版 SHA256：

- `qizheng_election_scan.py`: `288bc0eb56d21634d8ac894322be0e2e77d612f0907c1c331f92dfc251fb4e5f`
- `election_scan.py`: `a6af62202d898f22abb49d62a47a5c4c6baaf3a84da88756bb7caebb3541ae65`
- `guolao_const.py`: `7665dc9b7e9e564ff4ed30cbaf3c630c5a88aea9f76763d19314965267c20cd1`

## Rust、RPC、界面

- 新 Rust：`web/src-tauri/src/qizheng_election_snapshot.rs`，十种方法使用独立原版常量资产计算布尔值。真值输出只在 `#[cfg(test)]` 下读取。
- 新正式 RPC：`qizheng/election/snapshot`，参数 `method/params/snapshot`；始终返回 `completeQizhengElectionScanAvailable:false`，因为尚未完成时间范围真实 Swiss 星历动态搜索。
- 七政现有工作台增加“择日判据”入口；从当前实际排盘的星体黄经、速度和显式实测宿位构建快照，不借用静态例盘、假设平均 28 宿、不伪造太阳高度。缺真实输入、Rust 不可用、原生返回形态异常时失败关闭，输入变化清除旧判断。

## 本次实测与残余范围

- 独立原版 Python AST + 原版区间函数实际运行：1,664 组，10 方法，成功生成。
- Rust 专项原始真值 / RPC / 失败边界：**3/3 通过**。
- 本轮新增 UI 测试加原有七政 UI 回归：**12/12 通过**；TypeScript `tsc --noEmit` **通过**。
- **统一完整终验实际通过：Rust 全库 296/296（0 失败，完整 Rust 阶段 180.71 秒，测试本体 179.24 秒）；受影响七政前端 Vitest 12/12（6.67 秒）；`pnpm --dir web build` 中自带 TypeScript `tsc --noEmit` + Vite 正式构建全部通过（68.23 秒）**。一次完整最终批次总计 255.66 秒，没有对十个叶子重复各跑 Rust 全库。Vite 仅有已有的动态导入和大 JS chunk 非阻断警告。原始 JSON 报告保存在本地 `.artifacts/qizheng-election-snapshot-final-validation.json`，不纳入 Git。**仅跑本批七政相关前端 Vitest，不声明全体前端测试通过**。

**后续缺口与风险：** 原版 `scan/explain_at` 的任意时段 Swiss Ephemeris 计算、真实动态宿界 mode2/mode3、区间边界二分、组合 AND/OR/XOR/NOT、立春换岁化禄以及跨时区与极纬度扫描尚未移植完成。此批不代表七政择日全功能对齐，也不代表其余七政盘面所有流派已经对齐。

其它会话生成的 Android 和数算文件不得删除、暂存或意外提交。

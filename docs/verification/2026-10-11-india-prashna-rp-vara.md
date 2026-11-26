# KP 问事盘：日出 Vara、七项 Ruling Planets 原生对齐

日期：2026-10-11；基线：最新 master `64e804f`。本轮仅扩展印度占星 Prashna 子模块，保持其他技法已验收结果不变。

## 独立真值及算法

权威源码：Windows 星阙 `astropy/websrv/webindiasrv.py::_prashna_kp_block`、`_weekday_from_jd_local`，`flatlib/ephem/eph.py::lastSunrise`，`astropy/astrostudy/india/kp_system.py::ruling_planets_extended`。之前由原版 Python 和 Swiss 真正执行后保存的独立 golden 为 `web/src-tauri/test-data/india-prashna-oracle.json`。不以 Rust 算法生成或模拟 golden。

- Rust `india_kernel::last_sunrise_jd` 独立使用 Swiss `swe_rise_trans`，基于 `jd-1.0` 求最近日出。与之前供盘面展示的日出窗口 **`jd-0.5`** 区分。
- Swiss 极区返回 `status=-2 / JD=0` 时，保持原版 `pyswisseph` 的数值行为；只有 `status=-1` 当成错误，并回退民用日期的星期。该极端边界虽然地理上无意义，属于已有源 golden 的兼容要求。
- 保存民用曜日（周一 0）与最近日出所在当地日期星期，通过源码 `floor(sunrise_jd + zone/24 + 0.5)-2440588` 转换；RP 使用日出曜日，而非民用曜日。
- 7 项 RP：问时真实上升星座主／宿主／子主，真实月亮星座主／宿主／子主，最近日出星期主。保持原版的七项命名、原始组件顺序与去重集合顺序；**不可使用 KP 问数反解上升代替实际问时上升**。
- 保留旧原版的岁差参数优先级，`indiaAyanamsa` 明确指定时不会因“强制 KP”文字而覆盖。
- 非法极区纬度下，本命星历 kernel 用安全纬度仅求与地点无关的 JD；RP 的真实上升点仍按原请求的瑞士问时宫始重新计算。
- Swiss 会话非重入：分宫 session 释放后才能再次执行日出搜索，避免死锁。缓存以精确问时 JD、纬度、经度位串三元组为键，最多 128 项且所有值均来自真实 Swiss 算法。

## 对照与回归

复用同一原版问事 249 个独立问数输出与 23 个边界／主题／坐标样例合计 **272 组**，除了此前严格对照的 12 宫 CSL、Significator、节点代理与 CSL 判词，本轮新增 `vara` 与 `rulingPlanets` JSON 完整对象逐字段相等核验。重点包括民用日与日出日不一致的极区、非物理纬度、不同经度和时区。

移动端印度占星 KP 问事面板新增原生 Vara 对比与七项 RP 表格；响应缺失或字段不全时不伪造结果，并增加相关渲染和拒绝展示测试。

适用命令：`cargo test --manifest-path web/src-tauri/Cargo.toml original_frozen_kp_question_placidus_cusps_source_golden --lib`，`cargo test --manifest-path web/src-tauri/Cargo.toml --lib`，`pnpm --dir web typecheck`，`pnpm --dir web exec vitest run tests/vedic-kp-horary-native.test.tsx tests/native-india-routing.test.ts tests/vedic-studio.test.tsx`，`pnpm --dir web build`。

**尚未实现**：完整问时 Vimshottari 五层及应期窗口真实串联、全部 Prashna KP 输出体对齐，以及 Parashari/Tajika 等流派完整组合。只承诺本阶段经过 golden 验收的 Vara/RP 字段，不设置 `completePrashnaAvailable=true`。

Git 提交应排除其他会话已有神数正传脚本／oracle、Android 星历二进制和 gradlew 行尾更改。

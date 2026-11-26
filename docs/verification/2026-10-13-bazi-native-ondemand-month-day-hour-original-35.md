# 2026-10-13 八字一级模块第二阶段：真实 Rust 流月/流日/流时按需计算与取消假起运

> 本文件为本地中文验收，不加入 Git；测试生成 JSON 不加入 Git；跨端实机测试按用户要求排除。基础 master=e980b10。

## 星阙原版源码独立核对
- Windows 原版 astro study UI `utils/baziLunarLocal.js` 的 `buildFlowMonthsByYear`、`buildFlowDays`、`buildFlowHours` 作为独立源码金标，保留 `web/src-tauri/test-data/bazi-ui-oracle.json` 既有资源（本次不生成/不提交新JSON）。
- 既有完整 UI 393 案例已证实 `gong12God: {}` 与 `tiaohou: []` 是原版 `buildLocalBaziResult` 的真实占位，不能将另一 Java 排盘接口的 `gong12God`、调候对象不经验证拼到此原版结果，否则主接口源字段会不一致。
- 原移动版 `BaZiLuckFlowPanel.tsx` 之前存在“无 direction 则默认8岁起运8步大运”、缺少小运则自行推小运、无原版流月则固定24节气日期、流日用固定30天干支；这些是非真实数据源，在真实太阳时、立春、节气时刻、流年切换时可造成重大实盘误差。

## 本轮实施
1. `web/src-tauri/src/lib.rs::chart_rpc` 新增 `bazi/flow-months`、`bazi/flow-days`、`bazi/flow-hours` 三个真实 Rust RPC，在合法1-9999年、公历合法月份、原命盘有效日干条件下直接调用原始 Rust 端 `bazi_ui::build_flow_months_by_year` / `build_flow_days` / `build_flow_hours`；无原生时不返回假盘，非法输入返回错误。
2. `web/src/renderers/baziNativeFlowBridge.ts` 真源异步请求、引擎身份和干支合法性及日历字段校验，按源对象字段还原十神和日期；浏览器 demo 没有 Tauri 时返回 null。
3. `web/src/renderers/BaZiLuckFlowPanel.tsx` 全面移除“固定8岁起运8运×10年”、自行推童限小运与固定节气流月、浏览器日期猜测30流日。若本命盘携带原版已算 `subDirect.flowMonths`，直接使用；若选到其他流年，按年、日干、出生年及出生月异步请求 Rust 真节气流月。选到节气月，则调用两个月真实 Gregorian 来源流日组成起节后30日（源历法返回不足则如实显示不足），附原典十神与纳音，不使用本机时区。缺少原生或记录则显式提示，而非静默伪造盘。
4. `web/src-tauri/src/tests.rs` 针对真实 Windows JS `bazi-ui-oracle.json.helperCases` 比对6份流日 +5份流时+24份流月共35组逐字段金标；Windows helper 对非法月份0/13返回空数组，公共RPC故意更严格拒绝这些无效请求，不纳入35组有效入参案例。
5. `web/tests/bazi-native-flows-original.test.tsx` 新增6项回归，直接解包Windows原版流月/闰年29天流日金标、不可推造八岁大运、缺运提示、真实原生 RPC、非法及伪造返回拒绝。

## 实际验证
- `cargo test --lib bazi_on_demand_real_flow_month_day_hour_rpc_matches_original_35_cases`：1/1通过，对应35份独立真实源JSON逐字段一致；非法月份0/13采用公共接口Fail Closed。Rust编译成功。
- `tsc --noEmit`：通过。
- `vitest run` 五份八字源与交互测试共30/30通过。
- `vite build`：1,587模块成功；既有大chunk提示非阻断。
- 尚未执行 Rust 全库回归（为避免重复长编译，本轮专项优先）；不会据此称八字全模块100%。
- 不提交 docs、测试生成JSON及无关 Android/数算工作区脏文件。

## 后续八字仍有缺口
- 原版全部十神、神煞、流运细项面板、古法盘/精盘切换、历史存档全格式、流时第五级展示、特殊日期和四柱干支分界所有组合仍待进一步端到端验收。
- 更高层级Java版八字解释与原版UI本命结果结构不同，不能不经独立源验证混接。续按整一级模块批量源对齐，最后统一Rust全库、TS/Vitest/Vite。

# 2026-10-13 八字一级模块首批：全计算选项正式Rust重算与四种晚子时/性别源终验

> 本地中文验收文档；按用户明确要求，不纳入 Git。测试生成 JSON 也不加入 Git。不做跨端实机测试。

## 上阶段奇门结束后确认
master 起点 3de5af4；前阶段奇门五家1650份16章节Rust完整全文及官方路由通过、Rust全库378/378已推送。转为八字项目重点补全，与其他 Android/数算未提交工作区变动无关。

## 八字全貌已有资产
已存在真源的 Rust bazi_lunar、bazi_calendar、bazi_columns、bazi_analysis、bazi_interpretation、bazi_ui、bazi_ui_flows、bazi_ui_metadata、bazi_ui_gods，原版来源 Windows astrostudyui/src/components/cntradition/ 下 CnTraditionInput.js、BaZi.js/PaiBaZi.js。原有源金标：bazi-lunar-oracle.json(958 cases +579 yearCases)、bazi-ui-oracle.json(393 UI cases及复杂metadata/helper)、bazi-analysis、bazi-columns、bazi-interpretation等。正式计算Tauri calculate_chart("bazi")->compute_bazi->bazi_ui::compute_bazi_ui；独立 Java 四柱解释路径在 compute_java_bazi 中，不能未经原版验收直接替换UI主路由。

## 本次已修复的真实缺口
- Windows CnTraditionInput.onZiHourModeChange 在zichu、zichuToday、yezi、zizheng四态必须同时设置 after23NewDay/lateZiHourUseNextDay = (1,1)/(1,0)/(0,1)/(0,0)。既有移动端仅更新本地 ziHourMode，未可靠触发计算。新增 baziSettings/baziCalculationInput.ts，11项影响实际起盘的源选项实时构建正式Tauri请求，兼容根选项+options嵌套、原始全部其它参数和原版地点经纬。
- 重点**性别类型缺陷**：旧前端送“female”/“male”字符串给真实Rust bazi_lunar，内部原版 js_number(gender)!=0，两个非数值字符串皆落入 male。现在传PC源数值0(女)/1(男)/-1(未知按男)；同一个事件仅触发一次计算。
- 计算型（gender/timeAlg/phaseType/godKeyPos/ziHourMode/minggongMethod/fenyeVersion/southMonth/dayunPrecision/cangVersion/zodiacBoundary）设置变更直接触发当前完整选项重算，流派及纯展示选项无需额外耗时起盘。
- 五档时间微调(4分钟/小时/天/月/年)从机器本地时区 Date 改为独立民用日历 UTC 方法，避免DST错误；31日至2月底自动截尾、闰年2/29跨年、午夜跨日及保秒。输入非法日期和24:00等拒绝虚构结果。
- chartData存盘只给lat/lon而非latitude/longitude时也能正确还原并在重新起盘中同时传两套经纬键。
- 添加新的原版输入桥TS + Vitest综合10条回归，以及Rust入口两个真正的源约束测试：四种晚子时请求对比现有**未修改Windows原版bazi-lunar-oracle**的四柱，以及女0/男1的实际官运方向区别。

## 集中验证（本轮实际完成）
- Rust `cargo test --lib bazi_ui::native_ui_request_parity`：2/2成功，Windows source原版四种日/时边界4组均逐柱一致；男/女大运方向真实不同。
- TypeScript `tsc --noEmit`：通过。
- Vitest 4文件：24/24成功，包含新增10条设置链/四种晚子时/闰年/月末/DST/单次性别回归，以及原有八字细盘、大运流年、PC校准。
- Vite生产构建：1586个模块，成功，历史大chunk提示（不阻断）。
- 无全库Rust 380+遍历；本批Rust专项已有实际运行及正常编译验证，完整八字模块尚未收口不得宣称100%。

## 后续八字一级模块仍需移植与终验
1. 原版选项矩阵逐项核对八字四柱、命身宫/胎元、八字元辰、四季/南半球、藏干分野、神煞查法/分类与归属口径；
2. 统一星阙原版页面辅助栏目、格局用神各派、调候/盲派/纳音、五行统计及判词 Rust 生成真源，避免前端无独立源根据的统计解释；
3. 原版大运、流年、流月、流日、流时完整细节、年份界面与案例恢复及全部旧档格式，结合原版运行真实数据逐字段测；
4. 原版全文导出/AI数据链、古法/细盘/三栏交互及参数回显，最后集中Rust全库及生产构建验收。

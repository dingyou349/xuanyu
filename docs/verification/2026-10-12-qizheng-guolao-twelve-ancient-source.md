# 七政四余十二种古法原生计算批量对齐记录

日期：2026-10-12。基线：本轮启动时 master/origin/master 6c74931。本批属七政四余古历纯计算方法与试算 UI，并非全体系所有功能完成。

## 源码及独立真值

从 Windows 星阙原版 local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astropy/astrostudy 的 guolao_tuibian.py、guolao_const.py 直接通过 importlib 导入并执行。

- guolao_tuibian.py SHA256: 95a34eb6956c9a966ef9f8c9b74fdbc8bcb08de2ece62ee838c1775171e019bb
- guolao_const.py SHA256: 7665dc9b7e9e564ff4ed30cbaf3c630c5a88aea9f76763d19314965267c20cd1
- 脚本：scripts/generate-rust-qizheng-guolao-ancient-oracle.py；在本机实际计算 890 组独立源结果，12 个方法。输入覆盖负角、周天绕回、各象限、黄赤交角变化、宫界首尾、十干/十二支和曜星。
- 原始表导出 web/src-tauri/resources/qizheng-ancient-source-tables.json；仅测试使用的输出冻结到 web/src-tauri/test-data/qizheng-guolao-original-source-oracle.json。正式 Rust 运行只使用源常量，不读取测试 golden。

## 十二项方法（按原版函数口径）

1. 纪元法、进退法、会圆法三类 28 宿黄道立成：jiyuanTable/jintuiTable/huiyuanTable。
2. 三类赤道积度转古黄经：jiyuanLongitude/jintuiLongitude/huiyuanLongitude。
3. 古制十二宫界次、大统法原/今制归宫：palaceBoundaries/palaceIndex。
4. 五虎遁正月干、果老命宫配干：wuhuStem/lifePalaceStem。
5. 庙旺落陷查表、垣庙旺乐喜怒七态：dignity/signStatuses。

实际新增 web/src-tauri/src/qizheng_guolao_ancient.rs 和原生 qizheng/guolao/compute RPC。通过 completeQizhengAvailable:false 标记未全面对齐。原版古历极黄经不可替换当前盘面现代黄经；原版 guolao_const 的参考宿度也不是当前 chart.fixedStarSu28 宿界。

## 原生界面及边界

现有七政四余研学甲板新增“古历”标签页，独立查询 12 种方法。三法赤道转换需用户明确输入实际赤道积度，不将黄经假冒赤道度；古制归宫使用当前本命星体真实黄经；原生失联/数据不完整拒绝模拟结果；输入变更清除历史结果。

## 实测

- 原版 Python 890 组、12 方法真值输出完成。
- Rust 专项：3/3 通过，包含全部 890 组值对照、所有 12 方法正式 RPC 访问、无效输入失败关闭；本次 Cargo 专项 46.46 秒编译后测试约 0.03 秒。
- 统一终验仅执行一次：Rust 全库 **293/293 通过**（测试本体 185.89 秒，Rust 整阶段 222.68 秒），本批相关 Vitest **11/11 通过**（包含现有七政工作台 8 项及新增 3 项），`pnpm --dir web build` 的 TypeScript `tsc --noEmit` 与 Vite 正式构建 **通过**（70.05 秒）。总耗时 **300.22 秒**，JSON 机器报告保存于工作机 `.artifacts/qizheng-guolao-ancient-final-validation.json`（不随 Git 提交）。正式构建仅含动态导入与单 chunk 过大两类非阻断警告。前端仅运行本批相关 Vitest，并未声称全部前端测试通过。

**剩余范围：** 七政四余原版择日、全部动态星历、精密分宫与流年推演等尚未形成逐页面全功能验收；现有旧页面的静态示例/启发式推演也不能因本批通过而宣称为原版真实后端计算。

**工作区隔离：** Android 生成资源、gradlew 和数算正传正在由其它会话修改，本轮不得暂存、提交或删除。

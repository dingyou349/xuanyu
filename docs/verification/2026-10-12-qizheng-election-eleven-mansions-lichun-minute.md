# 2026-10-12 七政四余择日：十一类真实动态扫描、二十八宿双制及原版分钟行批量源对齐

## 本轮原版及边界

基线 master/origin/master 9bd6580b6421bce4c626e239a49d3a82efaf7725。
参考 Windows 星阙原版 astrostudy/qizheng_election_scan.py、perchart.py、guolao_const.py、election_scan.py、astroextra.py，使用真实原版 Python AST 执行的输出作为独立真值，绝不以 Rust 输出反推真值。Windows Python 缺 swisseph 模块，无法在此运行原始 scanner 对真实 Swiss 星历从起止 JD 到全部整段输出的端到端比较；后续必须补充此类真值。

本轮在已落地八类真实动态叶基础上，实际新增尚缺三类：
1. body_in_xiu：真实 Swiss 黄经 → 二十八宿，按原版上下界环表、先排序与左闭右开的宿界归属。
2. deg_lord：该时刻真实宿名 → 原版木金土日月火水循环度主，与原版 SU28 次序一致。
3. hua_lu：候选时刻的本地公历年先比较真立春 JD（太阳视黄经315°，12次牛顿求根），再取年干、HUAYAO_A 化禄星，分别判落宫或落宿，原版半小时快步不漏一度窄宿。
以上 3 项由真 Swiss Ephemeris 对候选 JD 动态计算，不是按照提前冻结的宿名/年月映射硬编码输出。返回完整性 completeQizhengElectionScanAvailable=false，因整段源版 Swiss 真实输出尚未独立黄金验收、完整原版条件树编辑器与历史日期 API 仍欠缺。

## 宿界模式2与3：原版逐星公式，不是28等分

宿制2：真正 perchart._moira_distar_lon 对原版 J2000 赤经赤纬、周年自行及严格 IAU 岁差进行黄赤转换。使用当前时刻 Swiss ECL_NUT 真黄赤交角，28距星黄经分别计算、归一、排序；原版逐整数 Julian 日缓存。原始公式中 Zeta/Z/Theta 的角度与弧度只转换一次。

宿制3：原版28组开禧经度常量与 Swiss SE_SIDM_USER 模式、公历1300-01-01基准、4° ayanamsha 真岁差动态相加，归一并排序；同样不是静态写死开禧宿界。原生 EphemerisSession 持有全局 Swiss 会话锁，不引入并发 set_sid_mode 交叉污染。两种制度为 perchart.py 与七政盘显示同源的 mode=2/3，拒绝 mode4等其他非原版择日扫描支持制式。

相关原始资源：
- scripts/generate-rust-qizheng-election-mansion-oracle.py
- web/src-tauri/resources/qizheng-election-mansion-original-tables.json
- web/src-tauri/src/qizheng_election_mansion.rs
- web/src-tauri/test-data/qizheng-election-mansion-original-source-oracle.json

真实原版执行的 9,567 组独立宿界/黄经/度主输出，原版函数实际来自 perchart.py 的 _moira_distar_lon、_moira_distar_lons，qizheng_election_scan.QizhengScanContext.xiu_bounds/xiu_of，election_scan.py 的 _norm360；另外 guolao_const.py 原始 SU28/度主表赋值 AST 原样执行。**这 9,567 组源真值测试把外部瑞士天文计算的黄赤交角与 ayanamsha 当成显式样本输入，并没有声称原版调用 swisseph 成功。** 源星历模拟范围以独立输入注明，避免混淆真源码几何与原版全端到端天文真值。

各子项样本：
- 28距星合表黄经27组、逐星黄经756组。
- 28宿边界72组、宿名归属6,696组（包含动态宿界 ±0.001°、零度与360°环界）。
- 古宿度主2,016组；实际固定映射来自原版 Python AST 赋值，未手写复制目标结果。
Rust 精度指标：浮点黄经容差 2e-8°，中文字符串/序列全字段完全一致。
复审实际抓住 double radians bug：原始 Python Z 已是弧度，最初 Rust 重复转了一次，古历元某星黄经从24.195°误为28.122°。现修复源值对齐全部9,567案例；证明不是只做代码同形比对。

## 原版扫描时窗 93 天、时区与分钟行

- 原版 scan MAX_SPAN_DAYS=93，本批由14天改为93天，不再冒用旧上限。
- 原版固定时区 ±HH:MM，真立春在候选JD与本地公历年之间按该偏移取年，覆盖跨年。IANA DST的自动夏令时解释不在原版固定偏移契约内，不假装有。
- 扫描内部保留 JD 双精度半开区间，原版 norm/交并否异或/逐叶 true_intervals 内核沿用上一阶段已经独立源码回归的原生 Rust 函数。
- 新增独立 Rust web/src-tauri/src/qizheng_election_rows.rs，复现原版起点分钟 ceil、末点 ceil、对请求终点 floor 截窗、原版 1e-6 天防浮点误进位容差、空行小于半分钟丢弃，pick 从真界内选取约90秒内候选点；还原原版年月日 HH:MM 输出，保留原始JD供精准验算。
- 额外 510 组真值，生成器 scripts/generate-rust-qizheng-election-minute-rows-oracle.py：实际执行未改动的 qizheng_election_scan.scan、_zone_days、election_scan._jd_from/norm_intervals 和 astroextra.zone_value/date_time_from_jd 原版函数 AST；仅将外部 Swiss julday/revjul 以 Python Gregorian datetime 代入、把耗时天文谓词产生的真时窗作为显式源测试输入。**此真值独立检验原版分钟呈现逻辑，不能当真实 Swiss 动态 scan 的端到端金标。**
- 原版分钟行实盘返回 minuteRows 列表，原始 intervals 保留为浮点JD，二者无混用：所有行都由实时重算的 scan intervals 动态变换。
- web/src/renderers/qizheng/QiZhengElectionDynamicPanel.tsx：切换11判据、宿制2/3、化禄落宫/落宿、时区、93天起止时间，经纬度；UI显示源分钟行、candidate pick 和原生JD窗口；无真实Tauri拒绝伪天文结果。

新增公开 RPC 仅局部内核：
- qizheng/election/mansion-kernel（6项距星经度/原版宿界/宿名/度主/化曜基础操作）
- qizheng/election/minute-rows（源分钟边界纯算法）
- 既有 qizheng/election/scan-partial 现在支持11类原版择日叶而不再只有8类，适用 tree/and/or/not/xor 及真实位置、速度、上升、日夜参数。
- 原版所要求的全部UI配置组合、传统择日综断、原始大型页面交互和保存恢复仍需单独验收。

## 原版覆盖矩阵计数不扩大本体分母

scripts/audit-technique-parity-coverage.py 与 docs/parity/2026-10-12-technique-coverage.json/md 记下新增9,567源几何/度主样本、510源分钟样本、11类实际动态源叶与缺失真实源端到端 scanner golden 的标记。原版27个一级导航，完整算法+全部参数+全部UI+保存恢复+跨Web/Android/Harmony完全验收仍为0；已有算法的实现不意味着27个入口代码都没有，遗留历史36条子工作流缺口不等于当前剩余数，693静态导航锚点不是693种技法。

## 仍需下阶段对齐的重点

1. 独立执行原版含真实 Python swisseph 的完整 qizheng_election_scan.scan/explain_at，与瑞士星历逐秒真值对验；11类叶已用真实 Swiss 输入，但这里仍无源原始动态整段 goldens。
2. explain_at 在某一 JD 的逐叶实际状态/层级条件树/度主与化禄位置说明还没有移植为完整可用详情面；用户 UI 仍主要单叶选择，需完整多条件可视编辑。
3. Android/Harmony真机、多时区/负年/四余真实各流派全日期边界、分钟边界输入与源动态端到端对照、完整页面存档/重载尚未闭环。
4. 其他26大类技法（例如西占、八字、紫微、印度占星、数算、三式、奇门、风水、塔罗等）的原版全部参数与UI依然需要逐项完成并按照真实源黄金验收。此次11/11只说明七政择日内部11类扫描叶源码已经有原生算法，实现了真实 Swiss 动态输入及阶段验证。

## 验证和 Git

真实原版 Python 几何源 9,567 条、分钟原书AST格式 510 条生成通过；Rust 专项最初发现 double radians，经修复2/2宿界与5/5动态Swiss通过，分钟行专项2/2；UI动态7/7，七政snapshot4/4与studio8/8通过；TypeScript检查通过。

**最终统一正式验收通过**：Rust 全库 **313/313 通过、0 失败**，Rust 阶段 **219.99 秒**（实际测试执行 184.45 秒）；受影响前端六文件 **40/40 通过**，前端阶段 **8.01 秒**；TypeScript 正式检查和 Vite 生产构建通过（Vite 自身 **44.58 秒**，构建阶段 **72.39 秒**）。全流程 **300.45 秒**，三阶段均成功。仅有既存的 Vite 静态/动态引入混用以及产物过大的非阻断警告，Rust 另有旧项目非阻断编译告警。

正式机器报告：.artifacts/qizheng-eleven-live-mansion-lichun-minute-final-validation.json（本地，不作为源码提交）。只暂存本轮七政源算法、源表、中文验收记录、覆盖矩阵与前端文件，其他会话的 Android、数算文件以及 .artifacts 保持原状。本次没有运行此前已经查明的 modules.test.tsx 旧九项展示断言，因此不能宣称全部前端套件完全通过。

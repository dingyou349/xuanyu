# 七政四余择日：原版区间内核、真实 Swiss 时段扫描（2026-10-12）

## 工程范围

本阶段基线 master/origin/master = 88cb84e。只暂存本轮修改，保留之前由其他会话留下的 Android、数算及 .artifacts 资产。

原版依据是星阙 Windows 的 astrostudy/election_scan.py、election_scan_kernel.py、qizheng_election_scan.py。原版 qizheng_election_scan.scan 一共支持 11 类条件，本批 Swiss 动态扫描覆盖 8 类，因此绝不宣称七政择日、其它技法及全部参数已经对齐。

## 一、原版区间数学内核的独立真值

新增 scripts/generate-rust-qizheng-election-interval-oracle.py。该脚本从原版 Python 文件直接抽取 AST 函数体、编译并实际执行函数，不使用 Rust 输出作为 golden，也不改写原版函数体。

共 1,153 组实际源输出，覆盖 11 项：
1. norm_intervals：排序、过滤空区间、相邻/重叠合并。
2. iv_and：归一后交集。
3. iv_or：归一后并集。
4. iv_not：相对于请求 domain 的补集。
5. iv_xor：多个集合的奇数覆盖半开区间。
6. _find_roots_time：带 wrap 突变守卫的 60 次变号二分。
7. negative_intervals：负值区间及窄负谷三分搜索与细化求根。
8. _find_flips：布尔翻转点 40 次二分。
9. true_intervals：逐段中点检验、归一。
10. make_validate：原版七政条件注册表及必需参数、嵌套树的校验。
11. make_tree_evaluator：AND/OR/NOT/XOR 递归树组合。

冻结 golden：web/src-tauri/test-data/qizheng-election-interval-original-oracle.json。运行期 Rust 与 golden 不共享答案文件。

原版 SHA256：
- election_scan.py: a6af62202d898f22abb49d62a47a5c4c6baaf3a84da88756bb7caebb3541ae65
- election_scan_kernel.py: 15d9d6df31e3c2f6f2796f7a27c179b971c8d8110e6afd8d8b6ca3e6a2a139bd
- qizheng_election_scan.py: 288bc0eb56d21634d8ac894322be0e2e77d612f0907c1c331f92dfc251fb4e5f

Rust 文件 web/src-tauri/src/qizheng_election_interval.rs。公开 RPC 为 qizheng/election/interval-kernel 的七种实际运算：norm/and/or/not/xor/tree/validate；根/窄谷/翻转/真窗算法是 Rust 内核，被独立真值检验，但不假装数学样本就是星历预测。

## 二、实际 Swiss Ephemeris 扫描

新增 Rust web/src-tauri/src/qizheng_election_dynamic.rs 和正式 RPC qizheng/election/scan-partial，直接使用项目现有 ephemeris::EphemerisSession 的 Swiss Ephemeris 2.10.03，真实计算指定 Julian Day 的行星黄经、日速、太阳地平高度与上升点。

动态实现的 8 类原版叶子：
- body_in_gong：黄经 12 等分，戌酉申未午巳辰卯寅丑子亥宫序。
- dignity：真实黄经所在宫结合此前已经源对齐的果老庙旺表。
- dignity_seven：原版星曜七态映射。
- speed_state：顺/逆/留/迟/速，分曜阈值与显式覆盖值。
- combust：太阳与曜星的回环最短黄经角距，伏/焦/不伏焦。
- day_night：原版太阳高度严格大于零为昼；新增 ephemeris::horizontal_qizheng_election，采用原版 1013.25 hPa 与 15℃，与普通盘 1000 hPa/20℃不同。
- asc_gong：Swiss W 分宫制真实 ASC，禁止不在原版契约内的 Porphyry fallback。
- body_rel：两曜黄经差所属 30° 宫段判断同/冲/三合。

七主星从 Swiss 真实历算；罗睺取 mean/true node，计都为罗睺 +180°；月孛取 mean/true apogee；紫炁按原版 28 年均值公式运行，不以振荡远地点假冒。

布尔扫描使用前述真实原版数学内核；曜速决定粗步长（0.5h/6h），高纬昼夜与上升采用原版逐级细分步长，条件树递归通过同源区间内核。固定输入数值 JD 和经纬度，时域最多 14 天。最大 14 天是阶段安全限制，不冒称支持原版 93 天最大跨度。

UI：web/src/renderers/qizheng/QiZhengElectionDynamicPanel.tsx，在现有七政择日判据页增加真实时段扫描。输入本地时间/UTC 固定偏移、经纬度、曜星与支持的判据；结果输出真实 JD 半开区间及所在地近似时间。无 Rust、无日期/坐标、原生错误时拒绝模拟。

## 三、显式未覆盖与真值解释

- body_in_xiu、deg_lord 需要原版 mode2 动态距星/IAU 岁差或 mode3 开禧+动态岁差界，未实现，动态扫描明确拒绝，不能使用静态古宿表代替。
- hua_lu 需要候选时刻真立春跨年和年干禄主判读，本批未实现并明确拒绝。
- 原版逐叶 explain_at、逐分钟向内对齐输出、负年、历史 DST、完整多条件 UI 编辑器、93 天搜索范围及全部参数仍未完成。
- 原版运行所在的系统 Python 缺 pyswisseph，因此无法实际运行原版 qizheng_election_scan.scan 的完整天文时段输出。**1,153 组独立 golden 严格覆盖的是原版区间数学与条件树；另有上一轮 1,664 组原版叶子瞬时逻辑 golden。此次动态 Swiss 集成测试核验真实 native 天体查询、8 类叶子、复合条件及失败关闭，但不等于完整原版动态扫描逐秒结果比对。**
- 原版真窗算法使用粗扫+翻转二分，宽度窄于步长的布尔区间可能漏检；此行为与原版算法一致，不保证完全消除漏窗。

## 四、验收及阶段性能

- 原版 Python AST 真实执行：1,153 用例 / 11 种方法，成功。
- Rust 新增区间内核：2/2 专项通过，包含 1,153 源 golden 及正式 RPC。
- Rust 新增真实 Swiss 动态扫描：3/3 专项通过，覆盖 8 判据、复合树、拒绝伪输入及正式 RPC。
- 前端新老七政专项：16/16 通过；TypeScript tsc --noEmit 通过。
- **单次完整阶段终验真实通过**：Rust 全库 **301/301、0 失败**（测试执行 180.99 秒，Rust 阶段 182.49 秒）；七政相关前端 Vitest **16/16、0 失败**（阶段 7.00 秒）；TypeScript tsc --noEmit 与 Vite 正式构建 **通过**（阶段 71.72 秒）。批次总耗时 **261.26 秒**。只执行一次完整 Rust 回归，没有每个叶子重复全库编译。旧有 Vite 动态 import 与大 chunk 警告非阻断。机器可读报告保留在本地 .artifacts/qizheng-election-live-interval-final-validation.json，不加入 Git。本轮仅运行七政相关前端回归，不能宣称全部前端测试通过。

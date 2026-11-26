# 2026-10-12 七政择日：原版 Python 实盘 Swiss 全链源真值与短路逻辑修复

## 本轮实质突破

从 master/origin/master 9c48fa3e4f25aa41dd2e5e1275f36f725d63bf23 出发。此前因系统 Python 没有 swisseph，无法独立执行星阙原始全程天文扫描，只有注入天文值的纯函数金标。本轮首次通过本机 Python 3.11 + 真实 pyswisseph==2.10.3.2（官方 cp311-win_amd64 wheel，swisseph.version=2.10.03）让源版真实 Python Swiss 动态算法实际执行；安装包仅留在本地 .artifacts/qizheng-original-python 和 .artifacts/qizheng-python-wheel，不修改原项目或用户 Python 环境。全部原始函数体与常量从原版原文件提取 AST 后直接编译运行，没有用 Rust 输出倒推期望值，也没有替换天文函数。

源项目 Windows：C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astropy\astrostudy。

实际执行的星阙原版真实函数包括 qizheng_election_scan.py 中 QizhengScanContext、QizhengMoment、11种 _eval_*、scan、explain_at、_lichun_jd、_step_for 等；perchart.py 原版距星黄经/IAU岁差/开禧自定义 sidereal；guolao_const.py 宿表、度主、庙旺、七态、速度、化禄表；election_scan.py 原版 Julian day、true_intervals二分翻转、分钟JD与所有 AND/OR/NOT/XOR 区间代数；election_scan_kernel.py 原始 make_validate/make_tree_evaluator。

**执行边界：**原 Web/Flask HTTP 服务整体没有启动；websrv._guards.validate_geo 外部校验被合法经纬度预检代替，原始星历、源判据、区间和 explain_at 真正执行，绝无注入天文结果。这里证明的是原版算法独立完整实盘，不是原版 Windows Web UI 全端到端或多端系统部署相符。原版 flatlib 星历路径副作用未整体载入，不能因此声称所有 Swiss 文件版本/路径等价。

## 原版真实源金标可重算资产

生成器：scripts/generate-rust-qizheng-election-full-live-swiss-oracle.py
金标：web/src-tauri/test-data/qizheng-election-full-live-swiss-original-oracle.json

开发机器首次准备（Windows Python 3.11）：
1. python -m pip download --only-binary=:all: --no-deps --dest .artifacts/qizheng-python-wheel pyswisseph==2.10.3.2
2. python -m pip install --no-deps --target .artifacts/qizheng-original-python .artifacts/qizheng-python-wheel/pyswisseph-2.10.3.2-cp311-cp311-win_amd64.whl
3. python scripts/generate-rust-qizheng-election-full-live-swiss-oracle.py
4. python scripts/audit-technique-parity-coverage.py --check

不提交安装包、wheel或 .artifacts，源金标保留原版源码6文件的 SHA256 与 pypiswisseph 版本，后续 Rust 回归不需重新安装 Python 库或网络。

## 逐类实测结果

累计206组真实原版完整 Python+Swiss 的扫描输出：
- 180组覆盖2000、2024、2025立春附近、2026和2030，北纬39.9/51.5/66、南纬33.9，+08:00/-05:30/UTC固定偏移，平/真罗睺、月孛、今制动态距星和开禧岁差制、11类叶判据和四类逻辑组合。20分钟到14.75小时窗口。
- 另外26组真实跨日约30小时扫描，包含日出日落、上升宫快速换宫、月亮跨宿与宿度主、伏焦、速度/水星留逆、宫位、庙旺、化禄立春前后，两宿制×13个主题。多组产生真实边界翻转和双区间。
- 56组同一天地点的原版真实 explain_at，动态逐叶算宫宿速度与命中状态、中文字串及嵌套树。

**用户实际可见结果零差异：**Rust 扫描 minuteRows 的 start/end/pick 字符串、行数与顺序 206/206 与原版完整 scan 的 intervals 严格一致；truncated 和 suMode 206/206 严格一致；Rust explain_at 的完整实际树与中文文本 56/56 与原版严格一致。

**统计诊断未全部一致：**加入原始 stats.evalPoints 严格比对后，首次发现10组差异。第135例原版 AND 遇空区间早退，Rust 原先先扫描全部子叶，导致多12次天文计算。本轮真实修复 Rust scan_tree 对 ALL 每次累积空区间立即早退，返回同样空集但节省Swiss调用。修复后 evalPoints **197/206完全一致，9/206仍差1至2次**，多发生在高速变化边界的数值根迭代/采样。具体唯一根因尚未定位，绝不修改真实计数凑金标。单测守护这9例最多偏2且误差案例不可增加，来源数字完整保留。因而不可声称所有统计字段实现100%相等。

这代表同一次批量复验同时覆盖真实原版11类动态叶、四种树组合、两套宿制、四余参数、分钟时间行和逐叶解释，并修复真实短路计算缺陷；不冒充11个不同一级技法全部完成。

## 现存缺口

原版27个一级模块的全部算法、页面控件和存储恢复，以及 Web/Android/Harmony 真实宿主验证，尚无完整核销证据。原版 Flask/Web 的 HTTP 输入层、历史 BC 日期、其他 Swiss ephemeris 文件路径版本及所有用户可选参数组合仍未覆盖；9例 evalPoints 缓存计数差异需单独逐次采样研究。旧 modules.test.tsx 九条展示历史断言本次未专项修复和复验，不能借用本轮测试数宣称全前端完全对齐。

覆盖台账 scripts/audit-technique-parity-coverage.py、docs/parity/2026-10-12-technique-coverage.json/.md 需将此前未获独立 Swiss 金标更新为206实盘源金标和56逐叶金标，局部算法金标相符不升级为整技术一级全功能验收。

## 测试、终验和 Git

**正式集中验收已全部通过**：独立原版真实 Swiss scan 206组和 explain_at 56组源输出生成成功；Rust 七政专项8/8通过，Rust 全库 **318/318通过、0失败**，Rust阶段235.63秒（cargo test执行233.66秒）。受影响7个前端测试文件 **46/46通过**，前端阶段11.77秒；TypeScript正式检查和 Vite 生产构建均通过，Vite自身53.27秒，构建阶段84.30秒。三阶段合计 **331.80秒**，机器报告保留本机 .artifacts/qizheng-original-real-swiss-206-final-validation.json，已有的Vite大chunk/静动态共同导入警告不阻断构建。

**独立源输出范围声明**：scan时间窗口/分钟表、truncated/suMode/逐叶中文树完全一致；原版 evalPoints **197/206一致、9/206差1–2**，源日志与金标无伪装修改，不能宣称诊断统计完全一致。只提交本轮原版 Swiss 真值/生成器、AND短路 Rust代码、中文报告和覆盖台账，不污染 .artifacts/、Android及其他会话数算文件。历史旧模块9项展示失败本轮未涵盖。

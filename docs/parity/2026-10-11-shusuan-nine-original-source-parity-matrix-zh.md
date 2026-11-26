# 数算九技法：星阙源代码与原生功能对齐验收基线

日期：2026-10-11；范围：截图「数算」下全部九项。

**注意：展示九个入口、面板、源 JSON、后端空壳均不代表算法对齐。只允许实际原版运算结果的 Rust 移植 + 真实星阙源输出 golden 逐字段校验称为完成。**

| 技法 | kind | 星阙入口 | 原版算法与数据来源 | 最终应验证 |
|---|---|---|---|---|
| 邵子神数 | shaozi | KinAstroMain.js serviceKey=shaozi | Python webshaozisrv.py / 原版服务计算链及四柱取时 | 起数、四柱、条文、解卦、不同流派和时辰 |
| 铁板神数 | tieban | serviceKey=tieban | Python webtiebansrv.py；tiebanFrameworkLocal.js；zhengchuanTiebanLocal.js + Tables/Verses | 扣入法、流派、清八刻、双胞胎分刻、过房、条文与岁运 |
| 鬼谷分定经 | fendjing | serviceKey=fendjing | KinAstroMain.js 原版分定经请求与输出/后端路由 | 年时两头钳、命格、断语、男女、手动天干 |
| 北极神数 | beiji | serviceKey=beiji | KinAstroMain.js 原版北极服务与原版响应 | 起数、排盘、条文、星图、时间参数 |
| 南极神数 | nanji | serviceKey=nanji | KinAstroMain.js 原版南极服务与原版响应 | 起数、排盘、条文、星图、时间参数 |
| 蠢子数 | chunzi | serviceKey=chunzi | KinAstroMain.js 原版蠢子数响应 | 代码、解析、候选、查询、检索 |
| 邵子参评数 | canping | serviceKey=canping | canpingLocal.js；CanPingMain.js；原始数据表、算法 | 本命、命宫、大小运、流年、独立起运口径 |
| 河洛理数 | heluo | serviceKey=heluo | heluoLocal.js + heluoTiaowen.json + heluoNihaixiaRaw.json + golden 测试 | 天地数、先后天、元堂、三元寄宫、流年流月流日、化工/校时选项、爻辞 |
| 神数正传 | zhengchuan | serviceKey=zhengchuan | zhengchuanShaoziLocal.js、zhengchuanTiebanLocal.js、zhengchuanDadingLocal.js、zhengchuanLiuqinLocal.js、zhengchuanXinyiLocal.js + Tables/Verses | 诸派选择、天地人命数、卦、条文、流年，尤其手动四柱和完整原典条文 |

源项目位置：
- 原版完整参考：`C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows`
- 本项目中可追溯的星阙原源：`.data/pc-build-spike/src/components/kinastro/KinAstroMain.js`，`.data/pc-build-spike/src/utils/`
- 服务端参照：源项目 `astropy/websrv/webshaozisrv.py`、`webtiebansrv.py`

## 现有工作与必须避免的假阳性

1. 旧前端 `ShuSuanBoard` 有九技法导航和诸多参数开关，但这并不意味着 Rust 能返回正确结果。
2. 在本阶段开始检查时，`metaphysics_engine::compute_traditional` 仅直接实现 `fenzhi` 和 `lingqijing`；数算技法不能被误报为已实现，未移植不得渲染静态伪结果。
3. 同时检查到另一个开发会话正在编辑 `shusuan_canping.rs`、`lib.rs`、`ShuSuanBoard` 及其源预言机文件。**不能抢先宣告该算法验收通过，也不能将并发未提交内容纳入本阶段提交**；待实际 Rust 测试与源黄金差异为零后再更新状态。
4. 所有九项的测试必须覆盖默认与边界生日、时区/地理位置、男女性别、日期零点、月份/闰月、所有法派和独立参数；禁止只更换日期标题而返回相同的 fixture。
5. 源算法部分位于原版 Python 服务端，不能把前端展示/字符串组装当作后端完整算法实现；需依源入参、响应、可验证样例移植 Rust。
6. 不得修改塔罗现有单页面 UI 风格，数算仍沿用玄语当前数算页面，不新建第二套技法工作台。

## 验收门槛

逐技法完成时必须同时满足：
- 一对一参数对照表（原版 UI 控件 → 请求 payload → Rust 入参 → 默认值与范围），每个可见控件均真正生效；
- 真实原版的计算黄金数据直接冻结到 test-data，并可追溯生成脚本和原始算法版本；逐字段、逐条文精确一致；
- 不同出生时地/选项改变对应计算输出（非固定盘）；非法参数有明确错误；
- Rust 原生 `calculate_chart` 或专属 RPC 正式可达、前端数算九项按路由调用，无旧假值；
- 单元测试、前端参数/视图回归、生产构建及真机交互实测记录；
- 每个阶段中文提交说明并推送 `master`。

**本文件是原版源资产和验收规范的已完成盘点，不是对九技法移植完成的声明。**
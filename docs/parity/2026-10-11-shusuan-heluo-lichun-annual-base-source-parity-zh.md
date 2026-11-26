# 数算·河洛理数：立春交节干支年基准与整条流年链纠偏（2026-10-11）

## 本阶段发现的原版偏差（高优先级）

对照星阙参考源码 .data/pc-build-spike/src/components/shusuan/HeLuoMain.js getModel 第219行及 .data/pc-build-spike/src/utils/ganzhiYearBase.js：河洛的第N岁起运不能简单用公历生年，**必须从八字原生年柱反推立春交节时刻所属的干支年基准**。

例如公历2034-01-19年柱为癸丑，对应干支年基准是2033；2026-02-04 04:02:07年柱为乙巳，基准2025；一秒后的04:02:08年柱为丙午，基准2026。此前本项目 shusuan_heluo_birth.rs 使用原始 Gregorian 年直接向 calculate_selected 传 birthYear，同时向 judgement::calculate 传公历年，导致立春前后 12 大限起点、流年干支及黄帝纪年全体偏一年。这是实际排盘因果错误，优先于报告排版修复。

## 实施

- 在 web/src-tauri/src/shusuan_heluo_birth.rs 以真实 Rust 移植星阙 ganzhiYearBase.js：用干支年候选 approxYear、approxYear-1、approxYear+1 依次匹配年柱，直接使用已源验收的 Rust bazi_lunar::compute_ui_calendar 真实年柱，不自行判立春时间或从公历日期拍脑袋减一年。
- 出生 RPC 现在明确输出 birth.ganzhiYearBase；十二大限、当前动态流年、纪年 judgement.jiNian 全部以相同 yearBase 计算，保持输入原始 civil 出生年和节气判定仍按公历日期（这些领域不应被改变）。
- React 现有河洛数算页“原生自动四柱”区增加 **公历出生年** 与 **干支年起运基准（立春交节）**，避免用户看到出生公历年误以为流年同一口径。原手工四柱模式、时区、太阳时分歧、真实农历查询、30个拟制流日均不变。
- 加严原生自动出生接口合同，必须具有实际整数 ganzhiYearBase，缺少不能宣称自动排盘成功。浏览器不模拟原生算法。

## 真正原版源码独立验收

- scripts/import-shusuan-heluo-birth-source.cjs 新增直接打包**原始星阙 ganzhiYearBase.js** 并执行，不从 Rust 计算结果获取期望年。
- 每个原始源样本使用源版八字四柱年柱 → 原版干支年基准 → 原版 heluoLocal.js 的 calculate、daYun、liuNian、liuYue、liuRi、heluoSolarTermOfDate、judge、jiNian 全链。新增实际原版2026立春交节前一秒/后一秒及2034年初等关键样本，新的完整 96 组金标存于 web/src-tauri/test-data/shusuan-heluo-birth-original-oracle.json，**96组逐字段比较**。
- 56 组具有可验收节气、命运判断的黄金样本，双取化工法验证，含19组原版四立土用情形。其它年限和不规范时区依旧不可冒充已验证的节气结果。
- 新增 Rust 精确立春边界独立回归，抽取真实源样本 110/111/112、485/486/487，逐一断言年基准、十二大限首年、流年月日卦、纪年和源版完整结果。
- 另从**真实原版源**生成 web/tests/fixtures/heluo-lichun-boundary-original-ui.json，分别包含2026-02-04 04:02:07与04:02:08真实四柱、干支年基准、第一岁流年和农历日期。React 测试在原河洛面板验证2025/2026年的真实自动显示，输入始终重新调用 Rust。

## 范围与仍未完成

真实原版报告 buildSnapshotText 含完整12大限、全生涯流年、先后天爻辞、命运篇、起卦详情和断验等。当前页面的“复制原版报告”只复制了选中四级卦爻，**还不能宣称与原版完整报告输出完全一致**；此项已经被列为下一阶段需逐字移植验收的缺口。九项数算整体功能移植、手机真机 Tauri IPC 验收仍未完成。所有其它并行开发者脏工作树中 lib.rs、ShuSuanBoard、canping、App、塔罗及 Android 改动均保留，不混入此提交。

## 本次最终测试结果

以实际执行日志为准，禁止把未运行/未通过的测试计入通过数字。

## 本次最终执行记录（已完成）

- 原版星阙 JavaScript 源三段真实计算链：96/96组出生→年柱→ganzhiYearBase→河洛十二大限/流年月日完整逐字段一致；55以上可验收节气分支中 **56/56**组两种取化工法对验，19组真实土用情况。
- 立春年界特别真值：Bazi原始样本 485=2026-02-04 04:02:07 乙巳→2025；486=04:02:08 丙午→2026；另2034-01-19三种时区样本癸丑→2033。Rust测试包含6个原始样本完整月日及纪年核对。
- Rust河洛出生专项 **7/7 通过**，既有135/135真实公历农历大小月源对验和严格八字源895/895保持。
- **Rust全库 cargo test --lib -- --test-threads=4：246/246通过，0失败**；涵盖其它已实现占星、印度占星、塔罗和术数算法。当前构建仍有原有代码警告，不影响测试状态。
- React河洛/参评数联合 **24/24通过**，含新增加的交节前后一秒不同起运年显示、只复制选定卦爻并明确非完整报告的合同。
- TypeScript tsc --noEmit **通过**；Vite正式生产构建**通过**，保留项目原有混合导入/大chunk告警。
- 原版完整96组黄金文件多次重生SHA-256一致：DB2E33040D6DB8E3B00EB99DFBB0FBC68F3883C21151497CA1E92BCAA40B9987。原版轻量UI黄金文件重生SHA-256：104A4BB10EDD87F60D1CF1A675143CB8611495B17AE4F8507F5120B108103AC7。
- 只暂存本阶段9个河洛及相关中文验收文件，不混入其它并行开发者工作区变更。下一阶段优先对真正原版 buildSnapshotText 的完整报告逐字验收，并继续其它八项数算算法。

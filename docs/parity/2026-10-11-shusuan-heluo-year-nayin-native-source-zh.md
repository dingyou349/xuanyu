# 数算·河洛理数：年柱原版纳音及五命居本位 Rust 真值接线（2026-10-11）

## 阶段背景与精确目标

上一阶段 master bb80b4e 已以原始星阙 `heluoLocal.js::buildSnapshotText` 对拍 56×3=168 份全生命运篇全文，**当时 `detail.nayin` 为空字符串**。这并不是完整的星阙五命内容：PC 原版 `HeLuoMain.js:getModel()` 从 `buildLocalBaziResult(params).bazi.fourColumns.year.naying` 取得**完整年纳音名字**，在 `chartExtras(...,{sanhou,nayin:nayinStr.slice(-1)})` 中用最后一字五行来判断“天元居本位/地元居本位”，然后 `buildSnapshotText` 将完整名称和真实 `benWei` 并入“【起卦详情】五命”一行。旧的 Rust 出生接口只传空纳音，失去该判断的真实结果。

## 关键发现：备用 ZWConst 常量与实际八字有六处不同写法

星阙 `baziLunarLocal.js::makePillar` 的真实年纳音优先级：**`LunarUtil.NAYIN[ganzi]` 优先，备用 `ZWConst.NaYin[ganzi]` 回退**。两张表并非逐字全相同。必须保留主源的：
- 甲申、乙酉：**泉中水**（不是备用的井泉水）；
- 甲午、乙未：**沙中金**（不是备用的砂中金）；
- 丙辰、丁巳：**沙中土**（不是备用的砂中土）。

不能为了看似完成五行判断就随便只取干支五行，不能使用备用表替换完整年纳音字串。

## 实施代码

1. 独立源读取脚本 `scripts/import-shusuan-heluo-year-nayin-source.cjs` 实际打包星阙 `constants/ZWConst.js` 并读取其八字真正使用的 `lunar-javascript 1.7.7 LunarUtil.NAYIN`，输出 `web/src-tauri/test-data/shusuan-heluo-year-nayin-original-source.json` 的60甲子、完整纳音、末字元素及6项优先级冲突，不把 Rust 输出反向当作原版金标。
2. `web/src-tauri/src/shusuan_heluo_birth.rs` 实现独立原生 `original_year_nayin`，查找全部60甲子的原始来源静态表，对非法年柱/五行失败关闭；在原生真实出生四柱回包新增 `birth.yearNaYin`、`birth.yearNaYinElement`，使用**原生真实年柱**取数而不是信任前端提供的任何纳音。
3. Rust 同一次 `shusuan/heluo-from-birth` 调用内，用节气三候、年纳音五行重新计算 `shusuan_heluo_judgement::extras`，因此 `extras.nayin`、`extras.sanhou`、`extras.benWei` 与星阙 `HeLuoMain.js` 一致；再以完整年纳音写入 `originalFullSnapshot` 的“**五命：年柱生人・纳音全名（居本位命中）**”，而不是旧版空字串。十二大限、立春年柱和其它计算保持原有 Rust 源验收链。
4. 同一现有 `HeluoNativePeriodPanel.tsx` 显示“原版年柱纳音”“年纳音居本位”；严格检查回包的年柱纳音和判断所用五行完全对应。不新建路由、不创建第二工作台、不使用 mock 作真实排盘。

## 星阙真实源金标独立对验

1. 更新 `scripts/import-shusuan-heluo-birth-source.cjs` 直接读取原始八字依赖 `LunarUtil.NAYIN`，从原版四柱拿年纳音，更新真实出生链原始 golden（96组出生排盘，其中56组可计算严格节气/命运判断）。
2. 更新 `scripts/import-shusuan-heluo-snapshot-source.cjs`，直接执行 **星阙原始 `buildSnapshotText`**，重新生成 **56组真实出生×默认化工/备用化工/流年动爻及纪年偏移三种参数=168份完整全文**。不是从旧版空纳音报告做字符串替换，而是让原始 `chartExtras` 以年纳音五行重算、原始 `buildSnapshotText` 实际执行生成期望全文，Rust 每一份逐字全等。
3. 新增独立完整 **60/60** 年纳音源查表测试，核对6个主备名称不同的干支；错误年柱拒绝。
4. 利用 **56组真实出生盘×五种原版支持的 `chartExtras(opts.nayin)` 五行参数，共280个原始 JS 运行输出**逐字段对拍 Rust `extras`。这280次原版纯函数计算中有101个居本位命中组合；须明确区分“原版允许的五行参数分支压力测试”与“56人的真实年纳音”，后者真实命中1例，不能虚报101个实际出生事件。
5. 前端联合回归校验实际源完整纳音中文、立春前后不同年柱的纳音、五命完整文本，以及假纳音与判断五行不一致时拒绝显示，保留原页面和源真实 Tauri RPC 合同。

## 保留限制

本阶段全面对齐的是**河洛本命报告年柱纳音源优先级和五命本位判断**，不等于其它数算技法、PC 全局报告挂载/导出预设、Android/iOS 真机 IPC、河洛拟制流日与真实公历日权威映射等全已移植。`completeShusuanReportAvailable:false` 仍正确表示九技法整体未完成。并行开发中的 lib.rs、App、ShuSuanBoard、塔罗、参评数和 Android 工作区改动继续原样保留，只选择性暂存本阶段文件。

## 本阶段最终运行与提交记录

以本阶段实际执行的 Rust、Vitest、TypeScript、Vite、金标 SHA-256 与 Git 结果为准，不预写未经确认的测试成功。

## 真实最终验收与完整提交记录

- 星阙 `baziLunarLocal.js` 六十甲子年纳音优先表：**60/60** 组 Rust 真值完全一致；原版主备纳音表确实有 **6 个**完整名称差异。非法干支失败关闭，不制造默认年纳音。
- 星阙 `chartExtras` 五行纳音本位判断：**56 个真实出生本命盘 × 五种原版可输入纳音五行 = 280/280** 次原版纯函数实际执行输出与 Rust 全对象逐字段一致。其中参数组合**101次**命中“居本位”，**不能混称真实出生样本有101人**；56 个真实出生的年纳音实际匹配“居本位”者为1例。
- 星阙原始 `buildSnapshotText` 全生命运报告：**56个真实出生×默认、备用化工、流年次步与纪年偏移三种参数组合 = 168/168** 份 Rust 全文逐字一致。更新后的完整「五命」使用真实年纳音及同源本位判据，不再沿用前一阶段的空纳音占位。
- 前一阶段完整链保留 **96/96** 组真实八字到河洛起命/动态选运，以及立春年前后一秒干支年基准；源八字严格入口 **895/895** 合规样本一致。
- **Rust 全库 `cargo test --lib -- --test-threads=4`：248/248 全通过，零失败**；河洛出生专项 `shusuan_heluo_birth`：**9/9 通过**。
- 河洛自动出生、原选运及参评数 React 联合 **28/28 通过**；TypeScript `tsc --noEmit` **通过**，Vite 正式生产构建 **通过**（保留此前已有的大 chunk/混合模块导入性能告警）。
- 原版来源独立生成器二次重生 SHA-256 逐文件精确一致，三份主金标分别为：
  - 六十甲子：`082554D6483557E72A5518876E16B2546D987C46F086C4607FF0B0061D217F23`；
  - 96 组完整出生计算：`C92075A0605C5691BC648655A34711286FAFE927FE4F472158E6A6E57B9F7490`；
  - 168 份完整报告与280个纯函数原版五行分支：`2C618D326C8779ED83A870995B8498DA4151084B240DA79EBB49D0421EBDF394`。
- 其它四份原版 UI 金标同样二次重生哈希全相同；原版快照和出生大文件继续使用 Git LFS，不将 >1MB 金标错误做内联生成数据。
- 严格选择性暂存本阶段 14 个河洛相关代码、源数据、测试、中文文档文件；其余并行会话修改不会混入。仍未进行 Android/iOS 真机安装与真实设备 IPC 验收，不能据此宣称九项数算整体完整移植。

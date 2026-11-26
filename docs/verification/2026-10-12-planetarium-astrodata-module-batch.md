# 2026-10-12 天文馆与数据库两个一级模块集中对齐及审查

## 起始基线及真实性口径

本次以 master/origin/master 的 99ae6134151593bb9842661c66ba5c3aa3656a58 为基线。集中针对原版两个独立一级菜单：天文馆 planetarium、数据库 astrodata。用户要求尽量完成多个完整一级模块后统一编译，本轮确实批量实现和验收两个模块的核心独立计算文件及数据库真实数据、嵌入交互，但仍不冒称全部3D场景、所有筛选器及Android/Harmony真机已经完整核销。

## 原版 25 个函数和 3,619 个独立金标

生成器 scripts/generate-planetarium-astrodata-original-js-oracle.cjs。直接 Node ESM 导入原版 Windows 星阙 planetariumProjection.js 完整原文件并运行其**全部22个公开函数**；AstrodataPage.js 原文件使用 JSX 和外部 React import，生成器从原文件完整截取3个原函数体，不修改函数算法，放到 Node VM 中运行，唯一注入的外部 getDeclaredZoom 是明确测试输入。生成器完全不读取手机端计算输出或 Rust 预计算值。

独立冻结在 web/src-tauri/test-data/planetarium-astrodata-original-js-oracle.json，共：
- 3,568组原版天文馆投影输出，对22个公开投影函数：弧度换算/归一化、平恒星时和视恒星时、章动及平黄赤交角、原版1000 mbar/20℃大气折射、黄道与银道转赤道、岁差三角及9元素矩阵、J2000同屏岁差、逐天体投影、地平坐标、时角、极纬永不升和永不落、太阳视黄经轨迹等。
- 51组原版 Astrodata iframe 缩放源输出，覆盖 frameCounterZoom、frameMinHeight、readFrameHostZoom 与原版阈值、极端缩放输入及NULL。
- 两份原版文件的SHA256固定到元数据。Rust 原生文件 web/src-tauri/src/planetarium_astrodata_original.rs **真正根据实时输入计算**，不是读取golden查表。公开原生 RPC astro/secondary-source，未知操作拒绝，completeModuleAvailable:false。

手机端 web/src/planetarium/planetariumProjection.ts 已是实时画面所用的前端投影模块。本轮新增前端测试也逐个调用现有TS的完整22原函数，与独立真实Windows源3,568例比较。因此新增Rust不是单纯孤立文件，并用原版输出同时守护实际页面已使用的画面坐标链路。天文馆逐帧投影仍保留前端高频同步运算，避免每帧异步RPC开销。

## 数据库真实资源验证

逐文件SHA256检查原版与手机 web/public/astrodata 中：
- astrodata-aa.sqlite.gz，50,219,646字节
- astrodata-manifest.json
- astrodata-zh-vocab.json
- vendor/fflate.min.js、vendor/sql-wasm.js、vendor/sql-wasm.wasm

六件非HTML资源全部同字节。index.html不同，已进行原版与手机端逐行差异检查：移动端主要新增深浅主题样式、与应用集成的名盘导入和缩放/外链桥接，这些移动适配不得粗暴替换为原版HTML。

将原压缩SQLite解压到用户本地未提交的 .artifacts，读取只读数据库执行 PRAGMA integrity_check 返回 ok。实际原始数据库150,937,600字节，person = 59,199 行，person_fts = 59,199 行，category = 383,327 行，category_zh = 14,937 行；证明59,199不是硬编码冒充数据规模，且全文索引与本体一致。

## Astrodata 页面交互和安全对齐

新增 web/src/database/astrodataOriginalFrame.ts，复刻原版3种zoom基础规则、iframe真实内宽与外宽的测量决定反缩放，不猜测浏览器版本；按原版 frameCounterZoom 6位小数反缩放，将zoom比例通过 astrodata:setZoom 传给已加载的iframe。

修复 web/src/database/AstrodataView.tsx：
- 固定一次性初始iframe SRC，切换宿主主题只发 astrodata:setTheme 消息，避免每次重新加载50MB数据库。
- 恢复原版主题postMessage、窗口resize和MutationObserver zoom同步及首帧 iframe onLoad计算，最低高度300px。
- 恢复原版 e.source 必须严格等于实际iframe.contentWindow 的消息来源限制；拒绝来自无关窗口的同名名盘导入和外链伪造指令，只有真实iframe才能触发档案持久保存和激活。
- 仅接受合法 http/https 外链交给应用系统打开器，拒绝javascript等危险协议。
- 保留手机原有本地档案保存与导入字段，不以新增引擎伪造星盘。

新增 web/tests/planetarium-astrodata-original-native.test.tsx：检查全部原版22项JS投影算例与现有前端、51项iframe缩放数值、主题改变iframe不重载、可信子框架和虚假window消息边界、危险外链、缩放视口判断，确保不是只给后端加了未使用的算法。

## 仍不能称两个模块全部功能完成的客观缺口

天文馆原版Babylon巨大的3D物体与星图、星表贴图、时间播放、搜索、天体层级和实际宿主三端交互还缺完整逐项原版对照；本轮真正完成的是纯投影原始文件的全部22个导出函数，而非整个天文馆全功能。数据库原始SQLite资源完整、页面导入与宿主缩放已补齐，但浏览器真实SQL.js WASM全文检索所有组合、导入后与整个项目各技法的保存恢复，Android/Harmony现场操作尚未全部验收。

所以原版27个一级模块尚无任何一个得到涵盖全部算法、设置、UI、完整保存恢复、三端全功能独立验收的证据。相关进度必须在中文台账中保守标示，而不能把“两个模块核心算法已按原版验证”偷换成“两个模块100%功能完备”。旧 modules.test.tsx 的9项历史展示断言并未因本轮修复而自动核销。

## 统一最终验证及 Git

**最终统一机器验收已全部通过**：原版Windows真实原始JS直接运行25个函数3619组样本（天文馆全部22个公开投影函数3568组、数据库3项缩放函数51组）。真实Rust回归包含25源函数及RPC，**Rust全库322/322通过，0失败**，正式Rust阶段223.27秒（实际测试221.09秒）；本轮及既有受影响前端六文件**39/39通过**，其中天文馆/数据库新增6例全部通过，前端阶段14.40秒；TypeScript正式静态类型检查及Vite生产构建通过，构建阶段86.97秒、Vite自身53.78秒。**正式3阶段总耗时324.64秒**，报告保存在本地 .artifacts/planetarium-astrodata-two-module-batch-final-validation.json，不加入Git。

首轮集中验证发现 Astrodata resize 回调签名与 TypeScript 原生EventListener不兼容：Rust322/322和前端39/39当时已通过，但生产构建因TS2352阻断；已修复为类型安全的 resize 包装回调，再次完整集中验证全部三阶段成功。本轮只有已有的Rust unused/import/dead_code警告、Vite tauriBridge 静动态混用和5.2MB分包非阻断警告，未通过第一轮不能伪称首轮成功。中文commit及git push后再核对与origin/master同步。只暂存本轮自有路径，不修改其他会话Android、数算及.artifacts。

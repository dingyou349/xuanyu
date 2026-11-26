# 2026-10-12 跨技法批量：风水、太乙、奇门原版14函数对齐

## 基线与范围

初始 master/origin/master 为 d8a8995cb8f6d92bb05aa2c7746c092f22b7a001。

这轮实施**七政以外**三个原版技法家族的14个独立算法函数，全部来自真正的 Windows 星阙原始 JavaScript，具备 Rust 动态计算和可复现的独立源码金标：

- 风水 fengshui/fengshuiGeom.js：rotatePoint、angleInSector、formatAngle、normalizeDeg 共4项。
- 太乙 taiyi/core/taiyiNayin.js：jiaziIndexOf、nayinOf、nayinElement、computeTaiyiNayin 共4项。
- 太乙 taiyi/core/taiyiShuli.js：palaceYinYang、shuliLabel、shuliTone、computeTaiyiShuli 共4项。
- 太乙 taiyi/core/taiyiGeju.js：computeGeju，内部包含掩、迫、囚、格、对、挟、提、关、击多个独立分支。
- 奇门 dunjia/DunJiaBaGongRules.js：getMenGongRelation，逐宫实现门生宫、宫生门、门克宫(迫)、宫克门(受制)和比和。

共**三个原版技法家族、五个完整原始 JS 文件、十四个原版可调用算法函数**。不是十四个一级技法，也不是宣称其余技法都已完全移植。

## 独立原版真值

scripts/generate-secondary-techniques-original-js-oracle.cjs 直接读取未改动的五个 Windows 源 JS 文件，记录原始文件 SHA256，将完整原版文件用 Node ESM data URL 运行；绝不使用 Rust 结果反推 expected，未改动原版 JS 模块函数本体。冻结真实输出至 web/src-tauri/test-data/secondary-techniques-original-js-oracle.json，**2629组原版源输出**。

样本：风水三角坐标旋转、负角度/跨360度扇区/精度到十分之一度格式；六十甲子全周、非法阴阳配干支、纳音五行、太乙盘式年/月/日/时/分主柱选择及缺柱回退；太乙宫子午卯酉别名及 0 至 79 数理十类/标签重叠和文字着色；460组太乙十六神环/三算/宫数/文昌始击/主客大将交叉九格局组合；奇门八门×九宫及后缀、空值非法输入、五行生克五态。

真实 Rust 文件 web/src-tauri/src/secondary_source_kernels.rs 按输入重新计算，没有从金标查表输出。Rust 独立测试 source14 函数、全部2629组逐字段与中文精确匹配，浮点旋转允许最小跨语言 1e-8 绝对误差；原生 RPC secondary/source-kernels 的五组实参路径经过实际调度回归。专项2/2通过。错误的源方法会直接拒绝，响应明确 completeTechniqueAvailable=false。

## 原生太乙页面实装

web/src/renderers/TaiYiBoard.tsx 已挂载 TaiYiSourceDerivedPanel.tsx：使用 Tauri RPC 实际调用 Rust 三个太乙源算法 computeTaiyiShuli、computeTaiyiNayin、computeGeju，展示主客定算和数理标签、实际干支柱纳音及古法格局文案。只读取现有真实盘字段，不会从年月日显示字符串捏造五柱；没有落宫不强算格局，没有五柱不伪造纳音。非 Tauri 环境显式显示原生不可用，无 JS 模拟兜底。

web/tests/secondary-techniques-native.test.tsx 新增4个前端案例，覆盖三路 RPC 的真实字段传入及显示、缺失数据、无原生引擎和错误完整性标记。专项4/4通过，TypeScript检查通过。

风水和奇门本轮提供真正 Rust 原生方法，但尚未将整个风水、奇门页面全部改走原生；所有复杂流派、排盘参数、保存恢复和跨平台 UI 仍需要后续独立完成。

## 严格覆盖口径

scripts/audit-technique-parity-coverage.py 与 docs/parity/2026-10-12-technique-coverage.json/md 更新三个原版一级导航家族的真实 Rust 候选，记录5份源JS、14个确有独立源码真值的算法函数、2629例，逐个关联原版一级分类；不把静态锚点当成剩余技法数。

整项目27个一级原版入口目前仍是0个取得全部算法/参数/UI/存储恢复/Web+Android+Harmony三端充分验收证据；这不等于27个入口都没有已有实现。

## 尚未补齐的重大领域

六壬四课三传全部变体、遁甲法奇门与多流派、紫微飞星四化及完整运限、印度占星流派参数、各风水派别算法、完整太乙断法、其他卜术及择日十套工作台、原版所有页面交互和平台存档均须继续逐项迁移并独立对验。

## 正式全库验证及提交

**本阶段统一集中正式验收全部通过**：原版5份完整Windows JS模块在Node直接执行，14项源函数共2629组金标；Rust专项2/2通过，全部2629组真值相符；Rust 全库320/320通过、0失败，Rust阶段276.34秒（实际 cargo 测试233.37秒）；本轮及历史受影响前端6个文件40/40通过、前端阶段15.21秒；TypeScript正式静态检查和Vite生产构建均通过，构建阶段86.26秒、Vite自身53.69秒。机器全阶段总耗时**377.88秒**。非阻断警告为既存编译dead_code/unused_import、Vite主chunk体积5.2MB与tauriBridge模块静动态同源导入；完整机器日志本地 .artifacts/secondary-three-families-source-14-final-validation.json，不加入Git。

以上均属于可执行原版源函数及本阶段UI范围，旧 modules.test.tsx 九项历史展示断言和 Android/Harmony 真机完整页面未在本次测试范围内，不得称作全部 UI 已完成。中文commit并push master。保护其他会话已有的Android/数算/本地验证资产。

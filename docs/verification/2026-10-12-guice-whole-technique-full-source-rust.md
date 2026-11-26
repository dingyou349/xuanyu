# 2026-10-12 皇极轨策：一次性整技法全核心 Rust 移植与原版独立验收

## 本次交付单位和不可虚报的界限

按照用户明确要求，不再以每三个/五个纯辅助函数单独作为一阶段，而选择**星阙原版其他卜术下完整独立技法「皇极轨策」**为单次整体交付单位。基线 horosa-mobile master/origin/master \`4ca9c18a64ee0537b5f0a8fe3bab2c0cae674d77\`。这次在现有真实起卦/策轨/大定/历史/卦变的基础上，一次性批量完成尚缺的断法、三要十应、时方、全盘联合推导、十设置、原版AI快照与页面联动，不声称其它14种卜术都完成。

### Windows 星阙原始源码审计

已逐份检查 \`astrostudyui/src/components/guice\`：\`core/guiceQiGua.js\`、\`guiceEngine.js\`、\`guiceDading.js\`、\`guiceGuaBian.js\`、\`guiceLishi.js\`、\`guiceDuanfa.js\`、\`guiceShiYing.js\`、\`guiceShiFang.js\`、\`guicePan.js\`、\`guiceConst.js\`、\`guiceJiaziShu.js\`、\`guiceSchools.js\`、\`guiceSnapshot.js\`、\`GuiceControls.js\`、\`GuiceMain.js\`、\`GuiceGuaGlyph.js\`。前几轮已将 Guice 卦变10、历史6、起卦14、演数9、大定5类 **44 个原版计算源函数**及相应独立金标做 Rust 原生对验。本轮补齐以下 **19个**有意义的原版真实独立计算/联动/序列化函数，原版 Guice 计算主流程可完整拼装（累计按上述源审查口径 63 项；不是63个独立一级技法）：

- **原版断法7项**：\`tiYongShengKe\`、\`guaQi\`、\`qingZhongCiXu\`、\`siweiShengKe\`、\`shuQuanKongQue\`、\`zhuKeSuan\`、\`duanfa\`。
- **三要十应2项**：\`autoYing\`、\`shiYing\`，支持心易发微/梅花/日辰秘文三套十应，正应/互应/变应自动出，其他十应严格要求人工记录，无数据则显示未录。
- **时方2项**：\`fangYing\`、\`shiFang\`，可用者按八卦方位与体用生克计算。**原版本身明言时方神煞对应的古籍表没有来源无法复原**，因此仅显示魁、破、败、亡、灭迹及原版“标缺不臆补”说明。梅花数系整块时方不产生。
- **整盘汇总1项**：\`buildGuicePan\`，冻结已有上卦下卦动爻作为单一输入，依实际设置动态整合六十四卦名、卦变、演数、四位、断法、十应、时方、值年/辟卦、可用四柱大定。
- **十设置规范6项**：\`schoolNeeds\`、\`applyPreset\`、\`setOption\`、\`normalizeGuiceSettings\`、\`getGuiceOptionsKey\`、\`qiguaFaInputs\`。保留古籍差异多本并存、梅花禁神煞时方、五十寄宫适用范围、无效旧档配置规范、原版十二起例等原有分支。
- **原版AI结构化快照1项**：\`buildGuiceSnapshotText\`，把整盘格式化为 \`[占事直断]\`、\`[起卦]\`、\`[演数]\`、\`[四位]\`、\`[卦变]\`、\`[断法]\`、\`[时方]\`、\`[三要十应]\`、\`[元会运世]\`、\`[大定起数]\` 同原版表头及完整 markdown 行列，不使用大模型生成断语。

### 与原版无关的 Goldens 严格隔离

\`scripts/generate-guice-full-remainder-original-source-oracle.cjs\` 直接从 Windows 原始目录读取14个独立源文件，核对 SHA256 后在 Node 环境执行**未修改的原始函数体**，仅将原 module 依赖转成 data URI。覆盖卦组、初爻至六爻、断法轻重顺序、两套或三套流派、四位空缺、岁月/方位、人工/未录十应、时方与缺证神煞、48组以上全盘与原文快照。原始结果冻结于：
- \`web/src-tauri/test-data/guice-full-remainder-original-source-oracle.json\`：**19函数、6749组实际原版Windows运算结果**，源文件哈希与原始入参完整保留。
- \`web/src-tauri/test-data/guice-full-remainder-original-source-constants.json\`：仅包含真正原版古籍静态常量、完整64卦名称/线性序列及十应/五行/时方/设置表，**不含计算金标查表**。
Rust 每次根据任意实时输入真正重算，测试 \`assert_eq!\` 比较完整 JSON/完整快照文本，失败必须修复算法而非降低断言。原版时方神煞失传表均如实标缺。

### Rust 原生内核与已有算法真正串接

- \`web/src-tauri/src/guice_full_remainder.rs\`：原生动态计算断法、自动/手工十应、真实方位生克、原版设置及 \`buildGuicePan\`；底层直接调用之前已源对验的 Rust \`jieqi_cnyibu_original\` 卦变、\`guice_source_engine\` 真实策轨/大定、\`guice_xiaoliuren_source\` 值年历史算法，而不重新创建近似盘。
- \`web/src-tauri/src/guice_full_snapshot.rs\`：完整原版 markdown 表格逐字复刻，Rust 原生实现。
- 新 RPC \`cnyibu/guice-full-pan-native\` 根据 family/method/args 返回 Result，拒绝未知方法，\`completeModuleAvailable:false\` 表示其它卜术一级模块和全部跨端仍未验收。

### 真实可用统一工作台

\`web/src/renderers/GuiceCompleteSourcePanel.tsx\` 仍位于“其他卜术”原有入口，不另起虚假工程。该面板现统一提供：
- 十二种原版起卦法、多参数输入、一字左右画/多字平仄/静物禁断；**冻结本卦签名**：只变策轨/断法/流派设置不按时重起卦，改原起卦输入才重新起卦。
- 原版四流派预设和十开关：策/轨、先后天/九畴、寄宫、梅花/周易数、神煞、时方、双版60甲子大定、三版十应、12起卦方法，源规则联动，梅花关闭神煞及时方。
- 原版年月支/方位/人所见闻十应的明确输入、主客算/轻重/终应/卦气/空缺逐条展示；时方神煞表缺证绝不臆造。
- 默认**不预填古籍例子四柱当成真实用户四柱**；不涉及大定的盘可以起卦，选择九畴/大定才强制输入合法四柱，禁不实补齐。
- 真实一次调用原生\`buildGuicePan\`得到上下栏统一结果，并经原生\`buildGuiceSnapshotText\`导出可复制 markdown。
- 保留输入 localStorage 与完整案例/冻结卦/快照本地持久化及刷新恢复；若无Tauri只显示错误，不造假盘。
- \`web/tests/guice-complete-source-native.test.tsx\` 覆盖冻结卦、设置重算不重起、人工十应、三名目/古籍两表与时方开关、源码快照、持久化、非法输入、无原生拒绝、梅花预设联动。

### 明确仍未认证的原版边界

本轮按**一个真正技法的整条可执行链**完成，而非继续一小块算法一轮；但不能凭算法真值替代所有UI验收。以下不作100%宣称：
- 原 PC 639 行 \`GuiceMain\` + 254 行 \`GuiceControls\` 的三栏布局/逐Tab像素、所有键鼠细节、截图等尚未与当前移动工作台逐行为/逐像素复核；当前提供覆盖主输入/输出的真实原生工作台，不等于PC原样版式。
- 星阙 \`getKentangSavedCasePayload\` 跨模块论堂档案、\`saveModuleAISnapshot\` 与全局数据层在此新工作台并未完全复用；本地保存与页面恢复已可用，不能等同原版全局存档。
- 用户要求安卓/Harmony/Windows真机端到端证据和跨平台性能尚未完成；移动工作台 React 在开发前端测试中通过不等于全部设备测试。
- “其它卜术”一级入口还包含金口诀、小成图、太玄、飞宫、堪舆等不同流派，不能把**皇极轨策一个完整计算技法**扩大宣称为整个一级“其它卜术”对齐完成。
- 原版自述时方神煞古籍表不存在，**连星阙原版也无可复原算法**，只要“原版一致”就应标缺而非编造。

### 完整最终集中验收与发布

**完整整技法本轮正式集中验收全通过**（机器报告：.artifacts/guice-whole-technique-19-source-6749-full-validation.json，此路径留于本机、不提交）：直接运行星阙 Windows 原版 JavaScript 的19个新源函数 **6749/6749 组结果严格逐字段或全快照字符串一致**，连同此前44个 Guice 核心源函数的现有 Rust 回归；**Rust 全库332/332，0失败**（Rust阶段298.16秒）；9个相关前端文件 **57/57，0失败**（前端阶段16.36秒），其中新的完整皇极轨策页面8/8通过；TypeScript 类型检查及 Vite 正式生产构建均通过（构建阶段100.19秒；Vite 约1分6秒）；三阶段总耗时 **414.77秒**。Rust既存27条代码规范/未用项告警及Vite大分包与静态/动态导入警告未阻断。本结果支持“皇极轨策整条核心算法+原生操作工作流+本地案例/快照”已通过源码级和自动化集成验收，但**不能冒充全局Kentang存档、原版PC逐像素以及Android/Harmony真机验收**。
审计程序 \`scripts/audit-technique-parity-coverage.py --check\` 会同时核对原版14份文件SHA、19函数6749金标、27一级目录和已索引静态锚点。
最终只 \`git add --\` 本轮全部自有文件，中文commit/push master、核查ahead/behind 0，保留其他会话用户未提交 Android/数算/.artifacts 内容不动。

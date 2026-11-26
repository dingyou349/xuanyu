# 2026-10-12 五个优先板块：荀爽法奇门 P3 完整源码分论与 P1/P2/P3 总入口

## 交付边界

继前批荀爽法奇门 P1/P2 十项完整原版源方法，本批一次性补齐剩余五个 `DunJiaFaCalc.js` 原版公开导出，打通完整 **荀爽法奇门分析层**（P1/P2/P3；共 15 个公开源函数）。这**不等于奇门遁甲所有流派**，更不等于五个优先一级模块 5/5 全验收。

本批五个源方法分别是：

1. `computeYongShen(pan, ctx)`：真实四柱日时年月干、命事角色、日干五合用神、值符值使和六亲按宫定位，完整保留原版中文用神断语。
2. `computeWealth(pan)`：财富七要、财星克干、月令五行五类生克关系、真实宫位危险、行业原版文字。
3. `computeCareer(pan)`：工作单位与业绩两门、玄武庚虎、符使和年/月/时干身份、行业原版文字。
4. `computeRomance(pan)`：正缘六合与干合、三奇沐浴位、伏吟/反吟、空亡与坤艮刑迫全部原版分支及断语。
5. `buildFaQimenAnalysis(pan, ctx)`：复用已独立验证的 P1/P2 原生函数，汇总危险、五合、盘型、解化、保护及 P3 四分论，完整原始字段和 `ctx`。

所有算法是 Rust 实际重算，而不是查询整组历史 expected 数据。

## 原版独立 Golden

原始 Windows 未修改源文件：
- `astrostudyui/src/components/dunjia/DunJiaFaCalc.js`
- `astrostudyui/src/components/dunjia/DunJiaFaDoc.js`

生成器：`scripts/generate-qimen-fa-p3-original-source.cjs`。使用 Node/esbuild **执行原版函数**，不读取任何 Rust 计算结果推导预期，记录两个原始文件 SHA256、每条明示的输入 JSON 和完整原版 expected JSON。

数据：
- `web/src-tauri/test-data/qimen-fa-p3-original-windows-oracle.json`：**5 个原版导出、5,740 组真实独立原版输出**，覆盖 440 个原版函数输入盘不同命/事盘、财富/事业/婚恋主题、无 ctx、null ctx，以及空盘、部分真实四柱和无盘的异常边界。
- `web/src-tauri/test-data/qimen-fa-p3-original-windows-tables.json`：原版 P3 静态五行生克/沐浴/天干与行业文字模板；不包含用于 runtime 直接回放的 case expected 映射。
- P1/P2 另有原版 **10 函数、4,032 组**此前已验收金标，P3 全链直接使用同一批受检的 P1 原始输入盘。源代码 SHA256 跨批相互比对，防止原版函数基线漂移。

原版 Golden 采用**人工变化的真实源函数输入盘**而非真实出生日期执行原始 `DunJiaCalc.js` 全排盘，不得据此声称出生时间→起局→整盘的端到端所有状态已经完成。

## 原生端与用户交互

- `web/src-tauri/src/qimen_fa_p3_original.rs` 真正实现 P3 五项完整源函数；`qimen_fa_p1_original.rs` 保留全部旧 RPC，同时新增五种 P3 方法的严格方法派发；未知方法拒绝运行。
- 既有九宫页面 `QiMenFaP1NativePanel.tsx` 在提供**原始盘 cells 且经六十甲子干支合法性校验的年/月/日/时完整四柱**时调用原生 `buildFaQimenAnalysis`，展开用神、财富、事业、婚恋各自结果，并保留八宫危险/解化 UI。
- 只有移动端既有九宫字段或缺完整四柱时严格保留 P1/P2 批量计算，并醒目说明 P3 不可用；**不捏造年月日时干、用神、月令和婚姻财运结论**。
- 切换输入盘或预测主题/命事时清除过期结果，已有异步请求凭输入 fingerprint 防止旧盘结果覆盖新盘。
- 新增 UI 专项测试：带真实四柱使用 P3 总入口、RPC 方法入参、P3 四分论文字在界面中可见；旧 P1/P2 原交互回归保持。

## 测试与未完成事项

执行原版 JS 生成器已得到 **5/5 函数、5740/5740 输入记录**；定向原生 Rust 源对验两个测试 **2/2 通过**，其中逐例对比 5,740 JSON（首轮发现数字宫位显示缺数字，已依据原版修正后通过）。

**本批最终验收结果：**

- 原版 JS 未修改导出 5/5，独立原版完整 JSON 金标 **5,740/5,740**，Rust P3 两项定向测试 **2/2**。原 P1/P2 独立 4,032 组金标测试在全库中一并通过。
- `cargo test --lib`：**344/344 通过，0 失败**（全量 Rust 集中回归；运行 332.66 秒）。
- TypeScript `tsc --noEmit`：**通过**；完整 `vite build`：**通过**（存在原有 chunk 体积偏大警告）。新增后对四柱合法性再收紧，已重新 typecheck。
- P3 专项 + 奇门九宫源码对齐 + 金函/星运拒绝伪造 UI：最终 **3 个文件、13/13 通过**；新增非法六十甲子（阴阳不匹配）四柱的 P3 禁用测试。
- 更大范围五板块关联前端测试：初次 **23 个文件通过、3 个文件失败；146/158 通过、12/158 失败**。具体失败文件为 `astrodata-database.test.tsx`、`pc-fenzhi-tarot-fengshui-astro.test.tsx`、`test-qimen-all-methods.test.ts`（最后者涉及“金函喜神/大吉方位”旧测试）。这些失败与 P3 逐字段 Rust 金标并非同一验收，尚未排清原因，不能写成整包前端通过。
- 在三项长时并行构建/全库测试同时进行的全量 Vitest：**109/129 文件、1127/1223 例通过；20 文件、96 例失败**，含多处 5 秒默认超时。这是实际失败记录，不能假定全部仅由资源竞争引起；本批未修改上述模块、未隐瞒失败。

**不予升级到“全功能完成”的缺口：**真实出生时刻→完整起局整链原版 golden、原版 PC 各交互和统一历史存档、Android/Harmony 真机、奇门其他年/月/日/时/刻流派，以及优先其余四板块所有参数仍待验收；五板块一级完成度仍为 **0/5 已完全验收**。

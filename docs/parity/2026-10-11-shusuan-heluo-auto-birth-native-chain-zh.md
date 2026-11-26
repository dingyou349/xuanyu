# 河洛理数全功能对齐：出生日期与时区 → 八字原生四柱 → 河洛全链（2026-10-11）

上一阶段 master e7a0a6c 仅能用手工四柱触发真正河洛 Rust 起命和选运。本阶段打通出生时刻自动排四柱至 12 大限/流年/月/日的源精确 Rust 和已有单页交互。

## 移植与真实输入

- 新增 web/src-tauri/src/shusuan_heluo_birth.rs，不自行实现新干支查表或偷查 Golden。本阶段 **复用此前经原版 958 组资产验收的 Rust bazi_lunar::compute_ui_calendar**，将其真实四柱喂入 shusuan_heluo::calculate_selected，再读取星阙原始 64 卦卦辞及动爻正文。
- 新增正式 Tauri chart_rpc 专属入口：
  1. shusuan/heluo-birth-pillars：基于 date/time/zone/gender/timeAlg/lon/lat/after23NewDay/lateZiHourUseNextDay/southMonth 获取纯原生四柱及其准确来源时间。
  2. shusuan/heluo-from-birth：同样的原始出生参数＋河洛 opts 与 period，**一体化原生重新计算**四柱、先后天卦、12 大限、所选年/月/日和四级原版条文。用户恶意/误传 fourPillars 或 birthYear 都不作为计算依据，以真实八字历法重算值覆盖。
- 提供原版分歧：timeAlg=1 钟表、0 真太阳、3 只做经度校正的平太阳；after23NewDay 0/1，lateZiHourUseNextDay 0/1，南半球 month chong，真实地理经纬度（需要时）；性别原生 bazi 0 女 / 1 男，流到河洛的 男/女 是独立正确转换。
- 出生本地日期/时刻/时区必须明确传入；真/平太阳档缺经度**直接失败**，避免旧 JS 的缺经度默默回退为钟表时。旧 JavaScript 的时区文本 "UTC"/"Z" 存在退化为北京默认 +8 的隐患，在本接口拒绝，需提供明确 +00:00。
- 仍遵守原版阳令及其他河洛分歧；既有 shusuan/heluo-select-period 手工四柱模式保留可选，并不损害独立参评数。
- Result 中 completeShusuanReportAvailable:false，严格**不宣称数算九技法及其所有报告完成**。

## 保留现有页面，不新建工作台

更新原有 web/src/renderers/shusuan/HeluoNativePeriodPanel.tsx；在「四柱来源」下拉中按需求使用【出生时间自动起四柱】或【手工指定】。出生模式展示已用实际 Rust 原生运算得到的年/月/日/时柱；时间、时区、真/平太阳、经纬度、子时换日、晚子时起干、南半球月柱均是真实计算请求参数。上述参数改变后重新调用 shusuan/heluo-from-birth，已有 selected period 大限/年/月/日逻辑继续有效，浏览器非 Tauri 不模拟。
左栏/九技法 rail / 底部快捷功能保持现有项目 UI，ShuSuanBoard 只新增向同页子组件传入 timeStr 一处，不覆盖其他会话未提交 UI。
后端响应结构若不完整、缺失自动四柱或非法输入，界面按失败处理；异步 epoch 防旧请求覆盖。

## 两层星阙原版验收

原始且独立的星阙源码检验层：
- web/src-tauri/test-data/bazi-lunar-oracle.json 原有 958 组源 gold 来源于 **真实星阙 baziLunarLocal.js + 锁定版本 lunar-javascript**，不是 Rust 计算结果。新接口更严格，拒绝旧端容忍的无经度真太阳、怪异时间串、非法开关等，因此符合本阶段明确接口格式的 **895/895 组**通过：四柱逐项全等，原始时刻和校正时刻各个数字字段全等。
- 新生成 scripts/import-shusuan-heluo-birth-source.cjs 使用上述独立八字原版四柱结果，**直接运行另一份原始星阙 heluoLocal.js** 来求先后天卦、12 段大限、对应年/月/日；真实 golden web/src-tauri/test-data/shusuan-heluo-birth-original-oracle.json **94/94 组**完整起命与动态选运逐字段一致。UI 轻量版真金标另在 web/tests/fixtures/heluo-native-auto-birth-original-ui.json。两份 Golden 必须可重生成 SHA-256 一致。
- Rust shusuan_heluo_birth::tests 包含 3 项：896 源四柱比较、94 跨链源验收、多组正式 RPC 覆盖与无效输入拒绝（不信任客户端伪四柱）。
- UI tests/shusuan-heluo-native-birth-ui.test.tsx 验证自动出生参数、真实原版四柱/条文、换日及真太阳切换有新的 RPC、缺经度禁止、原页嵌入与浏览器拒绝模拟结果；并在 tests/shusuan-heluo-native-period-ui.test.tsx 更新旧的「须手填四柱」断言为「缺完整出生时刻须拒绝」。

## 剩余边界

- 现有数算 UI 自动化测试可以验证对原生 RPC 的调用合同，但**不等于 Android/iOS 真机安装和设备 IPC 验收**。
- 不等于真实农历大小月（29/30 日）的公历日期映射已接通；河洛当前仍使用星阙原版 30 个拟制流日；所有历史年代的大限起运参数、完整节气化工的 UI 综合展示以及其它八项技法也尚需继续。
- 本阶段为了同时保持星阙原版和更严格的新出生输入质量，旧端某些奇异日期/时间或缺经度真太阳测试行被拒而不是错误转成成功；测试数字是 895/958 **中可接收源样本**，不是声称 958 组全部支持。
- 同仓库存有其他开发会话未提交的 App、canping、tarot、Android、ShuSuanBoard 大量修改；本次必须只选择性提交属于自己的一小部分，绝不覆盖并行 worktree。

验收最终成绩请以本阶段实际执行输出及最终 Git commit 记录为准。
## 本阶段终版真实执行记录
- 原版星阙 baziLunarLocal.js 金标：严格新接口接受范围内 **895/895 组四柱、原始时刻和校正时刻逐字段一致**。
- 跨原版星阙 baziLunarLocal.js → heluoLocal.js 的独立真实链式黄金样本：**94/94 组完整起命、12 段岁运、所选流年月日逐字段一致**。
- 新增 Rust birth 专项 **3/3 通过**，包括正式 `chart_rpc` 覆盖传入伪四柱以及非法日期、缺失时区、缺经度选项失败关闭。
- Rust 全库 `cargo test --lib -- --test-threads=4` **242/242 通过、零失败**。
- React 河洛原生界面、原动态选运及参评数并测 **16/16 通过**。
- TypeScript `tsc --noEmit` **通过**；Vite 生产构建 **通过**（仅既有动态/静态导入、超大 chunk 告警）。
- 原版两个黄金文件二次生成 SHA-256 均一致：链式原始大数据 `EAADE512CEE75BD4BDDCDAC7B96516CF4390E48D777B4BAF645215C73A55385F`，前端示例合同 `6F11CD15BFE9096D3F9B1506F949B554694513C87155873A9551EF127B4A0DF6`。
- Git 提交仅暂存本阶段河洛原生出生数据、两项新专属 RPC、独立 UI 子组件改动和既有数算页一处 timeStr 属性、测试与中文文档；其它会话的未提交代码未触动。
- **未做 Android/iOS 真机安装或真实设备 IPC 验收；未宣称九项数算整体完成**。

- 补充最终防错复测：拒绝将原版 `UTC/Z` 静默解释为北京时区，单测收紧至 **895/895** 个合规源样本；最终代码再次运行 `shusuan_heluo_birth` **3/3 通过**。

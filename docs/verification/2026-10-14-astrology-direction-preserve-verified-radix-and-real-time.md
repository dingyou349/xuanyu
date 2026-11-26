# 2026-10-14 占星与星运：本命参数真实性、星历推运输入与主限源参数刷新

## 范围与独立起点
主仓库 master 起点 0c847b0。该版本已接入多家主限与瑞士星历相关算法。此次用户要求继续「占星」「星运」两个一级模块全功能对齐；现存一批星运面板及其他模块的并行未提交文件，严格不覆盖、暂存或提交它们。继续不做跨端实机测试。docs与运行新生成JSON不提交Git。

## 真实缺口
- 占星 `AstroSettingsSidebar` 只发送 date,time,latitude,longitude,zone,cityName,hsys,zodiacal,siderealAyanamsa，丢失原本命盘中的其他计算参数（ad、orb、nodeType、partsMode、主限时钥及原有 options），重算后星运设置可能自动被回退。
- 旧盘若只有lat/lon，设置栏可能展示唐山默认坐标；零度经纬/午夜00若使用布尔默认也可能被覆盖。
- 「此刻」原先使用电脑系统时区而非命盘指定UTC偏移。比如美国命盘-07:00而运行机在另一个时区，会差数小时。
- 瑞士原生星运 `AstroSwissOriginalPanels.exactOnly` 在真实出生坐标缺失时补 `0n00/0e00`、缺失时区补UTC0，导致伪造地点/时间仍执行推运。太阳弧/行运的输入也接受无纬经字段的“半完整”本命。
- 主限表 effect 只监听生日日期及时间，改时区、经纬、宫制或岁差可继续显示旧主限表；主限请求未完整传递 hsys/siderealAyanamsa。

## 实装
- 新 `web/src/renderers/astroOriginalRadixParams.ts`：保留原 params 顶层/嵌套高级字段并正确合入所选原版25分宫、47岁差制；真实本命资料校验需原盘已有日期、时间、时区、经纬、计算结果，编辑查询值不得自行填补原盘缺失来源，支持0度经纬；目标星盘时区 UTC offset 的「此刻」民用时换算。
- `AstroSettingsSidebar` 将原始选项用于真实重算，兼容latitude/longitude与lat/lon，转换此刻为命盘固定时区。
- `AstroSwissOriginalPanels`（次限三种与土星木星节点返照）、`AstroTrueSolarArcTransitPanel`（太阳弧与流年行运）统一使用真实本命参数验证，取消伪造格林威治0经纬和UTC0，保留高级设定。
- `AstroPrimaryDirectionTable` 传 hsys/siderealAyanamsa，扩充时区、经纬、宫制、恒星岁差及其他本命变动的 effect 依赖。请求仍走真实Rust主限，不生成模拟事件。
- 新 `astro-direction-source-preserving-radix.test.tsx` 7项，已有真实原版house/ayanamsa及瑞士推运测试保持不变；`direction-primary-original-rust-core.test.tsx` 新增“只修改时区与宫制仍自动重算”回归。

## 实测结果
- TypeScript --noEmit：通过。
- Vitest: 与占星/星运参数/瑞士原生/主限相关6文件42/42通过，包括新增7项 + 主限新增1项。
- Vite production:1646 modules transformed，构建成功。历史大chunk警告。
- Rust 主限相关专项：另记下方最终结果。由于其他正在开发的星运项新增了私有模块的 public 重导出，初次 Cargo 编译出现 E0365；在工作区只把 `pub use astro_primary_direction_original::terms_source` 修为 `pub(crate) use`，该修复**保留在其它并行未提交 lib.rs 中，不属于本轮提交**。复测结果需以命令退出码为准。

## 仍未宣称完成的范围
- 星运列表尚有多个原版参数入口及新面板待验证、旧盘恢复与跨全部分宫/岁差组合金标未全量核销。
- 此次仅修真实参数链，不修改底层瑞士天文算法，不可据上述42项自证两一级模块100%全功能。
- 未做跨端实机（用户明确排除）。

### 真实最终验证（2026-10-14）
- Rust cargo test --lib astro_primary_direction_original -- --test-threads=2：17/17 passed、0 failed，401项非该专项被过滤；包含历史原版主限、原版映点和三界、四投影真源几何与时钥。
- 前端 TypeScript tsc --noEmit 通过；Vitest占星/星运6文件42/42 passed；Vite生产构建1646模块成功（遗留较大chunk警告）。
- docs未暂存/跟踪；本轮暂存8文件，0 docs/0生成测试JSON。
- 星运第三方并行工作区 lib.rs 修复E0365留作其后续提交，不在本轮8文件中，真实Cargo通过是在该本地已修复工作区取得。


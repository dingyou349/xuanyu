# 河洛理数：真实节气时区、四立土用与化工反化工 Rust 原版对齐

日期：2026-10-11；前一阶段 `05fd3d6` 已将 `heluoLocal.js` 的本命判断与命格/十吉移植到 Rust。

## 原始星阙计算链的真实移植范围

新增 `web/src-tauri/src/shusuan_heluo_solar_term.rs`：
- 依据真实出生当地 `date`、出生地时区 `zone`，计算当日已交的上一节气（交节所在的当地日期算已交）、该节气三候、四立前十八日土用，以及四季化工/反化工的四象限归属。
- 调用项目已有 `traditional_solar_terms::compute_solar_terms` 与 Rust 瑞士星历的真实太阳黄经逐节求根（**不是按生日 lookup 固定结果**），缓存按年度计算的 24 个节气时刻；节气对应当地日期、北京本地 JD 与源 `heluoLocal.js` 的日粒度规则保持一致。
- `quHuaGong='tuWangKunGen'`（默认，土用期额外坤艮/反乾兑），或 `'siFangBoOnly'`（只取四方伯，不加坤艮）。四立土用期比较四立节气与出生当地零点转换北京时刻，`hou` 按源 `floor(daysIn/5)+1` 并截 3。
- 输入 `zone` 支持数值小时和 `+08:00`、`-08:00`、`+05:30` 等偏移。原源码无时区按北京（UTC+8）计算。
- 明确本原生 Swiss 节气算法验收年度为 **2023–2027**；在 1801–2398 之外不声称可用，也没有完成更古历法/公元前完整移植。源码 `heluoSolarTermOfDate` 使用 `lunar-javascript`，与瑞士星历跨更广年份可能有差异，因此不得将指定年度回归自动延伸成全部历史原版逐字一致。

## 真正的正式后端接口与自动参数联动

- `chart_rpc('shusuan/heluo-solar-term',{params:{date:'2023-01-17',zone:'-08:00',quHuaGong:'tuWangKunGen'}})`
  返回 `Result.solarTerm={term,hou,houLabel,quarter,hg,fh,tuyong}`，以及 `completeShusuanReportAvailable:false`。
- `chart_rpc('shusuan/heluo-judgement', {params:{fourPillars:{...},birthYear,gender,monthZhi,hourZhi,opts,date,zone,quHuaGong,judgementOptions,jiNianOptions}})`
  首先由 Rust 真实重新起命；如果提供出生日期，则 Rust 自动计算 `hg/fh` 并交给上阶段原生 `shusuan_heluo_judgement::calculate`，结果同时返回 `Result.solarTerm`。如果显式提供 `hgOverride`，则**显式指定优先**，包括 `hg:[],fh:[]`，不会被自动日期值错误覆盖。
- **无出生日期的老调用保持前期原版月支近似逻辑**；没有偷用当前日期代替输入，也没有标记整九项数算完成。
- 未触碰目前并行开发中的数算 UI；暂不宣称 UI 控件完整联动或 Android/iOS 真机验收。

## 原版源测试资产与证据

`scripts/import-shusuan-heluo-solar-term-source.cjs` 从真实存档 `.data/pc-build-spike/src/utils/heluoLocal.js` 直接打包执行：
- 调用 `heluoSolarTermOfDate` 计算 2023、2024、2025、2026、2027 五年、全年 12 月多个接近交节边界日、四时区 `+08:00`/`+00:00`/`-08:00`/`+05:30`、两套 `quHuaGong` **9,120 组实际源输出**。其中包括真正的土用阳性结果（不是只有空值/阴性样本）。
- 调用 `solarTermHuagong` 验证 68 组源规则测试，包括所有象限及繁简体节气名称、空未知节气、两种化工算法与土用开关。
- 调用原版 `calculate` + `judge`，联同日期、时区、法派生成 **57 组端到端真实源对照**。Rust 端测试从正式 `chart_rpc` 重新计算出生盘与节气并逐字段对齐原版 `judge`。
- 黄金文件为 `web/src-tauri/test-data/shusuan-heluo-solar-term-original-oracle.json`，由**原版 JS 运行结果直接生成，不使用 Rust 结果反填**，大文件交由 Git LFS。脚本重复执行 SHA-256 一致：`304F9BE2190EF4D089AB2598003DFFD61D9EA824C63968AE63E4D2B009FDCA4A`。

Rust 专项测试包括：9,120 日时区源对照、68 组配卦边界、57 组正式 RPC 联动源对照、显式覆盖优先、接口失败关闭与非法年月日/时区/流派输入。

## 必须继续补齐的剩余范围

- 现有数算 UI 选项/显示/报告导出仍须逐参数接入原生 RPC，删除占位结果，真机端到端验收。
- 河洛其他功能：具体年/月/日岁运自由选择、对所有节气来源历史年代的兼容差异、节气事件所在日准确口径再确认。
- 其他独立数算技法（包括独立邵子、铁板、鬼谷、北极、南极、蠢子、参评、神数正传其它流派）尚未完成全部原版算法与参数验收。

此阶段只选择性提交新增原生 Rust 算法、源黄金脚本、专属 RPC、相关中文技术记录，绝不合并并行未提交的参评数或 UI/塔罗文件。
## 最终真实执行记录
- 河洛太阳节气 Rust 专项：**6/6 通过**；9,120 组实际源日期结果、68 组纯节气化工规则和 57 组真正起命/节气/判断 RPC 联合结果均零差异。
- Rust 全库 `cargo test --lib -- --test-threads=4`：**236/236 通过，零失败**。
- TypeScript `tsc --noEmit`：**通过**。
- Vite 生产构建：**通过**，项目原有混合导入和大 chunk 警告未影响构建。
- 原版 JS 黄金文件 SHA-256 重生成一致：`304F9BE2190EF4D089AB2598003DFFD61D9EA824C63968AE63E4D2B009FDCA4A`。
- `git diff --cached --check`：通过；仅暂存本阶段算法/RPC/黄金样本/文档。未做真机测试，不宣称全技法对齐。

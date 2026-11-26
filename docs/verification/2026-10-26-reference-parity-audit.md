# 参考端 ↔ 重构端 全技法比对审计（2026-10-26）

参考项目：`Horosa-Web-App-comprehensively-improved-Windows`
重构项目：`horosa-mobile`
启动方法：见 [参考端启动 runbook](./2026-10-26-reference-app-runbook.md)

## 1. 结论

| 维度 | 结论 |
| --- | --- |
| 算法一致性 | **通过**：1168 例金标（39 kind）+ 182/6 条结论断言全绿 |
| 主技法覆盖 | **27/27 对齐**（参考端另有「内容与管理」3 项，重构端有意移除并注释说明） |
| 选项覆盖 | 参考端选项在重构端源码中 ~100% 命中；未命中项经逐条核实**均为命名差异** |
| 子页签覆盖 | 对齐或超出（见 §4） |
| 确认缺口 | **2 处，均已修复**（见 §5） |

## 2. 算法一致性（权威口径）

```bash
cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test bff_goldens
# 4 passed；重放参考端录制的 1168 例 / 39 kind，逐 kind 全绿（256s）
cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test conclusion_assertions
# 5 passed；182 + 6 条结论值断言全绿（290s）
```

比较语义与参考端一致：排除 `calculatedAt` / `coreVersion`，`-0.0==0.0`，`1==1.0`。

另有 `scripts/verify-core.py` 打通了参考端签名链路（`sha256(signatureKey + "1horosa1.0" + body)`，
`ClientApp: horosa`），可用固定参数对拍 Java 核心（19099）与 Rust 核心（8090）。

## 3. 比对方法

`scripts/audit/technique-parity-probe.mjs`（裸 CDP，零依赖）+ `technique-parity-report.mjs`。
探针会：导航到技法 → 点「开始排盘」→ 展开所有 `aria-expanded=false` 折叠区 → 抽取
标题/页签/下拉及其完整选项/分段控件/开关/结果指纹。产出在 `.artifacts/technique-parity/`。

**探针的已知局限（重要）**：
- 只认下拉型与 `role=radiogroup|tablist` 控件；**自定义标记的页签/选择器会漏测**。
  黄历实测为「0 页签」，实际四个页签（农历/老黄历/通书择日/日子馆）齐全，`role=tab` 计数为 0 —— 纯测量假象。
- 设置藏在子页签内部时（点进去才渲染）抽不到，抓到的只是外层页签。

**因此：探针结论只能用来「发现候选」，不能用来「宣布缺口」。** 每条都要回源码或浏览器实测。

## 4. 子页签覆盖（探针 + 实测）

| 技法 | 参考端 | 重构端 | 备注 |
| --- | --- | --- | --- |
| 辅盘 | 12 | 12 | 一致 |
| 卜·其他 | 14 | 14 | 一致 |
| 择日 | 10 | 10 | 一致 |
| 合盘 | 6 | 6 | 一致 |
| 其他（命） | 3 | 3 | 一致 |
| 辅助 | 3 | 3 | 一致 |
| 六爻 | 6 | 6 | 一致 |
| 六壬 | 8 | 8 | 一致（格局/信息/毕法/参考/概览/占断/取象/七政） |
| 太乙 | 5 | 6 | 重构端多 1 |
| 风水 | 4 | 6 | 重构端多 2（分区更细） |
| 数算 | 9 | 18 | 重构端多 |
| 分至 | 13 | 73 | 重构端多 |
| 占星 | 7 | 13 | 重构端多 |
| **星运** | 28 | 2 页签 + **28 模式切换器** | 实测 28 个模式全在（浏览器验证） |
| **黄历** | 4 | **4（自定义标记，探针漏测）** | 实测四页签齐全（浏览器验证） |

## 5. 确认缺口与修复

### 5.1 六壬式盘「格局」页签（真缺口 + 接线 bug）已修

- **现象**：`renderers/LiuRenDial.tsx` 的格局页签只显示占位「四课、三传与课式判定（含重审/涉害/昴星等九宗门）尚未接入」，
  而 `components/moduleForm/completeModuleDirectory.ts:415` 却声称「四课与三传（九宗门）…已由本地系统真实计算；右栏 8 页签均接真实盘面数据」。两处矛盾。
- **根因（两层）**：
  1. 式盘格局页签确实没实现；
  2. 更底层：`renderers/liureng/LiuRenNativeBoard.tsx` 把 `chart.result`（后端响应）传给式盘，
     而课式/三传/四课由前端 `platform/liureng/compute.ts` 算出、只在 `chart.result` 为假时才走兜底分支 —— **数据传递反了**。
- **修复**：`LiuRenNativeBoard` 改为合并下发 `computed` 的 `sanchuan`/`sike`；`LiuRenDial` 格局页签渲染
  课式 / 三传（初中末）/ 三传天将 / 三传六亲 / 四课四行，缺数据显式「未取数」。
- **验证**：类型检查通过；六壬 40 个测试全绿（23 unit + 17 ui），含「3600 组原版天地盘/四课/三传结果全部一致」；
  浏览器实测输出：课式 知一课 / 三传 初 甲子·中 辛未·末 丙寅 / 三传天将 六合·太阴·青龙 / 三传六亲 官鬼·子孙·父母 /
  四课 一课 六合·子·丙 · 二课 太阴·未·子 · 三课 贵人·酉·寅 · 四课 白虎·辰·酉。

### 5.2 风水覆盖说明文案过时 已修

- **原声明**（`components/moduleForm/moduleConstants.ts:166`）：「…纳气盘法与八卦阳宅法的户型画布、理气工作台与罗盘三针分层 UI 尚未接入；判定页不输出吉凶评级。」
- **实测否定**：风水页排盘后 28 个关键项全部出现 —— 纳气盘法、八卦阳宅法、综合罗经·三针分层、18 个理气流派、
  罗盘/纳气罗盘/二十四山阳宅图、吉凶、评分。
  `FengshuiEngineWorkspacePanel.tsx` 的 `SCHOOL_GROUPS` 已含 `naqi`/`bagua`/`luopan`，`LIQI_SCHOOLS` 18 派齐全，
  引擎工作台默认即落在 `naqi`。`platform/fengshui/LiqiWorkspace.jsx` 是被它取代的遗留孤儿（仅 AI 快照引用）。
  「判定页不输出吉凶评级」实为**设计**：`LuoPanReport` 明确移除过写死的假判词，真实评分在引擎工作台。
- **修复**：改写为与实现一致的文案（列出真实接入的 20 项 + 说明简化几何分区按设计不给评级）。

## 6. 其余「尚未接入」声明的定性（非缺口）

| 位置 | 定性 |
| --- | --- |
| `platform/offline/offlineQizheng.ts:15` 七政四余离线 | 诚实守卫：离线刻意拒绝近似星位，真实路径是 `qizhengkin` 面板自算 |
| `platform/nativeCapabilities.ts:274` / `renderers/ShuSuanBoard.tsx:65` 数算「正观」派 | 标签有误：`zhengguan` 的 config 是 `serviceKey: "zhengchuan"`、`techniqueLabel: "神数正传"`，只是正传的内部别名；参考端无此派 |
| `renderers/tarot/TarotLensStage.tsx:459` 塔罗完整报告 | 已知部分实现（14 牌组中 10 套有完整报告，与 moduleConstants 声明一致） |
| `renderers/shusuan/ShaoziNativePanel.tsx:558` 邵子寿元岁运 | 已知部分实现 |
| `renderers/LiuRenDial.tsx` 旧占位 | 已随 §5.1 移除 |

## 7. 陷阱记录（避免重复踩）

1. **选项字符串在源码里存在 ≠ UI 可用**（风水 23 个选项全在源码命中，但当时的说明声称 4 项未接 UI）。
2. **反向同样成立**：源码里的「尚未接入」也可能是过时文案（风水即此例）。
3. **探针测到的 0 不等于没有**：自定义标记的页签会漏测（黄历）。
4. **两端选项命名习惯不同**，自动字符串 diff 会产生大量假阳性：
   时间步进（`年/月/天/小时` vs `1分钟/5分钟/…`）、岁差制（`Fagan/Bradley` vs `Fagan / Bradley`、`Raman` vs `B.V. Raman`）、
   牌组（`BOTA` vs `BOTA(Paul Foster Case,78) (78张)`）、十干四化（`通用` vs `通用飞星派`）。
   归一化要去分隔符 + 去尾括号，即便如此仍需人工复核。
5. **两端输入必须一致**才能比结果值：参考端默认「此刻」，重构端默认保存档案，直接比会混入输入差异。

## 8. 选项效果验证（「切换选项，结果是否真的变」）

动机：设置面板可能渲染了选项却没接线 —— **选项存在 ≠ 生效**。
工具：`scripts/audit/option-effect-probe.mjs`（裸 CDP）。流程：导航技法 → 排盘 → 逐个控件
逐个选项切换 → 采集结果区指纹（文本 hash + 长度）→ 同一控件下不同指纹数 == 1 即该控件对所有选项无效果。

**结果（2026-10-26 实测，81 个控件全部生效）**：

| 技法 | 控件数 | 无差异控件 |
| --- | --- | --- |
| 八字 | 18 | 0 |
| 遁甲 | 16 | 0 |
| 七政四余 | 15 | 0 |
| 印度占星 | 15 | 0 |
| 紫微斗数 | 11 | 0 |
| 占星 | 6 | 0 |

样本：七政「命度法」16 选项全部产生不同结果；「身宫法」14 选项同理；印占「大运体系」6/6；
紫微「星曜庙旺体系」4/4（已与 `ziweistarlight.json` ↔ `ziweistarlight_quanshu_full.json`
的 **89 格差异**交叉验证：两表差异确实存在，UI 也确实随之变化）。

**探针自身踩到的两个假阳性来源（已修，勿重犯）**：
1. **按下标定位控件**：切换前面的控件会改变 DOM 顺序，下标错位到别的控件
   （实测：给「星曜庙旺体系」抽到了「十干四化流派」的选项，误报「无差异」）。→ 改为**按标签定位**。
2. **浮层污染**：某些选项本身会打开编辑器弹窗（如「自定义…（编辑十干四化并存入本机）」），
   弹窗留在页面上会污染后续控件的 `[role=option]` 查询。→ 每个控件前先按 Escape 关闭浮层。
   同时新增「选中是否被采纳」校验（回读控件当前值），未采纳记 SKIP 而非算作无差异。

**注意**：指纹变化只证明「该选项影响了渲染结果」，不证明「影响正确」。正确性由 §2 的
1168 例金标与结论断言承担（同参逐值比对）。

## 9. 太乙：选项空间逐项比对（2026-10-26 新增）

用户口径：「所有选项下都必须完全一致」。为此把太乙的选项空间整体扫了一遍。

### 9.1 先认清参考端的链路（这决定了「一致」是什么）

参考端太乙页 **不** 用前端 JS 出盘，而是：

```
TaiYiMain.recalc()
  → fetchTaiyiPan(...)        // POST {kentangSrv}/taiyi/pan，底盘来自后端 Python kintaiyi
  → applyTaiyiSchool(pan, options.school)   // 流派六轴是**盖在后端盘上**的客户端覆盖层
  → setState({ pan: displayPan })           // 中栏圆盘 + 右栏六页签都读这一个 pan
```

关键点：**流派覆盖必须盖在后端盘上**。本端此前把它盖在本地移植引擎的盘上、却把后端
`palace16` 单独取来显示 —— 两件事拆开做，于是默认档看着对，一改流派就分叉。

### 9.2 找到并修掉的真实缺陷

`TaiYiNativeBoard.tsx` 的后端请求体把 `style / tn / sex / school` **摊在 `params` 顶层**。
契约（`rust/horosa-contract/src/lib.rs::validate` → `only_fields`）只允许
`date/time/zone/latitude/longitude/gender/hsys/zodiacal/options`，taiyi 的 `options` 只允许
`style/tn`（也没有 `sex` 键，后端按 `gender` 推）。

后果是 **请求恒 400**，而调用侧 `.catch()` 吞掉异常 → `backendResult` 永远是 null →
界面静默退回本地装配盘。本地 `buildPalaceMarks` 与后端装配结果并不相同，所以
「十六宫不一致」的真正原因不是算法，是**取数路径一直没通**。

修法：
1. 请求体抽成 `platform/taiyi/backendRequest.ts::buildTaiyiBackendRequest`（白名单 + options
   嵌套 + `sex`→`gender`），并有契约形状回归用例钉住；
2. 显示盘装配抽成 `platform/taiyi/displayPan.ts::resolveTaiyiDisplayPan` —— 唯一出口：
   底盘（后端优先、本地兜底）+ 流派覆盖，与参考端同序；
3. 后端不可达时界面上**如实标注降级**（`data-testid="taiyi-backend-degraded"`），不假装一致。

### 9.3 扫描结果：两端后端在 44 个选项组合下逐项一致

工具：`scripts/audit/gen-taiyi-options-sweep.mjs`（同时打参考端 19089 与本端 8090，
**不一致就失败且不落盘**）。金标：`web/tests/fixtures/taiyi-options-sweep-golden.json`。
离线门禁：`web/tests/taiyi-options-sweep-parity.test.ts`。

扫描空间：计类 0..4 × 积年法 0..3 × 2 个时刻（12:00 / 23:30，覆盖日界）+ 命法男女 × 2 个时刻。

**结果：44/44 组合，`palace16` / `palaceMarks` / 全部标量字段逐项相等。**
（含 23:30 晚子时档，说明换日口径两端默认一致：参考端 `after23NewDay=1`、
`lateZiHourUseNextDay=1` 恰是本端契约的隐含默认。）

### 9.4 本地兜底引擎的已知分歧台账

后端不可达时才走本地引擎。它与后端的装配差异不止此前记录的 3 类：44 例中 19 例分歧，
两类根因：

| 根因 | 范围 | 说明 |
| --- | --- | --- |
| 装配口径 | `style=4`（分计）全 tn、`style=5`（命法）、`style=3+tn=3`（太乙局） | 本地 `buildPalaceMarks` 与后端装配规则不同 |
| 换日口径 | 23:30 档的 `style=2` 全 tn、`style=3` 的 tn=2 | 本地 nongli 用 24 点换日（日柱乙巳），参考端默认 23 点换日（日柱丙午） |

台账在 `web/tests/taiyi-fallback-divergence.test.ts`，**只准缩小**：新增分歧会失败，
修好后不删也会失败（防台账腐烂）。

### 9.5 本轮仍未闭合的两点（已确认，未修）

1. **本端太乙面板没有「换日」控件**（参考端有「换日 23点算第二天」），且契约不接受
   `after23NewDay` / `lateZiHourUseNextDay`。目前只能靠两端默认值相同来保证一致；
   用户一旦需要切 24 点换日，无处可切。
2. 参考端面板的 `时间基准（直接时间/真太阳时）`、`博弈` 同样不在本端契约里。
   这几项若要补齐，需要扩 `TAIYI_FIELDS` 并让后端接受对应键 —— 属契约变更，另开。

### 9.6 顺带查明的一个陷阱

`gen-taiyi-*` 脚本打参考端时，`/taiyi/pan` 读的是 **`year/month/day/hour/minute`**，不是
`date/time`；只发 `date/time` 会让它按 year=0 起盘，算出 `lunarText=-1年11月6日` 这种垃圾盘，
再拿这个当「参考真值」就会得出「两端完全不一致」的错误结论（本轮踩过一次）。
另：`dateStr/timeStr/realSunTime/jiedelta` 是参考端从请求体**回显**的，需一并传入。

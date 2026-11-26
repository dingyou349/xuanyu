# 2026-10-23 字段稀薄 kind 定性（thin conclusion audit）

> 范围：上一轮结论断言底表（docs/parity/2026-10-22-conclusion-assertions.md）里只能「结构相等或反推」的 5 个 kind。
> 本文回答四问：参考 Windows 工程面板真正消费哪些字段 / 我方 Rust 是否已算出 / 属于哪类缺口 / 补齐的影响面与风险。
> 全程只读：未改 Rust、未改 TS、未改金标；唯一写入为 `docs/parity/` 与 `.artifacts/`。

## 0. 口径与复跑

- 真值：`rust/server-rs/tests/goldens/<kind>.json.gz` 的 `cases[0].response.result`；5 个 kind 共 **84 例**（liureng-gods 12、profection 16、solararc 16、synastry 12、zodiacalrelease 28）。
- 比较器口径：`rust/server-rs/tests/bff_goldens.rs:6` 明写「Equality is exact: same object key sets」；`bff_goldens.rs:77` 对多余键直接产出 `unexpected key` 差异，因此**任何新增 wire 字段都会打破金标全绿**。
- 分类定义：(a) Rust 算了但没序列化进契约响应；(b) Rust 没算；(c) 参考原版也不下发（结论由前端派生）。
- 风险定义：P0 = 现有验收结论已错；P1 = 会导致后续误判/返工；P2 = 无消费方、无回归风险，记录即可。
- 复跑：`node scripts/audit/thin-conclusion-probe.mjs`（5 门统计 + 逐 kind 明细），`--no-doc` 跳过文档门；产物 `.artifacts/thin-fields/<kind>.json` 与 `_summary.json`。

## 1. 结论总表

| kind | 业务结论字段（缺失） | 参考 UI 是否真的消费 | 我方 Rust 是否已算 | 分类 | 风险 |
| --- | --- | --- | --- | --- | --- |
| liureng-gods | 四课 ke / 天地盘 upZi,downZi / 贵人盘 houseTianJiang / 三传 sanChuan | 否；参考前端自己排（LiuRengMain.js:4261 buildKeData、:4301 buildSanChuanData） | 否；只输出 keCuang=null（liureng.rs:365-366） | (b) | P2 |
| profection | 小限旋转角 rotation / 年主星 rulerId | 半；只消费旋转盘 chart（AstroProfection.js:303），年主星前端派生（profectionSummary.js:72） | 是；rotation 在 astro_predictive.rs:561 算出并旋转，不外发 | (c) | P2 |
| solararc | 太阳弧弧值 rotation / 弧源 arcSource | 否；面板只画旋转盘（AstroSolarArc.js:196），无弧值字段读取 | 是；rotation 在 astro_predictive.rs:639 算出并旋转，不外发 | (c) | P2 |
| synastry | 跨盘相位 crossAspects / 关系量化分 | 否；只读 inner/outer 各画一盘（AstroSynastry.js:84-85），评分走另一端点（AstroRelative.js:224） | 半；inner/outer 与 orgAngles 已算（astro_relative.rs:945-948），跨盘相位未算 | (c) | P2 |
| zodiacalrelease | 当前所处期次 currentPeriod / 当前层级 | 是但不靠 wire；前端用 date+days 自算当前期（AstroZR.js:187/:191/:217） | 是；zr 时间线完整（astro_predictive.rs:836-859），truncated 由 western_time_lords.rs:73 写入 | (c) | P2 |

一句话：**5 个 kind 里没有一个是 (a)**——四处「算了但没下发」的旋转角在参考 Python 里同样只是中间量；唯一真正的 Rust 缺口是六壬 keCuang，而它参考侧在真实请求下也恒为 null。

## 2. 逐 kind 四问

### 2.1 liureng-gods（六壬）/ 分类 (b) / P2

**Q1 参考面板消费什么**：`astrostudyui/src/components/lrzhan/LiuRengMain.js:4092 buildLiuRengLayout`、`:4261 buildKeData`、`:4301 buildSanChuanData` 在浏览器里排天地盘/四课/三传；整个 `astrostudyui/src` 搜 `keCuang` **0 命中**；`:5324 genGodsParams` 只送 date/time/zone/ad/lon/lat（外加 timeAlg/after23NewDay），**不含 yue/isDiurnal**；`:5447` 用同一份参数请求 `/liureng/gods`。三式合盘侧同款：`components/sanshi/SanShiUnitedMain.js:1005`、`:4312-4315` 也是本地算 lrLayout/keData/sanChuan。

**Q2 我方 Rust 是否已算**：`rust/horosa-contract/src/liureng.rs:332 fourColumns`（四柱，含纳音/旬空/星神）、`:346 gods`、`:362 godsYear`、`:286 pub fn legacy`；到 `:365-366` 直接 `// LiuReng.yue == null → keCuang 不计算` + `out.insert("keCuang".into(), Value::Null)`。全仓 `upZi/downZi/houseTianJiang` 无实现（probe GATE4 实测 rust 命中 0）。

**Q3 属于哪类**：(b) 没算。但必须同时记下：参考 Java 的 `LiuRengHelper.java:292 calcKeCuang(fourcols, yue, isDiurnal)` 只有在 `yue != null` 时才被组装（`LiuRengController.java:51-55`），而金标 12/12 例的 `request.params` 都没有 `yue/isDiurnal` → 参考 BFF 实际下发的 `keCuang` 恒为 null。**这是参考侧的死字段**，不是我们漏迁。

**Q4 补齐方案与影响面**：不建议动。若要落 wire，需新增 `liureng.keCuang.{upZi,downZi,houseTianJiang,ke}`；按 `bff_goldens.rs:77` 属「多余键」，会立刻打红 12 例，只能重录金标或给比较器开口子——收益为零，因为两个前端都已本地算（我方 `web/src/platform/liureng/compute.ts:393 buildLiuRengLayout`、`:400 buildKeData`、`:401 buildSanChuan`）。

### 2.2 profection（小限）/ 分类 (c) / P2

**Q1 参考面板消费什么**：`astrostudyui/src/components/astro/AstroProfection.js:189` 请求 `/predict/profection`；`:210` 存 `dirChart=result`；`:303` 读 `state.dirChart.chart.aspects`；年主星/宫位由 `:442 deriveProfection(...)` → `utils/profectionSummary.js:72` 用本命盘重算（`:62 profectionSignRulerId`、`:104` 返回 rulerId）。

**Q2 我方 Rust 是否已算**：`rust/horosa-contract/src/astro_predictive.rs:540 fn profection`；`:554-561` 求太阳返照前后点并 `rotation = 30.0 * age + in_year`；`:570 rotated_objects`、`:572-573 aspects_to_natal`、`:574 rotated_lots`；`:576-580` 只输出 `{date, chart:{objects,aspects}, lots}`。**rotation 算出来了但被消费进旋转结果，不作为标量下发。**

**Q3 属于哪类**：(c)。参考 Python `astropy/astrostudy/perpredict.py:1977-1993 getProfection` 与 `:1995-2009 getProfectionByDate` 回的就是 `{date, chart:{objects,aspects}, lots}`，`flatlib/predictives/profections.py:22 compute` 也只 `relocate` 不返回角度。所以「小限走了几度」在原版 wire 里从来不存在，年主星是前端派生。

**Q4 补齐方案与影响面**：不建议本轮动。若将来为 AI 快照加 `rotationDeg/age`，属**纯新增键**：前端与外部调用方向后兼容，但会触发金标 `unexpected key`（16 例），需要重录或改口径；按 (a) 类处理成本高于收益。

### 2.3 solararc（太阳弧）/ 分类 (c) / P2

**Q1 参考面板消费什么**：`components/astro/AstroSolarArc.js:174` 请求 `/predict/solararc`；`:196` 存 `dirChart=result`；全文搜「弧」只有 `:484` 一处注释，**没有任何弧值字段读取**——面板画的是旋转后的盘 + 相位表。

**Q2 我方 Rust 是否已算**：`astro_predictive.rs:619 fn arc_snapshot`；`:631-639` `deltadays=(target-natal)/365.2421904`、`jdday`、重算弧源黄经、`rotation = moved_lon - org_lon`；`:655-658` 旋转对象/相位/阿拉伯点；`:674-680` payload 只有 `date / arcSource(仅 planetaryarc) / chart / natalChart / lots`。

**Q3 属于哪类**：(c)。`astropy/astrostudy/solararc.py:18-34` 同样把 `rotation` 应用到整盘，`:56` 只算 orb；`perpredict.py:2223-2241 getSolarArc`、`:2243+ getSolarArcByDate` 输出同形。

**Q4 补齐方案与影响面**：不建议动。同 profection：新增 `arcDeg` 会破坏 16 例严格等价，且没有消费方。

### 2.4 synastry（合盘）/ 分类 (c) / P2

**Q1 参考面板消费什么**：`components/relative/AstroSynastry.js:84-85` 取 `resobj.inner / resobj.outer`，`:96-152` 两个 Tab 各画一张独立本命盘，**无跨盘相位**；`components/astro/AstroRelative.js:173/:198` 读 `res.inner.chart / res.outer.chart`；`:224` 的 Score 页读 `res.highlights/challenges`（{a,b,aspect,impact,orb}），那是关系量化端点的返回，不在 synastry 响应里。

**Q2 我方 Rust 是否已算**：`rust/horosa-contract/src/astro_relative.rs:886 pub fn synastry`；`:896-925` 双盘互换对象黄经、换轴、reinit；`:945-948` 输出 `inner/outer` 并各插 `orgAngles`（按 lon 排序的构造期四轴）。**跨盘相位不算，也不在输出里**（probe GATE4 rust 命中 crossAspects=0）。

**Q3 属于哪类**：(c)。`astropy/astrostudy/modern/chartsynastry.py:15 compute` → `:44-47` 只装 `{inner, outer}`，`:48-51` 补 `orgAngles`；`astropy/websrv/webmodernsrv.py:77` 直接 `ChartSynastry(inner, outer)`。跨盘相位在两版前端都是本地派生：我方 `web/src/renderers/SynastryBoard.tsx:194-238`（aspectDefs 0/60/90/120/180 + orb 上限）。

**Q4 补齐方案与影响面**：不建议动。真要做，也应做成新端点/新 kind（例如 `synastry-aspects`），而不是往 legacy `synastry` 里塞键。

### 2.5 zodiacalrelease（黄道释放）/ 分类 (c) / P2

**Q1 参考面板消费什么**：`components/astro/AstroZR.js:187 zrPeriodStartMs`、`:191 zrLocateCurrent`、`:217 zrCurrentPeriodLine` 用 `date + days` 在浏览器里定位「当前处于 L1/L2 哪一期」；`components/astro/ZodiacalRelease.js:106-108` 直接渲染 `props.value` 的 zr 树。

**Q2 我方 Rust 是否已算**：`astro_predictive.rs:802 fn zodiacalrelease`；`:812-826` 归一 `startSign`（缺省 Aries）与 `stopLevelIdx`（缺省 3，>3 拒绝）；`:836-858` 顶层循环 `elapsed += days` 直至 `TOTAL_DAYS=36524.21904`；层级计算委托 `horosa_western::western_time_lords::compute_western_time_lord("zr-level")`（`rust/horosa-western/src/western_time_lords.rs:126` 分支），`truncated` 在 `western_time_lords.rs:73` 写入；`:859` 输出 `{zr}`。

**Q3 属于哪类**：(c)。`astropy/astrostudy/zreleasing.py:28-42 computeLevelInfo`（sign/level/date/days）、`:44-66 _truncateLevel` 打 `truncated=True`、`:69-101 computeLevel` 递归 sublevel、`:103 totaldays=36524.21904`，与我们的输出结构逐键一致；「当前期」由前端算，Python 也没有。

**Q4 补齐方案与影响面**：不建议动。`zr` 树本身信息量足够（首例 6 个 L1、11 个 L2、共 6 处 truncated），加 `currentPeriod` 只对「快照时刻」有意义且高度依赖调用时刻（会引入 today 依赖，金标已为此钉死 `REPLAY_TODAY`，见 `bff_goldens.rs:40`）——风险/收益最差的一类新增。

## 3. 无结论字段清单（只能结构相等或反推）

- 全 5 个 kind：业务结论（四课三传 / 小限年主星 / 太阳弧弧值 / 跨盘相位 / 当前期次）**在 wire 里根本不存在**，断言只能落在旋转后的 `objects[].lon/sign`、`aspects[].delta`、`zr[].days/sublevel` 这类结构等价上。
- 唯一「wire 里应有但恒空」的字段：`liureng.keCuang`（12/12 例为 null，参考侧同样 null）。
- 因此 `docs/parity/2026-10-22-conclusion-assertions.md` 把这 5 个 kind 标为 partial 是准确口径，不应改写成「已验证结论」。

## 4. 影响面与兼容方案（若将来坚持补 (a)/(b)）

1. **契约门**：legacy `POST /api/v1/charts/calculate` 走严格六字段旧信封，响应与金标逐字段全等（`bff_goldens.rs:61-100`）。新增键 = `unexpected key` → 5 kind 共 84 例会红。
2. **向后兼容性**：对浏览器/外部调用方，JSON 多键是兼容的（前端按需取键）；对金标不是。也就是说阻力在验收工具链，不在运行时。
3. 可选方案（按推荐度）：
   - 方案 A（推荐）：legacy 端点保持零变更，把结论标量放进 M4 新端点（`POST /api/v1/calculate`）的 `resultMeta.derived` 或 `/api/v1/charts/summaries` 派生摘要，与金标解耦。
   - 方案 B：给比较器加「允许新增键」白名单（改动 `bff_goldens.rs:75-80`），需 lead 批准，且会让「金标唯一真值」口径变松。
   - 方案 C：前端继续派生（现状）。本轮结论即 C。
4. (b) 类（六壬四课）若要补，还需先在 `horosa-contract` 里实现 `calcKeCuang` 等价物（月将加时/天地盘/四课/贵人），工作量远大于「改序列化」，且无消费方 → 本轮明确不做。

## 5. 风险与技术债

- **P0：无**。5 个 kind 的金标全绿是真实的（结构+数值全等），不存在「假装验证结论」的作弊。
- **P1：验收口径误读**。金标全绿容易被读成「这 5 个技法已验收」；实际结论字段要靠前端派生。建议在 parity 台账保留 `docs/parity/2026-10-12-technique-coverage.md:49`（六壬「暂无独立证明 / 0 / 待验收」）这类计数，不要因金标绿而升级。
- **P2：全部 5 项**。无消费方、无回归面；本轮不动即最优。
- 技术债尾巴：`liureng.keCuang` 恒 null 属「参考侧遗留死字段」，迁移时照抄可保 parity，但也应记录它永远不会被前端读——避免未来有人把它当成缺失能力去补。

## 6. 复跑与产物

- 复跑：`node scripts/audit/thin-conclusion-probe.mjs` → 5 门（GATE 1 goldens-exist / 2 result-shape / 3 thin-claims / 4 rust-side / 5 doc-crosscheck）+ SUMMARY 行，退出码 0 表示本文与金标/源码一致。
- 产物：`.artifacts/thin-fields/liureng-gods.json`、`profection.json`、`solararc.json`、`synastry.json`、`zodiacalrelease.json`（含 cases 数、result 顶层键、叶子数、缺失 token、实测路径值、Rust 命中 file:line）与 `_summary.json`。
- 实测计数（probe 输出）：liureng-gods cases=12 resultKeys=liureng leaves=322；profection cases=16 resultKeys=date,chart,lots leaves=56；solararc cases=16 resultKeys=date,chart,natalChart,lots leaves=132；synastry cases=12 resultKeys=inner,outer leaves=447；zodiacalrelease cases=28 resultKeys=zr leaves=8。


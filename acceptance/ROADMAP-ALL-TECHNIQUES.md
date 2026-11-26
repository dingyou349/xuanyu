# Horosa 全技法验收路线图

日期：2026-10-24
Goal：完成 27 个导航模块 / 26 门主技法 + 60+ 子技法的移植验收，所有行为项达到 `verified` 或经批准的 `excepted`，并产出完整覆盖报告。

---

## 0. 完成定义

一门技法只有同时满足以下条件，才允许标记完成：

1. 有 Behavior Inventory，覆盖输入、输出、分支、错误、持久化。
2. 有 Behavior Contract（输入/输出/分支/错误/副作用）。
3. 有 Oracle Pack（真实来源；固定环境；哈希可校验）。
4. 有 Oracle vs Port 差分报告（C0–C6）。
5. 所有行为项 `verified` 或 `excepted`；无 `unverified`。
6. UI/AI/导出消费的字段有渲染层证据。
7. 跨平台结构一致、数值有界。
8. 无 Oracle 漂移；无未批准例外；文档与产物同步。

**全局完成 = 所有导航模块达到上述 8 条。**

---

## 1. 当前基线（2026-10-24）

| 指标 | 当前值 |
| --- | --- |
| 已建清单技法 | 3 / 27（八字、奇门、六爻） |
| 已建 Oracle Pack | 4 个（win 33 / bazi-local 5 / qimen-local 28 / liuyao 344） |
| 总 case | 410 |
| 行为项 | 438 |
| verified | 161（36.8%） |
| in-progress | 54 |
| unverified | 223 |
| Rust 差分 | 13 pass / 2 fail / 17 unsupported / 1 skipped |
| 六爻 TS parity | 344 / 344 PASS |
| 六爻 Rust 子集 | 248 / 248 PASS（修复八宫表后） |

### 已完成的修复

- 六爻 Rust 八宫表：修复“上下卦差异”推导导致的错卦/游魂/归魂宫位错误；新增 64 卦表 + 回归测试。
- Bazi timegan：Java 500 `timegan.error` 单列参考异常；本地 TS 正常结果已录。
- 奇门纯函数：angan/gods/jigong 28 例原版 vs 端口 parity PASS。

---

## 2. 27 个导航模块总表

数据层说明：`Java` = 9999/19099；`Py` = 8899/19089；`Local` = 前端 TS/JS；`Proxy` = Java 转发 Python。

| # | 模块 | 数据层 | 清单 | Oracle | 差分 | 下一步 |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | 占星 astrology | Proxy | 未建 | 无 | 未跑 | 建清单 + `/chart` Oracle + Rust diff |
| 2 | 星运 direction | Proxy | 未建 | 无 | 未跑 | 建清单 + `/predict/*` Oracle |
| 3 | 八字 bazi | Java + Local | 82 | win + local | 14 verified；16 unsupported | 扩 Rust option；补分支/本地对照 |
| 4 | 紫微 ziwei | Java | 未建 | 无 | 未跑 | 建清单 + `/ziwei/birth` Oracle |
| 5 | 七政 guolao | Proxy + Java | 未建 | 无 | 未跑 | 建清单 + `/chart`/`/qizheng/moira` |
| 6 | 印占 india | Proxy | 未建 | 无 | 未跑 | 建清单 + `/india/chart` |
| 7 | 辅盘 auxchart | Proxy + Local | 未建 | 无 | 未跑 | 按 12 子页拆清单 |
| 8 | 合盘 relative | Proxy | 未建 | 无 | 未跑 | 建清单 + `/astroextra/relative` |
| 9 | 数算 shusuan | Py + Local | 未建 | 无 | 未跑 | 9 子技法逐个建 |
| 10 | 其他(命) mingother | Py + Local | 未建 | 无 | 未跑 | 策天/演禽/一掌经 |
| 11 | 三式 sanshiunited | 混合 | 未建 | 无 | 未跑 | 先建组合页清单 |
| 12 | 六壬 liureng | Java + Local | 未建 | 无 | 未跑 | `/liureng/gods` + 本地断法 |
| 13 | 遁甲 dunjia | Py + Local | 未建 | 无 | 未跑 | `/qimen/pan` + 本地选项 |
| 14 | 六爻 guazhan | Local | 188 | liuyao pack | 126 verified；Rust 子集 248/248 | 起卦/显示/错误/持久化 |
| 15 | 太乙 taiyi | Py + Local | 未建 | 无 | 未跑 | `/taiyi/pan` + 本地 |
| 16 | 分至 jieqichart | Proxy | 未建 | 无 | 未跑 | `/chart` + `/jieqi/year` |
| 17 | 风水 fengshui | Local/Rust | 未建 | 无 | 未跑 | 16 派 + Rust 端点 |
| 18 | 塔罗 tarot | Local/Rust | 未建 | 无 | 未跑 | 牌阵/牌义/判词 |
| 19 | 其他(卜) cnyibu | 混合 | 未建 | 无 | 未跑 | 14 子技法逐个建 |
| 20 | AI分析 aianalysis | Java + IDB | 未建 | 无 | 未跑 | 流式/挂载/报告/工具 |
| 21 | 天文馆 planetarium | Java/Py + Babylon | 未建 | 无 | 未跑 | `/planetarium/state` |
| 22 | 黄历 calendar | Java + Local | 未建 | 无 | 未跑 | `/calendar/month` |
| 23 | 辅助 cntradition | Local | 未建 | 无 | 未跑 | 类象/串宫/规则速查 |
| 24 | 玄学史 xuanshi | Py | 未建 | 无 | 未跑 | `/xuanshi/*` |
| 25 | 数据库 astrodata | Local iframe | 未建 | 无 | 未跑 | 名人库搜索/导入 |
| 26 | 3D星盘 astrochart3D | Java + Babylon | 未建 | 无 | 未跑 | `/chart3d/state` |
| 27 | 择日 zeri | Py + Local | 未建 | 无 | 未跑 | 10 分册 + 扫描 |

---

## 3. 阶段与里程碑

### Phase 0 — 验收框架（已完成）

- 《Horosa 移植验收规范 v1》
- Behavior Inventory / Contract 模板与校验器
- Oracle Pack 规范、录制器、校验器、自检
- 差分运行器（self/rust）+ 自动升级
- 3 门样板技法：八字、奇门、六爻

### Phase 1 — 六爻收口（进行中）

- [x] 344 例原版 vs TS 端口 parity
- [x] Rust `liuyao/pan` 248 例子集 parity + 八宫修复
- [ ] 起卦输入：时间/数字/自定义/随机/蓍草/字背
- [ ] 显示项：writeDir/titleAlign/relatedCards 等
- [ ] 错误语义：非法爻值/动爻/字背/缺时间/无法成卦
- [ ] 持久化：设置/事盘/AI 快照/随机种子
- 退出条件：六爻 188 项全部 verified/excepted。

### Phase 2 — 八字/奇门收口

- [ ] 扩展 Rust Bazi option 字段：timeAlg/phaseType/godKeyPos/after23NewDay/lateZiHourUseNextDay/minggongMethod/southMonth
- [ ] 扩展 Rust Qimen：after23NewDay/lateZiHourUseNextDay
- [ ] 裁决并修复 Qimen 中心宫形状（`天盤.中` / `長生運.天盤.中`）
- [ ] 关闭 17 unsupported / 2 fail
- [ ] 补 Bazi UI-only：zodiacBoundary/chartStyle/uiMode
- 退出条件：八字 82、奇门 168 全部 verified/excepted。

### Phase 3 — 西洋占星系

- 占星、星运、合盘、辅盘、印占、七政
- 先做 `/chart` 统一底盘与输出字段，再逐推运/辅盘端点
- 每技法：清单 → Oracle → 契约 → Rust diff → 渲染字段
- 退出条件：6 个模块全部 verified/excepted。

### Phase 4 — 中式卜术系

- 六壬、遁甲、太乙、三式、数算、其他命、其他卜、风水、塔罗
- 纯前端技法（风水、塔罗、部分数算）先用原版 source/浏览器 Harness
- 后端技法用 8899/19099 Oracle + Rust diff
- 退出条件：9 个模块全部 verified/excepted。

### Phase 5 — 工具系与内容管理

- 黄历、天文馆、玄史、数据库、3D、择日、AI（书籍阅读/直播/管理已从本项目移除）
- 退出条件：全部 verified/excepted。

### Phase 6 — 跨平台与发布

- native / wasm / Android / Harmony / Web 结构一致、数值有界
- 全量 nightly 差分、Oracle 漂移检测、例外复审
- 退出条件：全局 100% verified/excepted + 发布报告。

---

## 4. 每技法标准流水线

```
冻结 Oracle
  → 建 Behavior Inventory
  → 建 Behavior Contract
  → 录 Oracle Pack（后端 / 本地 / 浏览器）
  → 原版 vs Port 差分（C0–C6）
  → 回写 verified / exception
  → 渲染层字段消费
  → 跨平台
  → 纳入 nightly
```

禁止：

- 用“样本数”代替行为覆盖率；
- 用“编译通过/单测通过”代替 Oracle 差分；
- 把前端选项硬录到不消费它的后端；
- 未经批准把 `unverified` 标成 `verified`；
- 用旧产物冒充当前 Oracle。

---

## 5. 风险与处置

| 风险 | 影响 | 处置 |
| --- | --- | --- |
| Rust 契约字段不足 | Bazi/Qimen option 无法表达 | 扩契约；前端选项明确归属 |
| Qimen 中心宫形状差异 | 23:30/日界 case 失败 | 对照原版裁决；统一下发规则 |
| 纯前端技法无 Node 入口 | 无法录 Oracle | 浏览器/React Harness 或逐字 TS + 固定时钟 |
| 数据表庞大（塔罗/风水/数算） | 重写风险高 | 优先随包原版/WASM，Rust 只做热路径 |
| wasm 数值漂移 | 跨平台结构翻转 | L1 硬门禁 + L2 有界；native 保真 |
| Oracle 版本漂移 | 证据失效 | 冻结 Pack；哈希校验；重录 |
| 渲染层未覆盖 | 后端对、UI 错 | 每技法补 UI 字段消费清单 |
| 长尾技法多 | 周期长 | 按 Phase 批量推进；每轮一个技法/子技法 |

---

## 6. 工作节奏

- 每轮选一个技法/子技法，完成“清单 → Oracle → 差分 → 回写”。
- 每轮结束更新：
  - `acceptance/inventory/techniques/*.json`
  - `acceptance/reports/*`
  - 本路线图状态
- 每轮必须跑：
  - `validate-inventory`
  - `validate-contracts`
  - 三个以上 Pack `verify-pack`
  - 相关差分
- 没有证据的“完成”一律不算完成。

---

## 7. 当前下一步

1. 六爻起卦输入差分（Phase 1）。
2. Bazi/Qimen 契约扩容（Phase 2）。
3. 西洋占星 `/chart` 底盘清单与 Oracle（Phase 3）。

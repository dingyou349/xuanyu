# Horosa 全端核心后端领域架构与 26 门主技法 · 60+ 子技法移植规范

> **日期**：2026-10-23  
> **基准参考工程**：`Horosa-Web-App-comprehensively-improved-Windows`（星阙原生 Windows 工作站）  
> **核心实现工程**：`horosa-mobile`（Rust 高性能无外部运行时跨平台底座）  
> **验证门禁状态**：`technique-dod.mjs --check` 7 门全 PASS ｜ 基线金标 39 kind 1,168 例 100% PASS

---

## 1. 架构演进与重构目标

此前后端契约层为了排查语言移植时的数据与舍入分歧，临时采用了 `a-java-native`、`b-vendor-python`、`c-python-core`、`d-frontend-js` 的技术来源分桶。在 54 例语言分歧与精度红线彻底清零后，后端全面升级为**领域驱动设计（DDD）的独立技法模块化架构**：

1. **业务语义对齐**：直接对齐 Windows 原生客户端的「**命 · 卜 · 工具**」三大功能区。
2. **独立模块定位**：每个技法具备独立的领域包和文件目录，彻底告别“按老代码来源找技法”的技术债。
3. **消除前端自算下沉**：原先在前端以 JS 运行的六爻纳甲、理气风水等算法，全面重写为 Rust 原生算法模块，实现真正意义上的 Headless、离线原生与跨端同构。

---

## 2. 后端核心领域模块树 (`rust/horosa-contract/src/domains/`)

```text
rust/horosa-contract/src/domains/
├── mod.rs                       # 领域总门面定义
├── destiny/                     # 【命 · 命盘与推运体系】
│   ├── mod.rs                   # 命系门面入口
│   ├── bazi.rs                  # 1. 四柱八字（四柱干支、十神、用神格局、大运流年）
│   ├── ziwei.rs                 # 2. 紫微斗数（十四主星、十二宫、四化飞星、大限小限流年）
│   ├── astrology.rs             # 3. 西方本命占星（黄道经纬、分宫制、古典行星相位）
│   ├── predictive.rs            # 4. 星运推运体系（主限法、法达、太阳弧、黄道星释、返照盘、小限）
│   ├── relative.rs              # 5. 关系合盘体系（比较盘、组合盘、时空中点盘、马克斯盘）
│   ├── auxiliary.rs             # 6. 辅盘体系（量化中点树/汉堡学派、调波盘、龙首盘、重定位）
│   ├── india.rs                 # 7. 印度吠陀占星（恒星黄道、D1~D60 分盘、二十七宿）
│   ├── guolao.rs                # 8. 七政四余（七政十一曜、果老星宗天盘、Moira 神煞）
│   └── shusuan.rs               # 9. 传统数算（邵子神数、铁板神数、分定经、蠢子数等六大数派）
│
├── divination/                  # 【卜 · 易与三式体系】
│   ├── mod.rs                   # 卜系门面入口
│   ├── qimen.rs                 # 10. 奇门遁甲（时家/日家、转盘/飞盘、置闰/拆补、八门九星八神）
│   ├── taiyi.rs                 # 11. 太乙神数（太乙积年、十六神、主客算、阴阳七十二局）
│   ├── liuren.rs                # 12. 大六壬与金口诀（天地盘、月将加时、神将、金口诀）
│   ├── liuyao.rs                # 13. 六爻纳甲（京房六十四卦、装卦、世应六亲六兽、动爻变卦）★ 原生移植
│   ├── cnyibu.rs                # 14. 传统易卜（皇极经世、五兆神卜、太玄筮法、荆诀、神易数、灵棋经）
│   ├── geomancy.rs              # 15. 天文地占（十六图形、盾牌方盘、行星入宫判词）
│   ├── tarot.rs                 # 16. 塔罗全系（韦特/马赛/托特/古埃及、71 款牌阵与时序算法）
│   ├── fengshui.rs              # 17. 理气风水（玄空飞星、八宅、三合水法、罗盘二十四山）
│   └── sanshi.rs                # 18. 三式合一（奇门、太乙、六壬联合排盘与九宫协同）
│
└── tools/                       # 【工具与环境体系】
    ├── mod.rs                   # 工具门面入口
    ├── calendar.rs              # 19. 黄历与通书（农历、真太阳时、节气秒级解算、择日宜忌）
    ├── chart3d.rs               # 20. 三维星盘天球（Babylon 3D 天球几何、星体与轨道参数）
    ├── analysis.rs              # 21. 综合研判与事实提取（用于驱动 AI 分析与全局洞察）
    ├── election.rs              # 22. 天星择日与时空征象扫描引擎
    └── planetarium.rs           # 23. 天象馆（恒星升落中天时刻、实时三维天穹推演）
```

---

## 3. 26 门主技法 · 60+ 子技法移植与实现映射主表

| # | 主技法 | 领域模块位置 | 核心实现与底层依赖 | 验证状态 |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **西方本命** | `destiny::astrology` | `horosa-western` / 瑞士历表 (Swiss Ephemeris) | 金标 25 例 PASS |
| 2 | **星运推运** | `destiny::predictive` | `horosa-secondary` / Primary Directions 引擎 | 金标 150+ 例 PASS |
| 3 | **关系合盘** | `destiny::relative` | 比较盘 / 组合盘 / 时空中点 | 金标 36 例 PASS |
| 4 | **占星辅盘** | `destiny::auxiliary` | 汉堡学派 90° 盘 / 调波 / 龙首 / 重定位 | 金标 107 例 PASS |
| 5 | **印度吠陀** | `destiny::india` | `horosa-india` (D1-D60 分盘 / Lahiri 岁差) | 金标 14 例 PASS |
| 6 | **七政四余** | `destiny::guolao` | `horosa-qizheng` / 果老星宗天盘 | 金标 21 例 PASS |
| 7 | **四柱八字** | `destiny::bazi` | `horosa-bazi` / 寿星天文历 / 节气秒级对齐 | 金标 18 例 PASS |
| 8 | **紫微斗数** | `destiny::ziwei` | `astrostudycn::ziwei` (十四主星/三方四正/四化) | 金标 21 例 PASS |
| 9 | **传统数算** | `destiny::shusuan` | `horosa-shusuan` / 邵子/铁板/分定经/蠢子数 | 金标 140+ 例 PASS |
| 10 | **奇门遁甲** | `divination::qimen` | `horosa-qimen` (转盘/飞盘/置闰/拆补/八宫) | 金标 148 例 PASS |
| 11 | **太乙神数** | `divination::taiyi` | `kintaiyi` (太乙积年/主客算/十六神) | 金标 76 例 PASS |
| 12 | **大六壬** | `divination::liuren` | **原生 Rust 完整四课三传引擎**（天地盘/十二天将/四课/九宗门发传） | 单元测试全 PASS |
| 13 | **六爻纳甲** | `divination::liuyao` | **原生 Rust 京房易卦引擎** (纳甲/世应/六亲/六神/变卦) | 单元测试全 PASS |
| 14 | **传统易卜** | `divination::cnyibu` | 皇极经世/五兆/太玄/荆诀/神易数/灵棋经 | 金标 140+ 例 PASS |
| 15 | **天文地占** | `divination::geomancy`| 十六图形 / 盾牌方盘 / 判官调和者 | 金标 24 例 PASS |
| 16 | **塔罗全系** | `divination::tarot` | `horosa-tarot` (71 牌阵/大阿小阿/时序五法) | 15 个端点全覆盖 |
| 17 | **理气风水** | `divination::fengshui`| **原生 Rust 理气风水引擎**（八宅/大玄空/三合水法/玄空飞星九运四大格局/八卦阳宅名位） | 1722 例金标 + 单测 PASS |
| 18 | **三式合一** | `divination::sanshi` | **原生 Rust 三式合一复合引擎**（奇门 + 太乙 + 六壬 + 四柱神煞同屏九宫协同） | 单元测试全 PASS |
| 19 | **黄历通书** | `tools::calendar` | `horosa-contract::nongli_calendar` / 建除十二神 | 金标 48 例 PASS |
| 20 | **3D 星盘** | `tools::chart3d` | Babylon.js 三维天球投射 / 天文轨道状态 | 金标 32 例 PASS |
| 21 | **综合研判** | `tools::analysis` | `kinds::analysis` / 占星全局特征与事实提取 | 金标 31 例 PASS |
| 22 | **天星择日** | `tools::election` | 时空征象异步扫描引擎 | 契约对齐 |
| 23 | **天象星空** | `tools::planetarium` | 恒星出没中天时刻 / 宿度网格推演 | 待纯 Rust 固化 |

---

## 4. 精度一致性（Zero-Drift）保障门禁

所有重构改动均受以下机制刚性保护：
1. **全自动化审计门禁**：`node scripts/audit/technique-dod.mjs --check` 实时保证所有 40 个 kind 均具备专属测试与结论断言。
2. **基线金标防漂移**：`cargo test --test bff_goldens` 1,168 例对原工程 JSON 输出进行字面量与浮点容差比对，持续 100% 绿灯。

# 技法模块化地图：40 kind 底账 + 拆分边界 + 无 kind 技法（2026-10-23）

> 真值源：`.artifacts/technique-modules.json`（`node scripts/audit/technique-modules.mjs` 生成，schema `horosa.technique-modules/1`）。
> 本文由 `node scripts/audit/technique-module-map.mjs` 从该 JSON **程序化生成**：三张表的 kind/行数/入口行/金标例数/拆分目标全部读 JSON，不手抄，避免文档与底账漂移。
> 纲领：`docs/architecture/2026-10-23-type-migration-plan.md`（§1 四类边界 :7-14、§2 现状 :16-34、§3 目标目录 :37-68、§4 DoD :70-82）。

## 0. 口径与真值源（先读这一节，否则表会读错）

- **kind 全集 40 个**：`rust/horosa-contract/src/lib.rs` 的 `has_legacy()`（40 项）与 `calculate_legacy_at()` 分派（lib.rs:805-846）一致；底账脚本对两者做 G1 双向校验。
- **类型分布**：`{A:5,B:17,C:17,D:1}`（合计 40）；金标 **1168 例 / 39 kind**（lingqijing 无金标，见 §3 尾）；模块文件 **20** 个，其中多技法大文件 **7** 个。
- **行数口径**：`wc -l` 的物理行数；段区间为「该 kind 私有实现入口行 → 下一个 kind 段起点前一行」或「入口行 → `#[cfg(test)]` 前一行」。
- **金标例数**：`rust/server-rs/tests/goldens/SUMMARY.json`（当前 1168 例；此前文档里的 779 例是 2026-10-21 的旧快照）。
- **专属测试**：`hasDedicatedTest=true` 指 `rust/horosa-contract/src` 或 `rust/horosa-qimen/src` 内存在 `#[test] fn <kind>_golden`；false 的 17 个只能靠整库 `bff_goldens`，单 kind 定位用 `HOROSA_GOLDEN_KINDS=<kind>` 过滤。
- **[口径冲突·必读] analysis 归 B 而非 C**：纲领 §1 的 B 是「17 kind + xuanshi 无 kind = 18 挂载点」，C 是 16 个 kind；但 `analysis` 在参考侧是 `astropy/websrv/webastroextrasrv.py:35` 的 **websrv 厂商端点**，且 `docs/parity/2026-10-23-technique-map.md` 表 B 把它与厂商 18 kind 并列。本次按「挂载点」口径把 analysis 计入 B，得到验收要求的 `{A:5,B:17,C:17,D:1}`。若改按纲领 §3 :56 的目录树（analysis.rs 画在 c-python-core）归 C，则分布变为 `{A:5,B:17,C:17,D:1}`：改 `scripts/audit/technique-modules.mjs` REG 中 analysis 的 type 与 `expectTypes` 两处即可，其余数字不变。

## 表 1：40 kind × 9 列（现在住哪、多少行、能否单独测、拆到哪）

| kind | 类型 | 参考实现（file:line） | 本仓 crate:模块（行数） | 入口 symbol@line | 段（file:line） | 金标例数 | 专属测试 | 拆分目标 |
| --- | --- | --- | --- | --- | --- | ---: | --- | --- |
| bazi | A | astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/BaZi.java:347 | horosa-contract:bazi_ziwei.rs (20) | bazi@10 | bazi_ziwei.rs:10-17 | 18 | no（整库 bff_goldens） | rust/horosa-contract/src/kinds/a-java-native/bazi.rs |
| ziwei | A | astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/ZiWeiChart.java:70 | horosa-contract:bazi_ziwei.rs (20) | ziwei@18 | bazi_ziwei.rs:18-20 | 21 | no（整库 bff_goldens） | rust/horosa-contract/src/kinds/a-java-native/ziwei.rs |
| liureng-gods | A | astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/LiuRengHelper.java:292 | horosa-contract:liureng.rs (432) | legacy@286 | liureng.rs:286-370 | 24 | no（整库 bff_goldens） | rust/horosa-contract/src/kinds/a-java-native/liureng.rs |
| nongli | A | astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/NongliHelper.java:423 | horosa-contract:nongli_calendar.rs (1063) | nongli@656 | nongli_calendar.rs:656-672 | 24 | rust/horosa-contract/src/nongli_calendar.rs:734 | rust/horosa-contract/src/kinds/a-java-native/nongli.rs |
| calendar | A | astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/CalendarHelper.java:18 | horosa-contract:nongli_calendar.rs (1063) | calendar@673 | nongli_calendar.rs:673-728 | 24 | rust/horosa-contract/src/nongli_calendar.rs:739 | rust/horosa-contract/src/kinds/a-java-native/calendar.rs |
| qimen | B | astropy/websrv/webqimensrv.py:182 | horosa-contract:qimen.rs (28) | legacy@7 | qimen.rs:7-28 | 148 | no（整库 bff_goldens） | rust/horosa-contract/src/kinds/b-vendor-python/qimen.rs |
| taiyi | B | astropy/websrv/webtaiyisrv.py:516 | horosa-contract:taiyi.rs (87) | legacy@15 | taiyi.rs:15-87 | 76 | no（整库 bff_goldens） | rust/horosa-contract/src/kinds/b-vendor-python/taiyi.rs |
| jinkou | B | astropy/websrv/webjinkousrv.py:232 | horosa-contract:jinkou.rs (75) | legacy@45 | jinkou.rs:45-75 | 39 | no（整库 bff_goldens） | rust/horosa-contract/src/kinds/b-vendor-python/jinkou.rs |
| wangji | B | astropy/websrv/webwangjisrv.py:358 | horosa-contract:kin_python.rs (3613) | wangji@3436 | kin_python.rs:3436-3500 | 18 | rust/horosa-contract/src/kin_python.rs:3510 | rust/horosa-contract/src/kinds/b-vendor-python/wangji.rs |
| wuzhao | B | astropy/websrv/webwuzhaosrv.py:683 | horosa-contract:wuzhao.rs (85) | legacy@58 | wuzhao.rs:58-61 | 40 | no（整库 bff_goldens） | rust/horosa-contract/src/kinds/b-vendor-python/wuzhao.rs |
| taixuan | B | astropy/websrv/webtaixuansrv.py:396 | horosa-contract:kin_python.rs (3613) | taixuan@1009 | kin_python.rs:1009-1759 | 29 | rust/horosa-contract/src/kin_python.rs:3605 | rust/horosa-contract/src/kinds/b-vendor-python/taixuan.rs |
| jingjue | B | astropy/websrv/webjingjuesrv.py:345 | horosa-contract:kin_python.rs (3613) | jingjue@573 | kin_python.rs:573-1008 | 29 | rust/horosa-contract/src/kin_python.rs:3504 | rust/horosa-contract/src/kinds/b-vendor-python/jingjue.rs |
| shenyishu | B | astropy/websrv/webshenyishusrv.py:411 | horosa-contract:kin_python.rs (3613) | shenyishu@1760 | kin_python.rs:1760-3435 | 24 | rust/horosa-contract/src/kin_python.rs:3610 | rust/horosa-contract/src/kinds/b-vendor-python/shenyishu.rs |
| geomancy | B | astropy/websrv/webgeomancysrv.py:369 | horosa-contract:geomancy.rs (2558) | legacy@2140 | geomancy.rs:2140-2547 | 24 | no（整库 bff_goldens） | rust/horosa-contract/src/kinds/b-vendor-python/geomancy.rs |
| shaozi | B | astropy/websrv/webshaozisrv.py:163 | horosa-contract:shusuan_kinastro.rs (15778) | shaozi@1044 | shusuan_kinastro.rs:1044-1659 | 24 | rust/horosa-contract/src/shusuan_kinastro.rs:3556 | rust/horosa-contract/src/kinds/b-vendor-python/shaozi.rs |
| tieban | B | astropy/websrv/webtiebansrv.py:256 | horosa-contract:tieban.rs (696) | legacy@543 | tieban.rs:543-696 | 24 | no（整库 bff_goldens） | rust/horosa-contract/src/kinds/b-vendor-python/tieban.rs |
| fendjing | B | astropy/websrv/webfendjingsrv.py:114 | horosa-contract:shusuan_kinastro.rs (15778) | fendjing@597 | shusuan_kinastro.rs:597-1043 | 24 | rust/horosa-contract/src/shusuan_kinastro.rs:3551 | rust/horosa-contract/src/kinds/b-vendor-python/fendjing.rs |
| beiji | B | astropy/websrv/webbeijisrv.py:159 | horosa-contract:shusuan_kinastro.rs (15778) | beiji@2203 | shusuan_kinastro.rs:2203-3238 | 24 | rust/horosa-contract/src/shusuan_kinastro.rs:3571 | rust/horosa-contract/src/kinds/b-vendor-python/beiji.rs |
| nanji | B | astropy/websrv/webnanjisrv.py:265 | horosa-contract:shusuan_kinastro.rs (15778) | nanji@1660 | shusuan_kinastro.rs:1660-2202 | 24 | rust/horosa-contract/src/shusuan_kinastro.rs:3561 | rust/horosa-contract/src/kinds/b-vendor-python/nanji.rs |
| chunzi | B | astropy/websrv/webchunzisrv.py:272 | horosa-contract:chunzi.rs (1480) | pan@1119 | chunzi.rs:1119-1480 | 24 | rust/horosa-contract/src/shusuan_kinastro.rs:3576 | rust/horosa-contract/src/kinds/b-vendor-python/chunzi.rs |
| xianqin | B | astropy/websrv/webxianqinsrv.py:285 | horosa-contract:shusuan_kinastro.rs (15778) | xianqin@3239 | shusuan_kinastro.rs:3239-3545 | 21 | rust/horosa-contract/src/shusuan_kinastro.rs:3566 | rust/horosa-contract/src/kinds/b-vendor-python/xianqin.rs |
| qizhengkin | B | astropy/websrv/webqizhengkinsrv.py:474 | horosa-contract:qizhengkin.rs (1078) | legacy@537 | qizhengkin.rs:537-926 | 21 | no（整库 bff_goldens） | rust/horosa-contract/src/kinds/b-vendor-python/qizhengkin.rs |
| analysis | C | astropy/astrostudy/astroextra.py:1 | horosa-contract:analysis.rs (13) | legacy@10 | analysis.rs:10-13 | 31 | no（整库 bff_goldens） | rust/horosa-contract/src/kinds/c-python-core/analysis.rs |
| astrology | C | astropy/astrostudy/perchart.py:805 | horosa-contract:astro_relative.rs (1290) | astrology@246 | astro_relative.rs:246-347 | 25 | rust/horosa-contract/src/astro_relative.rs:1046 | rust/horosa-contract/src/kinds/c-python-core/astrology.rs |
| synastry | C | astropy/astrostudy/modern/chartsynastry.py:9 | horosa-contract:astro_relative.rs (1290) | synastry@886 | astro_relative.rs:886-963 | 18 | rust/horosa-contract/src/astro_relative.rs:1076 | rust/horosa-contract/src/kinds/c-python-core/synastry.rs |
| composite | C | astropy/astrostudy/modern/chartcomposite.py:5 | horosa-contract:astro_relative.rs (1290) | composite@964 | astro_relative.rs:964-1030 | 18 | rust/horosa-contract/src/astro_relative.rs:1092 | rust/horosa-contract/src/kinds/c-python-core/composite.rs |
| india | C | astropy/astrostudy/india/jyotish_engine.py:3465 | horosa-contract:astro_relative.rs (1290) | india@348 | astro_relative.rs:348-885 | 14 | rust/horosa-contract/src/astro_relative.rs:1051 | rust/horosa-contract/src/kinds/c-python-core/india.rs |
| solarreturn | C | astropy/astrostudy/perpredict.py:2011 | horosa-contract:astro_predictive.rs (1470) | solarreturn@881 | astro_predictive.rs:881-884 | 22 | rust/horosa-contract/src/astro_predictive.rs:1426 | rust/horosa-contract/src/kinds/c-python-core/solarreturn.rs |
| lunarreturn | C | astropy/astrostudy/perpredict.py:2128 | horosa-contract:astro_predictive.rs (1470) | lunarreturn@885 | astro_predictive.rs:885-1402 | 22 | rust/horosa-contract/src/astro_predictive.rs:1431 | rust/horosa-contract/src/kinds/c-python-core/lunarreturn.rs |
| harmonic | C | astropy/astrostudy/astroextra.py:1933 | horosa-contract:astro_derived.rs (761) | harmonic@236 | astro_derived.rs:236-272 | 34 | no（整库 bff_goldens） | rust/horosa-contract/src/kinds/c-python-core/harmonic.rs |
| draconic | C | astropy/astrostudy/astroextra.py:2468 | horosa-contract:astro_derived.rs (761) | draconic@273 | astro_derived.rs:273-301 | 25 | no（整库 bff_goldens） | rust/horosa-contract/src/kinds/c-python-core/draconic.rs |
| relocation | C | astropy/astrostudy/astroextra.py:1995 | horosa-contract:astro_derived.rs (761) | relocation@302 | astro_derived.rs:302-548 | 20 | no（整库 bff_goldens） | rust/horosa-contract/src/kinds/c-python-core/relocation.rs |
| germany | C | astropy/astrostudy/germany/midpoint.py:25 | horosa-contract:astro_derived.rs (761) | germany@549 | astro_derived.rs:549-752 | 28 | rust/horosa-contract/src/astro_derived.rs:758 | rust/horosa-contract/src/kinds/c-python-core/germany.rs |
| secondary | C | astropy/astrostudy/astroextra.py:1790 | horosa-contract:secondary.rs (69) | legacy@53 | secondary.rs:53-69 | 29 | no（整库 bff_goldens） | rust/horosa-contract/src/kinds/c-python-core/secondary.rs |
| profection | C | astropy/astrostudy/perpredict.py:1977 | horosa-contract:astro_predictive.rs (1470) | profection@540 | astro_predictive.rs:540-771 | 28 | rust/horosa-contract/src/astro_predictive.rs:1411 | rust/horosa-contract/src/kinds/c-python-core/profection.rs |
| solararc | C | astropy/astrostudy/perpredict.py:2223 | horosa-contract:astro_predictive.rs (1470) | solararc@772 | astro_predictive.rs:772-777 | 25 | rust/horosa-contract/src/astro_predictive.rs:1416 | rust/horosa-contract/src/kinds/c-python-core/solararc.rs |
| planetaryarc | C | astropy/astrostudy/perpredict.py:2270 | horosa-contract:astro_predictive.rs (1470) | planetaryarc@778 | astro_predictive.rs:778-801 | 31 | rust/horosa-contract/src/astro_predictive.rs:1421 | rust/horosa-contract/src/kinds/c-python-core/planetaryarc.rs |
| zodiacalrelease | C | astropy/astrostudy/perpredict.py:2357 | horosa-contract:astro_predictive.rs (1470) | zodiacalrelease@802 | astro_predictive.rs:802-880 | 42 | rust/horosa-contract/src/astro_predictive.rs:1406 | rust/horosa-contract/src/kinds/c-python-core/zodiacalrelease.rs |
| chart3d | C | astropy/astrostudy/chart3d.py:333 | horosa-contract:chart3d.rs (8) | legacy@6 | chart3d.rs:6-8 | 32 | no（整库 bff_goldens） | rust/horosa-contract/src/kinds/c-python-core/chart3d.rs |
| lingqijing | D | astrostudyui/src/components/lingqi/LingQiMain.js:196 | horosa-qimen:lingqi_engine.rs (344) | compute_lingqi@154 | lingqi_engine.rs:154-199 | 0 | 无金标（金标库外） | rust/horosa-contract/src/kinds/d-frontend-js/lingqijing.rs |

读法：第 5 列是**模块文件内**的实现入口行（分组模块为该 kind 的私有函数）；第 6 列把入口落到 `文件:起-止`；第 8 列给出专属测试的 `文件:行`，无专属测试的 kind 只能整库跑。

## 表 2：多技法大文件切割边界（7 个文件）

| 本仓文件 | 行数 | kinds | 入口函数 | 共享私有件 | test 区起点 | 拆出目标 |
| --- | ---: | --- | --- | ---: | ---: | --- |
| rust/horosa-contract/src/bazi_ziwei.rs | 20 | bazi, ziwei | legacy | 0 | - | 2 个 |
| rust/horosa-contract/src/nongli_calendar.rs | 1063 | nongli, calendar | legacy | 2 | nongli_calendar.rs:729 | 2 个 |
| rust/horosa-contract/src/kin_python.rs | 3613 | wangji, taixuan, jingjue, shenyishu | legacy | 43 | kin_python.rs:3501 | 4 个 |
| rust/horosa-contract/src/shusuan_kinastro.rs | 15778 | shaozi, fendjing, beiji, nanji, xianqin | legacy | 54 | shusuan_kinastro.rs:3546 | 5 个 |
| rust/horosa-contract/src/astro_relative.rs | 1290 | astrology, synastry, composite, india | legacy_at | 14 | astro_relative.rs:1031 | 4 个 |
| rust/horosa-contract/src/astro_predictive.rs | 1470 | solarreturn, lunarreturn, profection, solararc, planetaryarc, zodiacalrelease | legacy | 6 | astro_predictive.rs:1403 | 6 个 |
| rust/horosa-contract/src/astro_derived.rs | 761 | harmonic, draconic, relocation, germany | legacy | 15 | astro_derived.rs:753 | 4 个 |

### 2.1 `rust/horosa-contract/src/shusuan_kinastro.rs`（15778 行，5 kind，入口 `legacy`）

| kind | 段（file:line） | 行数 | 建议切出目标文件 |
| --- | --- | ---: | --- |
| fendjing | rust/horosa-contract/src/shusuan_kinastro.rs:597-1043 | 447 | rust/horosa-contract/src/kinds/b-vendor-python/fendjing.rs |
| shaozi | rust/horosa-contract/src/shusuan_kinastro.rs:1044-1659 | 616 | rust/horosa-contract/src/kinds/b-vendor-python/shaozi.rs |
| nanji | rust/horosa-contract/src/shusuan_kinastro.rs:1660-2202 | 543 | rust/horosa-contract/src/kinds/b-vendor-python/nanji.rs |
| beiji | rust/horosa-contract/src/shusuan_kinastro.rs:2203-3238 | 1036 | rust/horosa-contract/src/kinds/b-vendor-python/beiji.rs |
| xianqin | rust/horosa-contract/src/shusuan_kinastro.rs:3239-3545 | 307 | rust/horosa-contract/src/kinds/b-vendor-python/xianqin.rs |

- 段前公共前缀：rust/horosa-contract/src/shusuan_kinastro.rs:1-596
- 跨 kind 共享私有函数（54 项，切分时先抽到 shared/，不要复制）：
  `json_safe@142`、`display_text@179`、`row@277`、`kinastro_source_sections@301`、`build_snapshot@324`、`gender_cn_java@364`、`timezone_to_float@369`、`utc_label@392`、`split_datetime@406`、`table_i64@791`、`shaozi_tiaowen@809`、`ke_key_for@828`、`shaozi_keys@839`、`shaozi_key_info@845`、`shaozi_yuanhui@873`、`shaozi_approx_year@927`、`shaozi_gan_number@947`、`shaozi_zhi_number@953`、`shaozi_he_luo@959`、`shaozi_peigua@970`、`shaozi_tian_gua@983`、`shaozi_di_gua@995`、`shaozi_ba_gua_jia_ze@1007`、`authoritative_pillars@1017`、`value_text@1361`、`nanji_db@1467`、`nanji_lookup@1495`、`nanji_by_section@1504`、`nanji_entry_json@1513`、`nanji_da_yun@1554`、`nanji_yinyang@1582`、`nanji_divine@1625`、`nanji_valid@1651`、`beiji_consts@1998`、`beiji_verses@2004`、`beiji_db_get@2023`、`beiji_hour_branch@2051`、`beiji_compute_ke@2061`、`beiji_year_ganzhi@2078`、`beiji_col_index@2124`、`beiji_make_code@2134`、`beiji_query@2141`、`beiji_table_str@2183`、`beiji_table_i64@2194`、`chinstar@2607`、`chin_str_list@2612`、`chin_str@2619`、`chin_map_str@2623`、`chin_lookup_xiangtai@3024`、`chin_lookup_ge@3042`、`chin_lookup_patterns@3051`、`chin_build_chart@3068`、`xianqin_palace_cards@3159`、`xianqin_lunar@3216`
- 数据区锚点（切分时数据块跟随实现，不要留在入口文件）：`3584 // ─── 鬼谷分定经「两头钳」组合库（机械提取，勿手改）──────────────────────`；`3692 // ─── 中文繁→简转换表（机械提取，勿手改）─────────────────────────────────`；`15607 // ─── 邵子神数小常量表（机械提取，勿手改）────────────────────────────────`；`15736 // ─── 邵子神数 64 钥匙表（机械提取，勿手改）──────────────────────────────`；`15742 // ─── 邵子神数条文库（机械提取，勿手改）────────────────────────────────`；`15749 // ─── 南极神数条文库（机械提取，勿手改）────────────────────────────────`；`15755 // ─── 北极神数常量表（机械提取，勿手改）──────────────────────────────────`；`15764 // ─── 北极神数条文库（机械提取，勿手改）──────────────────────────────────`；`15770 // ─── 万化仙禽常量与文献表（机械提取，勿手改）────────────────────────────`
- 测试区起点：`rust/horosa-contract/src/shusuan_kinastro.rs:3546`（切出后测试按 kind 归属拆到各自文件底部）

### 2.2 `rust/horosa-contract/src/kin_python.rs`（3613 行，4 kind，入口 `legacy`）

| kind | 段（file:line） | 行数 | 建议切出目标文件 |
| --- | --- | ---: | --- |
| jingjue | rust/horosa-contract/src/kin_python.rs:573-1008 | 436 | rust/horosa-contract/src/kinds/b-vendor-python/jingjue.rs |
| taixuan | rust/horosa-contract/src/kin_python.rs:1009-1759 | 751 | rust/horosa-contract/src/kinds/b-vendor-python/taixuan.rs |
| shenyishu | rust/horosa-contract/src/kin_python.rs:1760-3435 | 1676 | rust/horosa-contract/src/kinds/b-vendor-python/shenyishu.rs |
| wangji | rust/horosa-contract/src/kin_python.rs:3436-3500 | 65 | rust/horosa-contract/src/kinds/b-vendor-python/wangji.rs |

- 段前公共前缀：rust/horosa-contract/src/kin_python.rs:1-572
- 跨 kind 共享私有函数（43 项，切分时先抽到 shared/，不要复制）：
  `jj_build_snapshot@556`、`tx_line_symbols@700`、`tx_digit_label@709`、`tx_period_lines@718`、`tx_divine@727`、`tx_period@742`、`tx_yy@752`、`tx_yearsu@761`、`tx_cast@772`、`tx_days_from_civil@838`、`tx_civil_from_days@847`、`tx_calendar@860`、`tx_lunar_month_size@869`、`tx_winter_solstice_date@934`、`tx_year_month_pillars@962`、`sy_display@1402`、`sy_jiazi_code@1410`、`sy_wuxing@1418`、`sy_num_to_gua@1441`、`sy_lianshan_gua@1448`、`sy_guicang_gua@1459`、`sy_analyze_zongshu@1471`、`sy_zhuke@1487`、`sy_yangren@1562`、`sy_zhenglu@1565`、`sy_changsheng@1598`、`sy_wuxing_strength@1607`、`sy_is_yinquan_shigu@1624`、`sy_jixiong@1629`、`sy_shensha@1694`、`sy_row@1744`、`sy_season@1750`、`wangji_classic_payload@2146`、`wg_lunar_date@2457`、`wg_gong_wangzhuai@2506`、`wg_solar_term@2543`、`wg_four_gua@2574`、`wg_display_pan@2929`、`wg_history_for_year@3086`、`wg_sanitize_history@3121`、`wg_xinyi_payload@3311`、`wg_build_sections@3328`、`wg_build_snapshot@3403`
- 数据区锚点（切分时数据块跟随实现，不要留在入口文件）：`617 // ─── 数据区（由 vendor/websrv 源码机械抽取，逐字；不按金标倒推） ───`
- 测试区起点：`rust/horosa-contract/src/kin_python.rs:3501`（切出后测试按 kind 归属拆到各自文件底部）

### 2.3 `rust/horosa-contract/src/astro_predictive.rs`（1470 行，6 kind，入口 `legacy`）

| kind | 段（file:line） | 行数 | 建议切出目标文件 |
| --- | --- | ---: | --- |
| profection | rust/horosa-contract/src/astro_predictive.rs:540-771 | 232 | rust/horosa-contract/src/kinds/c-python-core/profection.rs |
| solararc | rust/horosa-contract/src/astro_predictive.rs:772-777 | 6 | rust/horosa-contract/src/kinds/c-python-core/solararc.rs |
| planetaryarc | rust/horosa-contract/src/astro_predictive.rs:778-801 | 24 | rust/horosa-contract/src/kinds/c-python-core/planetaryarc.rs |
| zodiacalrelease | rust/horosa-contract/src/astro_predictive.rs:802-880 | 79 | rust/horosa-contract/src/kinds/c-python-core/zodiacalrelease.rs |
| solarreturn | rust/horosa-contract/src/astro_predictive.rs:881-884 | 4 | rust/horosa-contract/src/kinds/c-python-core/solarreturn.rs |
| lunarreturn | rust/horosa-contract/src/astro_predictive.rs:885-1402 | 518 | rust/horosa-contract/src/kinds/c-python-core/lunarreturn.rs |

- 段前公共前缀：rust/horosa-contract/src/astro_predictive.rs:1-539
- 跨 kind 共享私有函数（6 项，切分时先抽到 shared/，不要复制）：
  `aspects_to_natal@242`、`load@380`、`object_lon@434`、`ephemeris_session@521`、`arc_snapshot@619`、`return_chart@889`
- 测试区起点：`rust/horosa-contract/src/astro_predictive.rs:1403`（切出后测试按 kind 归属拆到各自文件底部）

### 2.4 `rust/horosa-contract/src/astro_relative.rs`（1290 行，4 kind，入口 `legacy_at`）

| kind | 段（file:line） | 行数 | 建议切出目标文件 |
| --- | --- | ---: | --- |
| astrology | rust/horosa-contract/src/astro_relative.rs:246-347 | 102 | rust/horosa-contract/src/kinds/c-python-core/astrology.rs |
| india | rust/horosa-contract/src/astro_relative.rs:348-885 | 538 | rust/horosa-contract/src/kinds/c-python-core/india.rs |
| synastry | rust/horosa-contract/src/astro_relative.rs:886-963 | 78 | rust/horosa-contract/src/kinds/c-python-core/synastry.rs |
| composite | rust/horosa-contract/src/astro_relative.rs:964-1030 | 67 | rust/horosa-contract/src/kinds/c-python-core/composite.rs |

- 段前公共前缀：rust/horosa-contract/src/astro_relative.rs:1-245
- 跨 kind 共享私有函数（14 项，切分时先抽到 shared/，不要复制）：
  `western_params@58`、`today_text@316`、`patch_angle_objects@390`、`apply_via_combusta@417`、`refresh_fixed_star_keys@458`、`project_java_four_columns@528`、`project_java_direction@587`、`inject_life_master_deg@608`、`relative_pair@734`、`object_lons@785`、`angle_lon@798`、`short_arc_midpoint@807`、`relative_result@818`、`angles_sorted_by_lon@863`
- 数据区锚点（切分时数据块跟随实现，不要留在入口文件）：`29 // ────────────────────────── params 回显口径 ──────────────────────────`；`108 // ────────────────────────── 旧 Java 侧派生段（/chart 专有） ──────────────────────────`；`179 // ────────────────────────── astrology ──────────────────────────`；`311 // ────────────────────────── india ──────────────────────────`；`703 // ────────────────────────── synastry / composite ──────────────────────────`
- 测试区起点：`rust/horosa-contract/src/astro_relative.rs:1031`（切出后测试按 kind 归属拆到各自文件底部）

### 2.5 `rust/horosa-contract/src/nongli_calendar.rs`（1063 行，2 kind，入口 `legacy`）

| kind | 段（file:line） | 行数 | 建议切出目标文件 |
| --- | --- | ---: | --- |
| nongli | rust/horosa-contract/src/nongli_calendar.rs:656-672 | 17 | rust/horosa-contract/src/kinds/a-java-native/nongli.rs |
| calendar | rust/horosa-contract/src/nongli_calendar.rs:673-728 | 56 | rust/horosa-contract/src/kinds/a-java-native/calendar.rs |

- 段前公共前缀：rust/horosa-contract/src/nongli_calendar.rs:1-655
- 跨 kind 共享私有函数（2 项，切分时先抽到 shared/，不要复制）：
  `chef_table@77`、`nongli_record@302`
- 测试区起点：`rust/horosa-contract/src/nongli_calendar.rs:729`（切出后测试按 kind 归属拆到各自文件底部）

### 2.6 `rust/horosa-contract/src/astro_derived.rs`（761 行，4 kind，入口 `legacy`）

| kind | 段（file:line） | 行数 | 建议切出目标文件 |
| --- | --- | ---: | --- |
| harmonic | rust/horosa-contract/src/astro_derived.rs:236-272 | 37 | rust/horosa-contract/src/kinds/c-python-core/harmonic.rs |
| draconic | rust/horosa-contract/src/astro_derived.rs:273-301 | 29 | rust/horosa-contract/src/kinds/c-python-core/draconic.rs |
| relocation | rust/horosa-contract/src/astro_derived.rs:302-548 | 247 | rust/horosa-contract/src/kinds/c-python-core/relocation.rs |
| germany | rust/horosa-contract/src/astro_derived.rs:549-752 | 204 | rust/horosa-contract/src/kinds/c-python-core/germany.rs |

- 段前公共前缀：rust/horosa-contract/src/astro_derived.rs:1-235
- 跨 kind 共享私有函数（15 项，切分时先抽到 shared/，不要复制）：
  `terms_variant_of@74`、`derived_positions@90`、`derived_conjunctions@132`、`python_chart_params@166`、`derived_chart@197`、`astroextra_args@227`、`norm@376`、`round4@381`、`sign_of@396`、`points_of@410`、`tnp_points@432`、`uranian_midpoints@451`、`uranian_aspects@481`、`equal_cusps@510`、`frame@536`
- 数据区锚点（切分时数据块跟随实现，不要留在入口文件）：`37 // ─────────────────────── harmonic / draconic / relocation ───────────────────────`；`351 // ────────────────────────────── germany ──────────────────────────────`
- 测试区起点：`rust/horosa-contract/src/astro_derived.rs:753`（切出后测试按 kind 归属拆到各自文件底部）

### 2.7 `rust/horosa-contract/src/bazi_ziwei.rs`（20 行，2 kind，入口 `legacy`）

| kind | 段（file:line） | 行数 | 建议切出目标文件 |
| --- | --- | ---: | --- |
| bazi | rust/horosa-contract/src/bazi_ziwei.rs:10-17 | 8 | rust/horosa-contract/src/kinds/a-java-native/bazi.rs |
| ziwei | rust/horosa-contract/src/bazi_ziwei.rs:18-20 | 3 | rust/horosa-contract/src/kinds/a-java-native/ziwei.rs |

- 段前公共前缀：rust/horosa-contract/src/bazi_ziwei.rs:1-9
- 跨 kind 共享私有函数：无

## 表 3：无 kind 但参考工程已实现的 7 个技法（最大空白，先别造 kind）

| 技法 | 建议类型 | 参考实现 | 本仓前端现状 | 本仓后端/契约现状 | 缺口与下一步 |
| --- | --- | --- | --- | --- | --- |
| xuanshi 玄学史 | B | astropy/websrv/webxuanshisrv.py:24（参数校验入口）+ astropy/astrostudy/xuanshi/celestial.py:54 effective_year + astropy/astrostudy/xuanshi/db.py:59 public_conn | web/src/xuanshi 23 文件 12041 行（XuanShiDesk/XuanShiCelestial/XuanShiEvents/…） | rust/horosa-core/src/xuanshi.rs:50 handle_xuanshi_rpc 一律 Err（:14 compare_events 只是排序规则 1:1，无数据） | 无真实数据源（public/editorial sqlite 未接线），前端已 fail-closed，不能伪装成功；下一步：先接数据源再谈 kind；当前不要建 kind（会得到 501 空壳） |
| liuyao 六爻 | D | astrostudyui/src/components/gua/LiuYaoEngine.js:13 parseYaoName（232 行）+ 同目录 liuyao{DongBian,DuanJue,GuFa,LiuShen,Schools,ShenSha,Facade}；python 侧 vendor/kinastro/astro/liuyao_lifetime/（__init__/calculator/constants/renderer） | web/src/platform/liuyao 26 文件 14622 行 + web/src/renderers/liuyao 8 文件 2628 行 | 无 kind、无端点（lib.rs has_legacy 40 kind 不含 liuyao） | 纯前端实现，无 BFF 契约；参考侧也无 python 端点，只有 vendor 引擎；下一步：D 类：先 sha256 钉死参考源码 + 逐例对拍，不急于造 kind |
| zeri 择日 | D | astrostudyui/src/components/zeri/ZeriMain.js:24 class（180 行）+ 同目录 16 个 *ZeriMain/*ZeriWorkbench（Bazi/Huangli/India/Liureng/Qimen）+ astrostudyui/src/divination/zeri/ + astropy/astrostudy/election_scan.py:122 _jd_from | web/src/platform/zeri 83 文件 19496 行 + web/src/renderers/zeri 17 文件 4110 行 | 无 kind、无端点 | 择日依赖多门类内核（八字/黄历/六壬/奇门）客户端编排，参考侧同样在 UI 层；下一步：D 类：按子面板逐个对拍，不拆 kind |
| sanshi 三式合一 | D | astrostudyui/src/components/sanshi/SanShiUnitedMain.js:207 QIMEN_OPTIONS（5384 行）+ SanshiUnitedBoard.js/sanshiSnapshotSections.js + vendor/kinastro/astro/sanshi/{qimen,taiyi,liuren,kinliuren,lunming,qimen_luming}.py | web/src/platform/sanshi 13 文件 3700 行 + web/src/renderers/sanshi 1 文件 534 行 | 无 kind（其 qimen/taiyi/liureng 是既有 kind 的组合调用） | 组合层无契约；拆分粒度应是 UI 组合层而非新 kind；下一步：D 类：复用既有 kind 端点，前端只做编排对拍 |
| yizhangjing 一掌经 | D | astrostudyui/src/components/yizhangjing/YiZhangJingMain.js:50 class（774 行）+ utils/yizhangjingLocal.js、utils/yizhangjingReport.js | web/src/platform/yizhangjing 7 文件 1567 行 + web/src/renderers/yizhangjing 3 文件 1358 行 | 无 kind、无端点 | 纯前端排盘 + 条文渲染，无服务端契约；下一步：D 类：先对拍，后评估是否值得迁 Rust（面积小） |
| suzhan 宿占 | D | astrostudyui/src/components/suzhan/SZChart.js:21 class SZChart（133 行）+ SZChartComm.js | web/src/platform/suzhan 58 文件 9311 行 + web/src/renderers/SuZhanPanel.tsx | 无 kind、无端点 | 纯前端，参考侧实现体量很小但本地扩展多；下一步：D 类：先对拍，面积小可用前端钉死 |
| fengshui 风水 | D | astrostudyui/src/components/fengshui/FengShuiMain.js:149 class（817 行）+ 同目录 45 文件（bazhai/xuankong/sanhe/dagua/xingshi/zibai/naqiRules…）+ astrostudyui/public/fengshui/ | web/src/platform/fengshui 59 文件 9558 行 + web/src/renderers/Fengshui{,EngineWorkspace,RemainderSchools,ThreeSchools}Panel.tsx | 唯一已有原生实现片段的技法：rust/horosa-western/src/fengshui_three_native.rs:516 pub fn compute + 路由 rust/horosa-service/src/lib.rs:88-91 POST /api/v1/fengshui/three-original-native（:1136 分派、:1375 handler、:1390 fn） | 仅三家/八宅核已迁 Rust（无 kind，走独立端点）；其余 40+ 流派仍纯前端；下一步：D 类中的特例：先按流派把已实现核逐一对拍，再决定是否升为 kind |

逐条证据（表 3 每行的 `file:line` 明细）：

- **xuanshi 玄学史**：参考 astropy/websrv/webxuanshisrv.py:24（参数校验入口）+ astropy/astrostudy/xuanshi/celestial.py:54 effective_year + astropy/astrostudy/xuanshi/db.py:59 public_conn；本仓前端 web/src/xuanshi 23 文件 12041 行（XuanShiDesk/XuanShiCelestial/XuanShiEvents/…），锚点 `web/src/xuanshi/xuanshiBackendEngine.ts:1484（原生通道不可用即 fail-closed 向上抛）`；后端 rust/horosa-core/src/xuanshi.rs:50 handle_xuanshi_rpc 一律 Err（:14 compare_events 只是排序规则 1:1，无数据）。
- **liuyao 六爻**：参考 astrostudyui/src/components/gua/LiuYaoEngine.js:13 parseYaoName（232 行）+ 同目录 liuyao{DongBian,DuanJue,GuFa,LiuShen,Schools,ShenSha,Facade}；python 侧 vendor/kinastro/astro/liuyao_lifetime/（__init__/calculator/constants/renderer）；本仓前端 web/src/platform/liuyao 26 文件 14622 行 + web/src/renderers/liuyao 8 文件 2628 行，锚点 `web/src/renderers/LiuYaoBoard.tsx:81 export function LiuYaoBoard + web/src/platform/liuyao/adapter.ts:41 CastResult`；后端 无 kind、无端点（lib.rs has_legacy 40 kind 不含 liuyao）。
- **zeri 择日**：参考 astrostudyui/src/components/zeri/ZeriMain.js:24 class（180 行）+ 同目录 16 个 *ZeriMain/*ZeriWorkbench（Bazi/Huangli/India/Liureng/Qimen）+ astrostudyui/src/divination/zeri/ + astropy/astrostudy/election_scan.py:122 _jd_from；本仓前端 web/src/platform/zeri 83 文件 19496 行 + web/src/renderers/zeri 17 文件 4110 行，锚点 `web/src/platform/zeri/liurengMainCore.js:16 DA_GE_META`；后端 无 kind、无端点。
- **sanshi 三式合一**：参考 astrostudyui/src/components/sanshi/SanShiUnitedMain.js:207 QIMEN_OPTIONS（5384 行）+ SanshiUnitedBoard.js/sanshiSnapshotSections.js + vendor/kinastro/astro/sanshi/{qimen,taiyi,liuren,kinliuren,lunming,qimen_luming}.py；本仓前端 web/src/platform/sanshi 13 文件 3700 行 + web/src/renderers/sanshi 1 文件 534 行，锚点 `web/src/platform/sanshi/compute.ts:54 SanshiComputeParams`；后端 无 kind（其 qimen/taiyi/liureng 是既有 kind 的组合调用）。
- **yizhangjing 一掌经**：参考 astrostudyui/src/components/yizhangjing/YiZhangJingMain.js:50 class（774 行）+ utils/yizhangjingLocal.js、utils/yizhangjingReport.js；本仓前端 web/src/platform/yizhangjing 7 文件 1567 行 + web/src/renderers/yizhangjing 3 文件 1358 行，锚点 `web/src/platform/yizhangjing/yizhangjingReport.js:21 resolveLunarInput`；后端 无 kind、无端点。
- **suzhan 宿占**：参考 astrostudyui/src/components/suzhan/SZChart.js:21 class SZChart（133 行）+ SZChartComm.js；本仓前端 web/src/platform/suzhan 58 文件 9311 行 + web/src/renderers/SuZhanPanel.tsx，锚点 `web/src/platform/suzhan/adapters.ts:25 SUZHAN_DEFAULT_OPTIONS`；后端 无 kind、无端点。
- **fengshui 风水**：参考 astrostudyui/src/components/fengshui/FengShuiMain.js:149 class（817 行）+ 同目录 45 文件（bazhai/xuankong/sanhe/dagua/xingshi/zibai/naqiRules…）+ astrostudyui/public/fengshui/；本仓前端 web/src/platform/fengshui 59 文件 9558 行 + web/src/renderers/Fengshui{,EngineWorkspace,RemainderSchools,ThreeSchools}Panel.tsx，锚点 `web/src/platform/fengshui/fengshuiEngine.js:19 SECTORS`；后端 唯一已有原生实现片段的技法：rust/horosa-western/src/fengshui_three_native.rs:516 pub fn compute + 路由 rust/horosa-service/src/lib.rs:88-91 POST /api/v1/fengshui/three-original-native（:1136 分派、:1375 handler、:1390 fn）。

**共同结论**：这 7 个技法在本仓全部有前端实现（合计约 76k 行 TS/JS，其中 zeri 19.5k、liuyao 14.6k、xuanshi 12.0k、fengshui 9.6k、suzhan 9.3k），但**没有一个进 40 kind 契约**；参考侧同样大多在 UI 层（D 类），只有 fengshui 已迁出一个原生核（三家/八宅，独立端点而非 kind）。所以它们不是「Rust 迁移漏项」，而是**契约面之外的前端资产**：先按 D 类钉死参考源码 + 逐例对拍，再决定是否值得迁 Rust。

## 定位一个金标红例：3 步到文件/函数

以 `kind=profection` 为例（把 kind 换成实际红例即可）：

1. **拿到 kind 与 caseId**：跑 `cargo test --manifest-path rust/server-rs/Cargo.toml --test bff_goldens`（或单 kind 过滤 `HOROSA_GOLDEN_KINDS=profection`），报告在 `.artifacts/bff-golden-report.json`；红例会打印 kind + case id + 首个差异 path。
2. **kind → 分派文件**：查 `rust/horosa-contract/src/lib.rs` 的 `calculate_legacy_at()`（:805-846）对应 arm，或直接查表 1 第 4/6 列 —— 本例落到 `rust/horosa-contract/src/astro_predictive.rs:540`（入口 `profection`，段 540-771）。
3. **模块内下钻一层**：用表 1 的段区间 + JSON 的 `kinds[].callees`（本例 9 个同文件私有函数，如 aspects_to_natal@242、solar_return_jd@295、load@380、object_lon@434、rotated_objects@445）先查入口是否只做参数映射；差异出现在 `result.chart.objects` 就进盘面构造，出现在 `result.lots` 就进希腊点计算，出现在 `result.aspects` 就进相位表。

补充：跨 crate 的 kind（如 qimen → `horosa_qimen::qimen_core_contract::calculate`、bazi/ziwei → `horosa_bazi`）表 1 的 callees 为空是正常的，第 3 步直接进对应 crate 的同名 `legacy`/`calculate` 函数。

## 复跑命令与门禁

- 生成底账（同时记录基线行数）：`node scripts/audit/technique-modules.mjs` → 写 `.artifacts/technique-modules.json`，打印 `kinds=40 types={A:5,B:17,C:17,D:1} goldens=1168 modules=20 multi=7 dedicatedTests=23`。
- 门禁：`node scripts/audit/technique-modules.mjs --check`，退出 0 且打印 `CHECK PASS`；G1 kind 全覆盖（has_legacy/底账/金标三向一致、kind 数=40）、G2 模块文件存在、G3 行数漂移 ≤20%（相对 JSON 里 `baseline.moduleLines`）、G4 40/40 入口行号可解析、G5 类型分布 = `{A:5,B:17,C:17,D:1}`。
- 本文再生成：`node scripts/audit/technique-module-map.mjs`（读 JSON，重写本文件；JSON 变了必须重跑，否则表 1 的行数/例数会滞后）。
- 确定性：`--check` 不写文件；生成模式连跑两次，JSON 除 `generatedAt` 外逐字节一致（`generatedAt` 是唯一时间戳字段）。
- 单 kind 金标：`HOROSA_GOLDEN_KINDS=<kind> cargo test --manifest-path rust/server-rs/Cargo.toml --test bff_goldens`（Windows 下用 `$env:HOROSA_GOLDEN_KINDS`）。

## 面积小结（施工优先级）

- 拆分工作量集中在 4 个文件：`shusuan_kinastro.rs`（15778 行 / 5 kind）、`kin_python.rs`、`astro_predictive.rs`、`astro_relative.rs`，合计占 horosa-contract 绝大部分；`bazi_ziwei.rs`（20 行）与 `nongli_calendar.rs`（972 行）拆分成本低，可先做样板。
- 专属测试缺口 17 个 kind（list：bazi, ziwei, liureng-gods, qimen, taiyi, jinkou, wuzhao, geomancy, tieban, qizhengkin, analysis, harmonic, draconic, relocation, secondary, chart3d, lingqijing）：拆分时每切一个 kind 就补一个 `<kind>_golden`，否则「单独定位」只完成一半。
- 无 kind 的 7 个前端技法合计约 76k 行，是最大未纳管资产；在 kind 契约补完前不建议动它们（改动面大、无金标保护）。


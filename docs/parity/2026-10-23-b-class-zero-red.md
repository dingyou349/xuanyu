# 2026-10-23 B 类归零（vendor/Python 系 17 技法）

日期：2026-10-23 ／ 范围：`--type B` 全部 17 个 kind（qimen/taiyi/jinkou/wangji/wuzhao/taixuan/jingjue/shenyishu/geomancy/shaozi/tieban/fendjing/beiji/nanji/chunzi/xianqin/qizhengkin）

## 0 结论

- **B 类 613/613 全绿**：`cargo run --offline -q -p xtask -- verify-goldens --type B` → 17 行全 PASS，`verify-goldens: 613/613（17 kind）`，exit 0。
- 本轮 21 条红例（qimen 6 / taiyi 4 / wuzhao 4 / fendjing 2 / wangji 2 / jinkou 1 / nanji 1 / shenyishu 1）全部归零，**无白名单、无放宽比较器、未改金标 gz**。
- 根因收敛为三条：①节气名与干支链原先走 Swiss 星历，参考侧走 **sxtwl**（两者 2024 立春差 14–16 秒，卡在 16:26/16:27 两个分钟桶）；②「日级 vs 时刻级」粒度混用（柱=日级、节气名=分钟桶，可同响应并存）；③由①②派生的下游字段（月将、大运、太岁部、甲子码、卦、繁体节气名）。
- A 类回归保险：`--type A` 仍 111/111（5 kind），C 类由 Lead 的 53a2e0e 负责。

## 1 逐 kind 修复表

| kind | 修前→修后 | 红例 | 根因（一句） | 改动 file:line | 参考证据 |
| --- | --- | --- | --- | --- | --- |
| qimen | 142/148→**148/148** | b13 b15 b17 b23 | 節氣名要 sxtwl 分钟桶；年/月柱改日级；金函陰陽遁按节气名半区；刻家值符星回报**原星**（芮，不是替换后的禽） | `rust/horosa-qimen/src/qimen_native_birth.rs:34`,`:46`,`:120`；`qimen_jinhan_native.rs:208-209`,`:225-226`；`qimen_core_contract.rs:514`,`:1007`,`:1099-1100`,`:1133`,`:1269` | `vendor/kinqimen/jieqi.py:158-166`,`:506-560`；`kinqimen/kinqimen.py:606-648`；`kinqimen/config.py:526-535` |
| taiyi | 72/76→**76/76** | b13 x-b13-s5 b17 b18 | 年/月柱日级；节气名走 sxtwl；農曆月去负号（闰月不再编码成负数） | `rust/horosa-contract/src/taiyi.rs:36`（+ 同文件 jieqi / lunar_month 两处） | `vendor/kintaiyi/src/kintaiyi/config.py:238-244`（月恒正） |
| wuzhao | 36/40→**40/40** | b13 b15 b17 b18 | 交节表恒按 +08:00 出、两侧截到分钟；年/月柱取当日 23:59:59；农历月取正数 | `rust/kinwuzhao/src/jieqi.rs:70-111`；`rust/kinwuzhao/src/config.rs:210`,`:224-229` | `vendor/kinwuzhao/jieqi.py:74-76`,`:120-122`,`:131-133` |
| fendjing | 22/24→**24/24** | b13 b14 b18 | 年柱日级（月柱仍=農曆月+五虎遁）；命格空项不再过滤 | `rust/horosa-contract/src/shusuan_kinastro.rs:478`；同文件 mingge 段（去掉 `.filter(!is_empty)`） | `vendor/kinastro/astro/fendjing/fendjing_calculator.py:145`,`:163`,`:183`,`:186-187` |
| wangji | 16/18→**18/18** | b13 b15 b18 | 节气名走 sxtwl；繁体节气名转换原本无调用点（b18 500）；raw.干支 走的是 `wg_four_gua` 另一条链 | `rust/horosa-contract/src/kin_python.rs:2556`,`:2580`,`:2629`,`:2922` | `vendor/kinwangji/jieqi.py:191-225`；`vendor/kinwangji/wanji.py:461-467` |
| jinkou | 38/39→**39/39** | b13 | 年/月柱日级 ⇒ 月将按「13−月支下标」自动由 子→亥，rows 派生同步 | `rust/horosa-contract/src/jinkou.rs:13`,`:19`,`:61-63` | `vendor/kinjinkou/kinjinkou/jinkoujue/_paipan.py:46-52`；`kinjinkou/wannianli/_calendar.py:326-360` |
| nanji | 23/24→**24/24** | b13 | 年/月柱日级 ⇒ 太岁部 卯部→辰部、年阴阳、大运三条 | `rust/horosa-contract/src/shusuan_kinastro.rs:1693-1705` | `vendor/kinastro/astro/nanji/calculator.py:484-488`（`fromSolar` 只给年月日） |
| shenyishu | 23/24→**24/24** | b13 | 年/月柱日级 ⇒ 甲子码 221→195 / 162→10、五行、连山/归藏卦、吉凶 | `rust/horosa-contract/src/kin_python.rs:1783-1797` | `vendor/shenyishu/shenyishu.py:331`,`:349-350` |

## 2 三个结构件

1. **sxtwl 节气表**：`rust/horosa-bazi/data/sxtwl-jieqi.bin`（72,010 B，sha256 `c6f3f430d9f82aa44c792d3be57cd1153077bfce6ee25442e0ae611ce0a75edf`，`terms=12000` = 1900..2399 × 24 气；magic `"SXTJ"`；表内只存「日 + 分钟」；生成脚本注释另记 24 气秒值 sha256 `317181e7…`、sxtwl 模块 sha256 `04ff6650…`）。生成器：`scripts/gen-sxtwl-jieqi-table.py`（用 `.runtime` 内置 python + sxtwl，重跑命令见脚本头注释）。
2. **读取模块**：`rust/horosa-bazi/src/sxtwl_jieqi.rs` — `TABLE_SHA256:84`、`TERM_NAMES:92`（繁体，0=小寒…23=冬至）、`current_term:181`（墙钟分钟比较，回扫 ±1 年，取 ≤ 请求时刻的最新气）、`term_on_date:239`、`day_level_year_month:275`、`day_level_year_month_pure:307`、`is_jie`/`is_yang_half`。审计测试 6 个（无缺口/严格递增/12 点常量/表 sha256 `:405`/墙钟边界/节令当月边界）全绿。
3. **两种日级语义的差别**：`day_level_year_month` **带时刻比较**（立春日 16:26 且交节 16:26 ⇒ 新柱；15:59 ⇒ 旧柱），服务「请求时刻参与比较」的 qimen/taiyi；`day_level_year_month_pure` **不看时刻**，固定取当日 23:59:59 的年月柱，服务纯日级的 wangji/fendjing/jinkou/nanji/shenyishu（这些参考实现用 `sxtwl.fromSolar(y,m,d)`，只给日期）。教训：pure 版初写成 12:00:00，导致 1984-02-04（立春 23:18）与 2024-02-04 都返回旧柱，fendjing b03 由绿转红，改 23:59:59 才对。
4. **为什么 wuzhao 不用这张表**：它的 `solarTerm` 是 Swiss 口径（固定 +08:00 出表 + 分钟桶，`jieqi.rs:70-111`），柱的日级另用 `compute_ui_calendar(...,"23:59:59")` 实现（`config.rs:210`,`:224-229`）。金标 40/40 已验，硬套 sxtwl 表会把它 14 秒的差改坏。

## 3 参考侧口径引用（按链上溯）

- 节气名 / 交节时刻：`vendor/kinqimen/jieqi.py:158-166` `_jieqi_instant` = `datetime(Y,M,D)+timedelta(hours=h,minutes=round(m))`（**丢秒**）；`:168-225` 逐日回扫 40 天 `if cand<=now`；`:241-264` `jq()` 直接取该气名。`vendor/kinwangji/jieqi.py:191-225` 同族（`import sxtwl`，`:211-213` `fromSolar`+hasJieQi）。
- 年/月柱=日级：`vendor/kinqimen/jieqi.py:506-560`（`cdate=fromSolar(dd[0],dd[1],dd[2])` 后 `getYearGZ/getMonthGZ`）；`vendor/kinwangji/wanji.py:461-467`；`kinastro/astro/fendjing/fendjing_calculator.py:163`,`:183`,`:186-187`；`kinastro/astro/nanji/calculator.py:484-488`；`vendor/shenyishu/shenyishu.py:331`,`:349-350`。
- 金函陰陽遁：`vendor/kinqimen/kinqimen.py:606-648` —— `dh` 由 `jq()` 的节气名落在 `jieqi_name[0:12]`（冬至半区）还是 `[12:24]`（夏至半区）决定，**不是**按冬夏至日期；`config.py:28` 是节气名环。金标 b15（2024-12-21 17:19）未到冬至 17:20 ⇒ 陰遁；b23 用**本地墙钟**直比北京时节气（12:00<17:20）⇒ 时区不参与。
- 刻家值符星：`vendor/kinqimen/config.py:526-535` —— 回报用**未替换**的星（芮），只有旋转锚点做 `replace("芮","禽")`（`star_r` 表本身无芮）。
- 月将：`vendor/kinjinkou/kinjinkou/jinkoujue/_paipan.py:46-52` —— 未传月将时 `yuejiang = dizhiName[13 - 月支下标]`（寅→亥）。
- 農曆月恒正：`vendor/kintaiyi/src/kintaiyi/config.py:238-244`（sxtwl `getLunarMonth()` 返回本月序号，闰月只用布尔标记）。

## 4 qimen 另两条（前批已修，此处仅索引）

- **芮/禽**：`MinuteZhiFu` 拆出 `star_raw`（`qimen_core_contract.rs:1007`,`:1099-1100`,`:1133`），回报用原星（`:1269`），替换只留作旋转锚点 ⇒ b17/b23 刻家段转绿。
- **金函陰陽遁**：`qimen_jinhan_native.rs:208-209` 用 `current_term+is_yang_half`，`sourceCalendar` 增 `yang/currentJieqi/currentJieqiDate/currentJieqiMinute`（`:225-226`）；`gpan` 改读 `sc["yang"]`（`qimen_core_contract.rs:514`）⇒ b15/b23 的 18 条星/门/局差异全消。规格见 `docs/parity/2026-10-23-term-granularity-port-spec.md`。

## 5 未做 / 风险

1. `qizhengkin` 21/21 未走日级表（推测：其参考侧用 swisseph 而非 sxtwl）；若将来该 kind 出现 b13 族红例，先查它是否也应改日级 —— **未验证**。
2. 1900 年以前：sxtwl 表无覆盖，`day_level_*` 返回 `Ok(None)` ⇒ 回落 Swiss 年月柱；金标无 1900 前用例，属**零覆盖风险**（参考侧 sxtwl 自身在该区间也自相矛盾，见生成脚本注释）。
3. 日级实现有两套：`sxtwl_jieqi::day_level_year_month_pure`（B 类新用）与 `compute_ui_calendar(23:59:59)`（wuzhao 既有）。语义等价但代码分叉，日后统一须逐 kind 比对，不要直接替换。
4. 表 sha256 被钉在代码常量与审计测试里：重录表必须同步改 `TABLE_SHA256`、生成脚本、本文档三处，否则 `sxtwl_jieqi` 测试直接红（设计如此）。
5. `lingqijing` 与 `tarot` 不在 1,168 金标内（前者走参考 JS oracle，后者 crate 内 oracle），B 类 613 例不含它们。

## 6 复跑命令（实测）

```bash
export PATH="$HOME/.cargo/bin:$PATH"
TMPW=$(cygpath -w .artifacts/tmp); export TMP="$TMPW" TEMP="$TMPW"   # 防 Windows LNK1104
cargo test --offline -p horosa-bazi sxtwl_jieqi                                     # 6 passed
HOROSA_GOLDEN_KINDS=qimen cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test bff_goldens bff_goldens
cargo run --offline -q -p xtask -- verify-goldens --type B                          # 613/613（17 kind）
cargo run --offline -q -p xtask -- verify-goldens --type A                          # 111/111（回归保险）
cargo run --offline -q -p xtask -- verify-goldens                                   # 全量 1,168（待 Lead 复跑）
```

实测尾部（`--type B`）：`test result: ok. 4 passed; 0 failed; ... finished in 68.71s`；17 行全部 `PASS`；末两行 `verify-goldens: 613/613（17 kind，--type B（17 kind））` / `verify-goldens: --type B（17 kind） 全绿（过滤跑，跳过 1168 例总数校验）`。单 kind 实测：jinkou 1.75s、nanji 1.23s、shenyishu 1.21s、wangji 5.92s、fendjing 0.90s 均 ok。

## 7 拆分映射表（下一批工单输入，本文不改任何文件）

拆分只 **move 不改语义**：`lib.rs:806-842` 的分派表保留并改为 `kinds::…` 路径 re-export；`goldens` 与各 kind 的 `*_golden` 测试随文件走。

| kind | 现文件:行（pub 入口） | 目标文件 |
| --- | --- | --- |
| bazi | `rust/horosa-contract/src/bazi_ziwei.rs:10` `bazi` | `kinds/a-java-native/bazi.rs` |
| ziwei | `rust/horosa-contract/src/bazi_ziwei.rs:18` `ziwei` | `kinds/a-java-native/ziwei.rs` |
| liureng-gods | `rust/horosa-contract/src/liureng.rs:286` `legacy`（432 行） | `kinds/a-java-native/liureng_gods.rs` |
| nongli | `rust/horosa-contract/src/nongli_calendar.rs:673` `nongli` | `kinds/a-java-native/nongli.rs` |
| calendar | `rust/horosa-contract/src/nongli_calendar.rs:690` `calendar`（990 行，共用 `:738 legacy`） | `kinds/a-java-native/calendar.rs` |
| qimen | `rust/horosa-contract/src/qimen.rs:7` `legacy`（28 行薄壳，主体在 horosa-qimen） | `kinds/b-vendor-python/qimen.rs` |
| taiyi | `rust/horosa-contract/src/taiyi.rs:15` `legacy`（104 行，签名带 `today`） | `kinds/b-vendor-python/taiyi.rs` |
| jinkou | `rust/horosa-contract/src/jinkou.rs:51` `legacy`（83 行） | `kinds/b-vendor-python/jinkou.rs` |
| wangji | `rust/horosa-contract/src/kin_python.rs:3472` `wangji`（共用 `:607 legacy`） | `kinds/b-vendor-python/wangji.rs` |
| taixuan | `rust/horosa-contract/src/kin_python.rs:1009` `taixuan` | `kinds/b-vendor-python/taixuan.rs` |
| jingjue | `rust/horosa-contract/src/kin_python.rs:573` `jingjue` | `kinds/b-vendor-python/jingjue.rs` |
| shenyishu | `rust/horosa-contract/src/kin_python.rs:1760` `shenyishu` | `kinds/b-vendor-python/shenyishu.rs` |
| geomancy | `rust/horosa-contract/src/geomancy.rs:2140` `legacy`（2,558 行，最大单件） | `kinds/b-vendor-python/geomancy.rs` |
| shaozi | `rust/horosa-contract/src/shusuan_kinastro.rs:1051` `shaozi` | `kinds/b-vendor-python/shaozi.rs` |
| tieban | `rust/horosa-contract/src/tieban.rs:543` `legacy`（696 行） | `kinds/b-vendor-python/tieban.rs` |
| fendjing | `rust/horosa-contract/src/shusuan_kinastro.rs:606` `fendjing` | `kinds/b-vendor-python/fendjing.rs` |
| beiji | `rust/horosa-contract/src/shusuan_kinastro.rs:2223` `beiji` | `kinds/b-vendor-python/beiji.rs` |
| nanji | `rust/horosa-contract/src/shusuan_kinastro.rs:1667` `nanji` | `kinds/b-vendor-python/nanji.rs` |
| chunzi | `rust/horosa-contract/src/shusuan_kinastro/chunzi.rs`（`mod chunzi;` 在 `shusuan_kinastro.rs:106`，入口 `chunzi::pan`） | `kinds/b-vendor-python/chunzi.rs` |
| xianqin | `rust/horosa-contract/src/shusuan_kinastro.rs:3259` `xianqin` | `kinds/b-vendor-python/xianqin.rs` |
| qizhengkin | `rust/horosa-contract/src/qizhengkin.rs:537` `legacy`（1,078 行） | `kinds/b-vendor-python/qizhengkin.rs` |
| wuzhao | `rust/horosa-contract/src/wuzhao.rs:58` `legacy`（85 行） | `kinds/b-vendor-python/wuzhao.rs` |

注意：`shusuan_kinastro.rs`（15,798 行）拆 6 个 kind 后仍是最大单件，其共享件（`shusuan_kinastro/data`、`nanji_*`/`sy_*` 辅助、`chunzi` 子模块）需一并决定「就地保留」还是「提到 kinds/common/」，建议前者（少动）。`kin_python.rs`（3,680 行）拆 4 kind 后剩 `wg_*`/`sy_*`/`ty_` 辅助与 `tx_calendar`，同样建议就地保留。

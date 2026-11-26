# kintaiyi 移植清单（taiyi → 60/60 的唯一真相源）

目标产物：`Taiyi.pan(style,tn)` 的 raw dict（72 键）+ `taiyi_life(sex)`（style 5，51 键）
+ `webtaiyisrv._normalize_result` 平铺契约。参照源均在
`.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30/project/`。

验收：`rust/server-rs` `cargo test --test bff_goldens` taiyi 60/60 → MIGRATED。
中间开发门：fn_oracle（见 tests/），bff_goldens 是最终门。

## 数据表（已完成）
- [x] `scripts/generate-taiyi-tables.py` → `data/tables.json`（config/jieqi/taiyidict/
      taiyimishu/historytext/taiyi_life_dict 全模块级常量机械导出，tuple 键 → "a;b"）
- [x] helpers: `tables()`, `new_list`, `multi_key_get`, `cycle_get`, `num2gong`, `an2cn`

## TaiyiCtx 输入（contract/taiyi.rs 需提供）
- [x] gz[5]（年/月/日/时/分干支——**分钟柱** bazi nongli 里没有，要用 qimen 刻家
      `minute_pillar`/`gangzhi1` 的 10 分钟柱口径）
- [x] lunar_year/month/day、jieqi 名、公历 y/m/d/h/mi
- [ ] `accnum` 的日差：ji=2 需 `jd(date,h:00) − jd(1900-06-19,00:00)`；
      ji=3/4 需 `jd − jd(1900-12-21,00:00)`（ephem Date 减法 = 日差，直接用 JD 差）

## kintaiyi.py — Taiyi 方法（kintaiyi.py 行号）
已移植（`src/lib.rs`）：jigod, taishui, hegod(内嵌表), skyeyes, skyeyes_des,
accnum(带 diff 入参), kook/kook_with_acc(含 ji==4 遁支判), ty, ty_gong, sf,
find_cal(内嵌 72×3 阴阳表), home/away/set_cal+general+vgen, kingbase,
officerbase, pplbase, fgd, skyyi, earthyi, zhifu, flyfu, threedoors,
fivegenerals, wc_n_sj, geteightdoors(含 ji==3 冬夏变体)

待移植：
- [ ] `se`（kintaiyi.py:375）— 现占位有误；原版 `new_list(gong1, wc)[len(start)-1]`，
      wc=hegod、start = gong1 旋转到 wc 后取 ≤taishui 的前缀段长度
- [ ] `getepoch`(298)/`getyuan`(311)/`jiyuan`(317) — epochdict/jiyuan_dict 查表+纪元名
- [ ] `get_five_yuan_kook`(289) — five_zi_yuan/min_five_zi_yuan(ji==4)
- [ ] `twenty_eightstar`(339), `su_obj_num`(355), `sf_num`(366) — su 表+sf 相对差
- [ ] `shensha`(426) — 十二支×十二神 dict（ji_style∈{3,4} 才有值，否则固定串）
- [ ] `sixteen_gong`(448)/`sixteen_gong1`(538)/`sixteen_gong11`(576)/`sixteen_gong3`(613)/
      `sixteen_gong2`(1420) — 16 宫分布（life 盘用）
- [ ] `stars_descriptions`(1429)/`stars_descriptions_text`(1441)/`sixteen_gong_grades`(1448)
- [ ] `year_chin`(686+1208) — 太岁禽星（lunar 年 + 立春分支）
- [ ] `flyfu1`(733), `tianzi_go`(739, 4 键 dict), `gudan`(749, 已读：单双位/孤阴阳拼接)
- [ ] `ming_kingbase`(775)/`ming_officerbase`(809)/`ming_pplbase`(841)/`ming_wufu`(871)/
      `ming_tiany`(914)/`ming_earthy`(942)/`ming_zhifu`(966) — 各为同宫 if-append 串
      （所有文本已读，在 kintaiyi.py 对应行）
- [ ] `wufu_gb`(899) — home_cal → 固定 dict（{1,11,21,31,41}→福利於君主。 等 10 组）
- [ ] `flybird_wl`(988), `tui_danger`(1011, 奇偶×阴阳宫串拼), `ty_gong_dist`(1036)
- [ ] `geteightdoors_text`(1118)/`geteightdoors_text2`(1124)
- [ ] `yangjiu_xingxian`(1132)/`bailiu_xingxian`(1138)/`souqi_num`(1145)
- [ ] `life_start_gua`(1156), `year_gua`/`month_gua`/`day_gua`/`hour_gua`/`minute_gua`
      (1164-1208, gua 表+卦爻)
- [ ] `gen_gong`(1231), `gen_life_gong`(1299)/`gen_life_gong_list`(1339),
      `convert_gongs_text`(1346), `gongs_discription_text`(1364), `twostar_disc`(1380),
      `gongs_discription_list`(1399)/`gongs_discription`(1409) — taiyi_life 依赖
- [ ] `taiyi_life`(1458) — style 5 的 raw；字段：性別/出生日期/出生干支/農曆/紀元/太歲/
      命局(=kook)/安命宮/安身宮/飛祿/飛馬/黑符/天盤/十二命宮排列/陽九/百六/陽九行限/
      百六行限/太乙落宮/出身卦..分卦 + 共享神基字段（太歲..小游）
- [ ] `pan`(1542) — dict 装配（源序，72 键）；style==5 → `raw = taiyi_life(sex)`

## config.py 函数（config.py 行号）
- [ ] `gangzhi`(518) — 5 柱含分柱；jieqi.py 走 sxtwl——用 horosa_lib 日历等价物
      （qimen 刻家 minute_pillar 同口径）
- [ ] `lunar_date_d`(633) — {年,月,日} 农历数字（闰月？）
- [ ] `gendatetime`(335) — "1990年1月1日12時0分" 格式
- [ ] `kingyear`(687) — 年号表（historytext/year 表→"无" for 现代）
- [ ] `yangjiu`(899)/`baliu`(910) — 阳九/百六（date→干支定位）
- [ ] `wufu_year`(866)/`bigyo_year`(872)/`smyo_year`(878) — 年→数（查表/公式）
- [ ] `kingfu`(779)/`taijun`(811)/`flybird`(822)/`tian_wang`(789)/`tian_shi`(800)/
      `wuxing`(770) — accnum→宫名/五行
- [ ] `threewind`(830)/`fivewind`(843)/`eightwind`(854) — accnum→数
- [ ] `eight_door`(955), `geteightdoors`(969) — accnum→门序
- [ ] `gpan`(465)/`gpan1`(498) — taiyi 的金函玉鏡（≠ kinqimen gpan）
- [ ] `starhouse`(722) — 二十八宿值日（年→宿序表）
- [ ] `cal_des`(353) — 算数→评断串列表（已读：numdict + 3 条阈值句）
- [ ] `suenwl`（主客胜负数表）, `leigong`(977)/`lijin`(982)/`lion`/`cloud`/`tiger`/
      `dragon`/`returnarmy`（七大兵法，~970-1018）— 断语查表
- [ ] `five_zi_yuan`(638)/`min_five_zi_yuan`(646) — 五子元局
- [ ] `Ganzhiwuxing`(388), `Ganzhi_num`(397), `Ganzhi_place`(401),
      `gangzhi_to_num`(414), `element_to_num`(417), `find_wx_relation`(420)
- [ ] `jiazi_accum`(380), `jq_accum`(385) — taiyi_life_accum 用
- [ ] `taiyi_name`(347), `ty_method`(350) — "時計"/"太乙統宗" 小表
- [ ] jieqi.py: `jq`(节气名), `gong_wangzhuai`(八宮旺衰表), `jq_count_days`（距节气天数，
      life_accum 用）, `jieqi_name` 常量
- [ ] taiyidict: `tengan_shiji`（十天干歲始擊落宮預測）, `su_dist`（宿断事）——已在
      tables.json；调用逻辑待写

## webtaiyisrv.py（_normalize_result 等，行号 ~140-560）
- [ ] `_normalize_result` — 平铺契约（已全文读毕）；含 style==5 → 命法不适用分支、
      sex→乾造/坤造、ganzhi 5→{year,month,day,time,minute}、kook→{num,text,year,raw}、
      accNum=積X數、各宫字段（_palace/_calc_num/_first/_to_int）
- [ ] `_display_value`(行 ~200) + `_build_sections`(300+) — sections 文本生成
      （含 _format_lunar/_sanitize_reign_year/_compact_pair/labels dict）
- [ ] `_build_palace_marks`(~280) — marks/palace16/branch12（参考
      web/src-tauri/src/taiyi_engine.rs:735 `build_palace_marks` 是否同构）
- [ ] `_json_safe` — raw 序列化规整
- [ ] style==5 → `taiyi_life(sex)`；normalized 里 `styleForPan=3, tnForPan=0,
      methodLabel/methodSource="命法不适用"`；normalized fields 同构

## 接线
- [ ] `rust/horosa-engine/Cargo.toml` 加 `kintaiyi` dep（提交 Cargo.lock）
- [ ] `contract/taiyi.rs`：build TaiyiCtx（gz5/农历/节气/日差）→ pan/life → normalize；
      dispatch `"taiyi" => taiyi::legacy(v)`
- [ ] `raw` 键序 = Python dict 插入序（comparator 顺序敏感）
- [ ] 删 `rust/horosa-engine/examples/probe_qimen.rs`（done when committed）

## 参考
- goldens: `rust/server-rs/tests/goldens/taiyi.json.gz`（60 cases：12 默认 style3tn0
  + 48 = style0-5×tn0-3×2dates；b01=1990-01-01 12:00, b02=1990-05-18 16:30:25）
- JS-oracle 对照: `web/tests/fixtures/taiyi-original-source-oracle.json`（桌面 JS 引擎的
  normalized 形，无 raw/sections —— 不可直接当 oracle）

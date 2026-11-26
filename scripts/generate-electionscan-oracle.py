"""天星择日扫描金标生成 —— 直接执行**未改动**的原版后端 Python 引擎。

原版链路: POST /electionscan/scan|conditiontypes|explain → websrv/webelectionscansrv.py
          → astropy/astrostudy/election_scan.py（+ election_scan_cores/ext/kernel，flatlib-ctrad2 + Swiss）。
本脚本直接 import 该文件（不复制、不修改），按多组输入批量调用：
  · scan(payload)：33 类条件逐一 + 组树 × 多时段/口径变体/错误边界；
  · conditiontypes：CONDITION_TYPES/GROUP_TYPES 全表；
  · explain(payload)：单时刻逐叶判读（逐叶「设定 vs 实际」）。
落盘为
  web/tests/fixtures/electionscan-original-source-oracle.json
  web/src-tauri/test-data/electionscan-original-source-oracle.json （供 include_str!）

用法: python scripts/generate-electionscan-oracle.py <astropyRoot> <outJson>

铁律: 本脚本只搬运原版引擎的真实返回值；不重算、不近似、不填补任何缺失字段。
数值一律 round(_, 9)（f64 有效精度以内，供 Rust 侧按位数取容差）。
"""
import hashlib
import json
import math
import os
import sys
import time

ROUND_DIGITS = 9


def rnd(value):
    if isinstance(value, float):
        if not math.isfinite(value):
            return None
        return round(value, ROUND_DIGITS)
    if isinstance(value, dict):
        return {str(k): rnd(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [rnd(v) for v in value]
    if isinstance(value, (str, int, bool)) or value is None:
        return value
    raise TypeError("非 JSON 搬运值: %r" % (value,))


def round_trip(value):
    transported = rnd(value)
    json.dumps(transported, ensure_ascii=False)
    return transported


# ── 基准请求（时间段/地点/盘面口径）──────────────────────────────────────────────
BASES = {
    # 北京·整宫制·三天（覆盖多昼多夜）
    "bj3d": {
        "startDate": "2024/03/01", "startTime": "00:00:00",
        "endDate": "2024/03/03", "endTime": "00:00:00",
        "zone": "+08:00", "gpsLat": 39.9, "gpsLon": 116.4, "hsys": 0,
    },
    # 上海·Placidus·一天
    "sh1d": {
        "startDate": "1987/06/15", "startTime": "12:00:00",
        "endDate": "1987/06/16", "endTime": "12:00:00",
        "zone": "+08:00", "gpsLat": 31.23, "gpsLon": 121.47, "hsys": 3,
    },
    # 伦敦·回归·半夜段（跨月界/小时级窗）
    "ld12h": {
        "startDate": "2000/01/01", "startTime": "00:00:00",
        "endDate": "2000/01/01", "endTime": "12:00:00",
        "zone": "+00:00", "gpsLat": 51.5, "gpsLon": -0.12, "hsys": 9,
    },
    # 纽约·夜盘·6 小时（重叶用短窗）
    "ny6h": {
        "startDate": "2024/12/21", "startTime": "18:00:00",
        "endDate": "2024/12/22", "endTime": "00:00:00",
        "zone": "-05:00", "gpsLat": 40.71, "gpsLon": -74.01, "hsys": 9,
    },
    # 悉尼·南半球高纬·一天
    "syd1d": {
        "startDate": "2010/12/21", "startTime": "06:00:00",
        "endDate": "2010/12/22", "endTime": "06:00:00",
        "zone": "-11:00", "gpsLat": -33.87, "gpsLon": 151.21, "hsys": 0,
    },
    # 香港·月界窗（分段拼接边界）
    "hkmonth": {
        "startDate": "2026/07/31", "startTime": "22:00:00",
        "endDate": "2026/08/01", "endTime": "04:00:00",
        "zone": "+08:00", "gpsLat": 22.32, "gpsLon": 114.17, "hsys": 0,
    },
}


def leaf(name, base, conditions, extra=None):
    req = dict(BASES[base])
    req["conditions"] = conditions
    if extra:
        req.update(extra)
    return {"name": name, "request": req}


def P(**kwargs):
    return kwargs


SCAN_CASES = [
    # ── A 类（连续残差求根）────────────────────────────────────────────────────
    leaf("aspect_conj_moon_sun", "bj3d",
         {"type": "aspect", "params": P(planetA="Sun", planetB="Moon", angle=0, orb=8)}),
    leaf("aspect_square_applying", "bj3d",
         {"type": "aspect", "params": P(planetA="Venus", planetB="Mars", angle=90, orb=6, motion="applying")}),
    leaf("aspect_trine_partile_deg", "sh1d",
         {"type": "aspect", "params": P(planetA="Sun", planetB="Jupiter", angle=120, orb=7, partile="same_degree")}),
    leaf("aspect_opposite_dexter", "bj3d",
         {"type": "aspect", "params": P(planetA="Moon", planetB="Saturn", angle=180, orb=8, side="dexter")}),
    leaf("aspect_partile_le3", "sh1d",
         {"type": "aspect", "params": P(planetA="Sun", planetB="Moon", angle=0, orb=10, partile="le3")}),
    leaf("in_sign_moon", "bj3d",
         {"type": "in_sign", "params": P(planet="Moon", signs=[0, 1, 2])}),
    leaf("in_sign_sun_single", "syd1d",
         {"type": "in_sign", "params": P(planet="Sun", signs=[8])}),
    leaf("numeric_lonspeed_gt", "sh1d",
         {"type": "numeric", "params": P(planet="Moon", field="LongSpeed", op="gt", value=13.0)}),
    leaf("numeric_decl_between", "bj3d",
         {"type": "numeric", "params": P(planet="Sun", field="Decl", op="between", value=-10.0, value2=10.0)}),
    leaf("numeric_azimuth_circ", "ld12h",
         {"type": "numeric", "params": P(planet="Sun", field="Azimuth", op="between", value=90.0, value2=200.0, eps=0.02)}),
    leaf("numeric_lat_lt", "ny6h",
         {"type": "numeric", "params": P(planet="Moon", field="Lat", op="lt", value=3.0)}),
    leaf("numeric_altitude_apparent", "bj3d",
         {"type": "numeric", "params": P(planet="Sun", field="Altitude", op="gt", value=0.0, altitudeKind="apparent")}),
    leaf("numeric_ra_eq", "sh1d",
         {"type": "numeric", "params": P(planet="Moon", field="RA", op="eq", value=180.0, eps=0.5)}),
    leaf("midpoint_sun_moon_venus", "bj3d",
         {"type": "midpoint", "params": P(a="Sun", b="Moon", target={"kind": "planet", "id": "Venus"}, modulus=360, orb=6)}),
    leaf("midpoint_target_pair", "sh1d",
         {"type": "midpoint", "params": P(a="Mars", b="Saturn", target={"kind": "midpoint", "pair": ["Sun", "Jupiter"]}, modulus=360, orb=5)}),
    leaf("midpoint_modulus_90", "bj3d",
         {"type": "midpoint", "params": P(a="Sun", b="Moon", target={"kind": "angle", "id": "ASC"}, modulus=90, orb=6)}),
    leaf("point_relation_lot_soft", "bj3d",
         {"type": "point_relation", "params": P(planet="Sun", point={"kind": "lot", "id": "fortuna"}, relation="soft", orb=4)}),
    leaf("point_relation_decl_parallel", "sh1d",
         {"type": "point_relation", "params": P(planet="Moon", point={"kind": "angle", "id": "MC"}, relation="parallel", orb=3)}),
    leaf("point_relation_angles_set", "ld12h",
         {"type": "point_relation", "params": P(planet="Venus", point={"kind": "planet", "id": "Mars"}, relation="angles", angles=[45, 135], orb=2)}),
    leaf("point_relation_fixedlon_hard", "bj3d",
         {"type": "point_relation", "params": P(planet="Mars", point={"kind": "fixedLon", "lon": 100.0}, relation="hard", orb=4)}),
    leaf("antiscia_sun_moon", "bj3d",
         {"type": "antiscia", "params": P(planet="Sun", kind="antiscia", target={"kind": "planet", "id": "Moon"}, orb=2)}),
    leaf("antiscia_contra_lot", "sh1d",
         {"type": "antiscia", "params": P(planet="Venus", kind="contra", target={"kind": "lot", "id": "spirit"}, orb=1.5)}),
    leaf("fixed_star_sun_aldebaran", "bj3d",
         {"type": "fixed_star", "params": P(star="Aldebaran", target={"kind": "planet", "id": "Sun"}, orb=2)}),
    leaf("fixed_star_moon_regulus", "sh1d",
         {"type": "fixed_star", "params": P(star="Regulus", target={"kind": "planet", "id": "Moon"}, orb=1.5)}),
    leaf("cusp_state_in_sign", "bj3d",
         {"type": "cusp_state", "params": P(house=1, mode="in_sign", signs=[0, 1, 2, 3, 4, 5])}),
    leaf("cusp_state_near_boundary", "sh1d",
         {"type": "cusp_state", "params": P(house=10, mode="near_boundary", orb=4)}),
    # ── B 类（布尔谓词）──────────────────────────────────────────────────────
    leaf("in_house_sun", "bj3d",
         {"type": "in_house", "params": P(planet="Sun", houses=[1, 7, 10])}),
    leaf("reception_venus_saturn", "bj3d",
         {"type": "reception", "params": P(planetA="Venus", planetB="Saturn")}),
    leaf("reception_no_aspect", "sh1d",
         {"type": "reception", "params": P(planetA="Sun", planetB="Moon", requireAspect=False, match="all")}),
    leaf("mutual_reception_merc_jup", "bj3d",
         {"type": "mutual_reception", "params": P(planetA="Mercury", planetB="Jupiter")}),
    leaf("mutual_reception_same_level", "ld12h",
         {"type": "mutual_reception", "params": P(planetA="Moon", planetB="Saturn", pairing="same_level", requireAspect=False)}),
    leaf("rulership_rules", "bj3d",
         {"type": "rulership", "params": P(planetA="Saturn", planetB="Venus", mode="rules")}),
    leaf("rulership_dispositor", "sh1d",
         {"type": "rulership", "params": P(planetA="Moon", planetB="Venus", mode="dispositor_is")}),
    leaf("dignity_retro_mercury", "bj3d",
         {"type": "dignity_state", "params": P(planet="Mercury", states=["retrograde"])}),
    leaf("dignity_multiple_all", "sh1d",
         {"type": "dignity_state", "params": P(planet="Venus", states=["direct", "fast"], require="all")}),
    leaf("dignity_trip_any", "bj3d",
         {"type": "dignity_state", "params": P(planet="Sun", states=["trip", "exalt", "face"], require="any")}),
    leaf("dignity_angular", "ld12h",
         {"type": "dignity_state", "params": P(planet="Moon", states=["angular"])}),
    leaf("dignity_solar_states", "bj3d",
         {"type": "dignity_state", "params": P(planet="Mercury", states=["cazimi", "combust", "free_of_sun"], require="any", stationOrb=0.08)}),
    leaf("dignity_feral_oob", "sh1d",
         {"type": "dignity_state", "params": P(planet="Mars", states=["feral", "oob"], require="any")}),
    leaf("considerations_moon_voc", "bj3d",
         {"type": "considerations", "params": P(item="moon_voc")}),
    leaf("considerations_voc_classical", "sh1d",
         {"type": "considerations", "params": P(item="moon_voc", vocMode="classic", vocIncludeOuter=True)}),
    leaf("considerations_moon_waxing", "bj3d",
         {"type": "considerations", "params": P(item="moon_waxing")}),
    leaf("considerations_moon_fast_ramesey", "sh1d",
         {"type": "considerations", "params": P(item="moon_fast", speedMode="ramesey")}),
    leaf("considerations_via_combusta", "bj3d",
         {"type": "considerations", "params": P(item="via_combusta", variant="scorpioFull")}),
    leaf("considerations_moon_early", "sh1d",
         {"type": "considerations", "params": P(item="moon_early_sign", earlyDeg=5.0)}),
    leaf("considerations_asc_near_boundary", "ld12h",
         {"type": "considerations", "params": P(item="asc_near_boundary", earlyDeg=4.0, lateDeg=26.0)}),
    leaf("considerations_sun_above", "ld12h",
         {"type": "considerations", "params": P(item="sun_above_horizon")}),
    leaf("considerations_sun_below", "ny6h",
         {"type": "considerations", "params": P(item="sun_below_horizon")}),
    leaf("besieged_body_rescue", "bj3d",
         {"type": "besieged", "params": P(target="Sun", besiegerA="Mars", besiegerB="Saturn",
                                           rescue={"enabled": True, "rescuers": ["Venus", "Jupiter"], "byBody": True})}),
    leaf("besieged_ray_mitigation", "sh1d",
         {"type": "besieged", "params": P(target="Venus", besiegerA="Mars", besiegerB="Saturn", mode="ray",
                                           orbLeft=10, orbRight=10, mitigation={"receptionBreaks": True},
                                           rescue={"enabled": True, "rescuers": [], "byBody": False, "byRay": True})}),
    leaf("aspect_pattern_t_square", "bj3d",
         {"type": "aspect_pattern", "params": P(pattern="t_square", orb=8)}),
    leaf("aspect_pattern_yod_apex", "sh1d",
         {"type": "aspect_pattern", "params": P(pattern="yod", orb=6, apex="Moon")}),
    leaf("aspect_pattern_members", "bj3d",
         {"type": "aspect_pattern", "params": P(pattern="grand_trine", orb=8, members=["Sun", "Moon", "Mars", "Jupiter", "Saturn", "Venus", "Mercury"])}),
    leaf("aspect_pattern_mystic_rect", "syd1d",
         {"type": "aspect_pattern", "params": P(pattern="mystic_rectangle", orb=8)}),
    leaf("chart_shape_bowl", "bj3d",
         {"type": "chart_shape", "params": P(shape="bowl")}),
    leaf("chart_shape_splash_no_outer", "sh1d",
         {"type": "chart_shape", "params": P(shape="splash", includeOuter=False)}),
    leaf("chart_shape_bundle", "ld12h",
         {"type": "chart_shape", "params": P(shape="bundle")}),
    # ── C 类（生成式）────────────────────────────────────────────────────────
    leaf("day_window_day", "bj3d",
         {"type": "day_window", "params": P(**{"from": "09:00", "to": "17:00"})}),
    leaf("day_window_cross_midnight", "bj3d",
         {"type": "day_window", "params": P(**{"from": "22:30", "to": "04:15"})}),
    leaf("planetary_hour_day", "bj3d",
         {"type": "planetary_hour", "params": P(kind="day_ruler", planet="Sun")}),
    leaf("planetary_hour_hour", "sh1d",
         {"type": "planetary_hour", "params": P(kind="hour_ruler", planet="Jupiter")}),
    # ── ext：判读族 ──────────────────────────────────────────────────────────
    leaf("light_dynamics_translation", "bj3d",
         {"type": "light_dynamics", "params": P(item="translation")}),
    leaf("light_dynamics_collection", "sh1d",
         {"type": "light_dynamics", "params": P(item="collection")}),
    leaf("light_dynamics_prohibition", "bj3d",
         {"type": "light_dynamics", "params": P(item="prohibition")}),
    leaf("light_dynamics_frustration", "sh1d",
         {"type": "light_dynamics", "params": P(item="frustration")}),
    leaf("light_dynamics_refranation", "bj3d",
         {"type": "light_dynamics", "params": P(item="refranation")}),
    leaf("light_dynamics_aversion_pair", "sh1d",
         {"type": "light_dynamics", "params": P(item="aversion", a="Sun", b="Moon")}),
    leaf("light_dynamics_bending_north", "bj3d",
         {"type": "light_dynamics", "params": P(item="bending", which="north", planet="Venus")}),
    leaf("light_dynamics_void_classical", "sh1d",
         {"type": "light_dynamics", "params": P(item="void", voidClassical=True)}),
    leaf("royal_attendance_first", "bj3d",
         {"type": "royal_attendance", "params": P(ref="Sun", slot="first_oriental", companion="Venus")}),
    leaf("royal_attendance_any", "sh1d",
         {"type": "royal_attendance", "params": P(ref="Moon", slot="any_occidental", companion="Saturn")}),
    leaf("sect_joy_diurnal", "bj3d",
         {"type": "sect_joy", "params": P(item="diurnal")}),
    leaf("sect_joy_of_sect", "ld12h",
         {"type": "sect_joy", "params": P(item="of_sect", planet="Mars")}),
    leaf("sect_joy_hayyiz", "bj3d",
         {"type": "sect_joy", "params": P(item="hayyiz", planet="Saturn", hayyizLevels=["Hayyiz", "DemiHayyiz"])}),
    leaf("sect_joy_house_joy", "sh1d",
         {"type": "sect_joy", "params": P(item="house_joy", planet="Venus")}),
    leaf("sect_joy_sign_joy", "bj3d",
         {"type": "sect_joy", "params": P(item="sign_joy", planet="Moon")}),
    leaf("degree_mansion", "bj3d",
         {"type": "degree_state", "params": P(planet="Moon", item="mansion", mansion=5)}),
    leaf("degree_monomoiria", "sh1d",
         {"type": "degree_state", "params": P(planet="Moon", item="monomoiria", ruler="Saturn")}),
    leaf("degree_darijan", "bj3d",
         {"type": "degree_state", "params": P(planet="Sun", item="darijan", ruler="Venus")}),
    leaf("degree_quality", "ld12h",
         {"type": "degree_state", "params": P(planet="Moon", item="quality", quality="B")}),
    leaf("degree_special", "bj3d",
         {"type": "degree_state", "params": P(planet="Moon", item="special", special="pitted")}),
    leaf("decan_planet_in", "bj3d",
         {"type": "decan_state", "params": P(mode="planet_in", planet="Moon", decans=[1, 2, 3, 4, 5, 6])}),
    leaf("decan_ruler_is", "sh1d",
         {"type": "decan_state", "params": P(mode="ruler_is", planet="Moon", ruler="Venus")}),
    leaf("decan_talisman", "bj3d",
         {"type": "decan_state", "params": P(mode="talisman", decans=[3, 9, 15, 21, 27, 33])}),
    leaf("overview_dragon_embrace", "bj3d",
         {"type": "pattern_overview", "params": P(item="dragon_embrace")}),
    leaf("overview_dragon_intercept", "sh1d",
         {"type": "pattern_overview", "params": P(item="dragon_intercept", planet="any")}),
    leaf("overview_lone_moon", "ny6h",
         {"type": "pattern_overview", "params": P(item="lone_moon")}),
    leaf("overview_apriori", "bj3d",
         {"type": "pattern_overview", "params": P(item="apriori_power", which="8_12")}),
    leaf("overview_strong_jupiter", "sh1d",
         {"type": "pattern_overview", "params": P(item="strong_jupiter", minLit=1, requireStrong=False)}),
    leaf("overview_afflicted_ruler", "bj3d",
         {"type": "pattern_overview", "params": P(item="afflicted_ruler", planet="Mars")}),
    leaf("overview_sentient_link", "sh1d",
         {"type": "pattern_overview", "params": P(item="sentient_link", purity="any_pure")}),
    leaf("dispositor_final_exists", "bj3d",
         {"type": "dispositor_cycle", "params": P(mode="final_exists")}),
    leaf("dispositor_in_loop", "sh1d",
         {"type": "dispositor_cycle", "params": P(mode="in_loop", planet="Mercury")}),
    leaf("dispositor_loop_exists", "ld12h",
         {"type": "dispositor_cycle", "params": P(mode="loop_exists")}),
    leaf("almuten_chart", "bj3d",
         {"type": "almuten_is", "params": P(scope="chart", planet="Sun")}),
    leaf("almuten_topic", "sh1d",
         {"type": "almuten_is", "params": P(scope="topic", planet="Moon", house=10)}),
    leaf("distribution_element_max", "bj3d",
         {"type": "distribution_state", "params": P(axis="element", key="Fire", op="max")}),
    leaf("distribution_mode_gte", "sh1d",
         {"type": "distribution_state", "params": P(axis="mode", key="Mutable", op="gte", value=2, includeOuter=False)}),
    leaf("distribution_hemisphere", "ld12h",
         {"type": "distribution_state", "params": P(axis="hemisphere", key="above", op="gte", value=3)}),
    leaf("temperament_dominant", "ny6h",
         {"type": "temperament", "params": P(kind="temperament", value="Choleric", op="gte", count=2)}),
    leaf("temperament_quality", "ny6h",
         {"type": "temperament", "params": P(kind="quality", value="Hot", op="gte", count=3)}),
    leaf("accidental_gte", "bj3d",
         {"type": "accidental_score", "params": P(planet="Moon", op="gte", value=5)}),
    leaf("accidental_top1", "sh1d",
         {"type": "accidental_score", "params": P(planet="Jupiter", op="top1")}),
    leaf("classical_doryphory", "bj3d",
         {"type": "classical_pattern", "params": P(pattern="doryphory", planet="any")}),
    leaf("classical_overcoming", "sh1d",
         {"type": "classical_pattern", "params": P(pattern="overcoming", aspectKind="square")}),
    leaf("classical_besieging_degree", "bj3d",
         {"type": "classical_pattern", "params": P(pattern="besieging_degree")}),
    leaf("eminence_gte", "bj3d",
         {"type": "eminence_level", "params": P(op="gte", value=4)}),
    leaf("eminence_band", "sh1d",
         {"type": "eminence_level", "params": P(op="band", band="ordinary")}),
    leaf("lifespan_hyleg", "bj3d",
         {"type": "lifespan_state", "params": P(item="hyleg_is", point="sun", method="ptolemy")}),
    leaf("lifespan_alcocoden", "sh1d",
         {"type": "lifespan_state", "params": P(item="alcocoden_is", planet="Venus", method="alcabitius")}),
    leaf("lifespan_medical", "bj3d",
         {"type": "lifespan_state", "params": P(item="medical_crisis", method="dorotheus")}),
    # ── 组树（all/any/not/xor 嵌套）───────────────────────────────────────────
    leaf("tree_all_two_leaves", "bj3d",
         {"type": "all", "conditions": [
             {"type": "in_sign", "params": P(planet="Moon", signs=[0, 1, 2, 3, 4, 5])},
             {"type": "considerations", "params": P(item="moon_waxing")}]}),
    leaf("tree_any_two_leaves", "sh1d",
         {"type": "any", "conditions": [
             {"type": "rulership", "params": P(planetA="Venus", planetB="Moon", mode="rules")},
             {"type": "considerations", "params": P(item="moon_waning")}]}),
    leaf("tree_not_leaf", "bj3d",
         {"type": "not", "conditions": [
             {"type": "in_house", "params": P(planet="Sun", houses=[12])}]}),
    leaf("tree_xor_two", "ld12h",
         {"type": "xor", "conditions": [
             {"type": "sect_joy", "params": P(item="diurnal")},
             {"type": "day_window", "params": P(**{"from": "06:00", "to": "18:00"})}]}),
    leaf("tree_xor_three", "bj3d",
         {"type": "xor", "conditions": [
             {"type": "in_sign", "params": P(planet="Moon", signs=[0])},
             {"type": "in_sign", "params": P(planet="Moon", signs=[1])},
             {"type": "in_sign", "params": P(planet="Moon", signs=[2])}]}),
    leaf("tree_deep_nested", "sh1d",
         {"type": "all", "conditions": [
             {"type": "any", "conditions": [
                 {"type": "aspect", "params": P(planetA="Sun", planetB="Moon", angle=90, orb=6)},
                 {"type": "not", "conditions": [
                     {"type": "dignity_state", "params": P(planet="Moon", states=["slow"])}]}]},
             {"type": "not", "conditions": [
                 {"type": "in_house", "params": P(planet="Mercury", houses=[12])}]}]}),
    leaf("tree_heavy_ext_mix", "ny6h",
         {"type": "all", "conditions": [
             {"type": "sect_joy", "params": P(item="of_sect", planet="Moon")},
             {"type": "any", "conditions": [
                 {"type": "distribution_state", "params": P(axis="element", key="Water", op="gte", value=1)},
                 {"type": "degree_state", "params": P(planet="Moon", item="quality", quality="D")}]}]}),
    leaf("tree_all_short_circuit", "bj3d",
         {"type": "all", "conditions": [
             {"type": "in_sign", "params": P(planet="Sun", signs=[99])},
             {"type": "aspect", "params": P(planetA="Sun", planetB="Moon", angle=0, orb=5)}]}),
    # ── 口径变体 ─────────────────────────────────────────────────────────────
    leaf("variant_sidereal_lahiri", "bj3d",
         {"type": "in_sign", "params": P(planet="Moon", signs=[0, 1, 2, 3, 4, 5])},
         {"zodiacal": 1, "siderealAyanamsa": "lahiri"}),
    leaf("variant_sidereal_kp", "sh1d",
         {"type": "in_house", "params": P(planet="Sun", houses=[1, 4, 7, 10])},
         {"zodiacal": 1, "siderealAyanamsa": "krishnamurti"}),
    leaf("variant_sidereal_whole_house", "bj3d",
         {"type": "in_house", "params": P(planet="Moon", houses=[1, 2, 3])},
         {"zodiacal": 1, "siderealAyanamsa": "true_citra", "hsys": 0}),
    leaf("variant_node_true", "bj3d",
         {"type": "pattern_overview", "params": P(item="dragon_embrace")},
         {"westNodeType": "true"}),
    leaf("variant_node_true_light", "sh1d",
         {"type": "light_dynamics", "params": P(item="bending", which="south")},
         {"westNodeType": "true"}),
    leaf("variant_lot_reversal_off", "bj3d",
         {"type": "point_relation", "params": P(planet="Sun", point={"kind": "lot", "id": "fortuna"}, relation="any")},
         {"lotReversal": 0}),
    leaf("variant_lot_variant_moon", "sh1d",
         {"type": "point_relation", "params": P(planet="Moon", point={"kind": "lot", "id": "fortuna"}, relation="any")},
         {"lotFortuneVariant": "moonAboveNight", "hermeticLotsReversal": 0}),
    leaf("variant_terms_ptolemy", "bj3d",
         {"type": "dignity_state", "params": P(planet="Moon", states=["term"])},
         {"termsVariant": 1, "leoBoundFirst": True}),
    leaf("variant_terms_lilly", "sh1d",
         {"type": "dignity_state", "params": P(planet="Moon", states=["term"])},
         {"termsVariant": 2, "geminiBoundEmended": True}),
    leaf("variant_terms_chaldean", "bj3d",
         {"type": "dignity_state", "params": P(planet="Mercury", states=["term"])},
         {"termsVariant": 3}),
    leaf("variant_triplicity_ptolemaic", "sh1d",
         {"type": "dignity_state", "params": P(planet="Venus", states=["trip"])},
         {"triplicity": "Ptolemaic"}),
    leaf("variant_node_exaltation", "bj3d",
         {"type": "dignity_state", "params": P(planet="North Node", states=["exalt"])},
         {"nodeExaltation": True}),
    leaf("variant_cazimi_orbs", "bj3d",
         {"type": "dignity_state", "params": P(planet="Mercury", states=["cazimi", "combust"], require="any")},
         {"cazimiOrb": 0.5, "combustOrb": 6.0, "underBeamsOrb": 12.0}),
    leaf("variant_via_combusta_narrow", "sh1d",
         {"type": "considerations", "params": P(item="via_combusta")},
         {"viaCombustaVariant": "narrow"}),
    leaf("variant_voc_by_orb", "bj3d",
         {"type": "considerations", "params": P(item="moon_voc", vocMode="by_orb")}),
    leaf("variant_voc_sign_perfect", "sh1d",
         {"type": "considerations", "params": P(item="moon_voc", vocMode="by_sign_perfect", vocIncludeOuter=True)}),
    leaf("variant_sect_buffer_ptolemy", "bj3d",
         {"type": "sect_joy", "params": P(item="diurnal")},
         {"sectBuffer": "ptolemy5"}),
    leaf("variant_house_advance_0", "sh1d",
         {"type": "in_house", "params": P(planet="Jupiter", houses=[2, 5, 9])},
         {"houseCuspAdvance": 0}),
    leaf("variant_house_advance_1", "bj3d",
         {"type": "dignity_state", "params": P(planet="Saturn", states=["angular"])},
         {"houseCuspAdvance": 1}),
    leaf("variant_orb_policy_wholesign", "sh1d",
         {"type": "reception", "params": P(planetA="Mercury", planetB="Saturn")},
         {"orbSystem": "wholeSign"}),
    leaf("variant_orb_policy_by_aspect", "bj3d",
         {"type": "considerations", "params": P(item="moon_voc")},
         {"orbSystem": "byAspect", "luminaryOrbBonus": 20}),
    leaf("variant_hsys_placidus_la", "bj3d",
         {"type": "in_house", "params": P(planet="Moon", houses=[4, 5, 6])},
         {"hsys": 3}),
    leaf("variant_precision_second", "bj3d",
         {"type": "aspect", "params": P(planetA="Sun", planetB="Moon", angle=0, orb=8)},
         {"precision": "second"}),
    leaf("variant_height_alt", "sh1d",
         {"type": "numeric", "params": P(planet="Sun", field="Altitude", op="gt", value=10.0)},
         {"height": 1500.0}),
    # ── 边界 / 错误 ──────────────────────────────────────────────────────────
    leaf("edge_span_93_exact", "bj3d",
         {"type": "day_window", "params": P(**{"from": "08:00", "to": "09:00"})},
         {"startDate": "2024/03/01", "startTime": "00:00:00", "endDate": "2024/06/02", "endTime": "00:00:00"}),
    leaf("edge_span_too_large", "bj3d",
         {"type": "day_window", "params": P(**{"from": "08:00", "to": "09:00"})},
         {"startDate": "2024/03/01", "startTime": "00:00:00", "endDate": "2024/06/03", "endTime": "00:00:00"}),
    leaf("edge_end_before_start", "bj3d",
         {"type": "day_window", "params": P(**{"from": "08:00", "to": "09:00"})},
         {"startDate": "2024/03/03", "startTime": "00:00:00", "endDate": "2024/03/01", "endTime": "00:00:00"}),
    leaf("edge_bad_date", "bj3d",
         {"type": "day_window", "params": P(**{"from": "08:00", "to": "09:00"})},
         {"startDate": "bad", "startTime": "00:00:00"}),
    leaf("edge_unknown_type", "bj3d", {"type": "no_such_type", "params": P()}),
    leaf("edge_missing_param", "bj3d", {"type": "aspect", "params": P(planetA="Sun", planetB="Moon", angle=0)}),
    leaf("edge_empty_group", "bj3d", {"type": "all", "conditions": []}),
    leaf("edge_not_two_children", "bj3d",
         {"type": "not", "conditions": [
             {"type": "in_sign", "params": P(planet="Sun", signs=[0])},
             {"type": "in_sign", "params": P(planet="Sun", signs=[1])}]}),
    leaf("edge_hsys_string", "bj3d",
         {"type": "in_house", "params": P(planet="Sun", houses=[1])},
         {"hsys": "Placidus"}),
    leaf("edge_hsys_out_of_range", "bj3d",
         {"type": "in_house", "params": P(planet="Sun", houses=[1])},
         {"hsys": 99}),
    leaf("edge_gps_lat_out_of_range", "bj3d",
         {"type": "in_house", "params": P(planet="Sun", houses=[1])},
         {"gpsLat": 120.0}),
    leaf("edge_gps_lon_out_of_range", "bj3d",
         {"type": "in_house", "params": P(planet="Sun", houses=[1])},
         {"gpsLon": 200.0}),
    leaf("edge_lat_unparsable", "bj3d",
         {"type": "in_house", "params": P(planet="Sun", houses=[1])},
         {"lat": "abc"}),
    leaf("edge_aspect_same_planet", "bj3d",
         {"type": "aspect", "params": P(planetA="Sun", planetB="Sun", angle=0, orb=5)}),
    leaf("edge_numeric_circular_gt", "bj3d",
         {"type": "numeric", "params": P(planet="Sun", field="Long", op="gt", value=100)}),
    leaf("edge_midpoint_bad_modulus", "bj3d",
         {"type": "midpoint", "params": P(a="Sun", b="Moon", target={"kind": "planet", "id": "Venus"}, modulus=400, orb=2)}),
    leaf("edge_day_window_same", "bj3d",
         {"type": "day_window", "params": P(**{"from": "09:00", "to": "09:00"})}),
    leaf("edge_planetary_bad_planet", "bj3d",
         {"type": "planetary_hour", "params": P(kind="day_ruler", planet="Uranus")}),
    leaf("edge_light_dynamics_bad_item", "bj3d",
         {"type": "light_dynamics", "params": P(item="nope")}),
    leaf("edge_distribution_bad_key", "bj3d",
         {"type": "distribution_state", "params": P(axis="element", key="Plasma", op="max")}),
    leaf("edge_fixed_star_unknown", "bj3d",
         {"type": "fixed_star", "params": P(star="NotAStar", target={"kind": "planet", "id": "Sun"}, orb=1)}),
    leaf("edge_lifespan_bad_point", "bj3d",
         {"type": "lifespan_state", "params": P(item="hyleg_is", point="mars", method="ptolemy")}),
    # ── 口径边界：自定义界表（昼/夜表并存，扫描恒昼表）/ 水象三分夜盘 / user 恒星偏移 ──
    # 昼表全 Moon / 夜表全 Saturn：扫描恒用昼表 → 月「界主=月」恒真（整窗）；若误用夜表则空。
    leaf("variant_custom_terms_day_table", "ny6h",
         {"type": "dignity_state", "params": P(planet="Moon", states=["term"])},
         {"termsVariant": 4,
          "customTermsDay": [[["Moon", 6], ["Moon", 6], ["Moon", 6], ["Moon", 6], ["Moon", 6]]
                             for _ in range(12)],
          "customTermsNight": [[["Saturn", 6], ["Saturn", 6], ["Saturn", 6], ["Saturn", 6], ["Saturn", 6]]
                               for _ in range(12)]}),
    # 水象三分昼表 [Mars, Venus] / 夜表 [Mars, Moon]：金星在双鱼（水象）整窗 →
    # 扫描恒用昼表 → 金星 trip 恒真；若误用夜表则空。
    leaf("variant_triplicity_water_variant_night", "bj3d",
         {"type": "dignity_state", "params": P(planet="Venus", states=["trip"])},
         {"triplicity": "PtolemaicWaterVariant",
          "startDate": "2024/03/25", "startTime": "00:00:00",
          "endDate": "2024/03/26", "endTime": "00:00:00"}),
    # user 恒星偏移（deg(t0)+岁差率线性式）：月入天蝎的窗口起点对 0.14° 偏移敏感。
    leaf("variant_user_ayanamsa", "bj3d",
         {"type": "in_sign", "params": P(planet="Moon", signs=[7])},
         {"zodiacal": 1, "siderealAyanamsa": "user", "userAyanT0": 2451545.0, "userAyanDeg": 24.0}),
    # ── 覆盖补盲（角色过滤 / 未单列的模式 / 长尾操作符）────────────────────────
    leaf("overview_eight_kill", "ny6h",
         {"type": "pattern_overview", "params": P(item="eight_kill", planet="any")}),
    leaf("overview_dragon_intercept_planet", "bj3d",
         {"type": "pattern_overview", "params": P(item="dragon_intercept", planet="Moon")}),
    leaf("light_dynamics_translation_role", "sh1d",
         {"type": "light_dynamics", "params": P(item="translation", mover="Moon")}),
    leaf("light_dynamics_collection_pair", "bj3d",
         {"type": "light_dynamics", "params": P(item="collection", p1="Sun", p2="any")}),
    leaf("distribution_hemisphere_below", "ld12h",
         {"type": "distribution_state", "params": P(axis="hemisphere", key="below", op="gte", value=2)}),
    leaf("accidental_lte", "bj3d",
         {"type": "accidental_score", "params": P(planet="Saturn", op="lte", value=0)}),
    leaf("sect_joy_of_sect_mercury", "ny6h",
         {"type": "sect_joy", "params": P(item="of_sect", planet="Mercury")}),
    leaf("considerations_moon_slow_mean", "sh1d",
         {"type": "considerations", "params": P(item="moon_slow", speedMode="mean")}),
    leaf("dignity_station_orb", "bj3d",
         {"type": "dignity_state", "params": P(planet="Mercury", states=["station"], stationOrb=0.2)}),
    leaf("dispositor_final_is", "sh1d",
         {"type": "dispositor_cycle", "params": P(mode="final_is", planet="Jupiter")}),
    leaf("lifespan_kurios", "bj3d",
         {"type": "lifespan_state", "params": P(item="kurios_is", planet="Sun", method="ptolemy")}),
    leaf("lifespan_oikodespotes", "sh1d",
         {"type": "lifespan_state", "params": P(item="oikodespotes_is", planet="Venus", method="dorotheus")}),
    leaf("edge_high_latitude", "bj3d",
         {"type": "considerations", "params": P(item="sun_above_horizon")},
         {"gpsLat": 69.65, "gpsLon": 18.96, "zone": "+01:00",
          "startDate": "2024/06/01", "endDate": "2024/06/02"}),
    leaf("edge_planetary_hour_polar", "bj3d",
         {"type": "planetary_hour", "params": P(kind="hour_ruler", planet="Sun")},
         {"gpsLat": 78.22, "gpsLon": 15.63, "zone": "+01:00",
          "startDate": "2024/12/20", "endDate": "2024/12/21"}),
]

EXPLAIN_CASES = [
    ("explain_aspect_tree", "bj3d", "2024/03/01 12:00:00",
     {"type": "all", "conditions": [
         {"type": "aspect", "params": P(planetA="Sun", planetB="Moon", angle=0, orb=10)},
         {"type": "in_sign", "params": P(planet="Moon", signs=[0, 1, 2, 3, 4, 5])}]}),
    ("explain_numeric", "bj3d", "2024/03/02 03:00:00",
     {"type": "numeric", "params": P(planet="Moon", field="LongSpeed", op="gt", value=13.0)}),
    ("explain_midpoint", "sh1d", "1987/06/16 01:00:00",
     {"type": "midpoint", "params": P(a="Sun", b="Moon", target={"kind": "planet", "id": "Venus"}, modulus=360, orb=6)}),
    ("explain_point_relation", "bj3d", "2024/03/01 20:00:00",
     {"type": "point_relation", "params": P(planet="Sun", point={"kind": "lot", "id": "fortuna"}, relation="soft")}),
    ("explain_in_house", "bj3d", "2024/03/02 09:00:00",
     {"type": "in_house", "params": P(planet="Sun", houses=[1, 7, 10])}),
    ("explain_reception", "bj3d", "2024/03/01 15:00:00",
     {"type": "reception", "params": P(planetA="Venus", planetB="Saturn")}),
    ("explain_mutual_reception", "sh1d", "1987/06/15 18:00:00",
     {"type": "mutual_reception", "params": P(planetA="Mercury", planetB="Jupiter")}),
    ("explain_rulership", "bj3d", "2024/03/02 12:00:00",
     {"type": "rulership", "params": P(planetA="Saturn", planetB="Venus", mode="rules")}),
    ("explain_dignity_state", "bj3d", "2024/03/01 06:00:00",
     {"type": "dignity_state", "params": P(planet="Moon", states=["retrograde", "fast"], require="any")}),
    ("explain_considerations", "bj3d", "2024/03/02 00:30:00",
     {"type": "considerations", "params": P(item="moon_waxing")}),
    ("explain_besieged", "bj3d", "2024/03/01 12:00:00",
     {"type": "besieged", "params": P(target="Sun", besiegerA="Mars", besiegerB="Saturn")}),
    ("explain_aspect_pattern", "bj3d", "2024/03/01 08:00:00",
     {"type": "aspect_pattern", "params": P(pattern="t_square", orb=8)}),
    ("explain_chart_shape", "sh1d", "1987/06/15 15:00:00",
     {"type": "chart_shape", "params": P(shape="bowl")}),
    ("explain_day_window", "bj3d", "2024/03/01 12:30:00",
     {"type": "day_window", "params": P(**{"from": "09:00", "to": "17:00"})}),
    ("explain_light_dynamics", "bj3d", "2024/03/02 06:00:00",
     {"type": "light_dynamics", "params": P(item="void")}),
    ("explain_royal_attendance", "bj3d", "2024/03/01 12:00:00",
     {"type": "royal_attendance", "params": P(ref="Sun", slot="first_oriental", companion="Venus")}),
    ("explain_sect_joy", "bj3d", "2024/03/01 18:00:00",
     {"type": "sect_joy", "params": P(item="hayyiz", planet="Saturn")}),
    ("explain_degree_state", "bj3d", "2024/03/01 12:00:00",
     {"type": "degree_state", "params": P(planet="Moon", item="mansion", mansion=5)}),
    ("explain_decan_state", "bj3d", "2024/03/01 12:00:00",
     {"type": "decan_state", "params": P(mode="ruler_is", planet="Moon", ruler="Venus")}),
    ("explain_pattern_overview", "bj3d", "2024/03/01 12:00:00",
     {"type": "pattern_overview", "params": P(item="strong_jupiter")}),
    ("explain_dispositor_cycle", "sh1d", "1987/06/15 12:00:00",
     {"type": "dispositor_cycle", "params": P(mode="final_exists")}),
    ("explain_almuten", "bj3d", "2024/03/01 12:00:00",
     {"type": "almuten_is", "params": P(scope="chart", planet="Sun")}),
    ("explain_distribution", "bj3d", "2024/03/01 12:00:00",
     {"type": "distribution_state", "params": P(axis="element", key="Fire", op="max")}),
    ("explain_temperament", "ny6h", "2024/12/21 21:00:00",
     {"type": "temperament", "params": P(kind="temperament", value="Choleric", op="gte", count=2)}),
    ("explain_accidental", "bj3d", "2024/03/01 12:00:00",
     {"type": "accidental_score", "params": P(planet="Moon", op="gte", value=5)}),
    ("explain_classical_pattern", "bj3d", "2024/03/01 12:00:00",
     {"type": "classical_pattern", "params": P(pattern="doryphory")}),
    ("explain_eminence", "bj3d", "2024/03/01 12:00:00",
     {"type": "eminence_level", "params": P(op="gte", value=4)}),
    ("explain_antiscia", "bj3d", "2024/03/01 12:00:00",
     {"type": "antiscia", "params": P(planet="Sun", kind="antiscia", target={"kind": "planet", "id": "Moon"}, orb=2)}),
    ("explain_fixed_star", "bj3d", "2024/03/01 12:00:00",
     {"type": "fixed_star", "params": P(star="Aldebaran", target={"kind": "planet", "id": "Sun"}, orb=2)}),
    ("explain_planetary_hour", "bj3d", "2024/03/01 03:00:00",
     {"type": "planetary_hour", "params": P(kind="hour_ruler", planet="Sun")}),
    ("explain_lifespan", "bj3d", "2024/03/01 12:00:00",
     {"type": "lifespan_state", "params": P(item="hyleg_is", point="sun", method="ptolemy")}),
    ("explain_cusp_state", "bj3d", "2024/03/01 12:00:00",
     {"type": "cusp_state", "params": P(house=1, mode="in_sign", signs=[0, 1, 2, 3, 4, 5])}),
    ("explain_group_tree", "bj3d", "2024/03/02 00:00:00",
     {"type": "xor", "conditions": [
         {"type": "sect_joy", "params": P(item="diurnal")},
         {"type": "any", "conditions": [
             {"type": "in_sign", "params": P(planet="Moon", signs=[0, 1])},
             {"type": "not", "conditions": [
                 {"type": "in_house", "params": P(planet="Sun", houses=[12])}]}]}]}),
    ("explain_sidereal", "bj3d", "2024/03/01 12:00:00",
     {"type": "in_sign", "params": P(planet="Moon", signs=[0, 1, 2, 3, 4, 5])}),
]


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    astropy_root, out_path = sys.argv[1], sys.argv[2]
    engine_file = os.path.join(astropy_root, "astrostudy", "election_scan.py")
    if not os.path.isfile(engine_file):
        raise SystemExit("原版 election_scan.py 未找到: " + engine_file)
    engine_sha = hashlib.sha256(open(engine_file, "rb").read()).hexdigest()
    ext_sha = hashlib.sha256(
        open(os.path.join(astropy_root, "astrostudy", "election_scan_ext.py"), "rb").read()
    ).hexdigest()

    sys.path.insert(0, astropy_root)
    from astrostudy import election_scan  # noqa: E402
    import swisseph  # noqa: E402

    t0 = time.time()
    scan_cases = []
    for case in SCAN_CASES:
        request = case["request"]
        try:
            result = election_scan.scan(dict(request))
            error = None
        except Exception as exc:  # 原版异常冒泡（端点侧归 internal）——记为 exception 供 Rust 对照
            result = None
            error = "%s: %s" % (type(exc).__name__, exc)
        scan_cases.append({
            "name": case["name"],
            "request": round_trip(request),
            "result": round_trip(result),
            "exception": error,
        })

    explain_cases = []
    for name, base, t_text, conditions in EXPLAIN_CASES:
        request = dict(BASES[base])
        request["conditions"] = conditions
        request["t"] = t_text
        try:
            result = election_scan.explain(dict(request))
            error = None
        except Exception as exc:
            result = None
            error = "%s: %s" % (type(exc).__name__, exc)
        explain_cases.append({
            "name": name,
            "request": round_trip(request),
            "result": round_trip(result),
            "exception": error,
        })

    payload = {
        "engine": {
            "source": "astropy/astrostudy/election_scan.py (+ election_scan_cores/ext/kernel)",
            "sha256": engine_sha,
            "extSha256": ext_sha,
            "module": "astrostudy.election_scan",
            "entry": "scan(data) / explain(data) / CONDITION_TYPES / GROUP_TYPES",
            "backendRoute": "/electionscan/scan · /electionscan/conditiontypes · /electionscan/explain "
                            "→ websrv/webelectionscansrv.py ElectionScanSrv",
            "deps": "flatlib-ctrad2 + Swiss Ephemeris (swisseph %s)" % getattr(swisseph, "version", "?"),
            "python": sys.version.split()[0],
        },
        "note": "天星择日扫描三端点由原版 election_scan.py 直执行产出；"
                "Rust 移植见 web/src-tauri/src/election_scan_engine.rs（+ support/leaves/ext_leaves），"
                "逐例逐字段比对见 electionscan_goldens.rs。",
        "roundDigits": ROUND_DIGITS,
        "conditiontypes": round_trip({
            "types": sorted(election_scan.CONDITION_TYPES.keys()),
            "groups": list(election_scan.GROUP_TYPES),
        }),
        "scan": {
            "caseRule": "33 类条件逐一 + 组树嵌套 + 口径变体（恒星/交点/希腊点/界系/三分/轨体系/宫头前移/"
                        "精度/高度）+ 边界与结构化错误",
            "caseCount": len(scan_cases),
            "cases": scan_cases,
        },
        "explain": {
            "caseRule": "单时刻逐叶判读（逐叶「设定 vs 实际」，覆盖全部条件族）",
            "caseCount": len(explain_cases),
            "cases": explain_cases,
        },
    }
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))
    exceptions = sum(1 for c in scan_cases if c["exception"]) + \
        sum(1 for c in explain_cases if c["exception"])
    print("[electionscan-oracle][py] scan %d 例 + explain %d 例（异常 %d 例）→ %s（%.1fs, %.1fMB）" % (
        len(scan_cases), len(explain_cases), exceptions, out_path,
        time.time() - t0, os.path.getsize(out_path) / 1048576.0))
    return 0


if __name__ == "__main__":
    sys.exit(main())

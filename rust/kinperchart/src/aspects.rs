//! flatlib 相位引擎 + `PerChart.getAspects/getImmediateAspects/getSignAspects` 的逐字移植。
//!
//! provenance（行号可复核）：
//! - `flatlib-ctrad2/flatlib/aspects.py`
//!   - `MAX_MINOR_ASP_ORB=3` / `MAX_EXACT_ORB=0.3`
//!   - `_orbList`：`separation = angle.closestdistance(obj1.lon, obj2.lon)`（`angle.py:46` = `znorm(angle2-angle1)`），
//!     `orb = |abs(separation) − asp|`
//!   - `_aspectDictCompute`：主相位按 perObject 轨判 `effOrb(obj1) < orb && effOrb(obj2) < orb → 丢弃`；
//!     次相位（含 45）按 `MAX_MINOR_ASP_ORB`；「只起合相」的体：Pars Fortuna/Purple Clouds/Dark Moon/
//!     North Node/South Node/MoonSun/SaturnMars/JupiterVenus；Syzygy 不起相位。
//!   - `_getActivePassive`：按 `|lonspeed|`（非行星 −1）选 active/passive。
//!   - `_aspectProperties`：`orbDir = sep∓asp`；`|orbDir|<0.3 → EXACT`；否则 active=SEPARATIVE，
//!     行星按 (orbDir>0 && 顺行) 或 (orbDir<0 && 逆行) → APPLICATIVE，留驻 → STATIONARY；
//!     passive=NO_MOVEMENT，仅当两者速度异号时 passive 跟随 active。
//!   - `flatlib/props.py` `object.orb`：Sun15/Moon12/Mercury7/Venus8/Mars8/Jupiter9/Saturn9/
//!     Uranus-Neptune-Pluto-Chiron5/节点12/Pholus-Ceres-Pallas-Juno-Vesta3/其余（虚点·角点·中点·阿拉伯点）0。
//! - `flatlib/tools/chartdynamics.py`
//!   - `validAspects`：`excludeVirtualPnt=True` 时扫描名单 = `LIST_ALL_POINTS_EXCLUDE_VIRTUALPNT`
//!     （仅 10 行星：Sun..Pluto）；否则 `LIST_POINTS_PARS`。
//!   - `aspectsByCat`：逐目标 `aspectType != NO_ASPECT` 才取 `getAspect`，`role=getRole(itemA)`，
//!     `role.inOrb` 才入桶（`Applicative/Separative/Exact/None`），STATIONARY 归 `None`
//!     （`perchart.py:2404-2418` 的 Obvious 规则见 `perchart.py` 侧）。
//!   - `immediateAspects`：`applications = Applicative + Exact(orb≥0)`，各自按 orb 升序，
//!     返回 `(最近分离, 最近入相)`，任一端 None 即整体不入表。
//! - `astrostudy/perchart.py`
//!   - `:2374-2420 getAspects`：候选 = `objlists` + LIST_ANGLES + LIST_PARS + LIST_MIDDLE_POINTS，
//!     跳过 virPoints（`virtualPointReceiveAsp=false` 默认）与阿拉伯点；`asplist = MAJOR_ASPECTS + [45]`；
//!     `Obvious = Exact ∪ {Applicative/Separative/None 中 orb ≤ MAX_MINOR_ASP_ORB}`。
//!   - `:2323-2341 getImmediateAspects`：候选同 `objlists`（去 virPoints），`MAJOR_ASPECTS`。
//!   - `getSignAspects`：候选为七政及非传统盘三王，只为实际存在的行星创建条目；
//!     宫位差 0/2/3/4/6/8/9/10 → 0/60/90/120/180/120/90/60，按 asp 升序排序。
use serde_json::{json, Map, Value};

/// `const.MAJOR_ASPECTS`。
pub const MAJOR_ASPECTS: [f64; 5] = [0.0, 60.0, 90.0, 120.0, 180.0];
/// `aspects.MAX_MINOR_ASP_ORB`。
pub(crate) const MAX_MINOR_ASP_ORB: f64 = 3.0;
/// `aspects.MAX_EXACT_ORB`。
const MAX_EXACT_ORB: f64 = 0.3;
/// `aspects._BY_ASPECT_ORBS`（`aspects.py:50`）：byAspect 轨制的按相位封顶表。
pub(crate) const BY_ASPECT_ORBS: [(i64, f64); 5] =
    [(0, 8.0), (180, 8.0), (90, 8.0), (120, 8.0), (60, 4.0)];
/// `aspects._LUM_BONUS_IDS`（v3.16.0：仅日、月有 `luminaryOrbBonus` 加成，不含无自身轨的 Asc/MC）。
const LUM_BONUS_IDS: [&str; 2] = ["Sun", "Moon"];

const APPLICATIVE: &str = "Applicative";
const SEPARATIVE: &str = "Separative";
const EXACT: &str = "Exact";
const NO_MOVEMENT: &str = "None";
const STATIONARY: &str = "Stationary";

/// `props.object.orb`（逐体容许度，未列者 0）。
fn orb_of(id: &str) -> f64 {
    match id {
        "Sun" => 15.0,
        "Moon" => 12.0,
        "Mercury" => 7.0,
        "Venus" => 8.0,
        "Mars" => 8.0,
        "Jupiter" => 9.0,
        "Saturn" => 9.0,
        "Uranus" | "Neptune" | "Pluto" | "Chiron" => 5.0,
        "North Node" | "South Node" => 12.0,
        "Pholus" | "Ceres" | "Pallas" | "Juno" | "Vesta" => 3.0,
        _ => 0.0,
    }
}

/// `angle.py:46 closestdistance`：`znorm(angle2 - angle1)`（逆时针为正，落 (−180,180]）。
pub fn closest_distance(lon1: f64, lon2: f64) -> f64 {
    let d = (lon2 - lon1).rem_euclid(360.0);
    if d > 180.0 {
        d - 360.0
    } else {
        d
    }
}

/// `const.LIST_SIGNS`（整星座位相判据要按该顺序取序位差）。
const SIGN_NAMES: [&str; 12] = [
    "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius",
    "Capricorn", "Aquarius", "Pisces",
];

/// 请求级相位轨制（`aspects.py:47-70 push_request_orb_policy` 的值化版本）。
///
/// 参考侧是**模块级全局** + push/pop 临界区；Rust 侧改成显式传值，避免跨请求串味。
/// 常量表 `BY_ASPECT_ORBS/LUM_BONUS_IDS/MAX_MINOR_ASP_ORB` 与
/// `xuanyu_western::election_scan_support` 的同名表同源（`aspects.py:37-51`），
/// **只有这一份**语义，别再加第三份同义表。
#[derive(Clone, Copy, Debug)]
pub struct OrbPolicy {
    /// `'perObject'`（默认）/ `'byAspect'` / `'wholeSign'` / `'wholeSignMoiety'`。
    pub mode: &'static str,
    /// `luminaryOrbBonus/100`（出 (0,1) 或非有限归 0）。
    pub lum_bonus: f64,
}

impl Default for OrbPolicy {
    fn default() -> Self {
        OrbPolicy { mode: "perObject", lum_bonus: 0.0 }
    }
}

impl OrbPolicy {
    /// `aspects.py:54-70`：非法 orbSystem 回落 perObject；bonus 非有限或出 0..=1 归零。
    pub fn from_params(params: &Value) -> OrbPolicy {
        let mode = match params.get("orbSystem").and_then(Value::as_str) {
            Some("byAspect") => "byAspect",
            Some("wholeSign") => "wholeSign",
            Some("wholeSignMoiety") => "wholeSignMoiety",
            _ => "perObject",
        };
        let mut bonus = params
            .get("luminaryOrbBonus")
            .and_then(|v| match v {
                Value::Number(n) => n.as_f64(),
                Value::String(s) => s.trim().parse::<f64>().ok(),
                _ => None,
            })
            .unwrap_or(0.0)
            / 100.0;
        if !bonus.is_finite() || !(0.0..=1.0).contains(&bonus) {
            bonus = 0.0;
        }
        OrbPolicy { mode, lum_bonus: bonus }
    }

    /// `aspects.py:83-89 _effOrb`（v3.16.0）：日、月且自身轨 > 0 才按 bonus 放大。
    pub(crate) fn eff_orb(&self, obj: &Obj) -> f64 {
        let o = obj.orb();
        if self.lum_bonus > 0.0 && o > 0.0 && LUM_BONUS_IDS.contains(&obj.id.as_str()) {
            return o * (1.0 + self.lum_bonus);
        }
        o
    }

    /// `aspects.py:92-101 _signDistanceMatches`：星座序距（0..6）×30 == int(asp)。
    fn sign_matches(&self, obj1: &Obj, obj2: &Obj, asp: f64) -> bool {
        let idx = |o: &Obj| SIGN_NAMES.iter().position(|s| *s == o.sign);
        let (Some(s1), Some(s2)) = (idx(obj1), idx(obj2)) else { return false };
        let mut d = (s1 as i64 - s2 as i64).abs() % 12;
        if 12 - d < d {
            d = 12 - d;
        }
        (d as f64) * 30.0 == asp.trunc()
    }
}

/// `LIST_ALL_POINTS_EXCLUDE_VIRTUALPNT`（`excludeVirtualPnt=True` 时的扫描名单）。
pub const SCAN_TRADITIONAL: [&str; 10] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
];

/// 「只起合相」的体（`aspects.py:_aspectDictCompute`）。
fn conjunction_only(id: &str) -> bool {
    matches!(
        id,
        "Pars Fortuna" | "Purple Clouds" | "Dark Moon" | "North Node" | "South Node"
            | "MoonSun" | "SaturnMars" | "JupiterVenus"
    )
}

/// `LIST_VIRTUAL_POINTS`（`perchart.getAspects` 默认跳过）。
fn is_virtual_point(id: &str) -> bool {
    matches!(
        id,
        "Dark Moon" | "Purple Clouds" | "North Node" | "South Node" | "Pars Fortuna"
            | "Syzygy" | "MC" | "IC" | "Asc" | "Desc"
    )
}

#[derive(Clone, Debug)]
pub struct Obj {
    pub id: String,
    pub lon: f64,
    pub sign: String,
    pub signlon: f64,
    pub lonspeed: f64,
    pub kind: String,
    pub orb_override: Option<f64>,
    pub orb_scale: Option<f64>,
}

impl Obj {
    fn is_planet(&self) -> bool {
        self.kind == "Planet"
    }
    fn orb(&self) -> f64 {
        // The four angles are flatlib GenericObjects. Their orb is -1,
        // including when simpleAsp averages the orbs of the two points.
        if matches!(self.id.as_str(), "Asc" | "Desc" | "MC" | "IC") {
            return -1.0;
        }
        self.orb_override.unwrap_or_else(|| orb_of(&self.id) * self.orb_scale.unwrap_or(1.0))
    }
    fn movement(&self) -> &'static str {
        if self.lonspeed.abs() < 0.0003 {
            STATIONARY
        } else if self.lonspeed > 0.0 {
            "Direct"
        } else {
            "Retrograde"
        }
    }
}

/// 从 `chart.objects` 值列表构造 [`Obj`]（供 `enrich_all` 等模块复用）。
pub fn objs_of(list: &[Value]) -> Vec<Obj> {
    objs_from(list)
}

fn objs_from(chart_objects: &[Value]) -> Vec<Obj> {
    chart_objects
        .iter()
        .filter_map(|o| {
            Some(Obj {
                id: o["id"].as_str()?.to_string(),
                lon: o["lon"].as_f64()?,
                sign: o["sign"].as_str()?.to_string(),
                signlon: o["signlon"].as_f64()?,
                lonspeed: o["lonspeed"].as_f64().unwrap_or(0.0),
                kind: o["type"].as_str().unwrap_or("Generic").to_string(),
                // chart.pars uses GenericObject.orb() == -1, independently
                // of Object's per-body overrides and scale. Pars Fortuna in
                // chart.objects is an Object and has its own speed fields.
                orb_override: if o["type"] == "Arabic Part" && o.get("lonspeed").is_none() {
                    Some(-1.0)
                } else { o.get("_orbOverride").and_then(Value::as_f64) },
                orb_scale: o.get("_orbScale").and_then(Value::as_f64),
            })
        })
        .collect()
}

fn find<'a>(objs: &'a [Obj], id: &str) -> Option<&'a Obj> {
    objs.iter().find(|o| o.id == id)
}

/// `_orbList` + `_aspectDictCompute`(`aspects.py:181-245`)：返回 (aspect, orb, separation)。
///
/// 主相位按 `policy.mode` 四档判（默认 perObject = 历史现状），次相位（含 45）按
/// `MAX_MINOR_ASP_ORB` 封顶；「只起合相」的体另判。
fn aspect_dict(obj1: &Obj, obj2: &Obj, asp_list: &[f64], policy: &OrbPolicy) -> Option<(f64, f64, f64)> {
    if obj1.id == obj2.id || obj1.id == "Syzygy" {
        return None;
    }
    let sep = closest_distance(obj1.lon, obj2.lon);
    let abs_sep = sep.abs();
    for &asp in asp_list {
        let orb = (abs_sep - asp).abs();
        if MAJOR_ASPECTS.contains(&asp) {
            match policy.mode {
                // `aspects.py:212-214`：按相位名固定表封顶（合/冲/刑/拱 8°、六合 4°）。
                "byAspect" => {
                    let cap = BY_ASPECT_ORBS
                        .iter()
                        .find(|(a, _)| *a as f64 == asp)
                        .map(|(_, v)| *v)
                        .unwrap_or(MAX_MINOR_ASP_ORB);
                    if cap < orb {
                        continue;
                    }
                }
                // `aspects.py:215-217`：整星座位相（度距不设限）。
                "wholeSign" => {
                    if !policy.sign_matches(obj1, obj2, asp) {
                        continue;
                    }
                }
                // `aspects.py:218-222`：整星座先决 + 两星轨半距和收紧。
                "wholeSignMoiety" => {
                    if !policy.sign_matches(obj1, obj2, asp) {
                        continue;
                    }
                    if (policy.eff_orb(obj1) + policy.eff_orb(obj2)) / 2.0 < orb {
                        continue;
                    }
                }
                // `aspects.py:223-226` perObject：任一星轨覆盖即成相（两者都小于 orb 才丢弃）。
                _ => {
                    if policy.eff_orb(obj1) < orb && policy.eff_orb(obj2) < orb {
                        continue;
                    }
                }
            }
        } else if MAX_MINOR_ASP_ORB < orb {
            continue;
        }
        if conjunction_only(&obj1.id) && asp != 0.0 {
            continue;
        }
        return Some((asp, orb, sep));
    }
    None
}

struct AspProps {
    typ: f64,
    orb: f64,
    active_id: String,
    passive_id: String,
    active_in_orb: bool,
    passive_in_orb: bool,
    active_movement: &'static str,
    passive_movement: &'static str,
}

/// `aspects.getAspect(obj1, obj2, aspList, simpleAsp=false)`。
///
/// `inOrb` 走**有效轨** `_effOrb`（`aspects.py:282-288`）：发光体/四轴按 `luminaryOrbBonus`
/// 放大；`simpleAsp` 时两端都用两轨半距和。
fn get_aspect(obj1: &Obj, obj2: &Obj, asp_list: &[f64], policy: &OrbPolicy, simple_asp: bool) -> AspProps {
    // `_getActivePassive`：|lonspeed| 大者为 active（非行星按 −1）。
    let speed = |o: &Obj| if o.is_planet() { o.lonspeed.abs() } else { -1.0 };
    let (active, passive) = if speed(obj1) > speed(obj2) { (obj1, obj2) } else { (obj2, obj1) };
    let dict = aspect_dict(active, passive, asp_list, policy);
    let (typ, orb, sep) = match dict {
        Some((t, o, s)) => (t, o, s),
        None => return AspProps {
            typ: -1.0,
            orb: 0.0,
            active_id: active.id.clone(),
            passive_id: passive.id.clone(),
            active_in_orb: false,
            passive_in_orb: false,
            active_movement: NO_MOVEMENT,
            passive_movement: NO_MOVEMENT,
        },
    };
    let mut active_in_orb = orb <= policy.eff_orb(active);
    let mut passive_in_orb = orb <= policy.eff_orb(passive);
    let mut active_movement = NO_MOVEMENT;
    let mut passive_movement = NO_MOVEMENT;
    if typ != -1.0 {
        if policy.eff_orb(active) <= 0.0 {
            active_in_orb = false;
        }
        if policy.eff_orb(passive) <= 0.0 {
            passive_in_orb = false;
        }
        if simple_asp {
            let midorb = (policy.eff_orb(active) + policy.eff_orb(passive)) / 2.0;
            active_in_orb = orb <= midorb;
            passive_in_orb = orb <= midorb;
        }
        let orb_dir = if sep >= 0.0 { sep - typ } else { sep + typ };
        if orb_dir.abs() < MAX_EXACT_ORB {
            active_movement = EXACT;
            passive_movement = EXACT;
        } else {
            active_movement = SEPARATIVE;
            if active.is_planet() {
                if (orb_dir > 0.0 && active.movement() == "Direct")
                    || (orb_dir < 0.0 && active.movement() == "Retrograde")
                {
                    active_movement = APPLICATIVE;
                } else if active.movement() == STATIONARY {
                    active_movement = STATIONARY;
                }
            } else {
                active_movement = NO_MOVEMENT;
            }
            passive_movement = NO_MOVEMENT;
            let obj2speed = if passive.is_planet() { passive.lonspeed } else { 0.0 };
            let same_dir = if active.is_planet() {
                active.lonspeed * obj2speed >= 0.0
            } else {
                true
            };
            if !same_dir {
                passive_movement = active_movement;
            }
        }
    }
    AspProps {
        typ,
        orb,
        active_id: active.id.clone(),
        passive_id: passive.id.clone(),
        active_in_orb,
        passive_in_orb,
        active_movement,
        passive_movement,
    }
}

/// `chartdynamics._vocApplying` 用：返回 `(orb.abs(), movement)`（只要求 `asp.exists()` 且 movement 为 Applicative / Exact，不额外卡 `role.inOrb`）。
pub(crate) fn voc_applying_pair(
    obj: &Obj,
    other: &Obj,
    policy: &OrbPolicy,
    simple_asp: bool,
) -> Option<(f64, &'static str)> {
    let props = get_aspect(obj, other, &MAJOR_ASPECTS, policy, simple_asp);
    if props.typ == -1.0 {
        return None;
    }
    let (_, movement) = role_of(&props, &obj.id)?;
    if movement == APPLICATIVE || movement == EXACT {
        Some((props.orb.abs(), movement))
    } else {
        None
    }
}

/// `Aspect.getRole(id)`。
fn role_of(props: &AspProps, id: &str) -> Option<(bool, &'static str)> {
    if props.active_id == id {
        Some((props.active_in_orb, props.active_movement))
    } else if props.passive_id == id {
        Some((props.passive_in_orb, props.passive_movement))
    } else {
        None
    }
}

/// `chartdynamics.LIST_POINTS_PARS`（`chartdynamics.py:18-19`）= `LIST_ALL_POINTS`(27) +
/// `arabicparts.LIST_PARS`(33)；`LIST_ALL_POINTS_EXCLUDE_VIRTUALPNT` 就是前 10 行星。
pub fn scan_list(exclude_virtual: bool) -> Vec<String> {
    const ALL_POINTS: [&str; 27] = [
        "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune",
        "Pluto", "Chiron", "North Node", "South Node", "Syzygy", "Pars Fortuna", "Dark Moon",
        "Purple Clouds", "Pholus", "Ceres", "Pallas", "Juno", "Vesta", "Intp_Apog", "Intp_Perg",
        "MC", "IC", "Asc",
    ];
    // `LIST_ALL_POINTS` 还含 Desc（`const.py:499-512`：Asc/MC/Desc/IC 四角都在里面）。
    const LIST_PARS: [&str; 33] = [
        "Pars Spirit", "Pars Faith", "Pars Substance", "Pars Wedding [Male]",
        "Pars Wedding [Female]", "Pars Sons", "Pars Father", "Pars Mother", "Pars Brothers",
        "Pars Diseases", "Pars Death", "Pars Travel", "Pars Friends", "Pars Enemies",
        "Pars Saturn", "Pars Jupiter", "Pars Mars", "Pars Venus", "Pars Mercury",
        "Pars Horsemanship", "Pars Life", "Pars Radix", "Pars Eros", "Pars Necessity",
        "Pars Courage", "Pars Victory", "Pars Nemesis", "Pars Basis", "Pars Exaltation",
        "Pars Sons Valens", "Pars Daughters", "Pars Praxis", "Pars Wedding Dorothean",
    ];
    if exclude_virtual {
        return SCAN_TRADITIONAL.iter().map(|s| (*s).to_string()).collect();
    }
    let mut out: Vec<String> = Vec::with_capacity(61);
    for id in ALL_POINTS {
        out.push(id.to_string());
    }
    out.push("Desc".to_string());
    for id in LIST_PARS {
        out.push(id.to_string());
    }
    out
}

/// `dynchart.aspectsByCat(ID, aspList, excludeVirtualPnt)`。
/// 与 `dynchart.aspectsByCat` 等价，但**显式给定扫描名单**（Python 的 `validAspects` 名单：
/// `excludeVirtualPnt=True` → `LIST_ALL_POINTS_EXCLUDE_VIRTUALPNT`；`False` → `LIST_POINTS_PARS`，
/// 后者含虚点/角点/阿拉伯点，富化段的 `feral`/`isVOC` 就吃这份名单）。
pub fn aspects_by_cat_scan(
    objs: &[Obj],
    item_a: &str,
    asp_list: &[f64],
    scan: &[String],
    policy: &OrbPolicy,
    simple_asp: bool,
) -> Map<String, Value> {
    let mut res: Map<String, Value> = Map::new();
    for key in [APPLICATIVE, SEPARATIVE, EXACT, NO_MOVEMENT] {
        res.insert(key.to_string(), Value::Array(Vec::new()));
    }
    let Some(a) = find(objs, item_a) else { return res };
    for other_id in scan {
        if other_id == item_a {
            continue;
        }
        let Some(b) = find(objs, other_id) else { continue };
        if aspect_type(a, b, asp_list, policy).is_none() {
            continue;
        }
        let props = get_aspect(a, b, asp_list, policy, simple_asp);
        let Some((in_orb, movement)) = role_of(&props, &a.id) else { continue };
        if !in_orb {
            continue;
        }
        let bucket = if movement == STATIONARY { NO_MOVEMENT } else { movement };
        let entry = json!({ "id": b.id, "asp": props.typ, "orb": props.orb });
        if let Some(Value::Array(list)) = res.get_mut(bucket) {
            list.push(entry);
        } else if let Some(Value::Array(list)) = res.get_mut(NO_MOVEMENT) {
            list.push(entry);
        }
    }
    res
}

/// `dynchart.aspectsByCat(ID, aspList, excludeVirtualPnt)` 的便捷入口：
/// 扫描名单按 `validAspects` 的两档口径现建（**不再硬编码 10 行星**）。
fn aspects_by_cat(
    objs: &[Obj],
    item_a: &str,
    asp_list: &[f64],
    exclude_virtual: bool,
    policy: &OrbPolicy,
    simple_asp: bool,
) -> Map<String, Value> {
    let scan = scan_list(exclude_virtual);
    aspects_by_cat_scan(objs, item_a, asp_list, &scan, policy, simple_asp)
}

fn aspect_type(obj1: &Obj, obj2: &Obj, asp_list: &[f64], policy: &OrbPolicy) -> Option<f64> {
    let speed = |o: &Obj| if o.is_planet() { o.lonspeed.abs() } else { -1.0 };
    let (active, passive) = if speed(obj1) > speed(obj2) { (obj1, obj2) } else { (obj2, obj1) };
    aspect_dict(active, passive, asp_list, policy).map(|(t, _, _)| t)
}

/// flatlib `aspects.isAspecting(obj1, obj2, aspList)`：
/// `_aspectDict(obj1, obj2)` 命中且 `orb < obj1.orb()`（**只比 obj1 的轨**；`receives()` 里 obj1 = 受益星）。
pub fn is_aspecting(obj1: &Obj, obj2: &Obj, asp_list: &[f64], policy: &OrbPolicy) -> bool {
    match aspect_dict(obj1, obj2, asp_list, policy) {
        // `aspects.py:371`：终判用 **obj1 的原始轨**（不是 effOrb）。
        Some((_, orb, _)) => orb < obj1.orb(),
        None => false,
    }
}

/// `perchart.getAspects()`（`normalAsp`）。
///
/// `simple_asp` = 请求的 `simpleAsp`（`perchart.py:938-939`），影响 `inOrb` 判据
/// （`simpleAsp` 时两端都用两轨半距和，`aspects.py:285-288`）。
pub fn get_aspects(
    objs: &[Obj],
    candidates: &[String],
    virtual_point_receive_aspect: bool,
    policy: &OrbPolicy,
    simple_asp: bool,
) -> Value {
    let mut res = Map::new();
    let mut asplist: Vec<f64> = MAJOR_ASPECTS.to_vec();
    asplist.push(45.0);
    let exclude_virtual = !virtual_point_receive_aspect;
    for item_a in candidates {
        if exclude_virtual && is_virtual_point(item_a) {
            continue;
        }
        let Some(a) = find(objs, item_a) else { continue };
        if a.kind == "Arabic Part" {
            continue;
        }
        let mut buckets = aspects_by_cat(objs, item_a, &asplist, exclude_virtual, policy, simple_asp);
        // Obvious = Exact ∪ {Applicative/Separative/None 中 orb ≤ MAX_MINOR_ASP_ORB}（perchart.py:2404-2418）
        let mut obvious: Vec<Value> = Vec::new();
        for bucket in [EXACT, APPLICATIVE, NO_MOVEMENT, SEPARATIVE] {
            if let Some(Value::Array(list)) = buckets.get(bucket) {
                for item in list {
                    let small = bucket == EXACT
                        || item["orb"].as_f64().map(|o| o <= MAX_MINOR_ASP_ORB).unwrap_or(false);
                    if small {
                        obvious.push(item.clone());
                    }
                }
            }
        }
        buckets.insert("Obvious".into(), Value::Array(obvious));
        res.insert(item_a.clone(), Value::Object(buckets));
    }
    Value::Object(res)
}

/// `perchart.getImmediateAspects()`（`immediateAsp`）：候选 21 但只有两端齐全才入表。
pub fn get_immediate_aspects(
    objs: &[Obj],
    candidates: &[String],
    virtual_point_receive_aspect: bool,
    policy: &OrbPolicy,
    simple_asp: bool,
) -> Value {
    let mut res = Map::new();
    let exclude_virtual = !virtual_point_receive_aspect;
    for item_a in candidates {
        if exclude_virtual && is_virtual_point(item_a) {
            continue;
        }
        if find(objs, item_a).is_none() {
            continue;
        }
        let buckets = aspects_by_cat(objs, item_a, &MAJOR_ASPECTS, exclude_virtual, policy, simple_asp);
        let get = |key: &str| buckets.get(key).and_then(Value::as_array).cloned().unwrap_or_default();
        let mut applications: Vec<Value> = get(APPLICATIVE);
        applications.extend(get(EXACT));
        let separations = get(SEPARATIVE);
        let by_orb = |v: &mut Vec<Value>| {
            v.sort_by(|a, b| {
                a["orb"].as_f64().unwrap_or(0.0).total_cmp(&b["orb"].as_f64().unwrap_or(0.0))
            });
        };
        by_orb(&mut applications);
        let mut separations = separations;
        by_orb(&mut separations);
        let (Some(app), Some(sep)) = (applications.first(), separations.first()) else { continue };
        res.insert(item_a.clone(), json!([sep, app]));
    }
    Value::Object(res)
}

/// `perchart.getSignAspects()`（`signAsp`）：只包含盘中行星，按宫位差映射并按 asp 升序。
pub fn get_sign_aspects(objs: &[Obj], tradition: bool) -> Value {
    use crate::dignities::SIGN_LIST as SIGNS;
    let mut planets: Vec<&str> = vec!["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
    if !tradition {
        planets.extend(["Uranus", "Neptune", "Pluto"]);
    }
    let sign_idx = |o: &Obj| SIGNS.iter().position(|s| *s == o.sign);
    let mut res = Map::new();
    for obj_a in &planets {
        let Some(a) = find(objs, obj_a) else { continue };
        let mut list: Vec<Value> = Vec::new();
        if let Some(ia) = sign_idx(a) {
            for obj_b in &planets {
                if obj_a == obj_b {
                    continue;
                }
                let Some(b) = find(objs, obj_b) else { continue };
                let Some(ib) = sign_idx(b) else { continue };
                let mut delta = (ia as i64) - (ib as i64);
                if delta < 0 {
                    delta += 12;
                }
                let asp = match delta {
                    0 => Some(0),
                    2 => Some(60),
                    3 => Some(90),
                    4 => Some(120),
                    6 => Some(180),
                    8 => Some(120),
                    9 => Some(90),
                    10 => Some(60),
                    _ => None,
                };
                if let Some(asp) = asp {
                    list.push(json!({ "asp": asp, "id": obj_b }));
                }
            }
        }
        list.sort_by(|a, b| a["asp"].as_i64().unwrap_or(0).cmp(&b["asp"].as_i64().unwrap_or(0)));
        res.insert((*obj_a).to_string(), Value::Array(list));
    }
    Value::Object(res)
}

/// chart 的 `chart.objects` → `Obj` 列表（供 lib.rs 各 getter 复用）。
pub fn objects_of(chart: &Value) -> Vec<Obj> {
    let mut objects = chart["chart"]["objects"]
        .as_array()
        .map(|list| objs_from(list))
        .unwrap_or_default();
    // flatlib.Chart.get also searches chart.pars. These remain targets when
    // virtualPointReceiveAsp is enabled, even though they have no own buckets.
    if let Some(lots) = chart["lots"].as_array() { objects.extend(objs_from(lots)); }
    objects
}

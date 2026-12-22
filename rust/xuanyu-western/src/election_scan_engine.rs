//! 天星择日·征象搜索引擎（原版 `astropy/astrostudy/election_scan.py` 家族 Rust 移植）。
//!
//! 给定 时间段+地点+盘面口径+条件树，输出「条件树成立的时间区间」列表。
//! 本模块=区间代数 + ScanContext/LightMoment 等效快照 + 条件树编译/求值 + scan/conditiontypes/explain 入口；
//! 逐叶求值器在 `election_scan_leaves.rs`（election_scan.py 16 类）与
//! `election_scan_ext_leaves.rs`（election_scan_ext.py 17 类 + explain 逐叶实测文本）；
//! flatlib/perchart/classical_tables 支撑件在 `election_scan_support.rs`。
//! 区间一律半开 [s, e)；上限：单请求跨度 ≤ 93 天、输出区间 ≤ 600 条（截断置 truncated）。

use crate::astroextra_engine::{py_mod, DignitySet};
use crate::election_scan_support::*;
use xuanyu_ephe as ephemeris;
use ephemeris::{EphemerisSession, SiderealMode, EQUATORIAL, SPEED, SWIEPH};
use serde_json::{json, Value};
use std::cell::{Cell, RefCell};
use std::collections::HashMap;
use std::rc::Rc;

/// 原版引擎源文件 sha256（金标 provenance 钉死；生成脚本记录同一哈希）。
pub const ELECTION_SCAN_ENGINE_SOURCE_SHA256: &str =
    "a6af62202d898f22abb49d62a47a5c4c6baaf3a84da88756bb7caebb3541ae65";
pub const ELECTION_SCAN_EXT_SOURCE_SHA256: &str =
    "30b4f5d30189c18d3e4a6f01909958893fe9971d34c0d7d2dbbb9f1d0e4c12bc";

pub const MAX_SPAN_DAYS: f64 = 93.0;
pub const MAX_INTERVALS: usize = 600;
pub const GROUP_TYPES: [&str; 4] = ["all", "any", "not", "xor"];

/// 条件类型注册表（与 election_scan.CONDITION_TYPES 逐键同构；前端哨兵对表锚点）。
pub const CONDITION_TYPES: [(&str, &str, &[&str]); 33] = [
    ("aspect", "continuous", &["planetA", "planetB", "angle", "orb"]),
    ("in_sign", "continuous", &["planet", "signs"]),
    ("numeric", "continuous", &["planet", "field", "op", "value"]),
    ("midpoint", "continuous", &["a", "b", "target", "modulus", "orb"]),
    ("point_relation", "continuous", &["planet", "point", "relation"]),
    ("in_house", "boolean", &["planet", "houses"]),
    ("reception", "boolean", &["planetA", "planetB"]),
    ("mutual_reception", "boolean", &["planetA", "planetB"]),
    ("rulership", "boolean", &["planetA", "planetB", "mode"]),
    ("dignity_state", "boolean", &["planet", "states"]),
    ("considerations", "boolean", &["item"]),
    ("besieged", "boolean", &["target", "besiegerA", "besiegerB"]),
    ("aspect_pattern", "boolean", &["pattern"]),
    ("chart_shape", "boolean", &["shape"]),
    ("day_window", "generative", &["from", "to"]),
    ("light_dynamics", "boolean", &["item"]),
    ("royal_attendance", "boolean", &["ref", "slot", "companion"]),
    ("sect_joy", "boolean", &["item"]),
    ("degree_state", "boolean", &["planet", "item"]),
    ("decan_state", "boolean", &["mode"]),
    ("pattern_overview", "boolean", &["item"]),
    ("dispositor_cycle", "boolean", &["mode"]),
    ("almuten_is", "boolean", &["scope", "planet"]),
    ("distribution_state", "boolean", &["axis", "key", "op"]),
    ("temperament", "boolean", &["kind", "value"]),
    ("accidental_score", "boolean", &["planet", "op"]),
    ("classical_pattern", "boolean", &["pattern"]),
    ("eminence_level", "boolean", &["op"]),
    ("antiscia", "continuous", &["planet", "kind", "target", "orb"]),
    ("fixed_star", "continuous", &["star", "target", "orb"]),
    ("planetary_hour", "generative", &["kind", "planet"]),
    ("lifespan_state", "boolean", &["item"]),
    ("cusp_state", "continuous", &["house"]),
];

/// 求值期错误：与原版 scan 的两档归并同构
/// （参数类 ValueError/TypeError/KeyError → invalid_conditions；其余（Swiss 等）→ 端点 internal）。
#[derive(Debug, Clone)]
pub enum EvalError {
    Invalid(String),
    Internal(String),
}
impl From<String> for EvalError {
    fn from(value: String) -> Self {
        EvalError::Invalid(value)
    }
}
pub type EResult<T> = Result<T, EvalError>;
pub fn internal<T>(msg: impl Into<String>) -> EResult<T> {
    Err(EvalError::Internal(msg.into()))
}

// ---------------------------------------------------------------------------
// 区间代数（半开 [s, e)，单位=jd）
// ---------------------------------------------------------------------------

pub type Interval = (f64, f64);

/// 排序 + 合并重叠/相邻，返回不相交升序表。
pub fn norm_intervals(ivs: &[Interval]) -> Vec<Interval> {
    let mut sorted: Vec<Interval> = ivs.iter().copied().filter(|(s, e)| e > s).collect();
    sorted.sort_by(|a, b| {
        a.0.partial_cmp(&b.0)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| a.1.partial_cmp(&b.1).unwrap_or(std::cmp::Ordering::Equal))
    });
    let mut out: Vec<Interval> = Vec::new();
    for (s, e) in sorted {
        if let Some(last) = out.last_mut() {
            if s <= last.1 {
                last.1 = last.1.max(e);
                continue;
            }
        }
        out.push((s, e));
    }
    out
}

pub fn iv_and(a: &[Interval], b: &[Interval]) -> Vec<Interval> {
    let (a, b) = (norm_intervals(a), norm_intervals(b));
    let (mut out, mut i, mut j) = (Vec::new(), 0, 0);
    while i < a.len() && j < b.len() {
        let s = a[i].0.max(b[j].0);
        let e = a[i].1.min(b[j].1);
        if e > s {
            out.push((s, e));
        }
        if a[i].1 < b[j].1 {
            i += 1;
        } else {
            j += 1;
        }
    }
    out
}

pub fn iv_or(a: &[Interval], b: &[Interval]) -> Vec<Interval> {
    let mut all = a.to_vec();
    all.extend_from_slice(b);
    norm_intervals(&all)
}

pub fn iv_not(a: &[Interval], domain: Interval) -> Vec<Interval> {
    let (d0, d1) = domain;
    let mut out = Vec::new();
    let mut cur = d0;
    for (lo, hi) in norm_intervals(a) {
        let (s, e) = (lo.max(d0), hi.min(d1));
        if e <= s {
            continue;
        }
        if s > cur {
            out.push((cur, s));
        }
        cur = cur.max(e);
    }
    if cur < d1 {
        out.push((cur, d1));
    }
    out
}

/// 多输入 XOR = 覆盖集数为奇数的区段（扫描线；每个输入集先自归一）。
pub fn iv_xor(sets: &[Vec<Interval>], domain: Interval) -> Vec<Interval> {
    let (d0, d1) = domain;
    let mut events: Vec<(f64, i32)> = Vec::new();
    for ivs in sets {
        for (lo, hi) in norm_intervals(ivs) {
            let (s, e) = (lo.max(d0), hi.min(d1));
            if e > s {
                events.push((s, 1));
                events.push((e, -1));
            }
        }
    }
    if events.is_empty() {
        return Vec::new();
    }
    events.sort_by(|a, b| {
        a.0.partial_cmp(&b.0)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then(a.1.cmp(&b.1))
    });
    let (mut out, mut depth, mut prev) = (Vec::new(), 0i32, None::<f64>);
    for (x, delta) in events {
        if let Some(p) = prev {
            if x > p && depth % 2 == 1 {
                out.push((p, x));
            }
        }
        depth += delta;
        prev = Some(x);
    }
    norm_intervals(&out)
}

/// 扫 [jd0, jd1] 找 f 的符号变化并 60 轮二分；|Δf|<90 防角度 wrap 假变号。
pub fn find_roots_time(f: &dyn Fn(f64) -> f64, jd0: f64, jd1: f64, step: f64) -> Vec<f64> {
    let mut roots = Vec::new();
    let n = (((jd1 - jd0) / step) as i64).max(1);
    let (mut d0, mut f0) = (jd0, f(jd0));
    for i in 1..=n + 1 {
        let d1 = (jd0 + (i as f64) * step).min(jd1);
        if d1 <= d0 {
            break;
        }
        let f1 = f(d1);
        if f0 == 0.0 {
            roots.push(d0);
        } else if f0 * f1 < 0.0 && (f1 - f0).abs() < 90.0 {
            let (mut a, mut b, mut fa) = (d0, d1, f0);
            for _ in 0..60 {
                let mid = 0.5 * (a + b);
                let fm = f(mid);
                if fa * fm <= 0.0 {
                    b = mid;
                } else {
                    a = mid;
                    fa = fm;
                }
            }
            roots.push(0.5 * (a + b));
        }
        d0 = d1;
        f0 = f1;
        if d1 >= jd1 {
            break;
        }
    }
    roots
}

/// g(jd) < 0 的区段（半开）。根=g 的零点 + 窄谷捕捉（粗扫局部极小下凹且 g>0 → 三分收缩）。
pub fn negative_intervals(g: &dyn Fn(f64) -> f64, jd0: f64, jd1: f64, step: f64) -> Vec<Interval> {
    let n = (((jd1 - jd0) / step) as i64).max(1);
    let mut xs: Vec<f64> = (0..=n).map(|i| jd0 + (i as f64) * step).collect();
    if *xs.last().unwrap() < jd1 {
        xs.push(jd1);
    } else {
        *xs.last_mut().unwrap() = jd1;
    }
    let gs: Vec<f64> = xs.iter().map(|x| g(*x)).collect();
    let mut roots: Vec<f64> = Vec::new();
    for i in 0..xs.len() - 1 {
        let (f0, f1) = (gs[i], gs[i + 1]);
        if f0 == 0.0 {
            roots.push(xs[i]);
        } else if f0 * f1 < 0.0 && (f1 - f0).abs() < 90.0 {
            let (mut a, mut b, mut fa) = (xs[i], xs[i + 1], f0);
            for _ in 0..60 {
                let mid = 0.5 * (a + b);
                let fm = g(mid);
                if fa * fm <= 0.0 {
                    b = mid;
                } else {
                    a = mid;
                    fa = fm;
                }
            }
            roots.push(0.5 * (a + b));
        }
    }
    for i in 1..xs.len().saturating_sub(1) {
        if !(gs[i - 1] > gs[i] && gs[i] <= gs[i + 1] && gs[i] > 0.0) {
            continue;
        }
        let (mut a, mut b) = (xs[i - 1], xs[i + 1]);
        while b - a > 1e-4 {
            let m1 = a + (b - a) / 3.0;
            let m2 = b - (b - a) / 3.0;
            if g(m1) <= g(m2) {
                b = m2;
            } else {
                a = m1;
            }
        }
        let tmin = 0.5 * (a + b);
        if g(tmin) < 0.0 {
            let fine_l = ((tmin - xs[i - 1]) / 8.0).max(1e-5);
            let fine_r = ((xs[i + 1] - tmin) / 8.0).max(1e-5);
            roots.extend(find_roots_time(g, xs[i - 1], tmin, fine_l));
            roots.extend(find_roots_time(g, tmin, xs[i + 1], fine_r));
        }
    }
    roots.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let mut pts = vec![jd0];
    pts.extend(roots.into_iter().filter(|r| *r > jd0 && *r < jd1));
    pts.push(jd1);
    let mut out = Vec::new();
    for p in pts.windows(2) {
        if p[1] > p[0] && g(0.5 * (p[0] + p[1])) < 0.0 {
            out.push((p[0], p[1]));
        }
    }
    norm_intervals(&out)
}

/// 布尔谓词翻转点：粗扫相邻异值格 → 二分翻转点。
pub fn find_flips(pred: &dyn Fn(f64) -> bool, jd0: f64, jd1: f64, step: f64, iters: usize) -> Vec<f64> {
    let mut flips = Vec::new();
    let n = (((jd1 - jd0) / step) as i64).max(1);
    let (mut d0, mut p0) = (jd0, pred(jd0));
    for i in 1..=n + 1 {
        let d1 = (jd0 + (i as f64) * step).min(jd1);
        if d1 <= d0 {
            break;
        }
        let p1 = pred(d1);
        if p1 != p0 {
            let (mut a, mut b) = (d0, d1);
            for _ in 0..iters {
                let mid = 0.5 * (a + b);
                if pred(mid) == p0 {
                    a = mid;
                } else {
                    b = mid;
                }
            }
            flips.push(0.5 * (a + b));
        }
        d0 = d1;
        p0 = p1;
        if d1 >= jd1 {
            break;
        }
    }
    flips
}

/// 布尔谓词为真的区段（半开）：翻转点切分 + 中点判真。
pub fn true_intervals(pred: &dyn Fn(f64) -> bool, jd0: f64, jd1: f64, step: f64) -> Vec<Interval> {
    let mut pts = vec![jd0];
    pts.extend(find_flips(pred, jd0, jd1, step, 40));
    pts.push(jd1);
    let mut out = Vec::new();
    for p in pts.windows(2) {
        let (s, e) = (p[0], p[1]);
        if e > s && pred(0.5 * (s + e)) {
            out.push((s, e));
        }
    }
    norm_intervals(&out)
}

// ---------------------------------------------------------------------------
// 时刻快照与请求上下文
// ---------------------------------------------------------------------------

/// ScanContext.eff（古典口径包，与前端 classicalChartGlobals 同名键；缺省用 1647 经典档）。
#[derive(Clone, Debug)]
pub struct Eff {
    pub cazimi_orb: f64,
    pub combust_orb: f64,
    pub under_beams_orb: f64,
    pub voc_mode: Option<String>,
    pub voc_include_outer: bool,
    pub via_combusta_variant: Option<String>,
    pub partile_def: Option<String>,
    pub terms_variant: Option<Value>,
    pub triplicity: Option<Value>,
    pub almuten_trip_mode: String,
    pub sect_buffer: String,
    pub house_advance: f64,
}

#[derive(Clone, Copy, Debug)]
pub struct PlanetRec {
    pub lon: f64,
    pub lat: f64,
    pub lonspeed: f64,
    pub latspeed: f64,
}
#[derive(Clone, Copy, Debug)]
pub struct EquatorialRec {
    pub ra: f64,
    pub decl: f64,
    pub raspeed: f64,
    pub declspeed: f64,
}
#[derive(Clone, Copy, Debug)]
pub struct HorizontalRec {
    pub azimuth: f64,
    pub altitude_true: f64,
    pub altitude_appa: f64,
}

pub struct ElectionContext {
    pub session: EphemerisSession,
    pub zone: String,
    pub lat: f64,
    pub lon: f64,
    pub alt: f64,
    pub hsys_name: String,
    pub hsys_code: u8,
    pub zodiacal: i32,
    pub ayanamsa_key: String,
    pub node_swe: i32,
    pub lot_rev_on: bool,
    pub lot_fortune_variant: String,
    pub hermetic_rev_on: bool,
    pub user_ayan: Option<(f64, f64)>,
    pub eff: Eff,
    /// 请求级界系（perchart.parse_terms_variant 解析后的 0..4；扫描 tv=3 需恒昼表覆盖）。
    pub terms_variant: i64,
    pub dignities: DignitySet,
    pub orb_policy: OrbPolicy,
    pub moments: RefCell<HashMap<u64, Rc<Moment>>>,
    pub ayan_cache: RefCell<HashMap<i64, f64>>,
    pub syzygies: RefCell<Option<Vec<(f64, f64)>>>,
    pub syz_lo: Cell<f64>,
    pub syz_hi: Cell<f64>,
    pub eval_points: Cell<usize>,
}

impl ElectionContext {
    pub fn house_advance(&self) -> f64 {
        // 整宫制（含自定义回退 b'W'）天然豁免=0；其余按请求档（默认 5 传统）。
        if self.hsys_code == b'W' {
            0.0
        } else {
            self.eff.house_advance
        }
    }
    pub fn swe_id(&self, key: &str) -> EResult<i32> {
        if key == "North Node" || key == "South Node" {
            return Ok(self.node_swe);
        }
        match key {
            "Sun" => Ok(0),
            "Moon" => Ok(1),
            "Mercury" => Ok(2),
            "Venus" => Ok(3),
            "Mars" => Ok(4),
            "Jupiter" => Ok(5),
            "Saturn" => Ok(6),
            "Uranus" => Ok(7),
            "Neptune" => Ok(8),
            "Pluto" => Ok(9),
            "Chiron" => Ok(15),
            _ => Err(EvalError::Invalid(format!("unknown body: {}", py_repr(&Value::String(key.to_string()))))),
        }
    }
    /// 恒星制偏移（按整日缓存）。
    pub fn ayanamsa_deg(&self, jd: f64) -> f64 {
        if self.zodiacal == 0 {
            return 0.0;
        }
        let key = py_round(jd) as i64;
        if let Some(v) = self.ayan_cache.borrow().get(&key) {
            return *v;
        }
        let v = if let Some((t0, deg)) = self.user_ayan {
            deg + (50.290966 / 3600.0) * ((jd - t0) / 365.25)
        } else {
            self.session.ayanamsa(jd)
        };
        self.ayan_cache.borrow_mut().insert(key, v);
        v
    }
    /// ≤jd 最近一次朔/望的 (事件jd, 月黄经)；域内事件懒算一次。
    pub fn syzygy_before(&self, jd: f64) -> EResult<(f64, f64)> {
        if self.syzygies.borrow().is_none() {
            let mut events: Vec<(f64, f64)> = Vec::new();
            let mut e = syzygy_jd(&self.session, self.syz_lo.get())
                .map_err(EvalError::Internal)?;
            let mut guard = 0;
            loop {
                let res = self
                    .session
                    .planet(e, 1, SWIEPH | SPEED)
                    .map_err(EvalError::Internal)?;
                events.push((e, norm360(res[0])));
                if e > self.syz_hi.get() {
                    break;
                }
                e = syzygy_jd(&self.session, e + 16.0).map_err(EvalError::Internal)?;
                guard += 1;
                if guard > 64 {
                    break;
                }
            }
            *self.syzygies.borrow_mut() = Some(events);
        }
        let events = self.syzygies.borrow();
        let evs = events.as_ref().unwrap();
        let (mut lo, mut hi) = (0i64, evs.len() as i64 - 1);
        let mut best = evs[0];
        while lo <= hi {
            let mid = (lo + hi) / 2;
            if evs[mid as usize].0 <= jd {
                best = evs[mid as usize];
                lo = mid + 1;
            } else {
                hi = mid - 1;
            }
        }
        Ok(best)
    }
    pub fn moment(self: &Rc<Self>, jd: f64) -> EResult<Rc<Moment>> {
        let key = jd.to_bits();
        if let Some(m) = self.moments.borrow().get(&key) {
            return Ok(m.clone());
        }
        let moment = Rc::new(Moment {
            jd,
            ctx: self.clone(),
            pl: RefCell::new(HashMap::new()),
            eq: RefCell::new(HashMap::new()),
            hor: RefCell::new(HashMap::new()),
            houses: RefCell::new(None),
            obl: Cell::new(None),
            lots: RefCell::new(HashMap::new()),
            chart: RefCell::new(None),
            ext: RefCell::new(HashMap::new()),
        });
        self.moments.borrow_mut().insert(key, moment.clone());
        self.eval_points.set(self.eval_points.get() + 1);
        Ok(moment)
    }
}

/// 请求级快照环拆除器：`ElectionContext.moments`（强 Rc）与 `Moment.ctx`（强 Rc）互持构成
/// 引用环——请求结束若不拆环，会话（含瑞士星历全局锁）永不释放，后续请求/用例将互锁。
/// 本守卫在 scan/explain 的**任何**返回路径上清空 moments 表以断环（结果值不引用 Moment）。
pub struct CycleBreaker<'a>(&'a ElectionContext);
impl Drop for CycleBreaker<'_> {
    fn drop(&mut self) {
        self.0.moments.borrow_mut().clear();
    }
}

/// 单时刻惰性快照：只算被条件树问到的量，一次算好全叶子共享。
pub struct Moment {
    pub jd: f64,
    pub ctx: Rc<ElectionContext>,
    pl: RefCell<HashMap<String, PlanetRec>>,
    eq: RefCell<HashMap<String, EquatorialRec>>,
    hor: RefCell<HashMap<String, HorizontalRec>>,
    houses: RefCell<Option<([f64; 12], [f64; 10])>>,
    obl: Cell<Option<f64>>,
    lots: RefCell<HashMap<String, f64>>,
    chart: RefCell<Option<Option<Rc<FlatChart>>>>,
    pub ext: RefCell<HashMap<String, Rc<SevenSnapshot>>>,
}

impl Moment {
    pub fn planet(&self, key: &str) -> EResult<PlanetRec> {
        if let Some(rec) = self.pl.borrow().get(key) {
            return Ok(*rec);
        }
        let rec = if key == "South Node" {
            let n = self.planet("North Node")?;
            PlanetRec { lon: norm360(n.lon + 180.0), lat: -n.lat, lonspeed: n.lonspeed, latspeed: -n.latspeed }
        } else {
            let id = self.ctx.swe_id(key)?;
            let res = self
                .ctx
                .session
                .planet(self.jd, id, SWIEPH | SPEED)
                .map_err(EvalError::Internal)?;
            PlanetRec { lon: norm360(res[0]), lat: res[1], lonspeed: res[3], latspeed: res[4] }
        };
        self.pl.borrow_mut().insert(key.to_string(), rec);
        Ok(rec)
    }
    pub fn lon(&self, key: &str) -> EResult<f64> {
        Ok(self.planet(key)?.lon)
    }
    pub fn lonspeed(&self, key: &str) -> EResult<f64> {
        Ok(self.planet(key)?.lonspeed)
    }
    pub fn equatorial(&self, key: &str) -> EResult<EquatorialRec> {
        if let Some(rec) = self.eq.borrow().get(key) {
            return Ok(*rec);
        }
        let rec = if key == "South Node" {
            let n = self.equatorial("North Node")?;
            EquatorialRec { ra: norm360(n.ra + 180.0), decl: -n.decl, raspeed: n.raspeed, declspeed: -n.declspeed }
        } else {
            let id = self.ctx.swe_id(key)?;
            let res = self
                .ctx
                .session
                .planet(self.jd, id, SWIEPH | SPEED | EQUATORIAL)
                .map_err(EvalError::Internal)?;
            EquatorialRec { ra: norm360(res[0]), decl: res[1], raspeed: res[3], declspeed: res[4] }
        };
        self.eq.borrow_mut().insert(key.to_string(), rec);
        Ok(rec)
    }
    pub fn horizontal(&self, key: &str) -> EResult<HorizontalRec> {
        if let Some(rec) = self.hor.borrow().get(key) {
            return Ok(*rec);
        }
        let p = self.planet(key)?;
        let res = self.ctx.session.horizontal_qizheng_election(
            self.jd, self.ctx.lon, self.ctx.lat, self.ctx.alt, p.lon, p.lat,
        );
        let rec = HorizontalRec { azimuth: res[0], altitude_true: res[1], altitude_appa: res[2] };
        self.hor.borrow_mut().insert(key.to_string(), rec);
        Ok(rec)
    }
    /// 宫位（极区兜底 Porphyry 由 session.houses 内建，同主排盘策略）。
    pub fn houses(&self) -> EResult<([f64; 12], [f64; 10])> {
        if let Some(v) = *self.houses.borrow() {
            return Ok(v);
        }
        let house = self
            .ctx
            .session
            .houses(self.jd, self.ctx.lat, self.ctx.lon, self.ctx.hsys_code, 0)
            .map_err(EvalError::Internal)?;
        let mut cusps = [0.0f64; 12];
        let mut angles = [0.0f64; 10];
        for (i, c) in house.cusps.iter().enumerate() {
            cusps[i] = norm360(*c);
        }
        for (i, a) in house.angles.iter().enumerate() {
            angles[i] = norm360(*a);
        }
        *self.houses.borrow_mut() = Some((cusps, angles));
        Ok((cusps, angles))
    }
    pub fn asc(&self) -> EResult<f64> {
        Ok(self.houses()?.1[0])
    }
    pub fn mc(&self) -> EResult<f64> {
        Ok(self.houses()?.1[1])
    }
    pub fn obliquity(&self) -> EResult<f64> {
        if let Some(v) = self.obl.get() {
            return Ok(v);
        }
        let res = self
            .ctx
            .session
            .planet(self.jd, -1, SWIEPH)
            .map_err(EvalError::Internal)?;
        self.obl.set(Some(res[0]));
        Ok(res[0])
    }
    /// 昼夜（宗派单源）：纯几何地平 altitudeTrue(Sun)>0；buffer='ptolemy5' 复刻 perchart 分段缓冲。
    pub fn is_diurnal(&self, buffer: &str) -> EResult<bool> {
        let base = self.horizontal("Sun")?.altitude_true > 0.0;
        if base || buffer != "ptolemy5" {
            return Ok(base);
        }
        let d = wrap180(self.lon("Sun")? - self.asc()?).abs();
        Ok(d <= 5.0)
    }
    /// 阿拉伯点（arabicparts.partLon 逐字 + 请求级 lot 变体）。
    pub fn lot_lon(&self, key: &str) -> EResult<f64> {
        if let Some(v) = self.lots.borrow().get(key) {
            return Ok(*v);
        }
        let sun = self.lon("Sun")?;
        let moon = self.lon("Moon")?;
        let asc = self.asc()?;
        let diurnal = self.is_diurnal("geo")?;
        let ctx = &self.ctx;
        let v = match key {
            "fortuna" => {
                let mut use_day = diurnal;
                if !ctx.lot_rev_on {
                    use_day = true;
                } else if ctx.lot_fortune_variant == "moonAboveNight" {
                    if let Ok(hor) = self.horizontal("Moon") {
                        if hor.altitude_true > 0.0 {
                            use_day = false;
                        }
                    }
                }
                if use_day {
                    norm360(asc + moon - sun)
                } else {
                    norm360(asc + sun - moon)
                }
            }
            "spirit" => {
                let use_day = diurnal || (!ctx.hermetic_rev_on);
                if use_day {
                    norm360(asc + sun - moon)
                } else {
                    norm360(asc + moon - sun)
                }
            }
            "basis" => {
                let f = self.lot_lon("fortuna")?;
                let s = self.lot_lon("spirit")?;
                let arc = py_mod(s - f, 360.0);
                let arc = arc.min(360.0 - arc);
                norm360(asc + arc)
            }
            "exaltation" => {
                if diurnal {
                    norm360(asc + 19.0 - sun)
                } else {
                    norm360(asc + 33.0 - moon)
                }
            }
            other => return Err(EvalError::Invalid(format!("unknown lot: {other:?}"))),
        };
        self.lots.borrow_mut().insert(key.to_string(), v);
        Ok(v)
    }
    /// 整宫宫位（恒星制下星与 ASC 同减 ayanamsa，座差恒等）。
    pub fn whole_sign_house(&self, key: &str) -> EResult<i64> {
        let off = self.ctx.ayanamsa_deg(self.jd);
        let p_sign = (norm360(self.lon(key)? - off) / 30.0).floor() as i64;
        let a_sign = (norm360(self.asc()? - off) / 30.0).floor() as i64;
        Ok(((p_sign - a_sign) % 12 + 12) % 12 + 1)
    }
    pub fn syzygy_lon(&self) -> EResult<f64> {
        Ok(self.ctx.syzygy_before(self.jd)?.1)
    }
    /// flatlib Chart（仅 reception/mutual/voc/temperament 类判定用；秒级截断同原版）。
    pub fn flat_chart(&self) -> EResult<Rc<FlatChart>> {
        if let Some(cached) = self.chart.borrow().as_ref() {
            return match cached {
                Some(chart) => Ok(chart.clone()),
                None => internal("flatlib chart unavailable for this moment"),
            };
        }
        let ayan = if self.ctx.zodiacal != 0 { self.ctx.ayanamsa_deg(self.jd) } else { 0.0 };
        let rec = date_time_from_jd(self.jd, &self.ctx.zone);
        let jd = flatlib_jd(&rec.date, &rec.time, &self.ctx.zone)
            .ok_or_else(|| EvalError::Invalid("flatchart datetime invalid".to_string()))?;
        let chart = build_flat_chart(
            &self.ctx.session,
            jd,
            self.ctx.lat,
            self.ctx.lon,
            &self.ctx.hsys_name,
            self.ctx.hsys_code,
            ayan,
        )
        .map_err(EvalError::Internal)?;
        let rc = Rc::new(chart);
        *self.chart.borrow_mut() = Some(Some(rc.clone()));
        Ok(rc)
    }
}

// ---------------------------------------------------------------------------
// 条件树编译/求值
// ---------------------------------------------------------------------------

pub fn validate_tree(node: &Value) -> EResult<()> {
    let Some(obj) = node.as_object() else {
        return Err(EvalError::Invalid("condition node must be an object".into()));
    };
    let t = obj.get("type").and_then(Value::as_str).unwrap_or("");
    if GROUP_TYPES.contains(&t) {
        let subs = obj.get("conditions").and_then(Value::as_array);
        let Some(subs) = subs.filter(|v| !v.is_empty()) else {
            return Err(EvalError::Invalid(format!("group {} needs non-empty conditions", py_repr(&Value::String(t.to_string())))));
        };
        if t == "not" && subs.len() != 1 {
            return Err(EvalError::Invalid("not group takes exactly one child".into()));
        }
        for c in subs {
            validate_tree(c)?;
        }
        return Ok(());
    }
    let Some(spec) = CONDITION_TYPES.iter().find(|(key, _, _)| *key == t) else {
        return Err(EvalError::Invalid(format!("unknown condition type: {}", py_repr(&Value::String(t.to_string())))));
    };
    let empty = Value::Null;
    let params = obj.get("params").unwrap_or(&empty);
    for key in spec.2 {
        if params.get(*key).is_none() {
            return Err(EvalError::Invalid(format!(
                "condition {} missing param {}",
                py_repr(&Value::String(t.to_string())),
                py_repr(&Value::String(key.to_string()))
            )));
        }
    }
    Ok(())
}

pub fn eval_node(
    ctx: &Rc<ElectionContext>,
    node: &Value,
    domain: Interval,
) -> EResult<Vec<Interval>> {
    let t = node.get("type").and_then(Value::as_str).unwrap_or("");
    if GROUP_TYPES.contains(&t) {
        let subs: Vec<&Value> = node
            .get("conditions")
            .and_then(Value::as_array)
            .map(|v| v.iter().collect())
            .unwrap_or_default();
        match t {
            "all" => {
                let mut acc: Option<Vec<Interval>> = None;
                for c in subs {
                    let ivs = eval_node(ctx, c, domain)?;
                    acc = Some(match acc {
                        Some(prev) => iv_and(&prev, &ivs),
                        None => ivs,
                    });
                    if acc.as_ref().is_some_and(Vec::is_empty) {
                        return Ok(Vec::new());
                    }
                }
                Ok(acc.unwrap_or_default())
            }
            "any" => {
                let mut acc = Vec::new();
                for c in subs {
                    acc = iv_or(&acc, &eval_node(ctx, c, domain)?);
                }
                Ok(acc)
            }
            "not" => {
                if subs.is_empty() {
                    return Err(EvalError::Invalid("not group takes exactly one child".into()));
                }
                Ok(iv_not(&eval_node(ctx, subs[0], domain)?, domain))
            }
            "xor" => {
                let mut sets = Vec::new();
                for c in subs {
                    sets.push(eval_node(ctx, c, domain)?);
                }
                Ok(iv_xor(&sets, domain))
            }
            other => Err(EvalError::Invalid(format!("unknown group type: {other:?}"))),
        }
    } else {
        let empty = Value::Null;
        let params = node.get("params").unwrap_or(&empty);
        crate::election_scan_leaves::eval_leaf(ctx, t, params, domain)
    }
}

// ---------------------------------------------------------------------------
// 入口：scan / conditiontypes / explain
// ---------------------------------------------------------------------------

/// 条件类型表（GET 自检口）。
pub fn conditiontypes() -> Value {
    let mut types: Vec<&str> = CONDITION_TYPES.iter().map(|(k, _, _)| *k).collect();
    types.sort_unstable();
    json!({
        "types": types,
        "groups": GROUP_TYPES,
    })
}

/// 请求级古典临界区 key（perchart push/pop 的等价：termsVariant/triplicity 以 eff 优先）。
fn classical_request(data: &Value, eff: &Eff) -> Value {
    let mut cls = data.clone();
    if let Some(map) = cls.as_object_mut() {
        if let Some(tv) = &eff.terms_variant {
            map.insert("termsVariant".into(), tv.clone());
        }
        if let Some(tp) = &eff.triplicity {
            map.insert("triplicity".into(), tp.clone());
        }
    }
    cls
}

/// `websrv._guards.validate_geo` 等效：非法返回结构化错误。
fn validate_geo(data: &Value) -> Option<Value> {
    let parse_num = |key: &str| -> Option<f64> {
        match data.get(key) {
            Some(Value::Number(n)) => n.as_f64(),
            Some(Value::String(s)) => s.trim().parse().ok(),
            _ => None,
        }
    };
    if let Some(lat) = parse_num("gpsLat") {
        if !(-90.0..=90.0).contains(&lat) {
            return Some(json!({"err": "invalid_coordinates",
                "detail": format!("gpsLat must be within [-90, 90], got {}", py_float_repr(lat))}));
        }
    }
    if let Some(lon) = parse_num("gpsLon") {
        if !(-180.0..=180.0).contains(&lon) {
            return Some(json!({"err": "invalid_coordinates",
                "detail": format!("gpsLon must be within [-180, 180], got {}", py_float_repr(lon))}));
        }
    }
    for (key, lo, hi) in [("lat", -90.0, 90.0), ("lon", -180.0, 180.0)] {
        let raw = data.get(key);
        if raw.is_none() || raw == Some(&Value::Null) || raw.and_then(Value::as_str) == Some("") {
            continue;
        }
        let raw_value = raw.unwrap();
        let Some(val) = geopos_to_float(raw_value) else {
            return Some(json!({"err": "invalid_coordinates",
                "detail": format!("{key} is not a parsable coordinate: {}", py_repr(raw_value))}));
        };
        if val < lo || val > hi {
            return Some(json!({"err": "invalid_coordinates",
                "detail": format!("{key} must be within [{lo}, {hi}], got {}", py_float_repr(val))}));
        }
    }
    None
}

/// flatlib `geopos.toFloat`（十进制串/DMS 串/数值；'121e30' 不误入科学计数）。
fn geopos_to_float(value: &Value) -> Option<f64> {
    match value {
        Value::Number(n) => n.as_f64(),
        Value::String(text) => {
            let stripped = text.trim().to_string();
            let is_plain_decimal = {
                let bytes = stripped.as_bytes();
                let mut ok = !bytes.is_empty();
                let mut start = 0;
                if ok && (bytes[0] == b'+' || bytes[0] == b'-') {
                    start = 1;
                }
                let body = &stripped[start..];
                let mut digits = 0;
                let mut dots = 0;
                for ch in body.chars() {
                    if ch.is_ascii_digit() {
                        digits += 1;
                    } else if ch == '.' && dots == 0 {
                        dots += 1;
                    } else {
                        ok = false;
                        break;
                    }
                }
                ok && digits > 0 && !body.is_empty()
            };
            if is_plain_decimal {
                return stripped.parse().ok();
            }
            // 十进制+尾随方向字符（'26.07N' / '26N' / '121.5e'）。
            let upper = stripped.to_uppercase();
            if upper.len() >= 2 {
                let last = upper.chars().last().unwrap();
                if ['N', 'S', 'E', 'W'].contains(&last) {
                    let head = &upper[..upper.len() - 1];
                    if !head.is_empty() && head.chars().all(|c| c.is_ascii_digit() || c == '.') {
                        let sign = if last == 'S' || last == 'W' { -1.0 } else { 1.0 };
                        if let Ok(v) = head.parse::<f64>() {
                            return Some(sign * v);
                        }
                    }
                }
            }
            // DMS 串（'39n54' → '+39:54' → slistFloat）。
            for (ch, sign) in [('N', 1.0), ('S', -1.0), ('E', 1.0), ('W', -1.0)] {
                if upper.contains(ch) {
                    let replaced = upper.replace(ch, ":");
                    let parts: Vec<&str> = replaced.split(':').collect();
                    let mut values = [0.0f64; 4];
                    for (i, part) in parts.iter().take(4).enumerate() {
                        let v: f64 = part.trim().parse().ok()?;
                        values[i] = v.abs() * sign;
                    }
                    let value = values[0] + values[1] / 60.0 + values[2] / 3600.0 + values[3] / 216000.0;
                    return Some(value);
                }
            }
            None
        }
        _ => None,
    }
}

/// `_hsys_code`：hsys 入参必须是整数下标（非法直接抛 —— 不静默回落）。
fn hsys_code(data: &Value) -> EResult<(String, u8)> {
    let raw = data.get("hsys").cloned().unwrap_or(json!(0));
    let idx = match &raw {
        Value::Number(n) if n.as_i64().is_some() => n.as_i64().unwrap(),
        _ => {
            return Err(EvalError::Invalid(format!(
                "hsys must be an integer index, got {}",
                py_repr(&raw)
            )))
        }
    };
    // perchart.hsys[] 0..24（序与主排盘一致）。
    let name = match idx {
        0 => "Whole Sign",
        1 => "Alcabitius",
        2 => "Regiomontanus",
        3 => "Placidus",
        4 => "Koch",
        5 => "Vehlow Equal",
        6 => "Polich/Page",
        7 => "Sripati",
        8 => "Whole Sign", // 自定义回退：福点整宫族按整宫口径
        9 => "Porphyrius",
        10 => "Campanus",
        11 => "Equal",
        12 => "Equal MC",
        13 => "Meridian",
        14 => "Azimuthal",
        15 => "Morinus",
        16 => "Carter Poli-Equatorial",
        17 => "Sunshine",
        18 => "Sunshine Alt",
        19 => "Krusinski",
        20 => "Pullen SD",
        21 => "Pullen SR",
        22 => "APC",
        23 => "Savard-A",
        24 => "Whole Sign", // 自定义回退：福点整宫
        other => return Err(EvalError::Invalid(format!("hsys index out of range: {other}"))),
    };
    let code = match name {
        "Placidus" => b'P',
        "Koch" => b'K',
        "Porphyrius" => b'O',
        "Regiomontanus" => b'R',
        "Campanus" => b'C',
        "Equal" => b'A',
        "Equal 2" => b'E',
        "Vehlow Equal" => b'V',
        "Whole Sign" => b'W',
        "Meridian" => b'X',
        "Azimuthal" => b'H',
        "Polich/Page" => b'T',
        "Alcabitius" => b'B',
        "Sripati" => b'S',
        "Morinus" => b'M',
        "Equal MC" => b'D',
        "Carter Poli-Equatorial" => b'F',
        "Sunshine" => b'I',
        "Sunshine Alt" => b'i',
        "Krusinski" => b'U',
        "Pullen SD" => b'L',
        "Pullen SR" => b'Q',
        "APC" => b'Y',
        "Savard-A" => b'J',
        _ => b'W',
    };
    Ok((name.to_string(), code))
}

fn parse_house_advance(v: Option<&Value>) -> f64 {
    let n = v.and_then(|x| match x {
        Value::Number(n) => n.as_f64(),
        Value::String(s) => s.trim().parse().ok(),
        _ => None,
    });
    match n {
        Some(n) if [0.0, 1.0, 3.0, 5.0].contains(&n) => n,
        _ => 5.0,
    }
}

fn truthy_not_zero(v: Option<&Value>, default: bool) -> bool {
    match v {
        None | Some(Value::Null) => default,
        Some(Value::Bool(b)) => *b,
        Some(Value::Number(n)) => n.as_f64().map(|x| x != 0.0).unwrap_or(default),
        Some(Value::String(s)) => !matches!(s.as_str(), "0" | "false" | "False"),
        Some(Value::Array(a)) => !a.is_empty(),
        Some(Value::Object(o)) => !o.is_empty(),
    }
}

/// `ScanContext(data)` 等效构造。
pub fn new_context(data: &Value) -> EResult<Rc<ElectionContext>> {
    let num = |key: &str| -> EResult<f64> {
        data.get(key)
            .and_then(|v| match v {
                Value::Number(n) => n.as_f64(),
                Value::String(s) => s.trim().parse::<f64>().ok(),
                _ => None,
            })
            .ok_or_else(|| EvalError::Invalid(format!("missing numeric {key}")))
    };
    let zone = data.get("zone").and_then(Value::as_str).unwrap_or("+08:00").to_string();
    let lat = num("gpsLat")?;
    let lon = num("gpsLon")?;
    let alt = match data.get("height") {
        None | Some(Value::Null) => 0.0,
        Some(_) => num("height")?,
    };
    let (hsys_name, hsys_code) = hsys_code(data)?;
    let zodiacal = data
        .get("zodiacal")
        .and_then(|v| match v {
            Value::Number(n) => n.as_i64(),
            Value::String(s) => s.trim().parse::<i64>().ok(),
            Value::Bool(b) => Some(*b as i64),
            _ => None,
        })
        .unwrap_or(0) as i32;
    let ayanamsa_key = data
        .get("siderealAyanamsa")
        .or_else(|| data.get("ayanamsa"))
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    // normalize_ayanamsa 等效（未知/空 → lahiri；'user' 不在表内 → lahiri）。
    let resolved = normalize_ayanamsa_mode(&ayanamsa_key);
    let node_type = data
        .get("westNodeType")
        .or_else(|| data.get("nodeType"))
        .and_then(Value::as_str)
        .unwrap_or("mean")
        .to_lowercase();
    let node_swe = if node_type == "true" { 11 } else { 10 };
    let lot_rev_on = truthy_not_zero(data.get("lotReversal"), true);
    let lot_fortune_variant = data
        .get("lotFortuneVariant")
        .and_then(Value::as_str)
        .unwrap_or("standard")
        .to_string();
    let hermetic_rev_on = truthy_not_zero(data.get("hermeticLotsReversal"), true);
    let mut user_ayan = None;
    if ayanamsa_key.trim().to_lowercase() == "user" {
        let t0 = data.get("userAyanT0").and_then(|v| match v {
            Value::Number(n) => n.as_f64(),
            Value::String(s) => s.trim().parse().ok(),
            _ => None,
        });
        let deg = data.get("userAyanDeg").and_then(|v| match v {
            Value::Number(n) => n.as_f64(),
            Value::String(s) => s.trim().parse().ok(),
            _ => None,
        });
        if let (Some(t0), Some(deg)) = (t0, deg) {
            if t0 > 0.0 {
                user_ayan = Some((t0, deg));
            }
        }
    }
    let eff = Eff {
        cazimi_orb: num_or(data, "cazimiOrb", 17.0 / 60.0),
        combust_orb: num_or(data, "combustOrb", 8.5),
        under_beams_orb: num_or(data, "underBeamsOrb", 17.0),
        voc_mode: data.get("vocMode").and_then(Value::as_str).map(str::to_string),
        voc_include_outer: data.get("vocIncludeOuter").map(|v| truthy_not_zero(Some(v), false)).unwrap_or(false),
        via_combusta_variant: data.get("viaCombustaVariant").and_then(Value::as_str).map(str::to_string),
        partile_def: data.get("partileDef").and_then(Value::as_str).map(str::to_string),
        terms_variant: data.get("termsVariant").cloned(),
        triplicity: data.get("triplicity").cloned(),
        almuten_trip_mode: data.get("almutenTripMode").and_then(Value::as_str).unwrap_or("all").to_string(),
        sect_buffer: data.get("sectBuffer").and_then(Value::as_str).unwrap_or("geo").to_string(),
        house_advance: parse_house_advance(data.get("houseCuspAdvance")),
    };
    let cls_req = classical_request(data, &eff);
    // DignitySet：scan 路径推的是请求级「昼向主表」（perchart setupPlanets 的夜盘换表对扫描不生效），
    // 故 is_diurnal 恒取 true —— tv=3 恒迦勒底昼表、tv=4 恒自定义昼表、水象变体恒昼表，逐字同原版扫描。
    let terms_variant = match cls_req.get("termsVariant") {
        Some(Value::Number(n)) => n.as_i64().unwrap_or(0),
        Some(Value::String(text)) => text.trim().parse::<i64>().unwrap_or(0),
        _ => 0,
    };
    let dignities = DignitySet::new(&cls_req, true).map_err(EvalError::Invalid)?;
    let orb_policy = OrbPolicy::from_request(data);
    let session = EphemerisSession::new(Some(resolved)).map_err(EvalError::Internal)?;
    Ok(Rc::new(ElectionContext {
        session,
        zone,
        lat,
        lon,
        alt,
        hsys_name,
        hsys_code,
        zodiacal,
        ayanamsa_key,
        node_swe,
        lot_rev_on,
        lot_fortune_variant,
        hermetic_rev_on,
        user_ayan,
        eff,
        terms_variant,
        dignities,
        orb_policy,
        moments: RefCell::new(HashMap::new()),
        ayan_cache: RefCell::new(HashMap::new()),
        syzygies: RefCell::new(None),
        syz_lo: Cell::new(0.0),
        syz_hi: Cell::new(0.0),
        eval_points: Cell::new(0),
    }))
}

fn num_or(data: &Value, key: &str, default: f64) -> f64 {
    data.get(key)
        .and_then(|v| match v {
            Value::Number(n) => n.as_f64(),
            Value::String(s) => s.trim().parse::<f64>().ok(),
            _ => None,
        })
        .unwrap_or(default)
}

/// `normalize_ayanamsa` 等效映射（key → Swiss SIDM 整数；未知 → lahiri=1）。
fn normalize_ayanamsa_mode(key: &str) -> SiderealMode {
    let k = key.trim().to_lowercase();
    let aliased = match k.as_str() {
        "chitrapaksha" => "lahiri",
        "kp" => "krishnamurti",
        "krishnamurti-vp291" | "senthilathiban" => "krishnamurti_vp291",
        "truecitra" | "true-citra" => "true_citra",
        "truerevati" | "true-revati" => "true_revati",
        "fagan" | "fagan-bradley" => "fagan_bradley",
        "icrc" | "lahiri-icrc" => "lahiri_icrc",
        "pushya" | "pushya_paksha" => "true_pushya",
        "chandrahari" | "chandra_hari" => "true_mula",
        "sheoran" => "true_sheoran",
        "bhasin" => "jn_bhasin",
        "wilhelm" | "galactic" => "galcent_mula_wilhelm",
        "galactic_center" => "galcent_0sag",
        other => other,
    };
    let index = xuanyu_ephe::chart_parameters::AYANAMSA_KEYS
        .iter()
        .position(|item| *item == aliased)
        .unwrap_or(1);
    SiderealMode { mode: index as i32, t0: 0.0, ayan_t0: 0.0 }
}

/// Python `int(text)`（错误文案与 CPython 逐字同款）。
fn py_int(text: &str) -> Result<i64, String> {
    text.trim()
        .parse::<i64>()
        .map_err(|_| format!("invalid literal for int() with base 10: '{text}'"))
}

// Python evaluates int(data.get('ad') or 1) before its range/time guard.
// A truthy malformed era must escape as an internal error, not become AD.
fn source_ad(data: &Value) -> Result<i64, Value> {
    let invalid = || internal_error("invalid ad".into());
    match data.get("ad") {
        None | Some(Value::Null) | Some(Value::Bool(false)) => Ok(1),
        Some(Value::Bool(true)) => Ok(1),
        Some(Value::Number(n)) if n.as_f64() == Some(0.0) => Ok(1),
        Some(Value::Number(n)) => n.as_i64().or_else(|| n.as_f64().map(|v| v as i64)).ok_or_else(invalid),
        Some(Value::String(s)) if s.is_empty() => Ok(1),
        Some(Value::String(s)) => py_int(s).map_err(internal_error),
        Some(Value::Array(v)) if v.is_empty() => Ok(1),
        Some(Value::Object(v)) if v.is_empty() => Ok(1),
        _ => Err(invalid()),
    }
}

/// `_jd_from`：本地 date/time/zone → UT 儒略日（异常文案与 Python int()/IndexError 同款）。
fn jd_from(date_text: &str, time_text: &str, zone: &str, ad: i64) -> EResult<f64> {
    let negative = date_text.trim().starts_with('-');
    let normalized = date_text.trim().trim_start_matches('-').replace('-', "/");
    let parts: Vec<&str> = normalized.split('/').collect();
    let part = |i: usize| -> EResult<i64> {
        if i >= parts.len() {
            return Err(EvalError::Invalid("list index out of range".into()));
        }
        py_int(parts[i]).map_err(EvalError::Invalid)
    };
    let mut y = part(0)? as i32;
    let m = part(1)? as i32;
    let d = part(2)? as i32;
    if y == 0 {
        return Err(EvalError::Invalid("历史纪年没有公元 0 年".into()));
    }
    if negative || ad < 0 {
        y = -y.abs();
    }
    if !ephemeris::civil_calendar::ymd_valid(y, m.max(0) as u32, d.max(0) as u32) {
        return Err(EvalError::Invalid(format!("日期不存在: {date_text}(1582-10-05 至 10-14 为改历缺口)")));
    }
    y = ephemeris::civil_calendar::astro_year(y);
    let time_raw = if time_text.is_empty() { "00:00:00" } else { time_text };
    let mut seg: Vec<&str> = time_raw.split(':').collect();
    seg.push("0");
    seg.push("0");
    let hh = py_int(seg[0]).map_err(EvalError::Invalid)? as f64;
    let mm = {
        let raw = seg[1];
        if raw.is_empty() {
            0.0
        } else {
            py_int(raw).map_err(EvalError::Invalid)? as f64
        }
    };
    let ss = {
        let raw = seg[2];
        if raw.is_empty() {
            0.0
        } else {
            py_int(raw).map_err(EvalError::Invalid)? as f64
        }
    };
    let local_jd = ephemeris::civil_calendar::julday(y, m as u32, d as u32, hh + mm / 60.0 + ss / 3600.0);
    Ok(local_jd - zone_value(zone) / 24.0)
}

#[cfg(test)]
mod v312_scan_calendar_tests {
    use super::*;
    #[test]
    fn scan_dates_preserve_bce_and_the_reform_gap() {
        assert_eq!(jd_from("-0300-07-05", "08:30:00", "+00:00", 1).unwrap(),1612033.8541666667);
        assert_eq!(jd_from("0300/07/05", "08:30:00", "+00:00", -1).unwrap(),1612033.8541666667);
        assert!(jd_from("1582-10-10", "00:00:00", "+00:00", 1).is_err());
        assert!(jd_from("0000-01-01", "00:00:00", "+00:00", 1).is_err());
    }
}

/// 扫描入口（原版 `election_scan.scan`）。Ok=结果包；Err=原版 {'err','detail'} 结构化错误。
pub fn scan(data: &Value) -> Result<Value, Value> {
    if !data.is_object() {
        return Err(json!({"err": "invalid_conditions", "detail": "payload must be an object"}));
    }
    let invalid = |detail: String| json!({"err": "invalid_conditions", "detail": detail});
    if let Some(geoerr) = validate_geo(data) {
        return Err(geoerr);
    }
    let zone = data.get("zone").and_then(Value::as_str).unwrap_or("+08:00");
    let ad = source_ad(data)?;
    let start_date = data.get("startDate").and_then(Value::as_str);
    let end_date = data.get("endDate").and_then(Value::as_str);
    let (Some(start_date), Some(end_date)) = (start_date, end_date) else {
        // Python `data['startDate']` KeyError → str(exc) = "'startDate'"。
        let missing = if start_date.is_none() { "startDate" } else { "endDate" };
        return Err(json!({"err": "invalid_range", "detail": format!("'{missing}'")}));
    };
    let jd0 = match jd_from(
        start_date,
        data.get("startTime").and_then(Value::as_str).unwrap_or("00:00:00"),
        zone,
        ad,
    ) {
        Ok(v) => v,
        Err(EvalError::Invalid(msg)) => return Err(json!({"err": "invalid_range", "detail": msg})),
        Err(EvalError::Internal(msg)) => return Err(internal_error(msg)),
    };
    let jd1 = match jd_from(
        end_date,
        data.get("endTime").and_then(Value::as_str).unwrap_or("23:59:59"),
        zone,
        ad,
    ) {
        Ok(v) => v,
        Err(EvalError::Invalid(msg)) => return Err(json!({"err": "invalid_range", "detail": msg})),
        Err(EvalError::Internal(msg)) => return Err(internal_error(msg)),
    };
    if jd1 <= jd0 {
        return Err(json!({"err": "invalid_range", "detail": "end must be after start"}));
    }
    if jd1 - jd0 > MAX_SPAN_DAYS {
        return Err(json!({"err": "span_too_large",
            "detail": format!("span {:.1}d exceeds {:.1}d; split the request", jd1 - jd0, MAX_SPAN_DAYS)}));
    }
    let Some(tree) = data.get("conditions") else {
        return Err(invalid("condition tree missing".into()));
    };
    if let Err(err) = validate_tree(tree) {
        return Err(match err {
            EvalError::Invalid(msg) => invalid(msg),
            EvalError::Internal(msg) => internal_error(msg),
        });
    }
    let ctx = match new_context(data) {
        Ok(ctx) => ctx,
        Err(EvalError::Invalid(msg)) => return Err(invalid(msg)),
        Err(EvalError::Internal(msg)) => return Err(internal_error(msg)),
    };
    ctx.syz_lo.set(jd0 - 1.0);
    ctx.syz_hi.set(jd1);
    let _cycle = CycleBreaker(&ctx);
    let ivs = match eval_node(&ctx, tree, (jd0, jd1)) {
        Ok(ivs) => ivs,
        Err(EvalError::Invalid(msg)) => return Err(invalid(msg)),
        Err(EvalError::Internal(msg)) => return Err(internal_error(msg)),
    };
    let mut ivs = norm_intervals(&ivs);
    let truncated = ivs.len() > MAX_INTERVALS;
    if truncated {
        ivs.truncate(MAX_INTERVALS);
    }
    let precision = data.get("precision").and_then(Value::as_str).unwrap_or("minute");
    let mut out = Vec::new();
    for (s, e) in ivs {
        let rec_s = date_time_from_jd(s, zone);
        let rec_e = date_time_from_jd(e, zone);
        let (start_text, end_text) = if precision == "minute" {
            // Historical and extended years have variable width. Only remove
            // the seconds component, as the reference _minute_text does.
            let minute = |text: &str| text.rsplit_once(':').unwrap().0.to_owned();
            (minute(&rec_s.datetime), minute(&rec_e.datetime))
        } else {
            (rec_s.datetime.clone(), rec_e.datetime.clone())
        };
        let eps = (90.0 / 86400.0f64).min((e - s) / 4.0);
        let rec_p = date_time_from_jd(s + eps, zone);
        let rec_pe = date_time_from_jd(e - eps, zone);
        out.push(json!({
            "start": start_text,
            "end": end_text,
            "pick": rec_p.datetime,
            "pickEnd": rec_pe.datetime,
            "startJd": s,
            "endJd": e,
            "durationMin": py_round_digits((e - s) * 1440.0, 1),
        }));
    }
    Ok(json!({
        "intervals": out,
        "truncated": truncated,
        "stats": {
            "evalPoints": ctx.eval_points.get(),
            "spanDays": py_round_digits(jd1 - jd0, 2),
        },
    }))
}

fn internal_error(msg: String) -> Value {
    let _ = msg;
    json!({"err": "internal", "detail": "scan failed"})
}

/// 判读入口（原版 `election_scan.explain`）。
pub fn explain(data: &Value) -> Result<Value, Value> {
    if !data.is_object() {
        return Err(json!({"err": "invalid_conditions", "detail": "payload must be an object"}));
    }
    let invalid = |detail: String| json!({"err": "invalid_conditions", "detail": detail});
    if let Some(geoerr) = validate_geo(data) {
        return Err(geoerr);
    }
    let zone = data.get("zone").and_then(Value::as_str).unwrap_or("+08:00");
    let ad = source_ad(data)?;
    let t = data.get("t").and_then(Value::as_str).unwrap_or("");
    let jd = {
        let parts: Vec<_> = t.trim().split(' ').collect();
        let invalid_time = |message: String| json!({"err":"invalid_range",
            "detail":format!("t 需为 YYYY/MM/DD HH:mm:ss ({message})")});
        if parts.len() != 2 {
            let message = if parts.len() < 2 {
                format!("not enough values to unpack (expected 2, got {})", parts.len())
            } else { "too many values to unpack (expected 2)".into() };
            return Err(invalid_time(message));
        }
        match jd_from(parts[0], parts[1], zone, ad) {
            Ok(v) => v,
            Err(EvalError::Invalid(msg) | EvalError::Internal(msg)) => return Err(invalid_time(msg)),
        }
    };
    let Some(tree) = data.get("conditions") else {
        return Err(invalid("condition tree missing".into()));
    };
    if let Err(err) = validate_tree(tree) {
        return Err(match err {
            EvalError::Invalid(msg) => invalid(msg),
            EvalError::Internal(msg) => json!({"err": "internal", "detail": msg}),
        });
    }
    let ctx = match new_context(data) {
        Ok(ctx) => ctx,
        Err(EvalError::Invalid(msg)) => return Err(invalid(msg)),
        Err(EvalError::Internal(msg)) => return Err(json!({"err": "internal", "detail": msg})),
    };
    ctx.syz_lo.set(jd - 40.0);
    ctx.syz_hi.set(jd + 1.0);
    let _cycle = CycleBreaker(&ctx);
    let explained = match crate::election_scan_ext_leaves::explain_tree(&ctx, tree, jd) {
        Ok(v) => v,
        Err(EvalError::Invalid(msg)) => return Err(invalid(msg)),
        Err(EvalError::Internal(msg)) => return Err(json!({"err": "internal", "detail": msg})),
    };
    Ok(json!({"t": t, "tree": explained}))
}

/// 供 leaves/ext 模块共用的 7 政快照（`_seven_snapshot` 的 memo 槽）。
#[derive(Debug)]
pub struct SevenSnapshot {
    pub bodies: HashMap<String, SevenBody>,
    pub jd: f64,
    pub node_lon: Option<f64>,
    pub cusps: Option<[f64; 12]>,
    pub asc: Option<f64>,
    pub mc: Option<f64>,
    pub is_day: Option<bool>,
    pub lit: Option<Vec<String>>,
}

#[derive(Debug, Clone)]
pub struct SevenBody {
    pub lon: f64,
    pub lonspeed: f64,
    pub sign_idx: i64,
    pub house: Option<i64>,
    pub rule_houses: Option<Vec<i64>>,
    pub above: Option<bool>,
}

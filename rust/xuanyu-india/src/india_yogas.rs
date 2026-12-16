//! Original YogaEngine rules, computed on the displayed chart.
use crate::{india_basics as b, india_primitives as p};
use serde_json::{json, Map, Value};
use std::cell::RefCell;
use std::collections::{BTreeSet, HashMap};
use std::sync::OnceLock;
#[path = "india_source_value.rs"]
#[allow(dead_code)]
mod source;
const CLASSICAL: [&str; 7] = [
    "Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn",
];
const LORDS: [&str; 12] = [
    "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Saturn", "Jupiter",
];
const KENDRA: [i64; 4] = [1, 4, 7, 10];
const DUSTHANA: [i64; 3] = [6, 8, 12];
fn catalog() -> &'static Value {
    static T: OnceLock<Value> = OnceLock::new();
    T.get_or_init(|| serde_json::from_str(include_str!("india_yogas_tables.json")).unwrap())
}
fn pl(p: &str) -> &str {
    b::planet_label(p)
}
fn sl(s: i64) -> &'static str {
    b::sign_label(p::sign_at(s))
}
fn rh(a: i64, b: i64) -> i64 {
    (b - a).rem_euclid(12) + 1
}
fn labels(ps: &[&str]) -> String {
    ps.iter().map(|p| pl(p)).collect::<Vec<_>>().join("、")
}
fn longs(v: &Value) -> Result<f64, String> {
    if v.is_null()
        || v == false
        || v == ""
        || v.as_array().map(Vec::is_empty).unwrap_or(false)
        || v.as_object().map(Map::is_empty).unwrap_or(false)
    {
        return Ok(0.0);
    }
    source::float(v)
}
fn source_dignity(pid: &str, o: &Value) -> Result<&'static str, String> {
    let sg = source::attr(o, "sign")?.as_str().unwrap_or("");
    let zero = Value::from(0);
    let signlon = o.get("signlon").unwrap_or(&zero);
    let degree = source::float(signlon)?;
    Ok(if CLASSICAL.contains(&pid) {
        b::dignity(pid, sg, degree)
    } else {
        "neutral"
    })
}
fn distance(a: f64, b: f64) -> f64 {
    let d = (p::norm(a) - p::norm(b)).abs().rem_euclid(360.0);
    d.min(360.0 - d)
}
struct Yoga<'a> {
    objects: HashMap<&'static str, &'a Value>,
    signs: HashMap<&'static str, i64>,
    houses: HashMap<&'static str, i64>,
    // Rule membership only tests houses 1..12. Intern arbitrary source integers
    // outside that range without losing their exact JSON or evidence spelling.
    wide_houses: HashMap<i64, Value>,
    dignities: HashMap<&'static str, Result<&'static str, String>>,
    error: RefCell<Option<String>>,
    asc: i64,
    owned: HashMap<&'static str, Vec<i64>>,
}
impl<'a> Yoga<'a> {
    fn new(display: &'a Value) -> Result<Self, String> {
        let objects = display.get("chart").unwrap_or(display)["objects"].as_array();
        let find = |id: &str| objects.and_then(|os| os.iter().find(|o| o["id"] == id));
        let asc = source::int_float(
            p::norm(
                find("Asc")
                    .map(|o| longs(&o["lon"]))
                    .transpose()?
                    .unwrap_or(0.0),
            ) / 30.0,
        )?
        .rem_euclid(12);
        let mut out = Self {
            objects: HashMap::new(),
            signs: HashMap::new(),
            houses: HashMap::new(),
            wide_houses: HashMap::new(),
            dignities: HashMap::new(),
            error: RefCell::new(None),
            asc,
            owned: HashMap::new(),
        };
        let house_values: HashMap<_, _> = p::JYOTISH_PLANETS
            .into_iter()
            .filter_map(|pid| {
                find(pid)
                    .and_then(|o| o["house"].as_str())
                    .and_then(|s| s.strip_prefix("House"))
                    .and_then(source::integer_decimal)
                    .map(|h| (pid, h))
            })
            .collect();
        let mut used_houses: BTreeSet<i64> = house_values
            .values()
            .filter_map(|s| s.parse().ok())
            .chain(0..=12)
            .collect();
        for pid in p::JYOTISH_PLANETS {
            if let Some(o) = find(pid) {
                let si = source::int_float(p::norm(longs(source::attr(o, "lon")?)?) / 30.0)?
                    .rem_euclid(12);
                let h = match house_values.get(pid) {
                    Some(s) if s != "0" => match s.parse::<i64>() {
                        Ok(h) => h,
                        Err(_) => {
                            let existing = out
                                .wide_houses
                                .iter()
                                .find(|(_, v)| v.to_string() == *s)
                                .map(|(h, _)| *h);
                            existing.unwrap_or_else(|| {
                                let mut token = i64::MAX;
                                while used_houses.contains(&token) {
                                    token -= 1;
                                }
                                used_houses.insert(token);
                                out.wide_houses
                                    .insert(token, serde_json::from_str(s).unwrap());
                                token
                            })
                        }
                    },
                    _ => rh(asc, si),
                };
                out.objects.insert(pid, o);
                out.signs.insert(pid, si);
                out.houses.insert(pid, h);
                // Source dignity uses the object's sign, while rule geometry uses lon.
                out.dignities.insert(pid, source_dignity(pid, o));
            }
        }
        for pid in CLASSICAL {
            out.owned.insert(pid, Vec::new());
        }
        for h in 1..=12 {
            out.owned.get_mut(out.lord(h)).unwrap().push(h);
        }
        Ok(out)
    }
    fn lord(&self, h: i64) -> &'static str {
        LORDS[(self.asc + h - 1).rem_euclid(12) as usize]
    }
    fn dignity(&self, pid: &str) -> &'static str {
        match self.dignities.get(pid) {
            None => "missing",
            Some(Ok(v)) => v,
            Some(Err(e)) => {
                if self.error.borrow().is_none() {
                    self.error.replace(Some(e.clone()));
                }
                "neutral"
            }
        }
    }
    fn strong(&self, pid: &str) -> bool {
        ["deep_exaltation", "exaltation", "moolatrikona", "own_sign"].contains(&self.dignity(pid))
    }
    fn dt(&self, pid: &str) -> &'static str {
        match self.dignity(pid) {
            "deep_exaltation" => "精确旺相",
            "exaltation" => "旺相",
            "moolatrikona" => "本三角",
            "own_sign" => "本宫",
            "debilitation" => "落陷",
            "missing" => "缺失",
            _ => "平常",
        }
    }
    fn h(&self, pid: &str) -> i64 {
        self.houses.get(pid).copied().unwrap_or(0)
    }
    fn house_text(&self, pid: &str) -> String {
        let h = self.h(pid);
        self.wide_houses
            .get(&h)
            .map(Value::to_string)
            .unwrap_or_else(|| h.to_string())
    }
    fn relative(&self, pid: &str, base: &str) -> i64 {
        self.signs
            .get(base)
            .zip(self.signs.get(pid))
            .map(|(a, b)| rh(*a, *b))
            .unwrap_or(0)
    }
    fn conjunct(&self, a: &str, b: &str) -> bool {
        self.signs
            .get(a)
            .zip(self.signs.get(b))
            .map(|(a, b)| a == b)
            .unwrap_or(false)
    }
    fn exchange(&self, a: &str, b: &str) -> bool {
        let lord = |pid| {
            self.objects
                .get(pid)
                .and_then(|o| {
                    match source::attr(o, "sign").and_then(|s| source::hashable(s).map(|_| s)) {
                        Ok(s) => s.as_str(),
                        Err(e) => {
                            if self.error.borrow().is_none() {
                                self.error.replace(Some(e));
                            }
                            None
                        }
                    }
                })
                .and_then(|s| p::SIGNS.iter().position(|p| *p == s))
                .map(|i| LORDS[i])
        };
        lord(a) == Some(b) && lord(b) == Some(a)
    }
    fn aspect(&self, a: &str, b: &str) -> bool {
        if !self.signs.contains_key(a) || !self.signs.contains_key(b) {
            return false;
        }
        let h = self.relative(b, a);
        match a {
            "Mars" => [4, 7, 8].contains(&h),
            "Jupiter" | "North Node" | "South Node" => [5, 7, 9].contains(&h),
            "Saturn" => [3, 7, 10].contains(&h),
            _ => h == 7,
        }
    }
    fn associated(&self, a: &str, b: &str) -> bool {
        self.conjunct(a, b) || self.aspect(a, b) || self.aspect(b, a) || self.exchange(a, b)
    }
    fn association(&self, a: &str, b: &str) -> String {
        let (a_l, b_l) = (pl(a), pl(b));
        if self.conjunct(a, b) {
            format!("{a_l}与{b_l}同宫")
        } else if self.exchange(a, b) {
            format!("{a_l}与{b_l}星座交换")
        } else if self.aspect(a, b) && self.aspect(b, a) {
            format!("{a_l}与{b_l}互相照射")
        } else if self.aspect(a, b) {
            format!("{a_l}照射{b_l}")
        } else if self.aspect(b, a) {
            format!("{b_l}照射{a_l}")
        } else {
            format!("{a_l}与{b_l}关联")
        }
    }
    fn modifiers(&self, ps: &[&str]) -> Vec<String> {
        let mut out = Vec::new();
        for pid in ps {
            if self.dignity(pid) == "debilitation" {
                out.push(format!("{}落陷，降低组合质量", pl(pid)));
            }
            if *pid != "Sun" {
                if let Some((o, s)) = self.objects.get(pid).zip(self.objects.get("Sun")) {
                    let orb = match *pid {
                        "Moon" => 12.0,
                        "Mars" => 17.0,
                        "Mercury" => 14.0,
                        "Jupiter" => 11.0,
                        "Venus" => 10.0,
                        "Saturn" => 15.0,
                        _ => 0.0,
                    };
                    if orb != 0.0
                        && distance(longs(&o["lon"]).unwrap(), longs(&s["lon"]).unwrap()) <= orb
                    {
                        out.push(format!(
                            "{}接近太阳，瑜伽结果需按燃烧/日光减弱处理",
                            pl(pid)
                        ));
                    }
                }
            }
            for m in p::JYOTISH_PLANETS {
                if ["Sun", "Mars", "Saturn", "North Node", "South Node"].contains(&m)
                    && m != *pid
                    && self.aspect(m, pid)
                {
                    out.push(format!("{}受{}照射", pl(pid), pl(m)));
                }
            }
        }
        let mut unique = Vec::new();
        for x in out {
            if !unique.contains(&x) {
                unique.push(x);
            }
        }
        unique
    }
    fn score(&self, ps: &[&str], base: i64) -> i64 {
        (base
            + ps.iter()
                .map(|p| match self.dignity(p) {
                    "deep_exaltation" => 24,
                    "exaltation" => 21,
                    "moolatrikona" => 18,
                    "own_sign" => 16,
                    "debilitation" => -22,
                    _ => 0,
                })
                .sum::<i64>()
            - 6 * self.modifiers(ps).len() as i64)
            .clamp(1, 100)
    }
    fn in_house(&self, base: i64, h: i64, exclude: &[&str]) -> Vec<&'static str> {
        p::JYOTISH_PLANETS
            .into_iter()
            .filter(|pid| {
                !exclude.contains(pid)
                    && self.signs.get(pid) == Some(&(base + h - 1).rem_euclid(12))
            })
            .collect()
    }
    fn item(
        &self,
        key: &str,
        id: Option<String>,
        score: i64,
        ev: Vec<String>,
        ps: Vec<&str>,
        hs: Vec<i64>,
        mods: Vec<String>,
        over: Value,
    ) -> Value {
        let mut out = catalog()["catalog"][key].clone();
        if let Some(o) = over.as_object() {
            for (k, v) in o {
                out[k] = v.clone();
            }
        }
        if let Some(id) = id {
            out["id"] = json!(id);
        }
        let score = score.clamp(1, 100);
        let level = if score >= 76 {
            "strong"
        } else if score >= 51 {
            "medium"
        } else {
            "weak"
        };
        out["score"] = json!(score);
        out["level"] = json!(level);
        out["levelLabel"] = json!(match level {
            "strong" => "强",
            "medium" => "中",
            _ => "弱",
        });
        out["status"] = json!("present");
        out["planets"] = json!(ps);
        out["planetLabels"] = json!(ps.iter().map(|p| pl(p)).collect::<Vec<_>>());
        out["houses"] = json!(hs
            .into_iter()
            .map(|h| self.wide_houses.get(&h).cloned().unwrap_or(json!(h)))
            .collect::<Vec<_>>());
        if !ev.is_empty() || out.get("evidence").is_none() {
            out["evidence"] = json!(ev);
        }
        out["modifiers"] = json!(mods);
        if out.get("tags").is_none() {
            out["tags"] = json!([]);
        }
        if out.get("sources").is_none() {
            out["sources"] = json!([]);
        }
        out["sourceLabels"] = json!(out["sources"]
            .as_array()
            .unwrap()
            .iter()
            .map(|s| catalog()["sources"][s.as_str().unwrap()].clone())
            .collect::<Vec<_>>());
        out
    }
    fn add(
        &self,
        items: &mut Vec<Value>,
        key: &str,
        score: i64,
        ev: Vec<String>,
        ps: Vec<&str>,
        hs: Vec<i64>,
    ) {
        let mods = self.modifiers(&ps);
        items.push(self.item(key, None, score, ev, ps, hs, mods, Value::Null));
    }
    fn mahapurusha(&self, items: &mut Vec<Value>) {
        for row in catalog()["mahapurusha"].as_array().unwrap() {
            let pid = row[0].as_str().unwrap();
            if !self.signs.contains_key(pid) || !self.strong(pid) {
                continue;
            }
            for (bk, bs, bl) in [
                ("lagna", Some(self.asc), "上升"),
                ("moon", self.signs.get("Moon").copied(), "月亮"),
            ] {
                let Some(bs) = bs else {
                    continue;
                };
                let h = rh(bs, self.signs[pid]);
                if KENDRA.contains(&h) {
                    items.push(self.item("343",Some(format!("{}_{}",row[1].as_str().unwrap(),bk)),self.score(&[pid],if bk=="lagna"{63}else{55}),vec![format!("{}位于{bl}第{h}宫",pl(pid)),format!("{}在{}，状态为{}",pl(pid),sl(self.signs[pid]),self.dt(pid))],vec![pid],vec![h],self.modifiers(&[pid]),json!({"name":row[2],"zhName":row[3],"result":row[4],"tags":["kendra","dignity",bk]})));
                }
            }
        }
    }
    fn lunar_solar(&self, items: &mut Vec<Value>) {
        if let Some(ms) = self.signs.get("Moon").copied() {
            let jh = self.relative("Jupiter", "Moon");
            if KENDRA.contains(&jh) {
                self.add(
                    items,
                    "366",
                    self.score(&["Moon", "Jupiter"], 58),
                    vec![format!("木星位于月亮第{jh}宫，为月亮角宫")],
                    vec!["Moon", "Jupiter"],
                    vec![jh],
                );
            }
            let mh = self.relative("Mars", "Moon");
            if [1, 7].contains(&mh) {
                self.add(
                    items,
                    "382",
                    self.score(&["Moon", "Mars"], 48),
                    vec![format!(
                        "火星与月亮{}",
                        if mh == 1 { "同宫" } else { "对冲互照" }
                    )],
                    vec!["Moon", "Mars"],
                    vec![mh],
                );
            }
            let p2 = self.in_house(ms, 2, &["Sun", "North Node", "South Node"]);
            let p12 = self.in_house(ms, 12, &["Sun", "North Node", "South Node"]);
            if !p2.is_empty() && !p12.is_empty() {
                let ps = [vec!["Moon"], p2.clone(), p12.clone()].concat();
                self.add(
                    items,
                    "399",
                    self.score(&ps, 52),
                    vec![
                        format!("月亮第2宫有{}", labels(&p2)),
                        format!("月亮第12宫有{}", labels(&p12)),
                    ],
                    ps,
                    vec![2, 12],
                );
            } else if !p2.is_empty() {
                let ps = [vec!["Moon"], p2.clone()].concat();
                self.add(
                    items,
                    "415",
                    self.score(&ps, 44),
                    vec![format!("月亮第2宫有{}", labels(&p2))],
                    ps,
                    vec![2],
                );
            } else if !p12.is_empty() {
                let ps = [vec!["Moon"], p12.clone()].concat();
                self.add(
                    items,
                    "430",
                    self.score(&ps, 44),
                    vec![format!("月亮第12宫有{}", labels(&p12))],
                    ps,
                    vec![12],
                );
            } else if KENDRA.iter().all(|h| {
                self.in_house(ms, *h, &["Sun", "Moon", "North Node", "South Node"])
                    .is_empty()
            }) {
                self.add(items, "449", 42, vec![], vec!["Moon"], vec![]);
            }
            if let Some(js) = self.signs.get("Jupiter") {
                let h = rh(*js, ms);
                if DUSTHANA.contains(&h) {
                    self.add(
                        items,
                        "464",
                        38,
                        vec![format!("月亮在木星第{h}宫")],
                        vec!["Moon", "Jupiter"],
                        vec![h],
                    );
                }
            }
            let mut adhi = Vec::new();
            for h in [6, 7, 8] {
                adhi.extend(
                    self.in_house(ms, h, &[])
                        .into_iter()
                        .filter(|p| ["Jupiter", "Venus", "Mercury"].contains(p)),
                );
            }
            adhi.sort();
            adhi.dedup();
            if adhi.len() >= 2 {
                let ps = [vec!["Moon"], adhi.clone()].concat();
                self.add(
                    items,
                    "482",
                    self.score(&ps, 55),
                    vec![format!("月亮第6/7/8宫有吉星：{}", labels(&adhi))],
                    ps,
                    vec![6, 7, 8],
                );
            }
        }
        if let Some(ss) = self.signs.get("Sun").copied() {
            let p2 = self.in_house(ss, 2, &["Moon", "North Node", "South Node"]);
            let p12 = self.in_house(ss, 12, &["Moon", "North Node", "South Node"]);
            if self.conjunct("Sun", "Mercury") {
                let mut mods = self.modifiers(&["Sun", "Mercury"]);
                if distance(
                    longs(&self.objects["Sun"]["lon"]).unwrap(),
                    longs(&self.objects["Mercury"]["lon"]).unwrap(),
                ) <= 6.0
                {
                    mods.push("水星离太阳很近，需区分智慧表达与燃烧减弱".into());
                }
                items.push(self.item(
                    "503",
                    None,
                    self.score(&["Sun", "Mercury"], 48),
                    vec![format!("太阳与水星同在{}", sl(ss))],
                    vec!["Sun", "Mercury"],
                    vec![self.h("Sun")],
                    mods,
                    Value::Null,
                ));
            }
            for (key, h, ps0) in [("518", 2, &p2), ("533", 12, &p12)] {
                if !ps0.is_empty() {
                    let ps = [vec!["Sun"], ps0.clone()].concat();
                    self.add(
                        items,
                        key,
                        self.score(&ps, 40),
                        vec![format!("太阳第{h}宫有{}", labels(ps0))],
                        ps,
                        vec![h],
                    );
                }
            }
            if !p2.is_empty() && !p12.is_empty() {
                let ps = [vec!["Sun"], p2, p12].concat();
                self.add(items, "548", self.score(&ps, 54), vec![], ps, vec![2, 12]);
            }
        }
    }
    fn raja_dhana(&self, items: &mut Vec<Value>) {
        for kh in KENDRA {
            for th in [1, 5, 9] {
                let (a, b) = (self.lord(kh), self.lord(th));
                if a != b && self.associated(a, b) {
                    items.push(self.item(
                        "585",
                        Some(format!("raja_{kh}_{th}_{a}_{b}")),
                        self.score(&[a, b], 55),
                        vec![
                            format!("第{kh}宫主{}与第{th}宫主{}发生关联", pl(a), pl(b)),
                            self.association(a, b),
                        ],
                        vec![a, b],
                        vec![kh, th],
                        self.modifiers(&[a, b]),
                        Value::Null,
                    ));
                }
            }
        }
        if let Some(pid) = CLASSICAL.into_iter().find(|p| {
            self.owned[p].iter().any(|h| KENDRA.contains(h))
                && self.owned[p].iter().any(|h| [5, 9].contains(h))
        }) {
            if self.objects.contains_key(pid) {
                let hs = self.owned[pid].clone();
                let evidence = vec![
                    format!(
                        "{}同时掌管角宫/三分宫：{}",
                        pl(pid),
                        hs.iter()
                            .map(|h| format!("第{h}宫"))
                            .collect::<Vec<_>>()
                            .join("、")
                    ),
                    format!(
                        "{}位于第{}宫，状态为{}",
                        pl(pid),
                        self.house_text(pid),
                        self.dt(pid)
                    ),
                ];
                items.push(self.item(
                    "605",
                    Some(format!("yogakaraka_{pid}")),
                    self.score(&[pid], 58)
                        + if [1, 4, 7, 10, 5, 9].contains(&self.h(pid)) {
                            10
                        } else {
                            0
                        },
                    evidence,
                    vec![pid],
                    hs,
                    self.modifiers(&[pid]),
                    Value::Null,
                ));
            }
        }
        let mut dhana = Vec::new();
        let wh = [2, 5, 9, 11];
        for (i, h1) in wh.iter().enumerate() {
            for h2 in &wh[i + 1..] {
                let (a, b) = (self.lord(*h1), self.lord(*h2));
                if a != b && self.associated(a, b) {
                    dhana.push(self.item(
                        "632",
                        Some(format!("dhana_{h1}_{h2}_{a}_{b}")),
                        self.score(&[a, b], 50),
                        vec![
                            format!("第{h1}宫主{}与第{h2}宫主{}关联", pl(a), pl(b)),
                            self.association(a, b),
                        ],
                        vec![a, b],
                        vec![*h1, *h2],
                        self.modifiers(&[a, b]),
                        Value::Null,
                    ));
                }
            }
        }
        let second = self.lord(2);
        if self.objects.contains_key(second)
            && (self.strong(second) || KENDRA.contains(&self.h(second)))
        {
            let mut ev = vec![format!(
                "第2宫主{}位于第{}宫，状态为{}",
                pl(second),
                self.house_text(second),
                self.dt(second)
            )];
            let asp = self.aspect("Jupiter", second);
            if asp {
                ev.push("木星照射第2宫主".into());
            }
            self.add(
                &mut dhana,
                "654",
                self.score(&[second], 47) + if asp { 8 } else { 0 },
                ev,
                vec![second],
                vec![2, self.h(second)],
            );
        }
        items.extend(dhana.into_iter().take(12));
    }
    fn viparita_exchange_neecha(&self, items: &mut Vec<Value>) {
        for row in catalog()["viparita_raja_yogas"].as_array().unwrap() {
            let h = row[0].as_i64().unwrap();
            let pid = self.lord(h);
            let ph = self.h(pid);
            if DUSTHANA.contains(&ph) {
                items.push(self.item(
                    "681",
                    Some(row[1].as_str().unwrap().into()),
                    self.score(&[pid], 54),
                    vec![format!("第{h}宫主{}位于第{ph}宫", pl(pid))],
                    vec![pid],
                    vec![h, ph],
                    self.modifiers(&[pid]),
                    json!({"name":row[2],"zhName":row[3],"result":row[4]}),
                ));
            }
        }
        for a in CLASSICAL {
            for bb in CLASSICAL {
                if a >= bb
                    || !self.objects.contains_key(a)
                    || !self.objects.contains_key(bb)
                    || !self.exchange(a, bb)
                {
                    continue;
                }
                let hs: BTreeSet<i64> = self.owned[a]
                    .iter()
                    .chain(self.owned[bb].iter())
                    .copied()
                    .collect();
                let (base, name, zh) = if hs.iter().any(|h| DUSTHANA.contains(h)) {
                    (42, "Dainya Parivartana Yoga", "困宫交换瑜伽")
                } else if hs.contains(&3) {
                    (50, "Kahala Parivartana Yoga", "努力交换瑜伽")
                } else {
                    (62, "Maha Parivartana Yoga", "大交换瑜伽")
                };
                items.push(self.item(
                    "724",
                    Some(format!("parivartana_{a}_{bb}")),
                    self.score(&[a, bb], base),
                    vec![format!(
                        "{}在{}，{}在{}，互居对方星座",
                        pl(a),
                        sl(self.signs[a]),
                        pl(bb),
                        sl(self.signs[bb])
                    )],
                    vec![a, bb],
                    hs.into_iter().collect(),
                    self.modifiers(&[a, bb]),
                    json!({"name":name,"zhName":zh,"category":"Parivartana"}),
                ));
            }
        }
        for pid in CLASSICAL {
            if self.dignity(pid) != "debilitation" {
                continue;
            }
            let s = self.objects[pid]["sign"].as_str().unwrap();
            let disp = LORDS[p::index_of(s)];
            let exalt = p::exaltation(pid).unwrap().0;
            let el = LORDS[p::index_of(exalt)];
            let mut conditions = Vec::new();
            let mut score = 42;
            for (bl, bs) in [
                ("上升", Some(self.asc)),
                ("月亮", self.signs.get("Moon").copied()),
            ] {
                if let Some(bs) = bs {
                    if self
                        .signs
                        .get(disp)
                        .map(|s| KENDRA.contains(&rh(bs, *s)))
                        .unwrap_or(false)
                    {
                        conditions.push(format!("落陷星座主{}在{bl}角宫", pl(disp)));
                        score += 12;
                    }
                    if self
                        .signs
                        .get(el)
                        .map(|s| KENDRA.contains(&rh(bs, *s)))
                        .unwrap_or(false)
                    {
                        conditions.push(format!("旺相星座主{}在{bl}角宫", pl(el)));
                        score += 10;
                    }
                }
            }
            if self.conjunct(pid, disp) {
                conditions.push("落陷星与其星座主同宫".into());
                score += 10;
            }
            if self.aspect(disp, pid) {
                conditions.push("落陷星受其星座主照射".into());
                score += 8;
            }
            if !conditions.is_empty() {
                let mut ev = vec![format!("{}在{}落陷", pl(pid), b::sign_label(s))];
                ev.extend(conditions);
                items.push(self.item(
                    "769",
                    Some(format!("neecha_bhanga_{pid}")),
                    score,
                    ev,
                    vec![pid, disp, el],
                    vec![self.h(pid)],
                    self.modifiers(&[pid]),
                    Value::Null,
                ));
            }
        }
    }
    fn extra_nabhasa(&self, items: &mut Vec<Value>) {
        let good = [1, 4, 7, 10, 5, 9, 2];
        if ["Jupiter", "Venus", "Mercury"]
            .iter()
            .all(|p| good.contains(&self.h(p)))
            && self.strong("Jupiter")
        {
            let ps = vec!["Jupiter", "Venus", "Mercury"];
            self.add(
                items,
                "795",
                self.score(&ps, 62),
                vec![],
                ps.clone(),
                ps.iter().map(|p| self.h(p)).collect(),
            );
        }
        for h in [1, 7, 9, 10] {
            let ps: Vec<_> = CLASSICAL
                .into_iter()
                .filter(|p| ["Jupiter", "Venus", "Mercury"].contains(p) && self.h(p) == h)
                .collect();
            if ps.len() >= 2 {
                self.add(
                    items,
                    "813",
                    self.score(&ps, 52),
                    vec![format!("{}吉曜同居第{h}宫", labels(&ps))],
                    ps,
                    vec![h],
                );
                break;
            }
        }
        let signs: Vec<_> = CLASSICAL
            .iter()
            .filter_map(|p| self.signs.get(p))
            .copied()
            .collect();
        if signs.is_empty() {
            return;
        }
        for (key, rem) in [("833", 0), ("835", 1), ("837", 2)] {
            if signs.iter().all(|s| s % 3 == rem) {
                items.push(self.item(
                    key,
                    None,
                    48,
                    vec![],
                    CLASSICAL.to_vec(),
                    vec![],
                    vec![],
                    Value::Null,
                ));
            }
        }
        let bens: Vec<_> = CLASSICAL
            .into_iter()
            .filter(|p| ["Jupiter", "Venus", "Mercury"].contains(p) && KENDRA.contains(&self.h(p)))
            .collect();
        let mals: Vec<_> = CLASSICAL
            .into_iter()
            .filter(|p| ["Sun", "Mars", "Saturn"].contains(p) && KENDRA.contains(&self.h(p)))
            .collect();
        if bens.len() >= 2 && mals.is_empty() {
            self.add(
                items,
                "843",
                self.score(&bens, 50),
                vec![],
                bens.clone(),
                vec![1, 10, 4, 7],
            );
        }
        if mals.len() >= 2 && bens.is_empty() {
            self.add(
                items,
                "845",
                self.score(&mals, 38),
                vec![],
                mals,
                vec![1, 10, 4, 7],
            );
        }
        let unique: BTreeSet<_> = signs.into_iter().collect();
        let n = unique.len();
        if (1..=7).contains(&n) {
            let row = &catalog()["nabhasa_yogas"][n.to_string()];
            items.push(self.item(
                "858",
                Some(format!("nabhasa_sankhya_{n}")),
                34 + n as i64 * 3,
                vec![format!(
                    "七曜（不含罗睺/计都）分布在{n}个星座：{}",
                    unique.iter().map(|s| sl(*s)).collect::<Vec<_>>().join("、")
                )],
                CLASSICAL.to_vec(),
                vec![],
                vec![],
                json!({"name":row[0],"zhName":row[1],"result":row[2]}),
            ));
        }
    }
    fn shape(&self, items: &mut Vec<Value>) {
        if CLASSICAL.iter().any(|p| !self.signs.contains_key(p)) {
            return;
        }
        let occupied = |base: i64| {
            CLASSICAL
                .iter()
                .map(|p| rh(base, self.signs[p]))
                .collect::<BTreeSet<_>>()
        };
        let occ = occupied(self.asc);
        let set = |s: &[i64]| s.iter().copied().collect::<BTreeSet<_>>();
        let bene: BTreeSet<_> = ["Mercury", "Jupiter", "Venus"]
            .iter()
            .map(|p| rh(self.asc, self.signs[p]))
            .collect();
        let male: BTreeSet<_> = ["Sun", "Mars", "Saturn"]
            .iter()
            .map(|p| rh(self.asc, self.signs[p]))
            .collect();
        let consecutive = |o: &BTreeSet<i64>, start: i64| {
            let w: BTreeSet<_> = (0..7).map(|k| (start - 1 + k).rem_euclid(12) + 1).collect();
            !o.is_empty() && o.is_subset(&w)
        };
        let key = if occ == set(&[1, 7]) {
            "aakriti_sakata"
        } else if occ == set(&[4, 10]) {
            "aakriti_vihanga"
        } else if [[1, 4], [4, 7], [7, 10], [10, 1]]
            .iter()
            .any(|s| occ == set(s))
        {
            "aakriti_gada"
        } else if occ == set(&[1, 5, 9]) {
            "aakriti_sringataka"
        } else if [[2, 6, 10], [3, 7, 11], [4, 8, 12]]
            .iter()
            .any(|s| occ == set(s))
        {
            "aakriti_hala"
        } else if occ == set(&KENDRA) && bene == set(&[1, 7]) && male == set(&[4, 10]) {
            "aakriti_vajra"
        } else if occ == set(&KENDRA) && male == set(&[1, 7]) && bene == set(&[4, 10]) {
            "aakriti_yava"
        } else if occ == set(&[1, 2, 3, 4]) {
            "aakriti_yupa"
        } else if occ == set(&[4, 5, 6, 7]) {
            "aakriti_sara"
        } else if occ == set(&[7, 8, 9, 10]) {
            "aakriti_sakti"
        } else if occ == set(&[10, 11, 12, 1]) {
            "aakriti_danda"
        } else if occ == set(&[1, 3, 5, 7, 9, 11]) {
            "aakriti_chakra"
        } else if occ == set(&[2, 4, 6, 8, 10, 12]) {
            "aakriti_samudra"
        } else if occ.is_subset(&set(&KENDRA)) {
            "aakriti_kamala"
        } else if occ.is_subset(&set(&[2, 5, 8, 11])) || occ.is_subset(&set(&[3, 6, 9, 12])) {
            "aakriti_vaapi"
        } else if consecutive(&occ, 1) {
            "aakriti_nauka"
        } else if consecutive(&occupied((self.asc + 3) % 12), 1) {
            "aakriti_koota"
        } else if consecutive(&occupied((self.asc + 6) % 12), 1) {
            "aakriti_chatra"
        } else if consecutive(&occupied((self.asc + 9) % 12), 1) {
            "aakriti_chapa"
        } else if [2, 3, 5, 6, 8, 9, 11, 12]
            .iter()
            .any(|s| consecutive(&occ, *s))
        {
            "aakriti_ardha_chandra"
        } else {
            return;
        };
        items.push(self.item(
            key,
            None,
            catalog()["catalog"][key]["score"].as_i64().unwrap(),
            vec![format!(
                    "七曜（不含罗睺/计都）落于第{}宫",
                    occ.iter()
                        .map(|h| h.to_string())
                        .collect::<Vec<_>>()
                        .join("、")
                )],
            CLASSICAL.to_vec(),
            occ.into_iter().collect(),
            vec![],
            Value::Null,
        ));
    }
    fn dosha_associations(&self, items: &mut Vec<Value>) {
        let mut mh = Vec::new();
        if let Some(ms) = self.signs.get("Mars") {
            for (base, label) in [
                (Some(self.asc), "上升"),
                (self.signs.get("Moon").copied(), "月亮"),
                (self.signs.get("Venus").copied(), "金星"),
            ] {
                if let Some(base) = base {
                    let h = rh(base, *ms);
                    if [1, 2, 4, 7, 8, 12].contains(&h) {
                        mh.push(format!("{label}第{h}宫"));
                    }
                }
            }
        }
        if !mh.is_empty() {
            self.add(
                items,
                "1042",
                36 + (mh.len() as i64 * 8).min(24),
                vec![format!("火星位于：{}", mh.join("、"))],
                vec!["Mars"],
                vec![],
            );
        }
        for (pid, key) in [("Sun", "1058"), ("Moon", "1074")] {
            if self.conjunct(pid, "North Node") || self.conjunct(pid, "South Node") {
                let node = if self.conjunct(pid, "North Node") {
                    "North Node"
                } else {
                    "South Node"
                };
                self.add(
                    items,
                    key,
                    44,
                    vec![format!("{}与{}同星座", pl(pid), pl(node))],
                    vec![pid, node],
                    vec![self.h(pid)],
                );
            }
        }
        let p2 = self.in_house(self.asc, 2, &[]);
        let p12 = self.in_house(self.asc, 12, &[]);
        if !p2.is_empty() && !p12.is_empty() {
            let ps = [p2, p12].concat();
            if ps
                .iter()
                .all(|p| ["Sun", "Mars", "Saturn", "North Node", "South Node"].contains(p))
            {
                self.add(items, "1091", 48, vec![], ps.clone(), vec![2, 12]);
            }
            if ps
                .iter()
                .all(|p| ["Jupiter", "Venus", "Mercury"].contains(p))
            {
                self.add(items, "1106", self.score(&ps, 52), vec![], ps, vec![2, 12]);
            }
        }
        if let Some((ra, ke)) = self
            .objects
            .get("North Node")
            .zip(self.objects.get("South Node"))
        {
            let (ra, ke) = (
                p::norm(longs(&ra["lon"]).unwrap()),
                p::norm(longs(&ke["lon"]).unwrap()),
            );
            let between = |a: f64, b: f64, v: f64| {
                if a <= b {
                    a <= v && v <= b
                } else {
                    v >= a || v <= b
                }
            };
            let vals: Vec<_> = CLASSICAL
                .iter()
                .filter_map(|p| self.objects.get(p))
                .map(|o| p::norm(longs(&o["lon"]).unwrap()))
                .collect();
            if !vals.is_empty()
                && (vals.iter().all(|v| between(ra, ke, *v))
                    || vals.iter().all(|v| between(ke, ra, *v)))
            {
                items.push(self.item(
                    "1121",
                    None,
                    40,
                    vec![],
                    vec!["North Node", "South Node"],
                    vec![],
                    vec![],
                    Value::Null,
                ));
            }
        }
        for row in catalog()["special_association_yogas"].as_array().unwrap() {
            let (a, bb, key) = (
                row[0].as_str().unwrap(),
                row[1].as_str().unwrap(),
                row[2].as_str().unwrap(),
            );
            if self.objects.contains_key(a)
                && self.objects.contains_key(bb)
                && self.associated(a, bb)
            {
                items.push(self.item("1147",Some(key.into()),self.score(&[a,bb],44),vec![self.association(a,bb)],vec![a,bb],vec![self.h(a),self.h(bb)],self.modifiers(&[a,bb]),json!({"name":row[3],"zhName":row[4],"result":row[5],"category":if key=="vish_chandra_shani"{"Challenge"}else{"Association"}})));
            }
        }
        let mut seen = Vec::new();
        for pid in CLASSICAL {
            let Some(si) = self.signs.get(pid).copied() else {
                continue;
            };
            if seen.contains(&si) {
                continue;
            }
            seen.push(si);
            let ps: Vec<_> = CLASSICAL
                .into_iter()
                .filter(|p| self.signs.get(p) == Some(&si))
                .collect();
            if ps.len() >= 4 {
                let hs = ps.iter().map(|p| self.h(p)).collect();
                items.push(self.item(
                    "1167",
                    Some(format!("pravrajya_{si}")),
                    self.score(&ps, 52),
                    vec![format!("四颗以上七曜集中在{}：{}", sl(si), labels(&ps))],
                    ps.clone(),
                    hs,
                    self.modifiers(&ps),
                    Value::Null,
                ));
            }
        }
    }
    fn compute(&self) -> Value {
        let mut items = Vec::new();
        self.mahapurusha(&mut items);
        self.lunar_solar(&mut items);
        self.raja_dhana(&mut items);
        self.viparita_exchange_neecha(&mut items);
        self.extra_nabhasa(&mut items);
        self.shape(&mut items);
        self.dosha_associations(&mut items);
        if let Some(error) = self.error.borrow().as_ref() {
            return json!({"available":false,"error":error});
        }
        items.sort_by(|a, b| {
            b["score"]
                .as_i64()
                .cmp(&a["score"].as_i64())
                .then(a["category"].as_str().cmp(&b["category"].as_str()))
                .then(a["name"].as_str().cmp(&b["name"].as_str()))
        });
        let mut byc = Map::new();
        let mut byl = Map::new();
        for item in &items {
            for (map, field) in [(&mut byc, "category"), (&mut byl, "level")] {
                let k = item[field].as_str().unwrap();
                let n = map.get(k).and_then(Value::as_u64).unwrap_or(0) + 1;
                map.insert(k.into(), json!(n));
            }
        }
        json!({"available":true,"engine":{"name":"Horosa YogaEngine","version":"0.1.0","catalogVersion":"core_yoga_catalog_v1","scope":"core_classical_yogas_with_extensible_rule_primitives"},"summary":{"total":items.len(),"strong":byl.get("strong").unwrap_or(&json!(0)),"medium":byl.get("medium").unwrap_or(&json!(0)),"weak":byl.get("weak").unwrap_or(&json!(0)),"byCategory":byc,"byLevel":byl},"items":items,"sources":catalog()["sources"].as_object().unwrap().iter().map(|(k,v)|json!({"key":k,"label":v})).collect::<Vec<_>>(),"notes":["这里的 Yoga 指命盘行星组合；Panchanga 五支里的 27 Nitya Yoga 仍保留在 panchanga.yoga。","强度分数是规则成立后的工程化排序：庙旺/本宫、角宫、互照、燃烧、凶星夹制等会调节结果，不等同于经典文本原文数值。","Yoga 判据跑在当前显示盘上(切分盘即按该分盘位置重判);D9/D10/D60 的跨盘确认规则接口已预留。"]})
    }
}
pub fn compute_india_yogas(display: &Value) -> Result<Value, String> {
    Ok(match Yoga::new(display) {
        Ok(y) => y.compute(),
        Err(e) => json!({"available":false,"error":e}),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::OnceLock;
    fn oracle() -> &'static Value {
        static DATA: OnceLock<Value> = OnceLock::new();
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
        let path = if root.join("resources/ephe").exists() {
            root.join("resources/ephe")
        } else {
            root.join("../../web/src-tauri/resources/ephe")
        };
        let _ = xuanyu_ephe::set_data_path(path);
        DATA.get_or_init(|| {
            serde_json::from_str(include_str!("../test-data/india-yogas-oracle.json")).unwrap()
        })
    }
    fn exact(a: &Value, b: &Value, path: &str) {
        if let Value::Number(n) = b {
            let raw = n.to_string();
            if n.as_i64().is_none()
                && raw
                    .trim_start_matches('-')
                    .bytes()
                    .all(|c| c.is_ascii_digit())
            {
                assert_eq!(a, b, "{path}: arbitrary integer must remain exact");
                return;
            }
        }
        match b {
            Value::Number(n) => assert!(
                (a.as_f64().unwrap_or(f64::NAN) - n.as_f64().unwrap()).abs() <= 1e-10,
                "{path}: {a} != {b}"
            ),
            Value::Array(rows) => {
                assert_eq!(
                    a.as_array().map(Vec::len),
                    Some(rows.len()),
                    "{path}: {a} != {b}"
                );
                for (i, v) in rows.iter().enumerate() {
                    exact(&a[i], v, &format!("{path}[{i}]"));
                }
            }
            Value::Object(fields) => {
                assert_eq!(
                    a.as_object().map(|v| v.len()),
                    Some(fields.len()),
                    "{path}: {a}"
                );
                for (k, v) in fields {
                    exact(&a[k], v, &format!("{path}.{k}"));
                }
            }
            _ => assert_eq!(a, b, "{path}"),
        }
    }
    #[test]
    fn owned_yoga_pure_dependency() {
        for c in oracle()["pureCases"].as_array().unwrap() {
            let y = Yoga::new(&c["display"]).unwrap();
            exact(
                &json!(y.dignity(c["args"][0].as_str().unwrap())),
                &c["expected"],
                c["id"].as_str().unwrap(),
            );
        }
    }
    #[test]
    fn owned_original_yoga_wrappers() {
        for c in oracle()["cases"].as_array().unwrap() {
            let a = compute_india_yogas(&c["display"]).unwrap();
            exact(&a, &c["expected"], c["id"].as_str().unwrap());
        }
    }
    #[test]
    fn owned_independent_yoga_review_regression() {
        let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
        let path = if root.join("test-data").exists() {
            root.join("test-data")
        } else {
            root.join("../../web/src-tauri/test-data")
        };
        let data: Value = serde_json::from_slice(
            &std::fs::read(path.join("india-yogas-ayurdaya-review-regression.json")).unwrap(),
        )
        .unwrap();
        for c in data["cases"].as_array().unwrap() {
            if let Some(expected) = c["expected"].get("yogas") {
                exact(
                    &compute_india_yogas(&c["display"]).unwrap(),
                    expected,
                    c["id"].as_str().unwrap(),
                );
            }
        }
    }
    #[test]
    fn owned_yoga_actual_native_kernel_compounds() {
        for c in oracle()["cases"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|c| c["native"] == true)
        {
            let mut d = crate::india_kernel::compute_india_kernel(&c["params"]).unwrap();
            let n = c["chartnum"].as_i64().unwrap();
            if n != 1 {
                crate::india_kernel::apply_india_varga(&mut d, n, None).unwrap();
            }
            exact(
                &compute_india_yogas(&d).unwrap(),
                &c["expected"],
                c["id"].as_str().unwrap(),
            );
        }
    }
}

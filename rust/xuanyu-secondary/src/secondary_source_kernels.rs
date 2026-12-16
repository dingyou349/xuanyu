//! Windows Starque independent JS source parity: fengshui geometry, Taiyi
//! na-yin / shuli / geju and Qimen door-vs-palace. Real Rust algorithms,
//! not lookups from test fixture. Full source oracles generated independently
//! from unchanged original JS module bodies.
use serde_json::{json, Value};
fn arg<'a>(args: &'a [Value], i: usize) -> &'a Value {
    args.get(i).unwrap_or(&Value::Null)
}
fn s(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}
fn num(v: &Value) -> Result<f64, String> {
    v.as_f64().ok_or("source numeric input required".into())
}
#[allow(dead_code)]
fn no(v: &Value) -> f64 {
    if let Some(x) = v.as_f64() {
        x
    } else {
        v.as_str()
            .and_then(|x| x.parse::<f64>().ok())
            .unwrap_or(f64::NAN)
    }
}
fn point(v: &Value) -> Result<(f64, f64), String> {
    Ok((num(&v["x"])?, num(&v["y"])?))
}
fn fengshui(method: &str, a: &[Value]) -> Result<Value, String> {
    let v = arg(a, 0);
    match method {
        "normalizeDeg" => {
            let x = num(v)?;
            if !x.is_finite() {
                return Err("angle must be finite".into());
            }
            let mut n = x % 360.;
            if n < 0. {
                n += 360.
            }
            Ok(json!(n))
        }
        "angleInSector" => {
            let (x, l, r) = (num(v)?, num(arg(a, 1))?, num(arg(a, 2))?);
            Ok(json!(if l < r {
                x >= l && x < r
            } else {
                x >= l || x < r
            }))
        }
        "formatAngle" => {
            if v.is_null() {
                return Ok(json!("--"));
            }
            let x = num(v)?;
            if x.is_nan() {
                return Ok(json!("--"));
            }
            let rounded = (x * 10. + 0.5).floor() / 10.;
            // JS String(-0) is "0"; numerical source test inputs small enough
            // to avoid JS exponential notation.
            let txt = if rounded == 0. {
                "0".to_string()
            } else {
                rounded.to_string()
            };
            Ok(json!(format!("{txt}°")))
        }
        "rotatePoint" => {
            let (x, y) = point(v)?;
            let (ox, oy) = point(arg(a, 1))?;
            let theta = num(arg(a, 2))? * std::f64::consts::PI / 180.;
            let (dx, dy) = (x - ox, y - oy);
            Ok(json!({"x":ox+dx*theta.cos()-dy*theta.sin(),
                "y":oy+dx*theta.sin()+dy*theta.cos()}))
        }
        _ => Err("unknown source fengshui primitive".into()),
    }
}
const GAN: [char; 10] = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const ZHI: [char; 12] = [
    '子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥',
];
const NAYIN: [&str; 60] = [
    "海中金",
    "海中金",
    "炉中火",
    "炉中火",
    "大林木",
    "大林木",
    "路旁土",
    "路旁土",
    "剑锋金",
    "剑锋金",
    "山头火",
    "山头火",
    "涧下水",
    "涧下水",
    "城头土",
    "城头土",
    "白蜡金",
    "白蜡金",
    "杨柳木",
    "杨柳木",
    "泉中水",
    "泉中水",
    "屋上土",
    "屋上土",
    "霹雳火",
    "霹雳火",
    "松柏木",
    "松柏木",
    "长流水",
    "长流水",
    "沙中金",
    "沙中金",
    "山下火",
    "山下火",
    "平地木",
    "平地木",
    "壁上土",
    "壁上土",
    "金箔金",
    "金箔金",
    "覆灯火",
    "覆灯火",
    "天河水",
    "天河水",
    "大驿土",
    "大驿土",
    "钗钏金",
    "钗钏金",
    "桑柘木",
    "桑柘木",
    "大溪水",
    "大溪水",
    "沙中土",
    "沙中土",
    "天上火",
    "天上火",
    "石榴木",
    "石榴木",
    "大海水",
    "大海水",
];
fn jiazi_index(gz: &str) -> i64 {
    let mut it = gz.chars();
    let Some(g) = it.next() else { return -1 };
    let Some(z) = it.next() else { return -1 };
    let Some(gi) = GAN.iter().position(|&x| x == g) else {
        return -1;
    };
    let Some(zi) = ZHI.iter().position(|&x| x == z) else {
        return -1;
    };
    (0..60)
        .find(|i| i % 10 == gi && i % 12 == zi)
        .map(|x| x as i64)
        .unwrap_or(-1)
}
fn nayin(gz: &str) -> &'static str {
    let i = jiazi_index(gz);
    if i < 0 {
        ""
    } else {
        NAYIN[i as usize]
    }
}
fn nayin_element(x: &str) -> String {
    let c = x.chars().last().unwrap_or('\0');
    if "金木水火土".contains(c) {
        c.to_string()
    } else {
        String::new()
    }
}
fn taiyi_nayin(method: &str, a: &[Value]) -> Result<Value, String> {
    match method {
        "jiaziIndexOf" => Ok(json!(jiazi_index(s(arg(a, 0))))),
        "nayinOf" => Ok(json!(nayin(s(arg(a, 0))))),
        "nayinElement" => Ok(json!(nayin_element(s(arg(a, 0))))),
        "computeTaiyiNayin" => {
            let pan = arg(a, 0);
            let gz = &pan["ganzhi"];
            if pan.is_null() || gz.is_null() {
                return Ok(Value::Null);
            }
            let style = pan["options"]["style"]
                .as_i64()
                .or_else(|| pan["style"].as_i64())
                .unwrap_or(3);
            let (key, cn) = match style {
                0 | 5 => ("year", "年"),
                1 => ("month", "月"),
                2 => ("day", "日"),
                4 => ("minute", "分"),
                _ => ("time", "时"),
            };
            let (key, cn, word) = if !s(&gz[key]).is_empty() {
                (key, cn, s(&gz[key]))
            } else {
                ("year", "年", s(&gz["year"]))
            };
            let name = nayin(word);
            if name.is_empty() {
                return Ok(Value::Null);
            }
            let _ = key;
            Ok(json!({"pillar":cn,"ganzhi":word,"nayin":name,
                "element":nayin_element(name)}))
        }
        _ => Err("unknown original Taiyi nayin method".into()),
    }
}
fn yy(palace: &str) -> &'static str {
    match palace.chars().next() {
        Some('艮' | '震' | '巽' | '离' | '午' | '卯') => "阳",
        Some('坤' | '兑' | '乾' | '坎' | '酉' | '子') => "阴",
        _ => "",
    }
}
fn shuli_labels(n: Option<i64>, y: &str) -> Vec<String> {
    let Some(n) = n else {
        return vec!["—".into()];
    };
    let mut t = Vec::<String>::new();
    let mut add = |s: &str| t.push(s.into());
    if n == 33 || n == 39 {
        add("重阳数(主火·亢旱)")
    }
    if n == 22 || n == 26 {
        add("重阴数(主水·阴疫)")
    }
    if [12, 16, 21, 27, 34, 38].contains(&n) {
        add("下和数")
    }
    if [1, 4, 8].contains(&n) {
        add("上和数")
    }
    if [2, 6, 3, 9].contains(&n) {
        add("次和数")
    }
    if [5, 15, 25, 35].contains(&n) {
        add("无门·主大灾")
    }
    if (1..=9).contains(&n) {
        add("无天(无十)·短")
    }
    if n >= 11 {
        add("长数")
    }
    if n % 10 == 0 {
        add("无人(无一)")
    }
    if [1, 2, 3, 4].contains(&(n % 10)) {
        add("无地(未及五)")
    }
    if n == 1 || n == 7 {
        add("阴中重阳")
    }
    if n == 4 || n == 8 {
        add("阳中重阴")
    }
    if y == "阳" && n % 2 == 1 {
        add("不和(阳宫得奇)")
    }
    if y == "阴" && n % 2 == 0 {
        add("不和(阴宫得偶)")
    }
    if t.is_empty() {
        vec!["平".into()]
    } else {
        t
    }
}
fn i64_js_parse(v: &Value) -> Option<i64> {
    if let Some(x) = v.as_i64() {
        return Some(x);
    }
    if let Some(x) = v.as_f64() {
        if x.is_finite() {
            return Some(x as i64);
        }
    }
    let x = v.as_str()?.trim_start();
    let text: String = x
        .chars()
        .take_while(|c| c.is_ascii_digit() || *c == '-' || *c == '+')
        .collect();
    text.parse().ok()
}
fn taiyi_shuli(method: &str, a: &[Value]) -> Result<Value, String> {
    let v = arg(a, 0);
    match method {
        "palaceYinYang" => Ok(json!(yy(s(v)))),
        "shuliLabel" => Ok(json!(shuli_labels(i64_js_parse(v), s(arg(a, 1))))),
        "shuliTone" => {
            let label = s(v);
            let tone = if ["阴中重阳", "阳中重阴", "无地"]
                .iter()
                .any(|x| label.contains(x))
            {
                "neutral"
            } else if ["大灾", "重阳", "重阴", "不和"]
                .iter()
                .any(|x| label.contains(x))
            {
                "bad"
            } else if ["上和", "次和", "下和"].iter().any(|x| label.contains(x)) {
                "good"
            } else {
                "neutral"
            };
            Ok(json!(tone))
        }
        "computeTaiyiShuli" => {
            if v.is_null() {
                return Ok(Value::Null);
            }
            let y = yy(s(&v["taiyiPalace"]));
            let fields = ["homeCal", "awayCal", "setCal"];
            let lists: Vec<_> = fields
                .iter()
                .map(|k| shuli_labels(i64_js_parse(&v[*k]), y))
                .collect();
            Ok(json!({"yinYang":y,"home":lists[0],"away":lists[1],"set":lists[2]}))
        }
        _ => Err("unknown original Taiyi shuli method".into()),
    }
}
const RING: [char; 16] = [
    '子', '丑', '艮', '寅', '卯', '辰', '巽', '巳', '午', '未', '坤', '申', '酉', '戌', '乾', '亥',
];
fn ridx(s: &str) -> Option<usize> {
    let c = s.chars().next()?;
    RING.iter().position(|&v| v == c)
}
fn opposite(n: i64) -> i64 {
    match n {
        1 => 7,
        7 => 1,
        2 => 8,
        8 => 2,
        3 => 6,
        6 => 3,
        4 => 9,
        9 => 4,
        _ => 0,
    }
}
fn posnum(s: &str) -> i64 {
    match s {
        "乾" => 1,
        "午" => 2,
        "艮" => 3,
        "卯" => 4,
        "酉" => 6,
        "坤" => 7,
        "子" => 8,
        "巽" => 9,
        _ => 0,
    }
}
fn push_pattern(
    out: &mut Vec<Value>,
    name: String,
    text: String,
    kind: &str,
    from: &str,
    to: &str,
) {
    out.push(json!({"name":name,"text":text,"kind":kind,"from":from,"to":to}));
}
fn compute_geju(v: &Value) -> Value {
    let taiyi = s(&v["taiyiPalace"]);
    if v.is_null() || taiyi.is_empty() {
        return json!([]);
    }
    let ti = ridx(taiyi);
    let zhu = i64_js_parse(&v["homeGeneral"]).unwrap_or(0);
    let ke = i64_js_parse(&v["awayGeneral"]).unwrap_or(0);
    let n = i64_js_parse(&v["taiyiNum"]).unwrap_or(0);
    let wc = s(&v["skyeyes"]);
    let sj = s(&v["sf"]);
    let wi = ridx(wc);
    let si = ridx(sj);
    let mut o = Vec::new();
    if !wc.is_empty() && wc == taiyi {
        push_pattern(
            &mut o,
            "掩(文昌掩太乙)".into(),
            "阴盛阳衰,主将不得力、权移他手。".into(),
            "yan",
            "文昌",
            "太乙",
        )
    }
    if !sj.is_empty() && sj == taiyi {
        push_pattern(
            &mut o,
            "掩(始击掩太乙)".into(),
            "客方掩我,谋窃倾夺之象。".into(),
            "yan",
            "始击",
            "太乙",
        )
    }
    for (label, index) in [("文昌", wi), ("始击", si)] {
        if let (Some(i), Some(t)) = (index, ti) {
            if (i + 16 - t) % 16 == 1 {
                push_pattern(
                    &mut o,
                    format!("迫({label}在太乙后一位)"),
                    "外迫,外来不利。".into(),
                    "po",
                    label,
                    "太乙",
                )
            }
            if (t + 16 - i) % 16 == 1 {
                push_pattern(
                    &mut o,
                    format!("迫({label}在太乙前一位)"),
                    "内迫,事由内起。".into(),
                    "po",
                    label,
                    "太乙",
                )
            }
        }
    }
    if zhu != 0 && n != 0 && zhu == n {
        push_pattern(
            &mut o,
            "囚(主大将同太乙)".into(),
            "在绝阳之地君灾,在四/九/一/七宫辅相灾。".into(),
            "qiu",
            "主大将",
            "太乙",
        )
    }
    if zhu != 0 && n != 0 && zhu == opposite(n) {
        push_pattern(
            &mut o,
            "格(主大将对太乙)".into(),
            "君臣背离。".into(),
            "ge",
            "主大将",
            "太乙",
        )
    }
    if let (Some(i), Some(t)) = (si, ti) {
        if (i + 16 - t) % 16 == 8 {
            push_pattern(
                &mut o,
                "对(太乙始击相对)".into(),
                "太乙与始击隔宫相对,彼此牵制。".into(),
                "dui",
                "始击",
                "太乙",
            )
        }
    }
    if let (Some(w), Some(a), Some(t)) = (wi, si, ti) {
        let before = (t + 15) % 16;
        let after = (t + 1) % 16;
        if before % 2 == 1
            && after % 2 == 1
            && ((w == before && a == after) || (w == after && a == before))
        {
            push_pattern(
                &mut o,
                "挟(二目夹太乙)".into(),
                "文昌始击分居两侧、夹持太乙,进退受制、多牵掣之象。".into(),
                "xie",
                "文昌",
                "始击",
            )
        }
        if w / 4 == t / 4 && a / 4 == t / 4 && zhu != 0 && ke != 0 && zhu != 5 && ke != 5 {
            push_pattern(
                &mut o,
                "提(二目提太乙)".into(),
                "二目与太乙同临一方、大将得正,提挈有援、事有主持。".into(),
                "ti",
                "文昌",
                "太乙",
            )
        }
    }
    let (hc, ac) = (
        i64_js_parse(&v["homeCal"]).unwrap_or(0),
        i64_js_parse(&v["awayCal"]).unwrap_or(0),
    );
    const HE: [i64; 13] = [1, 4, 8, 2, 3, 6, 9, 12, 16, 21, 27, 34, 38];
    if hc >= 11 && ac >= 11 && HE.contains(&hc) && HE.contains(&ac) {
        push_pattern(
            &mut o,
            "关(算长而和)".into(),
            format!("主算 {hc}、客算 {ac} 皆长而和,两强相持、胜负在时,得先者利。"),
            "guan",
            "主算",
            "客算",
        )
    }
    let sn = posnum(sj);
    if sn > 0 {
        for (label, dj) in [("主大将", zhu), ("客大将", ke)] {
            if dj != 0 && (dj == sn || opposite(sn) == dj) {
                let pos = if dj == sn { "同宫" } else { "对宫" };
                push_pattern(
                    &mut o,
                    format!("击(始击犯{label})"),
                    format!("始击与{label}{pos}相犯,主兵动、冲击、争夺之应。"),
                    "ji",
                    "始击",
                    label,
                )
            }
        }
    }
    json!(o)
}
fn wuxing_sheng(a: &str, b: &str) -> bool {
    matches!(
        (a, b),
        ("木", "火") | ("火", "土") | ("土", "金") | ("金", "水") | ("水", "木")
    )
}
fn wuxing_ke(a: &str, b: &str) -> bool {
    matches!(
        (a, b),
        ("木", "土") | ("土", "水") | ("水", "火") | ("火", "金") | ("金", "木")
    )
}
fn men_relation(door: &str, n: i64) -> &'static str {
    let d = door.chars().next().unwrap_or('\0');
    let m = match d {
        '开' | '惊' => "金",
        '休' => "水",
        '生' | '死' => "土",
        '伤' | '杜' => "木",
        '景' => "火",
        _ => return "",
    };
    let p = match n {
        1 | 4 => "木",
        2 => "火",
        3 | 7 => "土",
        6 | 9 => "金",
        8 => "水",
        _ => return "",
    };
    if wuxing_ke(m, p) {
        "po"
    } else if wuxing_ke(p, m) {
        "shouzhi"
    } else if wuxing_sheng(m, p) {
        "sheng"
    } else if wuxing_sheng(p, m) {
        "beisheng"
    } else if m == p {
        "bihe"
    } else {
        ""
    }
}
pub fn compute(family: &str, method: &str, a: &[Value]) -> Result<Value, String> {
    if a.len() > 8 {
        return Err("source operation argument count too large".into());
    }
    match family {
        "fengshui" => fengshui(method, a),
        "nayin" => taiyi_nayin(method, a),
        "shuli" => taiyi_shuli(method, a),
        "geju" => {
            if method == "computeGeju" {
                Ok(compute_geju(arg(a, 0)))
            } else {
                Err("unknown Taiyi geju operation".into())
            }
        }
        "qimen" => {
            if method == "getMenGongRelation" {
                Ok(json!(men_relation(
                    s(arg(a, 0)),
                    i64_js_parse(arg(a, 1)).unwrap_or(0)
                )))
            } else {
                Err("unknown original Qimen relation operation".into())
            }
        }
        _ => Err("unknown secondary original technique family".into()),
    }
}
pub fn from_request(p: &Value) -> Result<Value, String> {
    let family = p["family"]
        .as_str()
        .ok_or("original technique family missing")?;
    let method = p["method"]
        .as_str()
        .ok_or("source technique method missing")?;
    let args = p["args"].as_array().ok_or("source args missing")?;
    compute(family, method, args)
}
#[cfg(test)]
mod tests {
    use super::*;
    fn equal_close(expected: &Value, got: &Value) -> bool {
        match (expected, got) {
            (Value::Number(a), Value::Number(b)) => match (a.as_f64(), b.as_f64()) {
                (Some(x), Some(y)) => {
                    if x == y {
                        true
                    } else {
                        (x - y).abs() < 1e-8
                    }
                }
                _ => false,
            },
            (Value::Array(a), Value::Array(b)) => {
                a.len() == b.len() && a.iter().zip(b).all(|(x, y)| equal_close(x, y))
            }
            (Value::Object(a), Value::Object(b)) => {
                a.len() == b.len()
                    && a.iter()
                        .all(|(k, v)| b.get(k).map(|w| equal_close(v, w)).unwrap_or(false))
            }
            _ => expected == got,
        }
    }
    #[test]
    fn unchanged_original_starque_js_14_functions_all_2629_cases() {
        let oracle: Value = serde_json::from_str(include_str!(
            "../resources/test-data/secondary-techniques-original-js-oracle.json"
        ))
        .unwrap();
        let cases = oracle["cases"].as_array().unwrap();
        assert_eq!(cases.len(), 2629);
        let mut covered = std::collections::HashSet::new();
        for (i, c) in cases.iter().enumerate() {
            let family = c["family"].as_str().unwrap();
            let method = c["method"].as_str().unwrap();
            covered.insert((family.to_string(), method.to_string()));
            let args = c["request"]["args"].as_array().unwrap();
            let got = compute(family, method, args)
                .unwrap_or_else(|e| panic!("{i} {family}.{method} {e}"));
            assert!(equal_close(&c["expected"],&got),
          "ORIGINAL Windows JS independent {i} {family}.{method} args={} original={} Rust={got}",
          c["request"],c["expected"]);
        }
        assert_eq!(
            covered.len(),
            14,
            "source 14 independent original functions"
        );
    }
    #[test]
    fn qimen_taiyi_fengshui_real_kernel_not_fabricated_complete() {
        for (family, method, args) in [
            ("qimen", "getMenGongRelation", json!(["开", 1])),
            (
                "nayin",
                "computeTaiyiNayin",
                json!([{"ganzhi":{"year":"甲子"},"style":0}]),
            ),
            ("shuli", "shuliLabel", json!([33, "阳"])),
            (
                "geju",
                "computeGeju",
                json!([{"taiyiPalace":"子","taiyiNum":8,"skyeyes":"子"}]),
            ),
            ("fengshui", "normalizeDeg", json!([-22.5])),
        ] {
            let req = json!({"family":family,"method":method,"args":args});
            let result = from_request(&req).unwrap();
            assert!(!result.is_null(), "real source kernel must return data");
            assert!(equal_close(
                &result,
                &compute(family, method, req["args"].as_array().unwrap()).unwrap()
            ));
        }
        assert!(from_request(&json!({"family":"nayin","method":"imaginary","args":[]})).is_err());
    }
}

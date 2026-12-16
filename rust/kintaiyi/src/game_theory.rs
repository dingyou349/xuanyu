//! Taiyi's optional zero-sum game, ported from the reference kintaiyi
//! `game_theory.py`. The inputs are the raw pan, before school overlays.
use serde_json::{json, Value};

const STRATEGIES: [&str; 4] = ["謀攻（智取）", "正攻（硬打）", "奇兵（偷襲）", "守勢（固守）"];

fn text(value: &Value) -> String {
    match value {
        Value::Null => String::new(),
        Value::String(s) => s.clone(),
        Value::Array(items) => items.iter().map(text).collect::<Vec<_>>().join(" "),
        other => other.to_string(),
    }
}

fn number(value: &Value) -> f64 {
    let v = value.as_array().and_then(|v| v.first()).unwrap_or(value);
    v.as_f64().or_else(|| v.as_str().and_then(|s| s.parse().ok())).unwrap_or(0.0)
}

fn round4(value: f64) -> f64 {
    format!("{value:.4}").parse().unwrap_or(0.0)
}

fn add_row(matrix: &mut [[f64; 4]; 4], row: usize, value: f64) {
    for cell in &mut matrix[row] { *cell += value; }
}

fn add_all(matrix: &mut [[f64; 4]; 4], value: f64) {
    for row in matrix { for cell in row { *cell += value; } }
}

fn strength(value: &Value) -> f64 {
    let Some(items) = value.as_array() else { return 0.0; };
    if items.len() < 2 { return 0.0; }
    let desc = text(&items[1]);
    if desc.contains('旺') || desc.contains("三才足數") { 0.6 }
    else if desc.contains("上和") { 0.3 }
    else if desc.contains("下和") { 0.1 }
    else if desc.contains("純陽") || desc.contains("純陰") { -0.2 }
    else if ["衰", "無天", "無地", "無人"].iter().any(|s| desc.contains(s)) { -0.5 }
    else { 0.0 }
}

/// Two-phase simplex in standard form, using the same Bland pivot rule as the
/// bundled reference fallback. Returns None on an infeasible/unbounded LP.
fn simplex(c: &[f64], a: &[Vec<f64>], b: &[f64]) -> Option<Vec<f64>> {
    let m = a.len();
    let n = c.len();
    let width = n + m + 1;
    let mut table = vec![vec![0.0; width]; m + 1];
    let mut basis = (n..n + m).collect::<Vec<_>>();
    for i in 0..m {
        let sign = if b[i] < 0.0 { -1.0 } else { 1.0 };
        for j in 0..n { table[i][j] = a[i][j] * sign; }
        table[i][n + i] = 1.0;
        table[i][width - 1] = b[i] * sign;
        table[m][n + i] = 1.0;
    }
    for i in 0..m { for j in 0..width { let v = table[i][j]; table[m][j] -= v; } }

    fn pivot(t: &mut [Vec<f64>], basis: &mut [usize], allowed: usize) -> bool {
        let m = basis.len();
        let width = t[0].len();
        for _ in 0..500 {
            let Some(enter) = (0..allowed).find(|&j| t[m][j] < -1e-12) else { return true; };
            let leave = (0..m).filter(|&i| t[i][enter] > 1e-12).min_by(|&i, &j| {
                let left = t[i][width - 1] / t[i][enter];
                let right = t[j][width - 1] / t[j][enter];
                left.total_cmp(&right).then_with(|| basis[i].cmp(&basis[j]))
            });
            let Some(leave) = leave else { return false; };
            let p = t[leave][enter];
            for j in 0..width { t[leave][j] /= p; }
            let row = t[leave].clone();
            for i in 0..=m {
                if i != leave && t[i][enter].abs() > 1e-15 {
                    let factor = t[i][enter];
                    for j in 0..width { t[i][j] -= factor * row[j]; }
                }
            }
            basis[leave] = enter;
        }
        false
    }

    if !pivot(&mut table, &mut basis, n + m) || table[m][width - 1] < -1e-8 { return None; }
    for i in 0..m {
        if basis[i] >= n {
            if let Some(enter) = (0..n).find(|&j| table[i][j].abs() > 1e-12) {
                let p = table[i][enter];
                for j in 0..width { table[i][j] /= p; }
                let row = table[i].clone();
                for k in 0..=m {
                    if k != i && table[k][enter].abs() > 1e-15 {
                        let factor = table[k][enter];
                        for j in 0..width { table[k][j] -= factor * row[j]; }
                    }
                }
                basis[i] = enter;
            }
        }
    }
    let mut t2 = vec![vec![0.0; n + 1]; m + 1];
    for i in 0..m {
        t2[i][..n].copy_from_slice(&table[i][..n]);
        t2[i][n] = table[i][width - 1];
    }
    t2[m][..n].copy_from_slice(c);
    for i in 0..m {
        if basis[i] < n {
            for j in 0..=n { let v = t2[i][j]; t2[m][j] -= c[basis[i]] * v; }
        }
    }
    if !pivot(&mut t2, &mut basis, n) { return None; }
    let mut x = vec![0.0; n];
    for i in 0..m { if basis[i] < n { x[basis[i]] = t2[i][n]; } }
    Some(x)
}

/// Maximin (home) or minimax (away); the unconstrained game value is split
/// into positive and negative parts, with four inequality slack variables.
fn equilibrium(matrix: &[[f64; 4]; 4], home: bool) -> Option<([f64; 4], f64)> {
    let mut a = vec![vec![0.0; 10]; 5];
    let b = [0.0, 0.0, 0.0, 0.0, 1.0];
    for i in 0..4 {
        for j in 0..4 { a[i][j] = if home { -matrix[j][i] } else { matrix[i][j] }; }
        a[i][4] = if home { 1.0 } else { -1.0 };
        a[i][5] = -a[i][4];
        a[i][6 + i] = 1.0;
        a[4][i] = 1.0;
    }
    let mut c = [0.0; 10];
    c[4] = if home { -1.0 } else { 1.0 };
    c[5] = -c[4];
    let x = simplex(&c, &a, &b)?;
    let mut strategy = [0.0; 4];
    for i in 0..4 { strategy[i] = x[i].max(0.0); }
    let sum = strategy.iter().sum::<f64>();
    if !sum.is_finite() || sum < 1e-10 { return None; }
    for p in &mut strategy { *p /= sum; }
    let value = x[4] - x[5];
    if !value.is_finite() { return None; }
    Some((strategy, value))
}

/// Return the reference report or None if its linear program cannot be solved.
pub fn analyze(raw: &Value) -> Option<Value> {
    let raw = raw.as_object()?;
    let get = |key: &str| raw.get(key).unwrap_or(&Value::Null);
    let mut matrix = [
        [0.0, 1.0, -1.0, 2.0], [-1.0, 0.0, 2.0, 1.0],
        [1.0, -2.0, 0.0, 1.5], [-2.0, -1.0, -1.5, 0.0],
    ];
    let relation = text(get("推主客相闗法"));
    let base = [("主勝", 2.0), ("客勝", -2.0), ("主將囚，不利主", -3.0), ("和", 0.0)]
        .iter().find(|(k, _)| relation.contains(k)).map_or(0.0, |(_, v)| *v);
    add_all(&mut matrix, base);
    let (home, away) = (number(get("主算")), number(get("客算")));
    if home + away != 0.0 { add_all(&mut matrix, (home - away) / (home + away) * 1.5); }

    for (key, row, col, delta) in [
        ("推雷公入水", 0, 2, 1.5), ("推臨津問道", 1, 0, 1.0), ("推獅子反擲", 2, 1, 1.5),
        ("推白雲捲空", 0, 3, 1.0), ("推猛虎相拒", 1, 2, -1.0), ("推白龍得雲", 2, 0, 1.0),
        ("推回軍無言", 3, 1, 1.0),
    ] {
        if let Some(v) = raw.get(key).filter(|v| !v.is_null()) {
            let wording = text(v);
            matrix[row][col] += if ['成', '吉', '正', '利'].iter().any(|c| wording.contains(*c)) { delta } else { -delta * 0.5 };
        }
    }
    let door = match text(get("八門值事")).trim() {
        "開" | "生" => 1.0, "休" | "景" => 0.5, "傷" | "驚" => -0.5, "死" => -1.0, _ => 0.0,
    };
    add_row(&mut matrix, 0, door);
    let kook = get("局式");
    let description = text(&kook["文"]);
    let dun = if description.contains('陽') { "陽" } else if description.contains('陰') { "陰" } else { "" };
    let year = text(&kook["年"]);
    let num = number(&kook["數"]) as i64;
    let palace = number(get("太乙落宮")) as i64;
    let bias = match dun { "陽" => [0.3, 0.4, 0.2, -0.3], "陰" => [-0.2, -0.3, 0.2, 0.5], _ => [0.0; 4] };
    for (i, value) in bias.into_iter().enumerate() { add_row(&mut matrix, i, value); }
    for (i, value) in match year.as_str() {
        "理天" => vec![(0, 0.5)], "理地" => vec![(3, 0.5)], "理人" => vec![(1, 0.3), (2, 0.3)], _ => vec![],
    } { add_row(&mut matrix, i, value); }
    for (i, value) in match palace {
        1 => vec![(3, 0.8)], 2 => vec![(3, 0.5), (1, -0.3)], 3 => vec![(2, 0.8)],
        4 => vec![(0, 0.6), (2, 0.4)], 6 => vec![(1, 0.8)], 7 => vec![(1, 0.5), (0, 0.3)],
        8 => vec![(3, 0.6), (0, 0.4)], 9 => vec![(0, 0.8)], _ => vec![],
    } { add_row(&mut matrix, i, value); }
    let (home_strength, away_strength) = (strength(get("主算")), strength(get("客算")));
    add_row(&mut matrix, 0, home_strength * 0.5);
    add_row(&mut matrix, 1, home_strength * 0.5);
    add_row(&mut matrix, 2, -away_strength * 0.3);
    add_row(&mut matrix, 3, -away_strength * 0.3);
    let (doors, generals) = (text(get("推三門具不具")), text(get("推五將發不發")));
    let mut disposition = if doors.contains("三門具") { -0.4 } else if doors.contains("三門不具") { 0.3 } else { 0.0 };
    disposition += if generals.contains("不發") || generals.contains("不出中門") { -0.5 } else if generals.contains("五將發") { 0.4 } else { 0.0 };
    if disposition > 0.0 {
        add_row(&mut matrix, 0, disposition * 0.5); add_row(&mut matrix, 1, disposition * 0.5);
    } else {
        add_row(&mut matrix, 3, -disposition * 0.5); add_row(&mut matrix, 2, -disposition * 0.3);
    }
    add_all(&mut matrix, (number(get("定算")) - 25.0) / 50.0);
    // Python receives integer keys here, before the raw result is serialized.
    let palace_key = palace.to_string();
    let status = text(get("八宮旺衰").get(palace_key.as_str()).unwrap_or(&Value::Null));
    let status_bonus = match status.as_str() {
        "旺" => 1.0, "相" => 0.5, "胎" => 0.2, "沒" => -0.3, "死" => -0.8,
        "囚" => -0.5, "休" => 0.0, "廢" => -0.4, _ => 0.0,
    };
    add_all(&mut matrix, status_bonus * 0.5);
    let (home_strategy, value) = equilibrium(&matrix, true)?;
    let (away_strategy, away_value) = equilibrium(&matrix, false)?;
    if (value - away_value).abs() > 1e-7 { return None; }
    let best = |s: &[f64; 4]| (0..4).max_by(|&a, &b| s[a].total_cmp(&s[b]).then_with(|| b.cmp(&a))).unwrap_or(0);
    let home_best = STRATEGIES[best(&home_strategy)];
    let away_best = STRATEGIES[best(&away_strategy)];
    let judgment = if value > 1.0 { "主方大勝（博弈均衡值顯著正值，主方策略佔優）" }
        else if value > 0.0 { "主方小勝（博弈均衡值略正，主方略佔優勢）" }
        else if value == 0.0 { "主客均勢（博弈均衡值為零，雙方勢均力敵）" }
        else if value > -1.0 { "客方小勝（博弈均衡值略負，客方略佔優勢）" }
        else { "客方大勝（博弈均衡值顯著負值，客方策略佔優）" };
    let details = if num > 0 {
        format!("（{dun}遁{num}局{}{}）", if year.is_empty() { String::new() } else { format!("、{year}") },
            if palace == 0 { String::new() } else { format!("、太乙落{palace}宮") })
    } else { String::new() };
    let percent = round4(home_strategy[best(&home_strategy)]) * 100.0;
    let suggestion = format!("依太乙推主客相闗法、七大兵法、太乙局數與落宮{details}，結合現代博弈論 Nash 均衡，主方最適策略為「{home_best}」（配置比例 {percent:.1}%），最大期望支付值為 {value:.4}。");
    let ratios: serde_json::Map<String, Value> = STRATEGIES.iter().enumerate().map(|(i, s)| ((*s).into(), json!(round4(home_strategy[i])))).collect();
    Some(json!({
        "主方策略列": STRATEGIES, "客方策略列": STRATEGIES, "支付矩陣": matrix,
        "主方均衡策略": home_strategy.map(round4), "客方均衡策略": away_strategy.map(round4),
        "博弈均衡值": round4(value), "主方最優純策略": home_best, "客方最優純策略": away_best,
        "古法推主客相闗": if relation.is_empty() { "無" } else { &relation }, "主方勝率判斷": judgment,
        "LP最大勝率": {"最優策略比例": ratios, "最大期望支付值": round4(value), "主要建議策略": home_best, "建議文字": suggestion},
        "太乙局數摘要": {"局數": num, "遁法": if dun.is_empty() { String::from("未知") } else { format!("{dun}遁") },
            "三才理年": if year.is_empty() { "未知" } else { &year }, "局式文字": description},
        "太乙落宮": palace, "八宮旺衰狀態": status,
    }))
}

//! Sikidy's four mother columns, transpose, XOR cascade and reference checks.
//! Derived from `astrostudy/geomancy/sikidy.py` and `chart.py`.
use std::sync::OnceLock;

use serde_json::{json, Map, Value};

use super::{points, row, Geo, CastRng};

fn metadata() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| serde_json::from_str(include_str!("../../data/geomancy/sikidy.json"))
        .expect("sikidy metadata"))
}

fn rows(figure: u32) -> Vec<u32> {
    (0..4).rev().map(|bit| row(figure, bit)).collect()
}

pub(super) fn cast(g: &Geo, rng: &mut CastRng) -> Value {
    let mut columns = [0u32; 16];
    for column in &mut columns[..4] {
        *column = (0..4).fold(0, |acc, _| (acc << 1) | rng.below(2) as u32);
    }
    for k in 0..4 {
        columns[4 + k] = (0..4).fold(0, |acc, mother| (acc << 1) | row(columns[mother], 3 - k as u32));
    }
    columns[8] = columns[6] ^ columns[7];
    columns[9] = columns[4] ^ columns[5];
    columns[10] = columns[2] ^ columns[3];
    columns[11] = columns[0] ^ columns[1];
    columns[12] = columns[8] ^ columns[9];
    columns[13] = columns[10] ^ columns[11];
    columns[14] = columns[12] ^ columns[13];
    columns[15] = columns[14] ^ columns[0];

    let duplicate = (0..16).any(|i| (i + 1..16).any(|j| columns[i] == columns[j]));
    let check2 = (columns[12] ^ columns[15]) == (columns[13] ^ columns[0])
        && (columns[13] ^ columns[0]) == (columns[10] ^ columns[1]);
    let valid = duplicate && check2 && columns[14].count_ones() % 2 == 0;
    let valid_check2b = (columns[1] ^ columns[15]) == (columns[10] ^ columns[12])
        && (columns[10] ^ columns[12]) == (columns[11] ^ columns[14]);
    let red = columns[..4].iter().all(|column| *column == 0);

    let mut princes = Vec::new();
    let mut slaves = Vec::new();
    let mut column_data = Map::new();
    let mut compare = Map::new();
    for (i, &column) in columns.iter().enumerate() {
        let number = i + 1;
        if points(column) % 2 == 0 { princes.push(number); } else { slaves.push(number); }
        let key = number.to_string();
        let meta = &metadata()["columns"][&key];
        column_data.insert(key.clone(), json!({"name":meta["name"], "rows":rows(column),
            "figure":g.name(column), "role":meta["role"], "meaning":meta["meaning"]}));
        if i > 0 {
            compare.insert(key, json!({"equal":columns[0] == column, "xor":rows(columns[0] ^ column),
                "figure_a":columns[0], "figure_b":column,
                "points_a":points(columns[0]), "points_b":points(column)}));
        }
    }

    let specs = [("east", "东", "noble"), ("south", "南", "noble"),
        ("west", "西", "servile"), ("north", "北", "servile")];
    let mut quadrants = Map::new();
    let mut counts = Map::new();
    let mut singles = Vec::new();
    let mut all_present = true;
    for (index, (key, zh, valence)) in specs.iter().enumerate() {
        let group: Vec<usize> = (index * 4 + 1..=index * 4 + 4).collect();
        let count = group.iter().filter(|number| princes.contains(number)).count();
        if count == 0 { all_present = false; }
        if count == 1 { singles.push(*key); }
        counts.insert((*key).to_string(), json!(count));
        quadrants.insert((*key).to_string(), json!({"zh":zh,"valence":valence,"cols":group,
            "princes":count,"slaves":4-count}));
    }
    json!({"columns":column_data, "valid":valid, "valid_check2b":valid_check2b,
        "red_sikidy":red, "princes":princes, "slaves":slaves, "compare":compare,
        "quadrants":{"synthesized":true,"note":"逐列配属为合成参考,基准仅载东南为贵地、西北为奴地。",
            "quadrants":quadrants},
        "tokan":{"is_tokan":all_present && !singles.is_empty(), "singleton_quadrants":singles,
            "prince_counts":counts, "note":"四方俱全且有方仅一代表 → 独座之局"}})
}

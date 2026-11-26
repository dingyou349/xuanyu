//! Structural Ifa comparison only, matching `astrostudy/geomancy/ifa.py`.
//! The reference explicitly excludes divination and requires a cultural notice.
use std::sync::OnceLock;
use serde_json::{json, Value};
use super::{fig_obj, marks_of, Geo, CastRng};

fn metadata() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| serde_json::from_str(include_str!("../../data/geomancy/ifa_odu.json"))
        .expect("Ifa structural metadata"))
}

pub(super) fn notice() -> Value { metadata()["cultural_notice"].clone() }

pub(super) fn cast(g: &Geo, rng: &mut CastRng, number_system: &str, names_system: &str) -> Value {
    let right = (0..4).fold(0, |figure, _| (figure << 1) | rng.below(2) as u32);
    let left = (0..4).fold(0, |figure, _| (figure << 1) | rng.below(2) as u32);
    let column = |figure| {
        let entry = g.odu(figure).expect("complete 16-figure Meji table");
        json!({"figure_int":figure, "figure":g.name(figure), "marks":marks_of(figure),
            "odu_name":entry["name"], "odu_alt_name":entry["alt_name"], "seniority":entry["seniority"]})
    };
    let right_column = column(right);
    let left_column = column(left);
    let is_meji = right == left;
    let right_name = right_column["odu_name"].as_str().expect("Meji name");
    let left_name = left_column["odu_name"].as_str().expect("Meji name");
    let label = if is_meji { right_name.to_string() } else { format!("{right_name}-{left_name}") };
    json!({"right":right_column, "left":left_column, "is_meji":is_meji, "label":label,
        "read_direction":metadata()["structure"]["read_direction"], "cast_method":"opele",
        "cast_method_note":metadata()["cast_methods"]["opele"], "cultural_notice":notice(),
        "structure":metadata()["structure"], "meji_reference":g.meji,
        "figure_right":fig_obj(g, right, number_system, names_system),
        "figure_left":fig_obj(g, left, number_system, names_system)})
}

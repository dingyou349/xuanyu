//! StarQue v3.15 getParallel relation tables with a one-degree orb.
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet};

const PARALLEL_ORB: f64 = 1.0;

const ALL_POINTS: [&str; 28] = [
    "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn",
    "Uranus", "Neptune", "Pluto", "Chiron", "North Node", "South Node",
    "Syzygy", "Pars Fortuna", "Dark Moon", "Purple Clouds", "Pholus",
    "Ceres", "Pallas", "Juno", "Vesta", "Intp_Apog", "Intp_Perg",
    "MC", "IC", "Asc", "Desc",
];

/// Receives only actual chart objects. Missing or non-finite declinations are
/// skipped, never treated as zero or extrapolated from guessed longitudes.
pub(super) fn decl_parallel(objects: &[Value]) -> Value {
    let mut decls: BTreeMap<&str, f64> = BTreeMap::new();
    for obj in objects {
        if let (Some(id), Some(decl)) = (obj["id"].as_str(), obj["decl"].as_f64()) {
            if ALL_POINTS.contains(&id) && decl.is_finite() {
                decls.entry(id).or_insert(decl);
            }
        }
    }
    let mut contra: BTreeMap<&str, BTreeSet<&str>> = BTreeMap::new();
    for a in ALL_POINTS {
        let Some(da) = decls.get(a) else { continue };
        for b in ALL_POINTS {
            if a == b || matches!((a, b),
                ("Asc", "Desc") | ("Desc", "Asc") | ("MC", "IC") | ("IC", "MC") |
                ("North Node", "South Node") | ("South Node", "North Node")) { continue; }
            let Some(db) = decls.get(b) else { continue };
            if da * db <= 0.0 && (da.abs() - db.abs()).abs() <= PARALLEL_ORB {
                contra.entry(a).or_default().insert(b);
            }
        }
    }
    let contra: BTreeMap<&str, Vec<&str>> = contra.into_iter()
        .map(|(id, values)| (id, values.into_iter().collect())).collect();
    let parallel = parallel_groups(&decls);
    json!({"parallel": parallel, "contraParallel":contra})
}

fn parallel_groups<'a>(decls: &BTreeMap<&'a str, f64>) -> Vec<Vec<&'a str>> {
    let mut groups = Vec::new();
    for sign in [1.0, -1.0] {
        let mut points: Vec<_> = decls.iter()
            .filter_map(|(&id, &decl)| (decl * sign > 0.0).then_some((decl, id)))
            .collect();
        points.sort_unstable_by(|a, b| a.0.total_cmp(&b.0).then_with(|| a.1.cmp(b.1)));
        // A group spans at most one degree. A window whose right edge
        // stays the same is contained in the window we already recorded.
        let mut end = 0;
        for start in 0..points.len() {
            let previous_end = end;
            end = end.max(start);
            while end + 1 < points.len() && points[end + 1].0 - points[start].0 <= PARALLEL_ORB {
                end += 1;
            }
            if start < end && end > previous_end {
                let mut group: Vec<_> = points[start..=end].iter().map(|&(_, id)| id).collect();
                group.sort_unstable();
                groups.push(group);
            }
        }
    }
    groups.sort_unstable();
    groups
}

#[cfg(test)]
mod original_parallel_tests {
    use super::*;
    #[test]
    fn v315_parallel_groups_are_maximal_and_independent_of_point_order() {
        // StarQue v3.15.0 parallelGroups run with this synthetic chart.
        let decls = [
            ("Sun", 12.0), ("Moon", 12.7), ("Mercury", 11.4),
            ("Venus", -12.0), ("Mars", -12.7), ("Jupiter", -11.5),
            ("Saturn", 0.0), ("Uranus", 0.0), ("Neptune", 3.0),
            ("Asc", -3.0), ("MC", 3.99),
        ];
        let mut objects: Vec<Value> = decls.into_iter()
            .map(|(id, decl)| json!({"id":id,"decl":decl})).collect();
        let expected = json!({
            "parallel":[
                ["Jupiter","Venus"],
                ["MC","Neptune"],
                ["Mars","Venus"],
                ["Mercury","Sun"],
                ["Moon","Sun"]
            ],
            "contraParallel":{
                "Asc":["MC","Neptune"],
                "Jupiter":["Mercury","Sun"],
                "MC":["Asc"],
                "Mars":["Moon","Sun"],
                "Mercury":["Jupiter","Venus"],
                "Moon":["Mars","Venus"],
                "Neptune":["Asc"],
                "Saturn":["Uranus"],
                "Sun":["Jupiter","Mars","Venus"],
                "Uranus":["Saturn"],
                "Venus":["Mercury","Moon","Sun"]
            }
        });
        assert_eq!(decl_parallel(&objects), expected);
        objects.reverse();
        assert_eq!(decl_parallel(&objects), expected);
    }
    #[test]
    fn exactly_one_degree_is_included_missing_or_invalid_decl_never_fabricated() {
        let input = vec![
            json!({"id":"Sun","decl":10.0}),
            json!({"id":"Moon","decl":11.0}),
            json!({"id":"Mars","decl":-11.0}),
            json!({"id":"Venus","decl":"11.0"}),
            json!({"id":"Neptune","decl":null}),
            json!({"id":"External","decl":10.0}),
        ];
        let result = decl_parallel(&input);
        assert_eq!(result["parallel"], json!([["Moon","Sun"]]));
        assert_eq!(result["contraParallel"]["Moon"], json!(["Mars"]));
        assert!(result["contraParallel"].get("Venus").is_none());
    }
}

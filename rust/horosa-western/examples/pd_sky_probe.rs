use serde_json::json;

fn main() {
    let args: Vec<_> = std::env::args().collect();
    let projection = args.get(1).map(String::as_str).unwrap_or("ptolemy");
    let mut q = json!({"date":"1990/01/01", "time":"12:00:00", "zone":"+08:00",
        "lat":"39n54", "lon":"116e24", "pdYears":50, "pdaspects":[0,90],
        "pdProjection":projection, "pdFrame":"alcabitius"});
    match args.get(2).map(String::as_str) {
        Some("method") => q["pdMethod"] = json!(projection),
        Some("extras") => { q["pdAntiscia"] = json!(1); q["pdTerms"] = json!(1); q["pdParallel"] = json!(1); },
        Some("bounds") => q["pdtype"] = json!(2),
        Some("bounds_reverse") => { q["pdtype"] = json!(3); q["termsVariant"] = json!(1); },
        Some("bounds_reverse_terms") => { q["pdtype"] = json!(3); q["termsVariant"] = json!(1); q["pdTerms"] = json!(1); },
        Some("bounds_future") => { q["date"] = json!("2021/05/06"); q["pdtype"] = json!(2); },
        Some("roster") | Some("roster_method") => {
            q["pdSignificators"] = json!(["Desc", "IC", "Spirit", "Syzygy", "Cusps", "Stars", "Lots"]);
            q["pdPromissorTypes"] = json!(["cusps", "stars", "lots"]);
            if args.get(2).map(String::as_str) == Some("roster_method") {
                q["pdMethod"] = json!(projection);
            }
        },
        Some("lots_method") => { q["pdMethod"] = json!(projection); q["pdSignificators"] = json!(["Lots"]); },
        Some("framework_bounds") => q["pdFramework"] = json!("bounds"),
        Some("framework_release") => q["pdFramework"] = json!("release"),
        Some("mundo") => q["pdtype"] = json!(1),
        Some("mundo_method") => { q["pdtype"] = json!(1); q["pdMethod"] = json!(projection); },
        _ => (),
    }
    println!("{}", horosa_western::astro_primary_sky_geometry::compute(&q).unwrap());
}

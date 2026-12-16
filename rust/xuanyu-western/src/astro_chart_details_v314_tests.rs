use serde_json::Value;

#[test]
fn perfections_match_v314_reference_without_loading_other_tables() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/perfections-v314.json")).unwrap();
    for case in fixture["cases"].as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        let mut params = case["params"].clone();
        params["detailTable"] = "perfections".into();
        let actual = crate::astro_direction_swiss_original::calculate("chartdetails", &params)
            .unwrap_or_else(|err| panic!("{name}: {err}"));
        let rows = actual["perfections"].as_array().expect("perfection rows");
        let expected = case["expected"].as_array().unwrap();
        assert!(actual.get("topics").is_none(), "{name}: unrelated tables should not be calculated");
        assert_eq!(rows.len(), expected.len(), "{name}: perfection count");
        for (row, reference) in rows.iter().zip(expected) {
            for field in ["a", "b", "aspect", "applying", "datetime"] {
                assert_eq!(row[field], reference[field], "{name}: perfection {field}: {reference}");
            }
            for field in ["gap", "jd"] {
                let got = row[field].as_f64().expect("numeric perfection field");
                let want = reference[field].as_f64().unwrap();
                assert!((got - want).abs() < 0.000_01, "{name}: perfection {field} {got} vs {want}: {reference}");
            }
        }
    }
}

fn compare_hyleg(name: &str, actual: &Value, expected: &Value) {
    let rows = actual.as_array().expect("hyleg rows");
    let expected = expected.as_array().expect("reference hyleg rows");
    assert_eq!(rows.len(), expected.len(), "{name}: hyleg count");
    for (row, reference) in rows.iter().zip(expected) {
        for field in ["school", "label", "hyleg", "alcocoden"] {
            assert_eq!(row[field], reference[field], "{name}: hyleg {field}: {reference}");
        }
        if let Some(at) = reference["at"].as_f64() {
            assert!((row["at"].as_f64().expect("hyleg longitude") - at).abs() < 0.000_01, "{name}: hyleg longitude: {reference}");
        } else {
            assert!(row["at"].is_null(), "{name}: hyleg empty longitude");
        }
    }
}

fn compare_mundo(name: &str, actual: &Value, expected: &Value) {
    assert_eq!(actual["system"], expected["system"], "{name}: system");
    assert_eq!(actual["missing"], expected["missing"], "{name}: missing");
    for (group, labels, numbers) in [
        ("positions", &["point", "house"][..], &["position", "inHouse"][..]),
        ("aspects", &["a", "b", "aspect"][..], &["distance", "orb"][..]),
    ] {
        let rows = actual[group].as_array().expect("mundane rows");
        let mut reference: Vec<_> = expected[group].as_array().unwrap().iter().collect();
        if group == "aspects" {
            // v3.14 records strict orb order. For tied rows v3.15 preserves
            // their original traversal order, the point order in this table.
            let points = expected["positions"].as_array().unwrap();
            let point_rank = |id: &Value| points.iter().position(|row| &row["point"] == id).unwrap();
            for ties in reference.chunk_by_mut(|a, b|
                (a["orb"].as_f64().unwrap() - b["orb"].as_f64().unwrap()).abs() <= 1e-9)
            {
                ties.sort_by_key(|row| (point_rank(&row["a"]), point_rank(&row["b"])));
            }
        }
        assert_eq!(rows.len(), reference.len(), "{name}: {group} count");
        for (row, want) in rows.iter().zip(reference) {
            for field in labels { assert_eq!(row[*field], want[*field], "{name}: {group} {field}: {want}"); }
            for field in numbers {
                let got = row[*field].as_f64().unwrap();
                let expected = want[*field].as_f64().unwrap();
                assert!((got - expected).abs() < 0.000_01, "{name}: {group} {field} {got} vs {expected}: {want}");
            }
        }
    }
}

#[test]
fn v315_mundane_aspects_keep_generation_order_within_tied_orbs() {
    let params = serde_json::json!({
        "date": "1985/06/20", "time": "09:30:00", "zone": "+08:00",
        "lat": 30, "lon": 120, "hsys": 1, "mundoSystem": "proportional",
        "targetDate": "2026/11/15", "targetTime": "08:00:10",
    });
    let actual = crate::astro_direction_swiss_original::calculate("chartdetails", &params).unwrap();
    let aspects = actual["inMundo"]["aspects"].as_array().unwrap();
    // The v3.15 recording's alternate natal uses North Node before South Node.
    let rows: Vec<_> = aspects.iter().filter(|row|
        row["a"] == "Jupiter" && ["North Node", "South Node"].contains(&row["b"].as_str().unwrap())
    ).collect();
    assert_eq!(rows.len(), 2);
    assert_eq!(rows[0]["b"], "North Node");
    assert_eq!(rows[1]["b"], "South Node");
    assert_eq!(rows[0]["aspect"], 90);
    assert_eq!(rows[1]["aspect"], 90);
}

#[test]
fn selected_chart_details_match_v314_reference() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/chart-details-v314.json")).unwrap();
    for case in fixture["cases"].as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        let actual = crate::astro_direction_swiss_original::calculate("chartdetails", &case["params"])
            .unwrap_or_else(|err| panic!("{name}: {err}"));
        for field in ["dispositors", "anatomy", "stats", "sect", "hellenistic", "slavery", "considerations", "persian", "receptions", "relations", "topics", "patterns", "accidental", "temperament"] {
            assert_eq!(actual[field], case["expected"][field], "{name}: {field}");
        }
        // Original v3.16 (3c71f9d4), AstroExtraSrv.chartdetails, cases
        // nondefault, default/fixed-target and boundary/fixed-target. Both
        // source runs changed only these three lot names in the table.
        let mut eminence = case["expected"]["eminence"].clone();
        for row in eminence.as_array_mut().unwrap() {
            row["test"] = row["test"].as_str().unwrap()
                .replace("灵点", "精神点")
                .replace("旺点", "擢升点")
                .replace("基点", "根基点")
                .into();
        }
        assert_eq!(actual["eminence"], eminence, "{name}: eminence");
        compare_hyleg(name, &actual["hyleg"], &case["expected"]["hyleg"]);
        for (group, labels, numbers) in [
            ("rows", &["planet", "house"][..], &["aspectPower", "housePower", "power", "aspectHarmony", "dignity", "harmony"][..]),
            ("aspects", &["a", "b", "aspect"][..], &["orb", "power", "harmony"][..]),
            ("houses", &["house"][..], &["power", "harmony"][..]),
            ("signs", &["sign"][..], &["power", "harmony"][..]),
        ] {
            let rows=actual["astrodynes"][group].as_array().expect("AstroDynes rows");
            let expected=case["expected"]["astrodynes"][group].as_array().unwrap();
            assert_eq!(rows.len(), expected.len(), "{name}: astrodynes {group} count");
            for (row, reference) in rows.iter().zip(expected) {
                for field in labels { assert_eq!(row[*field],reference[*field],"{name}: astrodynes {group} {field}: {reference}"); }
                for field in numbers {
                    let got=row[*field].as_f64().unwrap(); let want=reference[*field].as_f64().unwrap();
                    assert!((got-want).abs()<0.000_01,"{name}: astrodynes {group} {field} {got} vs {want}: {reference}");
                }
            }
        }
        let crisis = &actual["crisis"];
        let crisis_expected = &case["expected"]["crisis"];
        assert!((crisis["moon"].as_f64().unwrap() - crisis_expected["moon"].as_f64().unwrap()).abs() < 0.000_01, "{name}: crisis moon");
        let rows = crisis["rows"].as_array().expect("crisis rows");
        let expected = crisis_expected["rows"].as_array().unwrap();
        assert_eq!(rows.len(), expected.len(), "{name}: crisis row count");
        for (row, reference) in rows.iter().zip(expected) {
            for field in ["step", "arc", "critical", "datetime"] { assert_eq!(row[field], reference[field], "{name}: crisis {field}"); }
            for field in ["jd", "moonLon", "days"] {
                assert!((row[field].as_f64().unwrap()-reference[field].as_f64().unwrap()).abs() < 0.000_01, "{name}: crisis {field}");
            }
        }
        let fertility = &actual["fertility"];
        let fertility_expected = &case["expected"]["fertility"];
        assert!((fertility["elongation"].as_f64().unwrap()-fertility_expected["elongation"].as_f64().unwrap()).abs()<0.000_01, "{name}: fertility elongation");
        let rows = fertility["rows"].as_array().expect("fertility rows");
        let expected = fertility_expected["rows"].as_array().unwrap();
        assert_eq!(rows.len(), expected.len(), "{name}: fertility row count");
        for (row, reference) in rows.iter().zip(expected) {
            for field in ["moonSign", "male", "datetime"] { assert_eq!(row[field], reference[field], "{name}: fertility {field}"); }
            for field in ["jd", "moonLon"] {
                assert!((row[field].as_f64().unwrap()-reference[field].as_f64().unwrap()).abs()<0.000_01, "{name}: fertility {field}");
            }
        }
        let lunar = &actual["lunarDays"];
        let lunar_expected = &case["expected"]["lunarDays"];
        for field in ["method", "newMoon", "note"] {
            assert_eq!(lunar[field], lunar_expected[field], "{name}: lunar {field}");
        }
        let rows = lunar["rows"].as_array().expect("lunar day rows");
        let expected = lunar_expected["rows"].as_array().unwrap();
        assert_eq!(rows.len(), expected.len(), "{name}: lunar row count");
        for (row, reference) in rows.iter().zip(expected) {
            for field in ["day", "start", "end", "current", "phase"] {
                assert_eq!(row[field], reference[field], "{name}: lunar {field}: {reference}");
            }
            assert!((row["hours"].as_f64().unwrap()-reference["hours"].as_f64().unwrap()).abs()<0.000_01,
                "{name}: lunar hours: {reference}");
        }
        let phase_rows = actual["sunPhases"].as_array().expect("solar phase rows");
        let phase_expected = case["expected"]["sunPhases"].as_array().unwrap();
        assert_eq!(phase_rows.len(), phase_expected.len(), "{name}: solar phase count");
        for (row, expected) in phase_rows.iter().zip(phase_expected) {
            for field in ["planet", "phase", "phaseName", "grade", "east", "motion", "sacred", "beams", "cardan", "currens", "nextStation", "nextTurn"] {
                assert_eq!(row[field], expected[field], "{name}: solar phase {field}: {expected}");
            }
            for field in ["elongation", "hours", "ratio"] {
                let got=row[field].as_f64().unwrap();
                let want=expected[field].as_f64().unwrap();
                assert!((got-want).abs()<0.000_01, "{name}: solar phase {field} {got} vs {want}: {expected}");
            }
        }
        let planet_rows = actual["planetDetails"].as_array().expect("planet detail rows");
        let planet_expected = case["expected"]["planetDetails"].as_array().unwrap();
        assert_eq!(planet_rows.len(), planet_expected.len(), "{name}: planet detail count");
        for (row, expected) in planet_rows.iter().zip(planet_expected) {
            for field in ["planet", "accelerating"] {
                assert_eq!(row[field], expected[field], "{name}: planet detail {field}: {expected}");
            }
            for field in ["lon", "lat", "speed", "speedPct", "speedMeanPct", "ra", "decl",
                "phaseAngle", "phase", "elongation", "diameter", "magnitude", "azimuth", "altitude", "apparentAltitude"] {
                let got=row[field].as_f64().unwrap();
                let want=expected[field].as_f64().unwrap();
                assert!((got-want).abs()<0.000_01, "{name}: planet detail {field} {got} vs {want}: {expected}");
            }
        }
        compare_mundo(name, &actual["inMundo"], &case["expected"]["inMundo"]);
        let hours = &actual["hourAspects"];
        let expected_hours = &case["expected"]["hourAspects"];
        assert_eq!(hours["variant"], expected_hours["variant"], "{name}: hour variant");
        for (group, labels, numbers) in [
            ("bodies", &["id"][..], &["hourAngle", "dec", "hour"][..]),
            ("pairs", &["a", "b", "aspect"][..], &["gap", "orb"][..]),
        ] {
            let rows = hours[group].as_array().expect("hour rows");
            let expected = expected_hours[group].as_array().unwrap();
            assert_eq!(rows.len(), expected.len(), "{name}: hour {group} count");
            for (row, reference) in rows.iter().zip(expected) {
                for field in labels { assert_eq!(row[*field], reference[*field], "{name}: hour {field}: {reference}"); }
                for field in numbers {
                    if reference[*field].is_null() {
                        assert!(row[*field].is_null(), "{name}: hour {field}: {reference}");
                    } else {
                        let got = row[*field].as_f64().unwrap();
                        let want = reference[*field].as_f64().unwrap();
                        assert!((got-want).abs() < 0.000_01, "{name}: hour {field} {got} vs {want}: {reference}");
                    }
                }
            }
        }
        for group in ["points", "cusps"] {
            let rows = actual["degrees"][group].as_array().expect("degree rows");
            let expected = case["expected"]["degrees"][group].as_array().unwrap();
            assert_eq!(rows.len(), expected.len(), "{name}: degree {group} count");
            for (row, reference) in rows.iter().zip(expected) {
                for (field, value) in reference.as_object().unwrap() {
                    if field == "lon" {
                        let lon = row[field].as_f64().unwrap();
                        assert!((lon - value.as_f64().unwrap()).abs() < 0.000_01, "{name}: {group} longitude");
                    } else {
                        assert_eq!(&row[field], value, "{name}: degree {group} {field}: {reference}");
                    }
                }
            }
        }
        let midpoint = &actual["midpoints"];
        let midpoint_expected = &case["expected"]["midpoints"];
        assert_eq!(midpoint["coord"], midpoint_expected["coord"], "{name}: midpoint coordinate");
        let rows = midpoint["rows"].as_array().expect("midpoint rows");
        let expected = midpoint_expected["rows"].as_array().unwrap();
        assert_eq!(rows.len(), expected.len(), "{name}: midpoint row count");
        for (row, reference) in rows.iter().zip(expected) {
            for field in ["a", "b", "house"] {
                assert_eq!(row[field], reference[field], "{name}: midpoint {field}: {reference}");
            }
            for field in ["midpoint", "sum"] {
                let got = row[field].as_f64().unwrap();
                let want = reference[field].as_f64().unwrap();
                assert!((got-want).abs()<0.000_01, "{name}: midpoint {field} {got} vs {want}: {reference}");
            }
        }
        let cusp_rows = actual["cuspAspects"].as_array().expect("cusp-aspect rows");
        let cusp_expected = case["expected"]["cuspAspects"].as_array().unwrap();
        assert_eq!(cusp_rows.len(), cusp_expected.len(), "{name}: cusp-aspect row count");
        for (row, reference) in cusp_rows.iter().zip(cusp_expected) {
            for field in ["planet", "house", "aspect", "applying"] {
                assert_eq!(row[field], reference[field], "{name}: cusp-aspect {field}: {reference}");
            }
            let orb = row["orb"].as_f64().unwrap();
            let expected_orb = reference["orb"].as_f64().unwrap();
            assert!((orb - expected_orb).abs() < 0.000_01, "{name}: cusp-aspect orb {orb} vs {expected_orb}: {reference}");
        }
        let stars = actual["starAspects"].as_array().expect("fixed-star aspect rows");
        let star_expected = case["expected"]["starAspects"].as_array().unwrap();
        assert_eq!(stars.len(), star_expected.len(), "{name}: fixed-star aspect row count");
        for (row, reference) in stars.iter().zip(star_expected) {
            for field in ["planet", "star", "aspect"] {
                assert_eq!(row[field], reference[field], "{name}: fixed-star {field}: {reference}");
            }
            for field in ["orb", "starLon"] {
                let actual = row[field].as_f64().unwrap();
                let expected = reference[field].as_f64().unwrap();
                assert!((actual - expected).abs() < 0.000_01, "{name}: fixed-star {field} {actual} vs {expected}: {reference}");
            }
        }
        let actual = actual["bindhu"].as_array().expect("partial-aspect rows");
        let expected = case["expected"]["bindhu"].as_array().unwrap();
        assert_eq!(actual.len(), expected.len(), "{name}: row count");
        for (row, reference) in actual.iter().zip(expected) {
            for field in ["point", "sign", "degree", "a60", "a90", "a120", "a180"] {
                assert_eq!(row[field], reference[field], "{name}: {} {field}", reference["point"]);
            }
            let lon = row["lon"].as_f64().unwrap();
            let expected_lon = reference["lon"].as_f64().unwrap();
            assert!((lon - expected_lon).abs() < 0.000_01, "{name}: {} longitude {lon} vs {expected_lon}", reference["point"]);
        }
    }
}

#[test]
fn hyleg_schools_match_v314_across_seasons_and_latitudes() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/chart-details-v314.json")).unwrap();
    for case in fixture["hylegCases"].as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        let actual = crate::astro_direction_swiss_original::calculate("chartdetails", &case["params"])
            .unwrap_or_else(|err| panic!("{name}: {err}"));
        compare_hyleg(name, &actual["hyleg"], &case["expected"]);
    }
}

#[test]
fn all_mundane_systems_match_v314_reference_at_multiple_latitudes() {
    let fixture: Value = serde_json::from_str(include_str!("../test-data/chart-details-v314.json")).unwrap();
    for case in fixture["mundoFixtures"].as_array().unwrap() {
        let name = case["name"].as_str().unwrap();
        let actual = crate::astro_direction_swiss_original::calculate("chartdetails", &case["params"])
            .unwrap_or_else(|err| panic!("{name}: {err}"));
        compare_mundo(name, &actual["inMundo"], &case["expected"]);
    }
}

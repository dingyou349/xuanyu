use horosa_tarot::{tarot_bota_report, tarot_etteilla_report, tarot_historical_report, tarot_oracle36_report,
    tarot_oracle52_report, tarot_reading_envelope};
use serde_json::{json, Value};
use std::collections::HashSet;

fn reading_facts(reading: &Value) -> Value {
    fn special(value: &Value) -> Value {
        if value["card"].is_object() {
            json!({"cardId": value["card"]["id"], "isReversed": value["isReversed"] == true})
        } else { Value::Null }
    }
    let draws: Vec<Value> = reading["draws"].as_array().unwrap().iter().map(|d| json!({
        "cardId": d["cardId"], "isReversed": d["isReversed"] == true,
        "crossed": d["crossed"] == true, "dignity": d["dignity"], "overlay": special(&d["overlay"]),
    })).collect();
    let sig = &reading["significator"];
    json!({"draws":draws,
        "significator":if sig.is_object() {json!({"cardId":sig["cardId"],"sid":sig["sid"]})} else {Value::Null},
        "bottomCard":special(&reading["bottomCard"]), "cutCard":special(&reading["cutCard"]),
        "firstReversal":reading["firstReversal"]})
}

#[test]
fn reports_match_the_current_reference_display_rules() {
    let data: Value = serde_json::from_str(include_str!(
        "../test-data/tarot-current-reference-oracle.json")).unwrap();
    let rows = data["cases"].as_array().unwrap();
    let registry: Value = serde_json::from_str(include_str!(
        "../../../web/src/renderers/tarot/starqueRegistry.generated.json")).unwrap();
    let decks: Vec<&Value> = registry["groups"].as_array().unwrap().iter()
        .flat_map(|group| group["items"].as_array().unwrap()).collect();
    let expected_pairs: HashSet<(String, String)> = decks.iter().flat_map(|deck| {
        let id = deck["id"].as_str().unwrap();
        deck["caps"]["spreads"].as_array().unwrap().iter()
            .map(move |spread| (id.to_owned(), spread.as_str().unwrap().to_owned()))
    }).collect();
    let actual_pairs: HashSet<(String, String)> = rows.iter().map(|row| (
        row["deckId"].as_str().unwrap().to_owned(), row["spreadType"].as_str().unwrap().to_owned()
    )).collect();
    assert_eq!(actual_pairs, expected_pairs, "The reference cases must cover every allowed deck and spread");

    let scenarios: HashSet<(String, String)> = rows.iter().filter_map(|row| Some((
        row["deckId"].as_str()?.to_owned(), row["scenario"].as_str()?.to_owned()
    ))).collect();
    for deck in decks.iter().filter(|deck| deck["caps"]["significator"] == true) {
        let id = deck["id"].as_str().unwrap();
        for sign in ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra",
            "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"] {
            assert!(scenarios.contains(&(id.to_owned(), format!("sig-sign-{sign}"))), "{id} {sign}");
        }
        for suit in ["wands", "cups", "swords", "pentacles"] {
            for rank in ["page", "knight", "queen", "king"] {
                assert!(scenarios.contains(&(id.to_owned(), format!("sig-manual-{suit}_{rank}"))),
                    "{id} {suit}_{rank}");
            }
        }
    }

    for row in rows {
        let deck = row["deckId"].as_str().unwrap();
        let draws = row["readingFacts"]["draws"].as_array();
        if let Some(scenario) = row["scenario"].as_str() {
            if scenario.starts_with("reversal-") {
                assert!(draws.unwrap().iter().any(|draw| draw["isReversed"] == true), "{deck} {scenario}");
            } else if scenario == "blank" {
                let size = decks.iter().find(|d| d["id"] == deck).unwrap()["count"].as_u64().unwrap();
                assert!(draws.unwrap().iter().any(|draw| draw["cardId"] == size), "{deck} {scenario}");
            } else if scenario == "overlay" && !["wirth", "egyptian", "minchiate"].contains(&deck) {
                assert!(draws.unwrap().iter().any(|draw| draw["overlay"].is_object()), "{deck} {scenario}");
            }
        }
        let params = json!({ "deckId": deck, "spreadType": row["spreadType"],
            "seed": row["seed"], "settings": row["settings"],
            "reportOptions": { "clarifier": row["clarifier"] } });
        let result = match deck {
            "rws" | "tdm" | "thoth" | "golden_dawn" => tarot_reading_envelope::native_full_envelope(&params),
            "bota" => tarot_bota_report::native_bota_full_report(&params),
            "etteilla" => tarot_etteilla_report::native_etteilla_full_report(&params),
            "wirth" | "egyptian" | "visconti" | "minchiate" => tarot_historical_report::native_historical_full_report(&params),
            "lenormand" | "kipper" => tarot_oracle36_report::native_oracle36_full_report(&params),
            "sibilla" | "cartomancy" => tarot_oracle52_report::native_oracle52_full_report(&params),
            _ => panic!("Unknown deck {deck}"),
        }.unwrap_or_else(|e| panic!("{params}: {e}"));
        if row.get("readingFacts").is_some() {
            assert_eq!(reading_facts(&result["reading"]), row["readingFacts"], "{params}");
        }
        let actual = result["reportPreview"].as_str().unwrap();
        let expected = row["expected"].as_str().unwrap();
        if let Some(clarifier) = expected.lines().find_map(|line| line.strip_prefix("澄清牌:")) {
            let (name, meaning) = clarifier.split_once(" — ").unwrap();
            let card_id = result["clarifier"]["cardId"].as_u64().expect("Expected a structured clarifier card");
            assert_eq!(result["clarifier"]["card"]["id"], card_id, "{params}");
            assert_eq!(result["clarifier"]["name"], name, "{params}");
            assert_eq!(result["clarifier"]["meaning"], meaning, "{params}");
            assert!(result["reading"]["draws"].as_array().unwrap().iter()
                .all(|draw| draw["cardId"] != card_id), "{params}");
        } else {
            assert!(result["clarifier"].is_null(), "{params}");
        }
        if actual != expected {
            let index = actual.chars().zip(expected.chars()).position(|(a,b)| a != b)
                .unwrap_or(actual.chars().count().min(expected.chars().count()));
            let start = index.saturating_sub(35);
            panic!("{params} at character {index}\nRust: {}\nReference: {}",
                actual.chars().skip(start).take(160).collect::<String>(),
                expected.chars().skip(start).take(160).collect::<String>());
        }
    }
}

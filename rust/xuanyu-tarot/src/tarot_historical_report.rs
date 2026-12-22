//! Complete reports for the original Wirth, Egyptian, Visconti and Minchiate decks.
use serde_json::{json, Value};

pub fn native_historical_full_report(params: &Value) -> Result<Value, String> {
    let deck = params["deckId"].as_str().ok_or("Tarot report requires deckId")?;
    let mut reading = match deck {
        "wirth" | "egyptian" => crate::tarot_continental_engine::continental_reading(params)?,
        "visconti" | "minchiate" => crate::tarot_historical_engine::historical_reading(params)?,
        _ => return Err("Unsupported historical or continental deck".into()),
    };
    let layouts: Value = serde_json::from_str(xuanyu_ephe::pack_str!("tarot", "tarot_spreads_original.json", "tarot_spreads_original.json"))
        .expect("Original StarQue spread definitions");
    let spread = reading["spreadType"].as_str().ok_or("Tarot spread missing")?;
    reading["spreadTitle"] = layouts["spreads"][spread]["label"].clone();
    let overview = crate::tarot_reading_envelope::overview(&reading);
    let detail = crate::tarot_report_detail_engine::report_detail(&reading)?;
    let verdict = crate::tarot_report_verdict_pair_engine::verdict_pair_report(&reading, &params["reportOptions"])?;
    let tail = crate::tarot_report_tail_engine::report_tail(&reading)?;
    let report = [overview.as_str(), detail.as_str(), verdict.as_str(), tail.as_str()]
        .into_iter().filter(|s| !s.is_empty()).collect::<Vec<_>>().join("\n");
    let mut result = json!({"reading": reading, "reportPreview": report,
        "completeHistoricalReportAvailable": true});
    let cards = crate::tarot_display_facts::deck_cards(deck)?;
    crate::tarot_report_structured::attach_structured(
        &mut result, &reading, &cards, params["reportOptions"]["clarifier"] == true)?;
    crate::tarot_display_facts::attach_display_rows(&mut result, &reading)?;
    Ok(result)
}

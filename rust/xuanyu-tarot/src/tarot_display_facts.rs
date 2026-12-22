//! Immutable display facts imported from the current reference card schema.
//! Reading, interpretations and reports are still calculated at runtime.
use serde_json::{json, Value};
use std::sync::OnceLock;

fn data() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| serde_json::from_str(xuanyu_ephe::pack_str!("tarot", "tarot_current_display_facts.json", "tarot_current_display_facts.json"))
        .expect("Current StarQue card display facts"))
}

fn fact<'a>(deck: &str, card: &Value) -> Option<&'a Value> {
    let id = card["id"].as_u64()? as usize;
    data()["facts"].get(deck)?.get(id)
}

pub(crate) fn name(deck: &str, card: &Value) -> String {
    fact(deck, card).and_then(|f| f["name"].as_str())
        .unwrap_or_else(|| card["name_cn"].as_str().unwrap_or("")).to_owned()
}

pub(crate) fn correspondence(deck: &str, card: &Value, settings: &Value) -> Result<String, String> {
    let on = usize::from(settings["showCorrespondences"] == true);
    let variant = settings["variant"].as_str().unwrap_or("A");
    let modern = usize::from(settings["astroModern"] == true);
    let element = settings["courtElementSystem"].as_str().unwrap_or("gd");
    let zodiac = settings["courtZodiacSystem"].as_str().unwrap_or("gd_span");
    let key = format!("{on}|{variant}|{modern}|{element}|{zodiac}");
    fact(deck, card).and_then(|f| f["cells"].get(&key)).and_then(Value::as_str)
        .map(str::to_owned).ok_or_else(|| format!("Missing source correspondence {deck} {} {key}", card["id"]))
}

/// The original registry's base deck (without the optional blank card).
pub(crate) fn deck_cards(deck: &str) -> Result<Vec<Value>, String> {
    static CONT: OnceLock<Value> = OnceLock::new();
    static HIST: OnceLock<Value> = OnceLock::new();
    static ETTEILLA: OnceLock<Value> = OnceLock::new();
    let cards = match deck {
        "rws" | "tdm" | "thoth" | "golden_dawn" | "bota" =>
            return Ok((0..78).filter_map(crate::tarot_meaning_engine::source_card).cloned().collect()),
        "wirth" | "egyptian" => &CONT.get_or_init(|| serde_json::from_str(
            xuanyu_ephe::pack_str!("tarot", "tarot_continental_source.json", "tarot_continental_source.json")).unwrap())["pools"][deck],
        "visconti" | "minchiate" => &HIST.get_or_init(|| serde_json::from_str(
            xuanyu_ephe::pack_str!("tarot", "tarot_historical_source.json", "tarot_historical_source.json")).unwrap())["cards"][deck],
        "etteilla" => &ETTEILLA.get_or_init(|| serde_json::from_str(
            xuanyu_ephe::pack_str!("tarot", "tarot_etteilla_source.json", "tarot_etteilla_source.json")).unwrap())["cards"],
        _ => return Err(format!("Missing source deck {deck}")),
    };
    cards.as_array().cloned().ok_or_else(|| format!("Missing source cards for {deck}"))
}

/// Display-ready per-position values, calculated from the actual native draw.
pub(crate) fn attach_display_rows(wrapper: &mut Value, reading: &Value) -> Result<(), String> {
    let deck = reading["deckId"].as_str().ok_or("Missing deck id")?;
    let settings = &reading["settings"];
    let system = settings["meaningSystem"].as_str().unwrap_or("manual");
    let mode = settings["reversalMode"].as_str().unwrap_or("stored");
    let draws = reading["draws"].as_array().ok_or("Missing draws")?;
    let rows = draws.iter().map(|draw| {
        let card = &draw["card"];
        let overlay = &draw["overlay"];
        Ok(json!({
            "cardId": card["id"],
            "nameCn": fact(deck, card).and_then(|v| v["nameCn"].as_str()).unwrap_or(""),
            "nameEn": fact(deck, card).and_then(|v| v["nameEn"].as_str()).unwrap_or(""),
            "meaning": crate::tarot_meaning_engine::card_meaning(card, draw["isReversed"] == true, system, mode),
            "correspondence": correspondence(deck, card, settings)?,
            "overlayMeaning": if overlay["card"].is_object() {
                Some(crate::tarot_meaning_engine::card_meaning(&overlay["card"], overlay["isReversed"] == true, system, mode))
            } else { None },
        }))
    }).collect::<Result<Vec<Value>, String>>()?;
    wrapper["displayRows"] = json!(rows);
    Ok(())
}

use horosa_western::astroextra_engine::DignitySet;
use serde_json::json;

// The reference selects the day table for a diurnal chart and swaps
// Saturn and Mercury in the night table.
#[test]
fn chaldean_bounds_use_the_correct_sect_table() {
    let params = json!({"termsVariant": 3});
    let day = DignitySet::new(&params, true).unwrap();
    let night = DignitySet::new(&params, false).unwrap();
    assert_eq!(day.info("Libra", 2.0)["term"], "Saturn");
    assert_eq!(night.info("Libra", 2.0)["term"], "Mercury");
    assert_eq!(day.info("Libra", 10.0)["term"], "Mercury");
    assert_eq!(night.info("Libra", 10.0)["term"], "Saturn");
}

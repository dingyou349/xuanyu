use serde_json::Value;

#[test]
fn fenzhi_uses_the_original_display_minutes_and_preserves_exact_gps() {
    let source: Value = serde_json::from_str(include_str!(
        "../test-data/calendar-selected-windows-55c75c5.json"
    ))
    .unwrap();
    let season = &source["fenzhi"];
    for coordinates in season["coordinates"].as_array().unwrap() {
        let mut params = season["params"].clone();
        params["latitude"] = coordinates[0].clone();
        params["longitude"] = coordinates[1].clone();
        let (status, reply) = xuanyu_contract::fenzhi_season::calculate(&params);
        assert_eq!(status, 200, "{reply}");
        let actual = &reply["Result"]["result"]["params"];
        assert_eq!(actual["lat"], coordinates[2], "{coordinates}");
        assert_eq!(actual["lon"], coordinates[3], "{coordinates}");
        assert_eq!(actual["gpsLat"], coordinates[0]);
        assert_eq!(actual["gpsLon"], coordinates[1]);
    }
}

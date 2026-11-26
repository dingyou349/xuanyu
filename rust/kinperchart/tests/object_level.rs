//! task A 验收：对象级定位（`relocate_object/angle/house`、`set_house_size`、`org_angles`、
//! `set_other_angles`）+ 真 `reinit()`（以当前 lon 就地重算、实例互不影响、不重排数组）。
//!
//! 三项硬验收（对应 Lead 要求）：
//! 1. `reinit()` 后 `sign/signlon/house` 随 lon 改变，且**未被 relocate 的实例不受影响**；
//! 2. `relocate_*` 只改 `lon/sign/signlon`，**不重排数组顺序**；
//! 3. `org_angles()` 为**深拷贝**，`set_other_angles()` 能在 `partial_chart_obj()` 里带出。
use kinperchart::PerChart;
use serde_json::{json, Value};

fn params() -> Value {
    json!({
        "date": "1990-01-01", "time": "12:00:00", "zone": "+08:00",
        "lat": 39.9, "lon": 116.4, "hsys": 0, "zodiacal": 0,
    })
}

fn find<'a>(list: &'a [Value], id: &str) -> &'a Value {
    list.iter()
        .find(|o| o["id"].as_str() == Some(id))
        .unwrap_or_else(|| panic!("missing {id}"))
}

fn norm360(v: f64) -> f64 {
    v.rem_euclid(360.0)
}

/// 与 crate 内 `house_by_lon` 同一判据（独立实现，避免测试自我印证）。
fn expected_house(cusps: &[f64], lon: f64) -> String {
    let n = cusps.len();
    let l = norm360(lon);
    for i in 0..n {
        let a = norm360(cusps[i]);
        let b = norm360(cusps[(i + 1) % n]);
        if norm360(l - a) < norm360(b - a) {
            return format!("House{}", i + 1);
        }
    }
    "House12".to_string()
}

#[test]
fn reinit_recomputes_from_current_lons_and_instances_are_isolated() {
    // 三个独立实例（synastry 的 innerChart / innerChart1 / outerChart 场景）。
    let mut pc1 = PerChart::new(&params()).expect("pc1");
    let pc2 = PerChart::new(&params()).expect("pc2");
    let pc3 = PerChart::new(&params()).expect("pc3");

    let sun_before = find(pc1.objects(), "Sun").clone();
    let before_lon = sun_before["lon"].as_f64().unwrap();
    let before_sign = sun_before["sign"].as_str().unwrap().to_string();
    let before_house = sun_before["house"].as_str().unwrap().to_string();

    // 只改对象黄经，不动其它实例。
    pc1.relocate_object("Sun", 100.0);
    let relocated = find(pc1.objects(), "Sun");
    assert_eq!(relocated["sign"], json!("Cancer"), "100° 应落在巨蟹");
    assert!((relocated["signlon"].as_f64().unwrap() - 10.0).abs() < 1e-12, "signlon 应为 10°");
    assert_eq!(relocated["lon"], json!(100.0));

    pc1.reinit().expect("reinit");
    let after = find(pc1.objects(), "Sun");
    // 1a) 派生字段随当前 lon 重算（reinit 不得回滚到初始 params）。
    assert_eq!(after["sign"], json!("Cancer"), "reinit 后 sign 仍应按当前 lon");
    assert!((after["signlon"].as_f64().unwrap() - 10.0).abs() < 1e-12);
    assert_eq!(after["lon"], json!(100.0), "reinit 不得把 lon 还原");
    let cusps: Vec<f64> = pc1.chart()["chart"]["houses"]
        .as_array()
        .expect("houses")
        .iter()
        .map(|h| h["lon"].as_f64().expect("house lon"))
        .collect();
    assert_eq!(
        after["house"].as_str().unwrap(),
        expected_house(&cusps, 100.0),
        "reinit 后 house 应按当前 lon 重算"
    );
    // 1b) 未被 relocate 的实例完全不受影响（隔离性）。
    for (name, pc) in [("pc2", &pc2), ("pc3", &pc3)] {
        let sun = find(pc.objects(), "Sun");
        assert_eq!(sun["lon"].as_f64().unwrap(), before_lon, "{name} 的 Sun lon 被污染");
        assert_eq!(sun["sign"].as_str().unwrap(), before_sign, "{name} 的 Sun sign 被污染");
        assert_eq!(sun["house"].as_str().unwrap(), before_house, "{name} 的 Sun house 被污染");
    }
    println!(
        "断言1 ✅ Sun: lon {before_lon:.6} → 100.0, sign {before_sign} → Cancer, house {before_house} → {}（pc2/pc3 未变）",
        after["house"].as_str().unwrap()
    );
}

#[test]
fn relocate_only_changes_lon_fields_and_keeps_array_order() {
    let mut pc = PerChart::new(&params()).expect("PerChart::new");
    let ids_before: Vec<String> = pc.objects().iter().map(|o| o["id"].as_str().unwrap().to_string()).collect();
    let houses_before: Vec<String> = pc.chart()["chart"]["houses"]
        .as_array()
        .expect("houses")
        .iter()
        .map(|h| h["id"].as_str().unwrap().to_string())
        .collect();
    let sun_before = find(pc.objects(), "Sun").clone();

    pc.relocate_object("Sun", 123.456);
    pc.relocate_angle("Asc", 45.0);
    pc.relocate_house("House1", 12.5);
    pc.set_house_size("House1", 27.5);

    let ids_after: Vec<String> = pc.objects().iter().map(|o| o["id"].as_str().unwrap().to_string()).collect();
    let houses_after: Vec<String> = pc.chart()["chart"]["houses"]
        .as_array()
        .expect("houses")
        .iter()
        .map(|h| h["id"].as_str().unwrap().to_string())
        .collect();
    assert_eq!(ids_before, ids_after, "relocate 不得重排 objects 数组");
    assert_eq!(houses_before, houses_after, "relocate/set_house_size 不得重排 houses 数组");

    let sun_after = find(pc.objects(), "Sun");
    assert_eq!(sun_after["lon"], json!(123.456));
    assert_eq!(sun_after["sign"], json!("Leo"));
    assert!((sun_after["signlon"].as_f64().unwrap() - 3.456).abs() < 1e-12);
    // 只改这三个字段：其它属性（纬度/速度/赤经…）必须保持原值。
    for key in ["lat", "lonspeed", "raspeed", "decl"] {
        assert_eq!(sun_after[key], sun_before[key], "relocate 不应改 {key}");
    }
    let asc = find(pc.objects(), "Asc");
    assert_eq!(asc["lon"], json!(45.0));
    assert_eq!(asc["sign"], json!("Taurus"));
    let h1 = find(pc.chart()["chart"]["houses"].as_array().unwrap(), "House1");
    assert_eq!(h1["lon"], json!(12.5));
    assert_eq!(h1["sign"], json!("Aries"));
    assert_eq!(h1["size"], json!(27.5));
    println!("断言2 ✅ objects/houses 顺序不变（{} 项 / {} 宫），relocate 只改 lon/sign/signlon，size 独立可设", ids_after.len(), houses_after.len());
}

#[test]
fn org_angles_is_deep_copy_and_other_angles_is_carried() {
    let mut pc = PerChart::new(&params()).expect("PerChart::new");
    let org = pc.org_angles();
    let org_ids: Vec<&str> = org.as_array().expect("orgAngles 数组").iter().filter_map(|a| a["id"].as_str()).collect();
    assert_eq!(org_ids, vec!["Asc", "IC", "Desc", "MC"], "orgAngles 顺序应为 Python chart.angles 插入序（金标实测）");

    // 深拷贝：改返回值不影响盘内对象。
    let asc_lon_before = find(pc.objects(), "Asc")["lon"].as_f64().unwrap();
    let mut tampered = org.clone();
    tampered[0]["lon"] = json!(0.0);
    tampered[0]["sign"] = json!("Aries");
    let fresh = pc.org_angles();
    assert_eq!(fresh[0]["lon"].as_f64().unwrap(), asc_lon_before, "org_angles() 必须是深拷贝");
    assert_eq!(find(pc.objects(), "Asc")["lon"].as_f64().unwrap(), asc_lon_before);

    // otherAngles：未赋值时不出现；赋值后可在 partial_chart_obj 带出。
    assert!(pc.other_angles().is_none());
    assert!(pc.partial_chart_obj()["otherAngles"].is_null(), "未赋值时不应输出 otherAngles");
    pc.set_other_angles(org.clone());
    let carried = &pc.partial_chart_obj()["otherAngles"];
    assert_eq!(carried, &org, "partial_chart_obj 必须带出 chart.otherAngles");
    assert_eq!(pc.other_angles().map(|v| v.to_string()), Some(org.to_string()));
    println!(
        "断言3 ✅ orgAngles 深拷贝（逐次调用值不变）、otherAngles 已带出（{} 项）",
        carried.as_array().map(|a| a.len()).unwrap_or(0)
    );
}

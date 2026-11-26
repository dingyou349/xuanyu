use horosa_ephe::{julian_day, EphemerisSession};

#[test]
fn polar_mc_uses_upper_meridian_without_changing_house_cusps() {
    let session = EphemerisSession::new(None).expect("session");
    let jd = julian_day(2000, 6, 21, 12.0, true);
    let upper = session.houses(jd, -70.0, 0.0, b'O', 0).unwrap();
    let regio = session.houses(jd, -70.0, 0.0, b'R', 0).unwrap();
    assert!((regio.angles[1] - upper.angles[1]).abs() < 1e-9,
        "Regiomontanus MC {} differs from upper-meridian MC {}", regio.angles[1], upper.angles[1]);
    assert!(upper.polar_mc && regio.polar_mc);
    assert!((regio.angles[1] - 89.98902725931492).abs() < 1e-9);
    // Independent reference houses: MC is corrected but Swiss' cusps are not moved.
    let reference_cusps = [180.06820992062708,106.88855929955167,95.77013069566266,
        89.98902725931492,84.20953017969646,73.10286732712939,0.068209920627055,
        286.8885592995517,275.77013069566266,269.9890272593149,264.20953017969646,253.10286732712936];
    for (actual, expected) in regio.cusps.iter().zip(reference_cusps) { assert!((actual - expected).abs() < 1e-8); }
    let above = session.houses(jd, 70.0, 0.0, b'R', 0).unwrap();
    let temperate = session.houses(jd, 64.0, 0.0, b'R', 0).unwrap();
    assert!(!above.polar_mc && !temperate.polar_mc);
}

#[test]
fn polar_mc_armc_uses_the_same_upper_meridian() {
    let session = EphemerisSession::new(None).expect("session");
    let jd = julian_day(2000, 6, 21, 12.0, true);
    let upper = session.houses(jd, -70.0, 0.0, b'O', 0).unwrap();
    let obliquity = session.planet(jd, -1, 0).unwrap()[0];
    let result = session.houses_armc(upper.angles[2], -70.0, obliquity, b'R').unwrap();
    assert!((result.angles[1] - upper.angles[1]).abs() < 1e-7);
    assert!(result.polar_mc);
}

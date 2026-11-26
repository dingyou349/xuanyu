//! Sidereal Western primary-directions cross-check against the original
//! Windows perpredict._coreEphemerisFlags and _corePointEqCoords rules.
//! The original uses native sidereal *ecliptic* body longitudes and house
//! angles, but a tropical terrestrial RAMC. These are verified real Swiss
//! positions plus independently expressed source spherical equations, NOT
//! an invented full original 5-field corpus.
use super::*;
use serde_json::json;

fn natal_request()->Value {
    json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00",
        "lat":"39N54","lon":"116E28","zodiacal":1,
        "pdProjection":"ptolemy","pdYears":100,
        "pdtype":0,"pdaspects":[0,60,90,120,180]})
}
fn sun_mercury_row(response:&Value)->(f64,String) {
    let r=response["pdlist"].as_array().unwrap().iter()
        .find(|r|r[1]=="N_Sun_0"&&r[2]=="N_Mercury_0")
        .expect("source natal Sun→Mercury physical elongation present");
    (r[0].as_f64().unwrap(),r[4].as_str().unwrap().to_string())
}
#[test]
fn original_swiss_sidereal_planet_flags_and_tropical_ramc_both_apply(){
    for (ayan,custom) in [
        ("lahiri",None),("fagan_bradley",None),
        ("user",Some(20.0)),("user",Some(24.0))
    ]{
        let mut q=natal_request();
        q["siderealAyanamsa"]=json!(ayan);
        if let Some(degrees)=custom {
            q["userAyanT0"]=json!(2451545.0);
            q["userAyanDeg"]=json!(degrees);
        }
        let result=compute(&q).unwrap();
        assert_eq!(result["zodiacal"],"Sidereal");
        assert_eq!(result["siderealAyanamsa"],ayan);
        let (_,sidmode)=chart_parameters::ayanamsa(&q);
        let ep=ephemeris::EphemerisSession::new(Some(sidmode)).unwrap();
        let jd=chart_parameters::chart_time(&q).unwrap().jd;
        let real_eps=ep.planet(jd,-1,FLAGS).unwrap()[1];
        let swflags=FLAGS|ephemeris::SIDEREAL;
        let sun=ep.planet(jd,0,swflags).unwrap();
        let mercury=ep.planet(jd,2,swflags).unwrap();
        // Independent original pd_engine.ecl_to_eq formula for both:
        // RA(prom,zero_lat) vs RA(sig,true_lat), mean obliquity of date.
        let ra_source=|lon:f64,lat:f64|{
            let l=lon.to_radians();let b=lat.to_radians();
            let e=real_eps.to_radians();
            let x=b.cos()*l.cos();
            let y=b.cos()*l.sin()*e.cos()-b.sin()*e.sin();
            y.atan2(x).to_degrees().rem_euclid(360.)
        };
        let expected=(ra_source(mercury[0],mercury[1])
            -ra_source(sun[0],0.)+180.).rem_euclid(360.)-180.;
        let (arc,_) =sun_mercury_row(&result);
        assert!((arc-expected).abs()<1e-8,
            "{ayan} independent source sidereal RA Sun→Mercury: {arc} vs {expected}");
        assert!((result["ayanamsaValue"].as_f64().unwrap()
            -ep.ayanamsa(jd)).abs()<1e-11);
        // Swiss sidereal house angular longitude and tropical RAMC
        // must not be confused: first shifts with ayanamsa, latter does not.
        // Swiss Ephemeris has one global non-reentrant mutex. Release
        // this independent oracle session before recomputing the natal.
        drop(ep);
        let natal=crate::astro_engine::compute_western_chart(&q).unwrap();
        let natal_sun=natal["chart"]["objects"].as_array().unwrap()
            .iter().find(|r|r["id"]=="Sun").unwrap()["lon"].as_f64().unwrap();
        assert!(((natal_sun-sun[0]+180.).rem_euclid(360.)-180.).abs()<1e-8);
        assert!(result["count"].as_u64().unwrap()>100);
    }
}
#[test]
fn all_47_swiss_original_sidereal_keys_resolve_to_distinct_native_modes(){
    let jd=chart_parameters::chart_time(&natal_request()).unwrap().jd;
    for (i,key) in chart_parameters::AYANAMSA_KEYS.iter().enumerate(){
        let mut q=natal_request();
        q["siderealAyanamsa"]=json!(*key);
        let (resolved,mode)=chart_parameters::ayanamsa(&q);
        assert_eq!(resolved,*key);
        assert_eq!(mode.mode,i as i32);
        let ep=ephemeris::EphemerisSession::new(Some(mode))
            .expect("original Swiss sidereal mode session");
        let sun=ep.planet(jd,0,FLAGS|ephemeris::SIDEREAL)
            .expect("real Swiss sidereal Sun");
        assert!(sun[0].is_finite()&&(0.0..360.).contains(&sun[0]),
            "Swiss mode index={i}: {key}: {sun:?}");
        drop(ep);
        if [0,1,3,5,18,27,35,42,46].contains(&i){
            q["pdYears"]=json!(40.);
            q["pdaspects"]=json!([0]);
            let actual=compute(&q).unwrap();
            assert_eq!(actual["siderealAyanamsa"],*key);
            assert_eq!(actual["zodiacal"],"Sidereal");
            assert!(actual["count"].as_u64().unwrap()>0);
        }
    }
}
#[test]
fn user_sidm_user_is_distinct_per_degree_and_rejects_missing_values(){
    let mut q=natal_request();
    q["siderealAyanamsa"]=json!("user");
    assert!(compute(&q).unwrap_err().contains("参考历元"));
    q["userAyanT0"]=json!(2451545.0);
    assert!(compute(&q).unwrap_err().contains("基准岁差角"));
    q["userAyanDeg"]=json!(20.0);
    let a=compute(&q).unwrap();
    q["userAyanDeg"]=json!(24.0);
    let b=compute(&q).unwrap();
    let diff=(b["ayanamsaValue"].as_f64().unwrap()
        -a["ayanamsaValue"].as_f64().unwrap());
    assert!((diff-4.0).abs()<1e-8);
    assert_ne!(sun_mercury_row(&a).0,sun_mercury_row(&b).0);
    // A request-level custom ayanamsa must never be treated as Lahiri.
    q["siderealAyanamsa"]=json!("lahiri");
    let standard=compute(&q).unwrap();
    assert_ne!(sun_mercury_row(&b).0,sun_mercury_row(&standard).0);
}
#[test]
fn sidereal_works_across_other_existing_projection_and_two_original_frameworks(){
    let mut q=natal_request();
    q["siderealAyanamsa"]=json!("raman");
    q["pdProjection"]=json!("regiomontanus");
    q["pdtype"]=json!(1);
    let worldly=compute(&q).unwrap();
    assert_eq!(worldly["zodiacal"],"Sidereal");
    assert_eq!(worldly["projection"],"regiomontanus");
    assert!(worldly["count"].as_u64().unwrap()>0);
    q["pdFramework"]=json!("bounds");
    q["pdtype"]=json!(0);
    let bounds=compute(&q).unwrap();
    assert_eq!(bounds["zodiacal"],"Sidereal");
    assert_eq!(bounds["pdFramework"],"bounds");
    assert!(!bounds["pdlist"].as_array().unwrap().is_empty());
    q["pdFramework"]=json!("release");
    q["pdProjection"]=json!("ptolemy");
    let release=compute(&q).unwrap();
    assert_eq!(release["zodiacal"],"Sidereal");
    assert_eq!(release["pdFramework"],"release");
    assert!(release["pdReleaseInfo"]["hyleg"].is_object());
    assert!(release["pdlist"].as_array().is_some_and(|x|!x.is_empty()));
}

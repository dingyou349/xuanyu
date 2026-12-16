//! Windows perpredict.PerPredict.getPrimaryDirectionBounds — a separate
//! request framework, NOT pdTerms added to ordinary aspect-directed rows.
//! All 60 term entrances promise to the true natal ASC by the same
//! pd_engine.arc_to_angle(..., 'ASC', zodiacal=True) original equation.
//! Selected Windows 0..4 terms, day/night, and request-level custom tables
//! have exactly one source of truth in astro_primary_terms_source.
use super::{arc_source,equatorial,norm,pd_anniversary_date,terms_source,Point,FLAGS};
use xuanyu_ephe as ephemeris;
use xuanyu_ephe::chart_parameters;
use serde_json::{json,Value};

pub(super) fn compute_bounds(q:&Value)->Result<Value,String>{
    let time=chart_parameters::chart_time(q)?;
    let lat=chart_parameters::coordinate(q.get("lat").or_else(||q.get("latitude")),0.,90.)?;
    let lon=chart_parameters::coordinate(q.get("lon").or_else(||q.get("longitude")),0.,180.)?;
    let years=chart_parameters::number(q.get("pdYears")).unwrap_or(100.0);
    if years<0.1{return Err("主限界行查询年数必须为正值".into());}
    let years=years.min(3000.);
    // The Windows original uses tropical RAMC and true obliquity in
    // the 60-term/ASC equation regardless of the natal zodiac; sidereal
    // mode is held for the chart context; the solar keys use tropical positions.
    let sidereal=chart_parameters::is_sidereal(q);
    let (_,mode)=chart_parameters::ayanamsa(q);
    let ep=ephemeris::EphemerisSession::new(if sidereal{Some(mode)}else{None})?;
    let eps=ep.planet(time.jd,-1,FLAGS)?[1];
    let angles=ep.houses(time.jd,lat,lon,b'P',0)?.angles;
    let ramc=norm(angles[2]);
    let sun=ep.planet(time.jd,0,FLAGS)?;
    let (sun_ra,sun_decl)=equatorial(&ep,sun[0],sun[1],eps);
    let altitude=lat.to_radians().sin()*sun_decl.to_radians().sin()
        +lat.to_radians().cos()*sun_decl.to_radians().cos()
            *(ramc-sun_ra).to_radians().cos();
    let is_diurnal=altitude>=0.;
    let variant=q["termsVariant"].as_i64().unwrap_or(0);
    // Both bounds and aspect-event kernels call pd_engine.term_boundaries:
    // fixed public 0–2 tables ignore the amendments, while malformed custom
    // requests follow PerChart's Egyptian/day-table fallback.
    let mut boundaries=terms_source::event_term_points(variant,q,is_diurnal)?;
    if lat < 0.0 && crate::western_objects::source_truthy(q.get("southchart")) {
        for point in &mut boundaries { point.lon=norm(point.lon-180.0); }
        boundaries.sort_by(|a,b|a.lon.total_cmp(&b.lon));
    }
    let asc=Point{name:"N_Asc_0".into(),body:"Asc".into(),
        lon:norm(angles[0]),lat:0.,is_angle:true};
    let mut rows:Vec<(f64,String,String,String)>=Vec::with_capacity(60);
    for point in &boundaries{
        let Some((arc,_))=arc_source(&ep,eps,lat,ramc,point,&asc,0.0,years)
            else{continue};
        if arc.abs()>years{continue;}

        rows.push((arc,point.name.clone(),asc.name.clone(),"Z".into()));
    }
    rows.sort_by(|a,b|a.0.abs().total_cmp(&b.0.abs())
        .then(a.0.total_cmp(&b.0)).then(a.1.cmp(&b.1)).then(a.2.cmp(&b.2)));
    // Windows getPrimaryDirectionBounds does not apply ordinary direct /
    // converse checkboxes to its chronological term-boundary entrances.
    let time_key=ephemeris::primary_time_key::PrimaryTimeKey::from_options(&ep,time.jd,lat,lon,q)?;
    let values=rows.into_iter().map(|(arc,prom,sig,cat)|->Result<Value,String>{
        let age=time_key.years_of_arc(arc)?;
        let (_,when)=pd_anniversary_date(&ep,time.jd,age,time.zone_offset,
            ephemeris::civil_calendar::primary_year_days_option(q.get("pdYearDays")));
        Ok(json!([arc,prom,sig,cat,when]))
    }).collect::<Result<Vec<_>,String>>()?;
    Ok(json!({
        "pdlist":values,"count":values.len(),
        "projection":q["pdProjection"].as_str().unwrap_or("ptolemy"),
        "pdFramework":"bounds",
        "pdTimeKey":q["pdTimeKey"].as_str().unwrap_or("Ptolemy"),
        "termsVariant":variant,"isDiurnal":is_diurnal,
        "zodiacal":if sidereal{"Sidereal"}else{"Tropical"},
        "siderealAyanamsa":if sidereal{Some(chart_parameters::ayanamsa(q).0)}else{None},
        "scope":"Windows original separate bounds framework: 60 source term boundary entrants directed to natal Asc; not aspect+pdTerms",
        "limitations":[
            "Bounds is a distinct ASC × original term-boundary framework; original source ignores ordinary direct/converse filters",
            "Terms variant 3 Chaldean reconstruction remains source-marked tentative",
            "Independent complete Windows birth-corpus golden for every term variant and time key is pending"
        ]
    }))
}

#[cfg(test)]
mod original_bounds_tests {
    use super::*;
    #[test]
    fn source_get_primary_direction_bounds_60_term_entrance_scope() {
        let base=json!({"date":"1990/03/15","time":"12:30:00",
            "zone":"+08:00","lat":"39N54","lon":"116E28",
            "pdFramework":"bounds","pdProjection":"ptolemy",
            "pdYears":180,"pdTimeKey":"Ptolemy","termsVariant":0});
        let a=super::super::compute(&base).unwrap();
        let rows=a["pdlist"].as_array().unwrap();
        assert!(!rows.is_empty() && rows.len()<=60, "{rows:?}");
        assert_eq!(rows.len(),a["count"].as_u64().unwrap() as usize);
        assert_eq!(a["pdFramework"],"bounds");
        assert!(rows.iter().all(|r|r[1].as_str().unwrap().starts_with("T_")
            && r[2]=="N_Asc_0" && r[3]=="Z"));
        assert!(rows.iter().all(|r|r[0].as_f64().unwrap().abs()<=180.));
        // Unlike the Aspect + pdTerms extension, original bounds requires
        // no pdTerms checkbox and has no ordinary planet-to-planet rows.
        let mut selected=base.clone();
        selected["pdDirect"]=json!(0);
        selected["pdConverse"]=json!(0);
        selected["pdAntiscia"]=json!(1);
        selected["pdTerms"]=json!(0);
        let b=super::super::compute(&selected).unwrap();
        assert_eq!(a["pdlist"],b["pdlist"]);
        selected["pdProjection"]=json!("horosa_legacy");
        selected["pdtype"]=json!(3);
        let independent=super::super::compute(&selected).unwrap();
        assert_eq!(a["pdlist"],independent["pdlist"]);
        let mut aspect=base.clone();
        aspect["pdFramework"]=json!("aspect");
        aspect["pdYears"]=json!(100);
        assert!(super::super::compute(&aspect).unwrap()["pdlist"]
            .as_array().unwrap().iter().any(|r|r[1]=="N_Sun_0"));
    }
    #[test]
    fn independent_source_pd_engine_asc_oblique_ascension_formula() {
        // Windows pd_engine.arc_to_angle(prom, armc, phi, eps, 'ASC',
        // zodiacal=True): norm180(norm(ra-asin(tan(dec)tan(phi)))
        // -norm(armc+90)). Oracle intentionally uses the independent
        // source expression, not our arc_source implementation.
        let q=json!({"date":"1990/03/15","time":"12:30:00",
            "zone":"+08:00","lat":"39N54","lon":"116E28",
            "pdFramework":"bounds","pdYears":180,
            "termsVariant":2});
        let native=compute_bounds(&q).unwrap();
        let time=chart_parameters::chart_time(&q).unwrap();
        let phi=chart_parameters::coordinate(q.get("lat"),0.,90.).unwrap();
        let lambda=chart_parameters::coordinate(q.get("lon"),0.,180.).unwrap();
        let ep=ephemeris::EphemerisSession::new(None).unwrap();
        let eps=ep.planet(time.jd,-1,FLAGS).unwrap()[1];
        let ramc=ep.houses(time.jd,phi,lambda,b'P',0).unwrap().angles[2];
        let expected=terms_source::request_term_points(2,&q,true).unwrap();
        for row in native["pdlist"].as_array().unwrap(){
            let id=row[1].as_str().unwrap();
            let p=expected.iter().find(|x|x.name==id).unwrap();
            let eq=ep.transform_coordinates(p.lon,0.,-eps);
            let oa=(eq[0]-(eq[1].to_radians().tan()
                *phi.to_radians().tan()).asin().to_degrees()).rem_euclid(360.);
            let raw=oa-(ramc+90.).rem_euclid(360.);
            let reference=(raw+180.).rem_euclid(360.)-180.;
            assert!((row[0].as_f64().unwrap()-reference).abs()<1e-9,
                "{id}: native {}, source {reference}",row[0]);
        }
    }
    #[test]
    fn real_day_night_chaldean_and_custom_full_12_sign_tables() {
        let mut q=json!({"date":"1990/03/15","time":"12:30:00",
            "zone":"+08:00","lat":"39N54","lon":"116E28",
            "pdFramework":"bounds","pdYears":180,"termsVariant":3});
        let day=compute_bounds(&q).unwrap();
        assert_eq!(day["isDiurnal"],true);
        q["time"]=json!("00:30:00");
        let night=compute_bounds(&q).unwrap();
        assert_eq!(night["isDiurnal"],false);
        let day_ids:std::collections::BTreeSet<_>=day["pdlist"]
            .as_array().unwrap().iter().map(|r|r[1].as_str().unwrap()).collect();
        let night_ids:std::collections::BTreeSet<_>=night["pdlist"]
            .as_array().unwrap().iter().map(|r|r[1].as_str().unwrap()).collect();
        // The same five rulers appear in each sign in both sects: the
        // original swaps which boundary arc they govern, not the set.
        assert_eq!(day_ids,night_ids);
        let original_day=terms_source::request_term_boundaries(3,&q,true).unwrap();
        let original_night=terms_source::request_term_boundaries(3,&q,false).unwrap();
        assert_eq!(original_day[2].0,"Saturn");
        assert_eq!(original_night[2].0,"Mercury");
        assert_ne!(day["pdlist"],night["pdlist"]);
        let day_row=json!([
            ["jupiter",6],["venus",6],["mercury",6],["mars",6],["saturn",6]
        ]);
        let night_row=json!([
            ["saturn",8],["jupiter",7],["mercury",6],["venus",5],["mars",4]
        ]);
        q["termsVariant"]=json!(4);
        q["customTermsDay"]=json!(vec![day_row;12]);
        q["customTermsNight"]=json!(vec![night_row;12]);
        let custom=compute_bounds(&q).unwrap();
        assert_eq!(custom["pdFramework"],"bounds");
        assert_eq!(custom["isDiurnal"],false);
        assert!(custom["pdlist"].as_array().unwrap().iter().any(|r|
            r[1]=="T_Saturn_Aries"));
        q["customTermsNight"]=Value::Null;
        let fallback=compute_bounds(&q).unwrap();
        assert_ne!(fallback["pdlist"],custom["pdlist"]);
        q["customTermsDay"]=json!([]);
        let invalid_custom=compute_bounds(&q).unwrap();
        q["termsVariant"]=json!(0);
        let egyptian=compute_bounds(&q).unwrap();
        assert_eq!(invalid_custom["pdlist"],egyptian["pdlist"]);
    }

    #[test]
    fn independent_windows_pd_engine_ast_executed_fixed_asc_arc_oracle() {
        // Executed unmodified Windows pd_engine.py arc_to_angle + ecl_to_eq
        // through its Python AST with phi=39.9°, ramc=123.456°, eps=23.44°,
        // zodiacal=True, ASC; these are independent original source outputs.
        let goldens=[
          (0.,146.54399999999998), (6.,150.05794500232565),
          (13.,154.19525462068111), (20.,158.41643198104822),
          (26.,162.13650695025132), (30.,164.68452909882194),
          (60.,-173.50531541026623), (81.,-154.1809414378373),
          (120.,-109.14251998520605), (180.,-33.45600000000002),
          (355.,143.61690946232443)
        ];
        let ep=ephemeris::EphemerisSession::new(None).unwrap();
        let sig=Point{name:"N_Asc_0".into(),body:"Asc".into(),
            lon:0.,lat:0.,is_angle:true};
        for (lon,oracle) in goldens {
            let point=Point{name:format!("T_Test_{lon}"),body:"Test".into(),
                lon,lat:0.,is_angle:false};
            let arc=arc_source(&ep,23.44,39.9,123.456,&point,&sig,0.0,180.).unwrap().0;
            assert!((arc-oracle).abs()<1e-9,
                "original arc_to_angle longitude={lon}: {arc} != {oracle}");
        }
    }
    #[test]
    fn original_release_is_independent_and_unknown_framework_uses_source_default() {
        let mut q=json!({"date":"1990/03/15","time":"12:30:00",
            "zone":"+08:00","lat":"39N54","lon":"116E28",
            "pdFramework":"release","pdProjection":"ptolemy"});
        let release=super::super::compute(&q).unwrap();
        assert_eq!(release["pdFramework"],"release");
        assert!(release["pdReleaseInfo"]["hyleg"].is_object());
        q["pdFramework"]=json!("unlisted-framework");
        // backend-pd-parameters-original.json records unknown-framework -> aspect.
        let fallback=super::super::compute(&q).unwrap();
        assert!(fallback.get("pdReleaseInfo").is_none());
        q["pdFramework"]=json!("aspect");
        assert_eq!(fallback,super::super::compute(&q).unwrap());
    }
}

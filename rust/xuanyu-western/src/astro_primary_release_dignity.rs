//! Windows flatlib.dignities.essential.getInfo and
//! astrostudy.pd_release.alcocoden_identify. These default dignity/face
//! constants were extracted directly from installed Windows source data;
//! term rulers are the request-active Egyptian/Ptolemy/Lilly/custom table.
use crate::astro_primary_direction_original::terms_source;
use serde_json::{json,Value};
use std::collections::BTreeMap;
const DIGNITIES:[[&str;8];12]=[
 ["Mars","Sun","Sun","Jupiter","Saturn","Mars","Sun","Venus"],
 ["Venus","Moon","Venus","Moon","Mars","Mercury","Moon","Saturn"],
 ["Mercury","","Saturn","Mercury","Jupiter","Jupiter","Mars","Sun"],
 ["Moon","Jupiter","Venus","Mars","Moon","Venus","Mercury","Moon"],
 ["Sun","","Sun","Jupiter","Saturn","Saturn","Jupiter","Mars"],
 ["Mercury","Mercury","Venus","Moon","Mars","Sun","Venus","Mercury"],
 ["Venus","Saturn","Saturn","Mercury","Jupiter","Moon","Saturn","Jupiter"],
 ["Mars","","Venus","Mars","Moon","Mars","Sun","Venus"],
 ["Jupiter","","Sun","Jupiter","Saturn","Mercury","Moon","Saturn"],
 ["Saturn","Mars","Venus","Moon","Mars","Jupiter","Mars","Sun"],
 ["Saturn","","Saturn","Mercury","Jupiter","Venus","Mercury","Moon"],
 ["Jupiter","Venus","Venus","Mars","Moon","Saturn","Jupiter","Mars"],
];
/// Returns the exact source dictionary {winner,candidates,note}; never
/// emits planetary years or a projected lifespan.
pub(super) fn identify(
 hyleg_lon:f64,planet_lons:&[(String,f64)],q:&Value,day:bool
)->Result<Value,String>{
 let lon=hyleg_lon.rem_euclid(360.);
 let sign=(lon/30.).floor() as usize%12;
 let sign_lon=lon%30.;
 let row=DIGNITIES[sign];
 let terms=terms_source::active_term_boundaries(
   q["termsVariant"].as_i64().unwrap_or(0),q,day)?;
 let term=terms.iter().filter(|(_,sgn,x)|{
   *sgn==terms_source::SIGNS[sign]&&*x<=lon+1e-9
 }).last().map(|(id,_,_)|*id).unwrap_or("");
 let faces=row[5+(sign_lon/10.).floor().clamp(0.,2.) as usize];
 let triplicity=q["triplicity"].as_str().unwrap_or("Dorothean");
 let ptolemaic=matches!(triplicity,"Ptolemaic"|"PtolemaicWaterVariant");
 let trips=if ptolemaic {
   match sign%4 {
     0=>["Sun","Jupiter",""], 1=>["Venus","Moon",""],
     2=>["Saturn","Mercury",""],
     _ if triplicity=="PtolemaicWaterVariant"=>
       ["Mars",if day{"Venus"}else{"Moon"},""],
     _=>["Mars","Mars",""],
   }
 }else{[row[2],row[3],row[4]]};
 let dignities=[
   (row[0],5),(row[1],4),(trips[0],3),(trips[1],3),
   (trips[2],3),(term,2),(faces,1)
 ];
 let mut scores:BTreeMap<&str,i32>=BTreeMap::new();
 for (index,(planet,score)) in dignities.into_iter().enumerate() {
   // Source getInfo returns an empty participant string in Ptolemaic tables;
   // alcocoden_identify counts it (but never marks it as aspecting Hyleg).
   if !planet.is_empty() || (ptolemaic && index==4){
     *scores.entry(planet).or_insert(0)+=score;
   }
 }
 let mut ranked=Vec::<Value>::new();
 for (planet,score) in scores {
   let longitude=planet_lons.iter().find(|(id,_)|id==planet).map(|(_,lon)|*lon);
   let diff=longitude.map(|other|(other-lon+180.).rem_euclid(360.)-180.).map(f64::abs);
   let aspect=diff.and_then(|d|
       [0.,60.,90.,120.,180.].into_iter().find(|a|(d-*a).abs()<=8.)
   );
   ranked.push(json!({"planet":planet,"score":score,
      "hasAspect":aspect.is_some(),"aspect":aspect}));
 }
 ranked.sort_by(|a,b|b["score"].as_i64().cmp(&a["score"].as_i64())
   .then(a["planet"].as_str().cmp(&b["planet"].as_str())));
 let winner=ranked.iter().find(|r|r["hasAspect"]==true).cloned();
 ranked.truncate(5);
 Ok(json!({
    "candidates":ranked,"winner":winner,
    "note":"Alcocoden 仅作技术识别(almuten 得分+与 hyleg 相位标记),不输出行星年与寿命估值。"
 }))
}

#[cfg(test)]
mod alcocoden_source_oracles {
 use super::*;
 #[test]
 fn windows_pd_release_alcocoden_three_original_sign_goldens(){
    // Direct execution of original flatlib.dignities.essential.getInfo and
    // pd_release.alcocoden_identify, not reconstructed expected calculations.
    let cases=[
        (5.,vec![("Mars",5.),("Sun",180.),("Venus",65.),
                 ("Saturn",275.),("Jupiter",121.)],
          "Sun",7_i64,180.),
        (229.,vec![("Mars",200.),("Venus",230.),("Moon",15.),
                   ("Jupiter",165.),("Sun",15.)],
          "Venus",3,0.),
        (357.,vec![("Venus",358.),("Moon",30.),("Jupiter",348.),
                   ("Mars",55.),("Saturn",177.)],
          "Venus",7,0.)
    ];
    for (lon,points,name,score,aspect) in cases{
        let points=points.into_iter().map(|(p,lon)|(p.to_owned(),lon))
            .collect::<Vec<_>>();
        let result=identify(lon,&points,&json!({"termsVariant":0}),true).unwrap();
        assert_eq!(result["winner"]["planet"],name,"{lon}: {result}");
        assert_eq!(result["winner"]["score"],score,"{lon}");
        assert_eq!(result["winner"]["aspect"],aspect,"{lon}");
        assert!(result["winner"]["hasAspect"]==true);
        assert!(result["note"].as_str().unwrap().contains("不输出行星年"));
    }
 }
 #[test]
 fn variant_sensitive_alcocoden_term_selected_from_original_60_active_boundaries(){
    let points=vec![("Jupiter".into(),5.),("Venus".into(),65.),
        ("Sun".into(),180.),("Mars".into(),90.)];
    let egypt=identify(5.,&points,&json!({"termsVariant":0}),true).unwrap();
    let mut custom=json!({"termsVariant":4,"customTermsDay":null});
    let row=json!([["mars",6],["venus",6],["mercury",6],
       ["jupiter",6],["saturn",6]]);
    custom["customTermsDay"]=json!(vec![row;12]);
    let edited=identify(5.,&points,&custom,true).unwrap();
    assert_ne!(egypt["candidates"],edited["candidates"]);
    custom["customTermsDay"]=json!([]);
    assert_eq!(identify(5.,&points,&custom,true).unwrap(),egypt);
 }
}

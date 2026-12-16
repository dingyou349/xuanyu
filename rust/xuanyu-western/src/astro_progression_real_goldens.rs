//! Independent Windows astroextra.build_progressions full PerChart goldens.
use super::*;
use serde_json::{json,Value};
fn request(location:&str)->Value{
 let mut q=match location {
  "tropical"=>json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00",
    "lat":"39N54","lon":"116E28","hsys":10}),
  "fagan"=>json!({"date":"1990/03/15","time":"12:30:00","zone":"+08:00",
    "lat":"39N54","lon":"116E28","hsys":3,"zodiacal":1,"siderealAyanamsa":"fagan_bradley"}),
  _=>json!({"date":"2024/04/05","time":"05:06:00","zone":"-08:00",
    "lat":"57S52","lon":"124W46","hsys":3}),
 };
 q["targetDate"]=json!("2026/10/15");
 q["targetTime"]=json!("15:20:30");
 q["minorVariant"]=json!("sidereal");
 q["orb"]=json!(1.5);
 q
}
#[test]
fn nine_original_python_full_progression_matrices_strict_28_objects_and_72_anchors(){
 for (name,jds,vals,aspect_counts) in [
  ("tropical",[2448002.27447551,2448454.7909407746,2448965.3044419046],
    [[30.412754,330.363761,312.648415,18.153865,318.104872,138.104872,245.764583,65.764583],
     [114.226091,188.05561,288.68749,305.992661,232.163141,52.163141,153.915753,333.915753],
     [256.970228,62.066467,261.653626,41.884116,206.980356,26.980356,121.617336,301.617336]],[15,10,9]),
  ("fagan",[2448002.27447551,2448454.7909407746,2448965.3044419046],
    [[5.804726,305.755733,288.040387,353.545837,293.496844,113.496844,221.156555,41.156555],
     [89.599225,163.428745,264.060625,281.365795,207.536276,27.536276,129.288887,309.288887],
     [232.324085,37.420324,237.007483,17.237973,182.334213,2.334213,96.971193,276.971193]],[15,10,9]),
  ("southern",[2460408.5740898647,2460439.8441714398,2460475.122001201],
    [[18.72166,9.020327,15.683547,218.698258,208.996924,28.996924,98.011986,278.011986],
     [49.199439,65.277654,14.027641,316.171957,332.250172,152.250172,229.225101,49.225101],
     [83.082013,166.565476,12.160027,335.198579,58.682043,238.682043,1.705767,181.705767]],[9,8,11]),
 ]{
  let r=progression(&request(name)).unwrap();
  for (i,method) in r["methods"].as_array().unwrap().iter().enumerate(){
   let rows=method["positions"].as_array().unwrap();
   let ids=["Sun","Moon","North Node","Pars Fortuna","Asc","Desc","MC","IC"];
   let actual=ids.iter().map(|id|rows.iter().find(|p|p["id"]==*id)
      .and_then(|p|p["lon"].as_f64()).unwrap_or(f64::NAN)).collect::<Vec<_>>();
   let errors=actual.iter().zip(vals[i]).map(|(a,b)|
      (a-b+180.).rem_euclid(360.)-180.).collect::<Vec<_>>();
   assert_eq!(rows.len(),28,"{name} source PerChart full 24 bodies + 4 axes");
   let jd=method["jd"].as_f64().unwrap();
   assert!((jd-jds[i]).abs()<1e-9,"{name} {} original progression JD",method["method"]);
   assert_eq!(method["aspectsToNatal"].as_array().unwrap().len(),aspect_counts[i],
      "{name} {} original all major interchart aspects",method["method"]);
   for (index,error) in errors.iter().enumerate(){
    assert!(error.abs()<0.000001,"{name} {} source {} JD={jd} original={} deviation={error}",
       method["method"],ids[index],vals[i][index]);
   }
  }
 }
}

#[test]
fn windows_original_aspects_0_45_150_have_real_matches(){
 let mut q=request("tropical");
 q["hsys"]=json!(3);
 q["minorVariant"]=json!("synodic");
 q["orb"]=json!(1.0);
 q["aspects"]=json!([0,45,150]);
 let r=progression(&q).unwrap();
 for (i,n) in [5,5,7].into_iter().enumerate(){
   let m=&r["methods"][i];
   assert_eq!(m["aspectsToNatal"].as_array().unwrap().len(),n);
   assert!(m["aspectsToNatal"].as_array().unwrap().iter()
     .any(|x|x["aspect"].as_f64().is_some_and(|a|a==45.0||a==150.0)),
     "source arbitrary 45 and 150 degree interchart angles");
 }
 q["aspects"]=json!([181]);
 assert!(progression(&q).unwrap_err().contains("0–180"));
}

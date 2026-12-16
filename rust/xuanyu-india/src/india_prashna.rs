//! Original opt-in frozen-time Prashna service and deterministic rule helpers.
use serde_json::{json,Map,Value};

/// Minimal Python bool()/str() parity for selectable-school and matter grammar.
fn py_truthy_text(value:Option<&Value>,fallback:&str)->String{
    match value{
        None|Some(Value::Null)|Some(Value::Bool(false))=>fallback.to_string(),
        Some(Value::String(s)) if s.is_empty()=>fallback.to_string(),
        Some(Value::String(s))=>s.clone(),
        Some(Value::Number(n)) if n.as_f64()==Some(0.0)=>fallback.to_string(),
        Some(Value::Number(n))=>n.to_string(),
        Some(Value::Bool(true))=>"True".into(),
        Some(Value::Array(a)) if a.is_empty()=>fallback.into(),
        Some(Value::Object(o)) if o.is_empty()=>fallback.into(),
        Some(v)=>crate::india_virtual_points::python_repr(v)
    }
}
/// Original opt-in, frozen-time, three-school Prashna aggregation.
pub fn compute_india_prashna(data:&Value,natal:&Value,_now_local:&str)->Option<Value>{
    let raw=data.get("prashnaTime")?.as_str().filter(|s|!s.is_empty())?;
    let question=crate::india_prashna_rules::parse_question_time(raw).ok()?;
    let school_source=py_truthy_text(data.get("prashnaSchools"),"kp");
    // Original splits commas without case-folding or trimming.
    let schools=school_source.split(',').filter(|s|!s.is_empty()).collect::<Vec<_>>();
    let matter=py_truthy_text(data.get("prashnaMatter"),"general");
    let mut out=Map::new();
    out.insert("available".into(),json!(true));
    out.insert("questionTime".into(),
        json!(question.label));
    out.insert("matter".into(),json!(matter));
    out.insert("schools".into(),json!(schools));
    // Original outer service coerces the matter to Python str before it
    // passes it into the KP and Tajika sub-blocks.
    let mut source_data=data.clone();
    source_data["prashnaMatter"]=json!(matter);
    if schools.contains(&"kp"){
        // Original KP sub-block catches its own errors and reports a
        // structured unavailable response; it does not return null.
        let mut kp=crate::india_prashna_rules::kp_horary_cusps(&source_data)
            .unwrap_or_else(|_|json!({"available":false,"reason":"kp_block_error"}));
        // This key is an extra for the mobile standalone RPC, not in Python.
        if let Some(fields)=kp.as_object_mut(){fields.remove("targetLon");}
        out.insert("kp".into(),kp);
    }
    if schools.contains(&"parashari")||schools.contains(&"tajika"){
        let mut p=source_data.clone();
        p["prashnaTime"]=json!(question.label);
        let mut partial=Vec::new();
        if schools.contains(&"parashari"){
            let value=crate::india_prashna_rules::parashari_horary_block(
                &p,if natal.is_null(){None}else{Some(natal)})
                .unwrap_or_else(|_|json!({"available":false,"reason":"parashari_block_error"}));
            if value["reason"]=="page_kernel_error" {partial.push("parashari");}
            out.insert("parashari".into(),value);
        }
        if schools.contains(&"tajika"){
            let value=crate::india_prashna_rules::tajika_horary_block(&p)
                .unwrap_or_else(|_|json!({"available":false,"reason":"tajika_block_error"}));
            if value["reason"]=="page_kernel_error" {partial.push("tajika");}
            out.insert("tajika".into(),value);
        }
        if !partial.is_empty(){out.insert("partialErrors".into(),json!(partial));}
    }
    Some(Value::Object(out))
}
pub fn compute_india_prashna_pure(method:&str,p:&Value)->Result<Value,String>{
    match method {
        "horary_segment"=>Ok(crate::india_prashna_rules::horary_segment(&p["number"])),
        "horary_target_lon"=>Ok(crate::india_prashna_rules::horary_target_lon(&p["number"])),
        "judge_matter"=>Ok(crate::india_prashna_rules::judge_matter(
            p["matter"].as_str().unwrap_or("general"),
            &p["primary_csl_houses"],p["primary_house"].as_i64())),
        "horary_vimshottari_path"=>crate::india_prashna_rules::horary_vimshottari_path(
            p["moon_lon"].as_f64(),p["question_dt"].as_str(),
            p["year_days"].as_f64().unwrap_or(365.25),
            p["max_levels"].as_u64().unwrap_or(5).min(5) as usize),
        _=>Err(format!("unknown Prashna pure method: {method}"))
    }
}
pub fn solve_asc_jd<F:Fn(f64)->Option<f64>>(asc_fn:F,target_lon:Option<f64>,
    jd_center:f64,window_days:Option<f64>,coarse_n:usize,iters:usize)
    ->(Option<f64>,Option<f64>){
    crate::india_prashna_rules::solve_asc_jd(asc_fn,target_lon,jd_center,
        window_days,coarse_n,iters)
}

#[cfg(test)]
#[path="india_prashna_test_support.rs"]
mod test_support;
#[cfg(test)]
mod tests{
 use super::*;
 use serde_json::json;
 use std::sync::OnceLock;
 fn data()->&'static Value{static DATA:OnceLock<Value>=OnceLock::new();DATA.get_or_init(||test_support::oracle("india-prashna-oracle.json"))}
 #[test]
 fn owned_prashna_original_pure_functions(){
  for c in data()["pureCases"].as_array().unwrap(){
   let method=c["method"].as_str().unwrap();let p=&c["params"];
   let actual=if method=="solve_asc_jd"{Ok(json!(solve_asc_jd(|jd|test_support::callback(&p["callback"],jd),p["target_lon"].as_f64(),p["jd_center"].as_f64().unwrap(),p["window_days"].as_f64(),p["coarse_n"].as_u64().unwrap_or(96) as usize,p["iters"].as_u64().unwrap_or(60) as usize)))}else{compute_india_prashna_pure(method,p)};
   if let Some(error)=c.get("error"){assert_eq!(actual.unwrap_err(),error.as_str().unwrap(),"{}",c["id"]);}else{test_support::exact(&actual.unwrap(),&c["expected"],c["id"].as_str().unwrap());}
  }
 }
 #[test]
 fn unified_rpc_has_real_source_fields_and_fails_closed_without_time(){
  let case=&data()["cases"][249];
  let request=case["data"].clone();
  let call=crate::test_shim::universal_backend_rpc(
      "india/prashna/full".into(),Some(request.clone())).unwrap();
  assert_eq!(call["ResultCode"],0);
  assert_eq!(call["completePrashnaAvailable"],true);
  test_support::exact(&call["Result"],&case["expected"],"RPC all three schools");
  let mut missing_time=request.clone();
  missing_time.as_object_mut().unwrap().remove("prashnaTime");
  let absent=crate::test_shim::universal_backend_rpc(
      "india/prashna/full".into(),Some(missing_time)).unwrap();
  assert_eq!(absent["completePrashnaAvailable"],false);
  assert_eq!(absent["Result"],Value::Null);
  let mut tajika=request.clone();
  tajika["prashnaSchools"]=json!("tajika");
  let one=crate::test_shim::universal_backend_rpc(
      "india/prashna/full".into(),Some(tajika)).unwrap();
  assert!(one["Result"].get("kp").is_none());
  assert!(one["Result"].get("parashari").is_none());
  assert_eq!(one["Result"]["tajika"],case["expected"]["tajika"]);
  let mut no_natal=request;
  no_natal["natal"]=Value::Null;
  let n=crate::test_shim::universal_backend_rpc(
      "india/prashna/full".into(),Some(no_natal)).unwrap();
  assert_eq!(n["Result"]["parashari"]["taraBala"],Value::Null);
  assert_eq!(n["Result"]["parashari"]["chandraBala"],Value::Null);
 }
 #[test]
 fn owned_prashna_original_service_outputs(){
  for c in data()["cases"].as_array().unwrap(){
    let expected=crate::india_current_source_tests::prashna_expected(c);
    test_support::exact(&compute_india_prashna(&c["data"],&c["natal"],c["nowLocal"].as_str().unwrap()).unwrap_or(Value::Null),&expected,c["id"].as_str().unwrap());
  }
 }
 #[test]
 fn owned_prashna_actual_native_kernel_compounds(){
  let params=json!({"date":"1987/9/4","time":"23:48:51","zone":"+05:30","lat":19.076,"lon":72.8777,"indiaHsys":0,"indiaAyanamsa":"lahiri","nodeType":"mean","tradition":false,"predictive":false,"zodiacal":1});
  let natal=crate::india_kernel::compute_india_kernel(&params).unwrap();
  for c in data()["cases"].as_array().unwrap().iter().filter(|c|c["native"]==true){
   let mut natal=natal.clone();let n=c["chartnum"].as_i64().unwrap();
   if n!=1{crate::india_kernel::apply_india_varga(&mut natal,n,None).unwrap();}
   if c["natal"].is_null(){natal=Value::Null;}
    let expected=crate::india_current_source_tests::prashna_expected(c);
    test_support::exact(&compute_india_prashna(&c["data"],&natal,c["nowLocal"].as_str().unwrap()).unwrap_or(Value::Null),&expected,c["id"].as_str().unwrap());
  }
 }
}

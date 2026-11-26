//! Current same-input Java final component recordings, shared by independent replay layers.
//! Original fixture bytes and complete request identity are pinned. The retired outer BFF
//! was not executed; the source-to-running-jar build association remains unverified.
#![allow(dead_code)]
use serde_json::{json,Value};
use sha2::{Digest,Sha256};
use std::{path::PathBuf,sync::OnceLock};
fn root() -> PathBuf {PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")}
fn source() -> &'static Value {
 static SOURCE:OnceLock<Value>=OnceLock::new(); SOURCE.get_or_init(|| {
  let bytes=include_bytes!("../test-data/backend-full-repair-java-results.json.gz");
  assert_eq!(Sha256::digest(bytes).iter().map(|b|format!("{b:02x}")).collect::<String>(),"e5ba43abe81ff68c58d6c627c5bcb2b798b43f0c388a4e4c1becf1583acb2088");
  let v:Value=serde_json::from_reader(flate2::read::GzDecoder::new(&bytes[..])).unwrap();
  assert_eq!(v["format"],"horosa-current-final-components-v1"); assert_eq!(v["caseCount"],252);
  assert_eq!(v["sourceBuildVerified"],false);assert_eq!(v["processArtifactIdentityVerified"],false);
  let raw=std::fs::read(root().join(v["capturePath"].as_str().unwrap())).unwrap();
  assert_eq!(Sha256::digest(&raw).iter().map(|b|format!("{b:02x}")).collect::<String>(),v["captureCompressedSha256"].as_str().unwrap());
  assert_eq!(v["captureCompressedSha256"],"25cb99b7af628e97e217452e8ec003e5d7474274226f5df0ff9e8653540a83ed");
  assert_eq!(v["captureSha256"],"93a1cce02805526118edd2f1299f9a1b4684fca1b236f8aad9c082c7955a1e59");
  assert_eq!(v["cases"].as_array().unwrap().len(),252);v
 })
}
fn same_input(a:&Value,b:&Value)->bool {
 match(a,b){
  (Value::Number(_),Value::Number(_))=>a.as_f64()==b.as_f64(),
  (Value::Array(a),Value::Array(b))=>a.len()==b.len()&&a.iter().zip(b).all(|(a,b)|same_input(a,b)),
  (Value::Object(a),Value::Object(b))=>a.len()==b.len()&&a.iter().all(|(k,a)|b.get(k).is_some_and(|b|same_input(a,b))),
  _=>a==b,
 }
}
fn original(path:&str) {
 let bytes=std::fs::read(root().join(path)).unwrap();
 assert_eq!(Sha256::digest(bytes).iter().map(|b|format!("{b:02x}")).collect::<String>(),source()["inputs"][path].as_str().unwrap(),"original fixture changed: {path}");
}
pub fn observation(suite:&str,kind:Option<&str>,id:&str,request:&Value) -> &'static Value {
 let mut found=source()["cases"].as_array().unwrap().iter().filter(|c|c["suite"]==suite&&c["id"]==id&&c["kind"].as_str()==kind);
 let c=found.next().unwrap_or_else(||panic!("missing current reference {suite}/{id}"));assert!(found.next().is_none());
 assert!(same_input(&c["originalRequest"],request),"current reference input changed: {suite}/{id}");c
}
pub fn apply_kind(kind:&str,golden:&mut Value) {
 let expected=match kind {"harmonic"=>32,"draconic"=>25,"relocation"=>20,"germany"=>28,"secondary"=>27,_=>return};
 let path=format!("rust/server-rs/tests/goldens/{kind}.json.gz");original(&path);
 let cases=golden["cases"].as_array_mut().unwrap();
 let observed:Vec<_>=source()["cases"].as_array().unwrap().iter().filter(|c|c["suite"]=="legacy-bff"&&c["kind"]==kind).collect();
 assert_eq!(observed.len(),expected);let mut index=0;
 for c in cases {if c["status"]!=200 {continue;}let o=observation("legacy-bff",Some(kind),c["id"].as_str().unwrap(),&c["request"]);
 assert_eq!(o["id"],observed[index]["id"],"case order changed");index+=1;
 c["response"]["result"]=o["result"].clone();}assert_eq!(index,expected);
}
pub fn apply_endpoint(endpoint:&str,golden:&mut Value) {
 let expected=match endpoint {"predict-pd"=>14,"predict-native"=>62,"pc-operations"=>39,_=>panic!("unreviewed endpoint")};
 let path=format!("rust/server-rs/tests/endpoints/{endpoint}.json.gz");original(&path);
 let suite=format!("endpoint-{endpoint}");
 let observations:Vec<_>=source()["cases"].as_array().unwrap().iter().filter(|c|c["suite"]==suite).collect();
 assert_eq!(observations.len(),expected);let cases=golden["cases"].as_array_mut().unwrap();assert_eq!(cases.len(),expected);
 for (c,o) in cases.iter_mut().zip(observations) {assert_eq!(c["id"],o["id"],"endpoint case order changed");
 assert!(same_input(&c["request"],&o["originalRequest"]),"endpoint input changed");assert_eq!(c["status"],200);
 let envelope=json!({"ResultCode":0,"Result":o["result"]});
 if endpoint=="pc-operations" {c["response"]["response"]=envelope;}else{c["response"]=envelope;}}
}
pub fn directed_case(id:&str,request:&Value)-> &'static Value {
 original("rust/horosa-western/test-data/directed-figures-chart-v3132.json");
 &observation("directed-wheels",None,id,request)["result"]
}

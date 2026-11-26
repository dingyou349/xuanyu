//! Test-only unchanged Python source for the original five arc inputs and raw score.
use serde_json::Value;
use sha2::{Digest,Sha256};
use std::sync::OnceLock;
#[allow(dead_code)]
pub fn source()-> &'static Value {
 static SOURCE:OnceLock<Value>=OnceLock::new();SOURCE.get_or_init(||{
  let bytes=include_bytes!("../test-data/western-inline-current-source.json.gz");
  assert_eq!(Sha256::digest(bytes).iter().map(|b|format!("{b:02x}")).collect::<String>(),"b24d78dfb4f9955f55c9e842baec2c4dedd4e3b932eff6acee1b8564e3a7185c");
  let source:Value=serde_json::from_reader(flate2::read::GzDecoder::new(&bytes[..])).unwrap();
  assert_eq!(source["sourceUnchanged"],true);assert_eq!(source["solarArcCases"].as_array().unwrap().len(),5);source
 })
}
#[allow(dead_code)]
pub fn solar_case(id:&str,request:&Value)-> &'static Value {
 let case=source()["solarArcCases"].as_array().unwrap().iter().find(|c|c["id"]==id).unwrap();
 assert_eq!(&case["request"],request,"inline solar arc input changed: {id}");case
}
#[allow(dead_code)]
pub fn raw_relative(request:&Value)-> &'static Value {
 let case=&source()["rawRelativeScore"];assert_eq!(&case["request"],request,"inline score input changed");&case["result"]
}

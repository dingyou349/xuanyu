//! Historically dated genuine Windows PerChart+PerPredict goldens.
//! Original run: v3.12.0 Python 3.11, pyswisseph 2.10.03, bundled Flatlib,
//! real getPrimaryDirection (not Rust-generated source expectations).
use super::*;
use serde_json::{json,Value};
fn complete_five_field_fingerprint(rows:&[Value])->String{
 let mut lines=rows.iter().map(|row|{
  format!("{:.6}|{}|{}|{}|{}\n",row[0].as_f64().unwrap(),
    row[1].as_str().unwrap(),row[2].as_str().unwrap(),
    row[3].as_str().unwrap(),row[4].as_str().unwrap())
 }).collect::<Vec<_>>();
 lines.sort();
 let mut hash=0xcbf29ce484222325u64;
 for line in lines{
  for byte in line.bytes(){hash=(hash^byte as u64).wrapping_mul(0x100000001b3);}
 }
 format!("{hash:016x}")
}
#[test]
fn windows_44_bce_ptolemy_birthday_time_key_golden(){
 // The Horosa legacy path changed in 3.14; its full BCE result is checked
 // against the v3.14 fixture in astro_primary_legacy_original.rs.
 for (projection,expected,source_digest) in [
  ("ptolemy",668,"08268790c2996d39")
 ]{
  let q=json!({"date":"0044/03/15","time":"12:00:00",
    "zone":"+01:00","lat":"41N54","lon":"12E30","ad":-1,
    "hsys":1,"pdProjection":projection,"pdtype":0,
    "pdYears":100,"pdaspects":[0,60,90,120,180]});
  let chart=chart_parameters::chart_time(&q).unwrap();
  assert_eq!(chart.year,-44);
  let data=compute(&q).unwrap();
  let rows=data["pdlist"].as_array().unwrap();
  eprintln!("BCE_ORIGINAL {projection} jd={} native_count={} expected_count={expected} digest={} expected={source_digest} head={}",
   chart.jd,rows.len(),complete_five_field_fingerprint(rows),json!(rows.iter().take(2).collect::<Vec<_>>()));
  assert_eq!(rows.len(),expected,"{projection} BCE source natal events");
  assert_eq!(complete_five_field_fingerprint(rows),source_digest,
    "{projection} BCE full 5-column Windows golden");
 }
}
#[test]
fn windows_1582_julian_gregorian_cutover_real_primary_full_goldens(){
 for (date,expected,source_digest) in [
  ("1582/10/04",217,"edcefcf96c950d93"),
  ("1582/10/15",218,"5985cad132be9f64")
 ]{
  let q=json!({"date":date,"time":"12:00:00",
    "zone":"+01:00","lat":"41N54","lon":"12E30",
    "hsys":1,"pdProjection":"ptolemy","pdtype":0,
    "pdYears":30,"pdaspects":[0,60,90,120,180]});
  let birth=chart_parameters::chart_time(&q).unwrap();
  let result=compute(&q).unwrap();
  let rows=result["pdlist"].as_array().unwrap();
  eprintln!("HISTORICAL_ORIGINAL {date} jd={} count={} expected={expected} hash={} expected_hash={source_digest} head={}",
   birth.jd,rows.len(),complete_five_field_fingerprint(rows),json!(rows.iter().take(2).collect::<Vec<_>>()));
  assert_eq!(rows.len(),expected,"{date} source event count");
  assert_eq!(complete_five_field_fingerprint(rows),source_digest,
    "{date} full 5-column Windows golden");
 }
}

//! StarQue original Tarot shuffle subengine (engine/shuffle.js).
//! This only ports shuffle, NOT full Tarot spreads/deck interpretation.
//! It is deliberately not exposed as a completed tarot chart.
use sha2::{Digest,Sha256};
use serde_json::{json,Value};
use xuanyu_core::cast_random::{is_entropy_seed, EntropyTape};

fn entropy_stream(seed: &str) -> Option<EntropyTape> {
    if let Some(tape) = EntropyTape::from_seed(seed) {
        return Some(tape.lane(0, 192, ""));
    }
    let (base, domain) = seed.split_once('|')?;
    if domain.is_empty() || !domain.bytes().all(|byte| byte.is_ascii_alphanumeric() || byte == b'_') {
        return None;
    }
    let (offset, length) = match domain {
        "fof" => (192, 32),
        "cut" => (224, 32),
        "timing" => (256, 128),
        "ook1" => (384, 192),
        "ook2" => (576, 192),
        "ook3" => (768, 192),
        "ook4" => (960, 192),
        "ook5" => (1152, 192),
        _ => (0, 0),
    };
    Some(EntropyTape::from_seed(base)?.lane(offset, length, domain))
}

fn shuffle_tape(
    mut tape: EntropyTape, size: usize, uses_reversals: bool, p: f64, take: usize,
) -> Value {
    let mut order: Vec<_> = (0..size).collect();
    for i in 0..take.min(size.saturating_sub(1)) {
        let j = i + tape.below((size - i) as u64) as usize;
        order.swap(i, j);
    }
    let reversed: Vec<_> = (0..size).map(|i| {
        uses_reversals && i < take && p > 0.0 && (p >= 1.0 || if p == 0.5 {
            tape.bit()
        } else {
            (tape.bits(32) as f64) < p * (u32::MAX as f64 + 1.0)
        })
    }).collect();
    json!({"order":order,"reversed":reversed})
}

struct Mulberry32{a:u32}
impl Mulberry32{
    fn new(seed:&str)->Self{
        let digest=Sha256::digest(seed.as_bytes());
        Self{a:u32::from_be_bytes([digest[0],digest[1],digest[2],digest[3]])}
    }
    fn next(&mut self)->f64{
        self.a=self.a.wrapping_add(0x6D2B79F5);
        let mut t=(self.a^(self.a>>15)).wrapping_mul(self.a|1);
        t^=t.wrapping_add((t^(t>>7)).wrapping_mul(t|61));
        ((t^(t>>14)) as f64)/4294967296.0
    }
}
/// All orientations consume an RNG draw even when reversed cards are disabled;
/// source requires unchanged order and deterministic downstream consumption.
pub fn source_tarot_shuffle(seed:&str,size:usize,uses_reversals:bool,p_reversed:f64)->Value{
    source_tarot_shuffle_prefix(seed, size, uses_reversals, p_reversed, usize::MAX)
}

/// On entropy records, only the first `take` slots are decided.
pub(crate) fn source_tarot_shuffle_prefix(
    seed: &str, size: usize, uses_reversals: bool, p_reversed: f64, take: usize,
) -> Value {
    let size=if size==0 {78}else{size};
    if let Some(tape) = entropy_stream(seed) {
        return shuffle_tape(tape, size, uses_reversals, p_reversed, take);
    }
    let mut rng=Mulberry32::new(seed);
    let mut order:Vec<usize>=(0..size).collect();
    for i in (1..size).rev(){
        let j=(rng.next()*((i+1) as f64)).floor() as usize;
        order.swap(i,j);
    }
    let threshold=1.0-p_reversed;
    let reversed:Vec<bool>=(0..size).map(|_|{
        let yes=rng.next()>=threshold;
        uses_reversals&&yes
    }).collect();
    json!({"order":order,"reversed":reversed})
}

pub(crate) fn source_cut_index(seed: &str, pool_size: usize, remaining: usize) -> usize {
    let size = if is_entropy_seed(seed) { remaining } else { pool_size };
    let shuffled = source_tarot_shuffle_prefix(&format!("{seed}|cut"), size, false, 0.5, 1);
    shuffled["order"][0].as_u64().unwrap_or(0) as usize % remaining
}
/// Strictly source JS-compatible default opts and semantics.
pub fn compute_tarot_shuffle(params:&Value)->Result<Value,String>{
    let seed=params["seed"].as_str().ok_or("Tarot shuffle requires explicit UTF-8 seed")?;
    let size=params.get("size").and_then(Value::as_f64)
        .filter(|n|n.is_finite()&&*n>0.0).map(|n|n.floor() as usize).unwrap_or(78);
    if size>10000{return Err("Tarot card count exceeds safe limit".into());}
    let uses=params.get("usesReversals").and_then(Value::as_bool).unwrap_or(true);
    let p=params.get("pReversed").and_then(Value::as_f64)
        .filter(|n|n.is_finite()).unwrap_or(0.5);
    Ok(source_tarot_shuffle(seed,size,uses,p))
}

#[cfg(test)]
mod tests{
    use super::*;
    #[test]
    fn system_entropy_tape_draws_order_and_reversals_from_bits() {
        let got = source_tarot_shuffle("tr1-9f3a12cd77e0", 4, true, 0.5);
        assert_eq!(got["order"], json!([2, 0, 3, 1]));
        assert_eq!(got["reversed"], json!([true, true, true, false]));
    }

    fn oracle()->Value{
        serde_json::from_str(include_str!("../test-data/tarot-shuffle-original-oracle.json")).unwrap()
    }
    #[test]
    fn original_starque_290_shuffle_option_combinations_exact(){
        let data=oracle();
        let rows=data["cases"].as_array().unwrap();
        assert_eq!(rows.len(),290);
        for case in rows{
            let params=json!({"seed":case["seed"],"size":case["opts"]["size"],
               "usesReversals":case["opts"]["usesReversals"],
               "pReversed":case["opts"]["pReversed"]});
            let actual=compute_tarot_shuffle(&params).unwrap();
            assert_eq!(actual,case["expected"],"seed={} opts={}",case["seed"],case["opts"]);
        }
    }
    #[test]
    fn original_starque_legacy_78_card_mode_and_reversal_policy(){
        for c in oracle()["legacy"].as_array().unwrap(){
            let p=json!({"seed":c["seed"]});
            assert_eq!(compute_tarot_shuffle(&p).unwrap(),c["expected"],"{}",c["seed"]);
        }
        for seed in ["42","seed-甲子-1"]{
            let on=compute_tarot_shuffle(&json!({"seed":seed,"size":78})).unwrap();
            let off=compute_tarot_shuffle(&json!({"seed":seed,
                "size":78,"usesReversals":false})).unwrap();
            assert_eq!(on["order"],off["order"]);
            assert!(off["reversed"].as_array().unwrap().iter().all(|b|b==false));
        }
        assert!(compute_tarot_shuffle(&json!({})).is_err());
        assert!(compute_tarot_shuffle(&json!({"seed":"x","size":10001})).is_err());
    }
}

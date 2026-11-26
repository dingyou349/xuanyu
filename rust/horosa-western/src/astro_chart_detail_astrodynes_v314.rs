//! AstroDynes planet, aspect, house and sign scores from the 3.14 model.
use super::{distance, house_of, norm, sign, Frame};
use serde_json::{json, Value};

const NAMES: [&str; 12] = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto", "Asc", "MC"];
const RULERS: [usize; 12] = [4, 3, 2, 1, 0, 2, 3, 4, 5, 6, 6, 5];
const ASPECTS: [(i32, usize, f64); 9] = [(0,0,0.0), (180,0,-1.0), (90,1,-1.0), (120,1,1.0),
    (60,2,1.0), (45,3,-1.0), (135,3,-1.0), (30,4,1.0), (150,4,0.0)];
const TABLE: [[[f64; 5]; 3]; 2] = [
    [[15.0,12.0,8.0,6.0,4.0],[13.0,10.0,7.0,5.0,3.0],[11.0,8.0,6.0,4.0,2.0]],
    [[12.0,10.0,7.0,5.0,3.0],[10.0,8.0,6.0,4.0,2.0],[8.0,6.0,5.0,3.0,1.0]],
];
const HOUSE: [(f64,f64);12] = [(15.0,2.0),(8.5,0.5),(8.0,0.5),(14.0,2.0),(7.5,0.5),(7.0,0.5),
    (14.5,2.0),(10.9,0.9),(10.0,0.7),(15.0,2.0),(11.9,1.0),(9.3,0.7)];
// Six sign sets per planet: domicile, exaltation, detriment, fall, +1, -1.
const DIGNITY: [[&[usize];6];10] = [
    [&[4],&[0],&[10],&[6],&[8],&[2]], [&[3],&[1],&[9],&[7],&[11],&[5]],
    [&[2,5],&[10],&[8,11],&[4],&[7],&[1]], [&[1,6],&[11],&[0,7],&[5],&[10],&[4]],
    [&[0],&[9],&[6],&[3],&[4],&[10]], [&[8],&[3],&[2],&[9],&[1],&[7]],
    [&[9],&[6],&[3],&[0],&[5],&[11]], [&[10],&[],&[4],&[],&[],&[]],
    [&[11],&[],&[5],&[],&[],&[]], [&[7],&[],&[1],&[],&[],&[]],
];
const EXACT: [(usize,usize);7] = [(0,19),(1,3),(10,15),(11,27),(9,28),(3,15),(6,21)];

fn nature(i:usize)->f64 { match i {3=>0.25,5=>0.5,4=>-0.25,6=>-0.5,_=>0.0} }
fn closest(a:f64,b:f64)->(i32,usize,f64,f64) {
    let d=distance(a,b);
    let mut best=(0,0,0.0,f64::INFINITY);
    for (angle,column,harmony) in ASPECTS {
        if (angle==135 && d<130.0) || (angle==120 && d>=130.0) { continue; }
        let orb=(d-angle as f64).abs();
        if orb<best.3 { best=(angle,column,harmony,orb); }
    }
    best
}
fn dignity(i:usize,lon:f64)->f64 {
    let s=sign(lon);
    let values=[2.0,3.0,-2.0,-3.0,1.0,-1.0];
    let mut score=0.0;
    for (group,value) in DIGNITY[i].iter().zip(values) { if group.contains(&s) { score+=value; } }
    if let Some(&(s0,degree))=EXACT.get(i) {
        if (norm(lon)%30.0).floor() as usize==degree-1 {
            if s==s0 {score+=1.0;} else if s==(s0+6)%12 {score-=1.0;}
        }
    }
    score
}
fn rules(i:usize,s:usize)->bool {
    match i {7=>s==10,8=>s==11,9=>s==7,_=>RULERS[s]==i}
}
fn ruler_value(s:usize, scores:&[f64;12])->f64 {
    match s {7=>(scores[4]+scores[9])/2.0,10=>(scores[6]+scores[7])/2.0,
        11=>(scores[5]+scores[8])/2.0,_=>scores[RULERS[s]]}
}

pub(super) fn calculate(frame:&Frame, ep:&horosa_ephe::EphemerisSession)->Value {
    let lon=NAMES.map(|name| frame.point(name).lon);
    let houses=lon.map(|value| house_of(value,&frame.cusps));
    let signs=lon.map(sign);
    let dec=std::array::from_fn::<_,10,_>(|i| {
        let p=frame.point(NAMES[i]);
        ep.transform_coordinates(p.lon,p.lat,-frame.eps_true)[1]
    });
    let table=|i:usize,column:usize| {
        if i>=10 { return TABLE[1][0][column]; }
        let house_type=match houses[i] {1|4|7|10=>0,2|5|8|11=>1,_=>2};
        TABLE[if i<3 {0} else {1}][house_type][column]
    };
    let mut power=[0.0;12]; let mut harmony=[0.0;12]; let mut aspects=Vec::new();
    for a in 0..12 { for b in a+1..12 {
        if a>=10 && b>=10 { continue; }
        let (angle,column,aspect_nature,orb)=closest(lon[a],lon[b]);
        let maximum=table(a,column).max(table(b,column));
        if orb<maximum {
            let strength=maximum-orb; let favorable=(aspect_nature+nature(a)+nature(b))*strength;
            for side in [a,b] {if side<10 {power[side]+=strength; harmony[side]+=favorable;}}
            aspects.push(json!({"a":NAMES[a],"b":NAMES[b],"aspect":angle,"orb":orb,"power":strength,"harmony":favorable}));
        }
    }}
    for a in 0..10 { for b in a+1..10 {
        let delta=(dec[a].abs()-dec[b].abs()).abs();
        if delta<1.0 {
            let strength=table(a,0).max(table(b,0))*(1.0-delta);
            let favorable=(nature(a)+nature(b))*strength;
            for side in [a,b] {power[side]+=strength; harmony[side]+=favorable;}
            aspects.push(json!({"a":NAMES[a],"b":NAMES[b],"aspect":if dec[a]*dec[b]>=0.0 {"parallel"} else {"contraparallel"},
                "orb":delta,"power":strength,"harmony":favorable}));
        }
    }}
    for a in 0..10 {for b in a+1..10 {
        if rules(b,signs[a]) && rules(a,signs[b]) {harmony[a]+=5.0; harmony[b]+=5.0;}
    }}
    let mut rows=Vec::new();
    for i in 0..10 {
        let h=houses[i]; let start=frame.cusps[h-1];
        let mut width=norm(frame.cusps[h%12]-start); if width==0.0 {width=30.0;}
        let (s,k)=HOUSE[h-1]; let house_power=s-k*30.0*norm(lon[i]-start)/(width*width);
        let essential=dignity(i,lon[i]);
        rows.push(json!({"planet":NAMES[i],"house":h,"aspectPower":power[i],"housePower":house_power,
            "power":power[i]+house_power,"aspectHarmony":harmony[i],"dignity":essential,"harmony":harmony[i]+essential}));
        power[i]+=house_power; harmony[i]+=essential;
    }
    power[10]=15.0; power[11]=15.0;
    let mut counts=[0usize;12]; for cusp in frame.cusps {counts[sign(cusp)]+=1;}
    let house_rows=(0..12).map(|i| {
        let start=frame.cusps[i]; let width=norm(frame.cusps[(i+1)%12]-start);
        let score=|values:&[f64;12]| {
            let members:f64=(0..12).filter(|&j| houses[j]==i+1).map(|j|values[j]).sum();
            let intercepted:f64=(0..12).filter(|&s|counts[s]==0 && norm(s as f64*30.0-start)<width)
                .map(|s|ruler_value(s,values)).sum();
            members+0.5*ruler_value(sign(start),values)+0.25*intercepted
        };
        json!({"house":i+1,"power":score(&power),"harmony":score(&harmony)})
    }).collect::<Vec<_>>();
    let sign_rows=(0..12).map(|s| {
        let factor=if counts[s]>0 {counts[s] as f64/2.0} else {0.25};
        let score=|values:&[f64;12]| (0..12).filter(|&j|signs[j]==s).map(|j|values[j]).sum::<f64>()+factor*ruler_value(s,values);
        json!({"sign":s,"power":score(&power),"harmony":score(&harmony)})
    }).collect::<Vec<_>>();
    json!({"rows":rows,"aspects":aspects,"houses":house_rows,"signs":sign_rows})
}

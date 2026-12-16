//! StarQue 3.14 chart-detail aspect patterns. Point and corner order follows
//! the source: conjunction components merge only the hits that formed a shape.
use super::{distance, norm, Frame};
use serde_json::{json, Value};
use std::collections::HashMap;

#[derive(Clone)]
struct Point<'a> { name: &'a str, lon: f64, radius: f64 }

const SHAPES: &[(&str, &[i32])] = &[
    ("T 三角", &[90,90,180]), ("大三角", &[120,120,120]), ("上帝手指", &[60,150,150]),
    ("雷神之锤", &[90,135,135]), ("学习三角甲", &[90,120,150]), ("学习三角乙", &[30,90,120]),
    ("楔形", &[60,120,180]), ("扇形", &[60,60,120]),
    ("大十字", &[90,90,90,90,180,180]), ("风筝", &[60,60,120,120,120,180]),
    ("神秘矩形", &[60,60,120,120,180,180]), ("硬矩形", &[45,45,135,135,180,180]),
    ("聚焦手指", &[30,30,60,150,150,180]), ("玫瑰结", &[60,90,90,120,150,150]),
    ("海伦", &[30,90,120,120,150,150]), ("双手指", &[60,60,90,150,150,150]),
    ("方钥", &[30,90,90,120,120,150]), ("五分风筝", &[72,72,108,108,144,180]),
    ("摇篮", &[60,60,60,120,120,180]), ("楔形加 T 三角", &[30,60,90,90,120,180]),
    ("楔形加 T 三角", &[60,90,90,120,150,180]),
    ("五芒星", &[72,72,72,72,72,144,144,144,144,144]),
    ("五六形", &[60,60,60,60,120,120,120,120,180,180]),
    ("梯形加轴", &[60,60,60,90,90,120,120,150,150,180]),
    ("梯形加轴", &[30,30,60,60,60,90,90,120,120,180]),
    ("六芒星", &[60,60,60,60,60,60,120,120,120,120,120,120,180,180,180]),
    ("领结", &[30,30,60,60,90,90,90,90,120,120,120,150,150,180,180]),
];

fn radius(name: &str) -> Option<f64> {
    Some(match name {
        "Sun"=>7.5,"Moon"=>6.0,"Mercury"|"Mars"=>3.5,"Venus"=>4.0,"Jupiter"|"Saturn"=>4.5,
        "Uranus"|"Neptune"|"Pluto"=>2.0,"Asc"|"MC"|"North Node"|"South Node"|"Pars Fortuna"=>2.5,
        _=>return None,
    })
}

fn groups(points: &[Point<'_>], count: usize, pair_gap: bool) -> Vec<Vec<usize>> {
    let mut parent: Vec<usize> = (0..count).collect();
    fn root(parent: &[usize], mut i: usize) -> usize {
        while parent[i] != i { i = parent[i]; }
        i
    }
    for a in 0..count {
        for b in a+1..count {
            let limit = if pair_gap { 10.0 } else { points[a].radius+points[b].radius };
            if distance(points[a].lon,points[b].lon) <= limit {
                let (ra,rb) = (root(&parent,a),root(&parent,b));
                parent[ra] = rb;
            }
        }
    }
    let mut result: Vec<(usize,Vec<usize>)> = Vec::new();
    for i in 0..count {
        let r = root(&parent,i);
        if let Some((_,members)) = result.iter_mut().find(|(key,_)| *key==r) { members.push(i); }
        else { result.push((r,vec![i])); }
    }
    result.into_iter().map(|(_,members)|members).collect()
}

fn combinations(count: usize, size: usize) -> Vec<Vec<usize>> {
    fn visit(count: usize, size: usize, start: usize, acc: &mut Vec<usize>, out: &mut Vec<Vec<usize>>) {
        if acc.len()==size { out.push(acc.clone()); return; }
        let remain = size-acc.len();
        if count < remain || start > count-remain { return; }
        for i in start..=count-remain { acc.push(i); visit(count,size,i+1,acc,out); acc.pop(); }
    }
    let mut out=Vec::new();
    visit(count,size,0,&mut Vec::new(),&mut out);
    out
}

fn find_patterns(points: &[Point<'_>]) -> Value {
    let clusters=groups(points,points.len(),false);
    let mut group_of=vec![0;points.len()];
    for (i,cluster) in clusters.iter().enumerate() { for &point in cluster { group_of[point]=i; } }
    let mut rows: Vec<Value> = clusters.iter().filter(|cluster|cluster.len()>=3).map(|cluster| {
        let name=match cluster.len() { 3=>"三星聚",4=>"四星聚",_=>"五星聚" };
        json!({"name":name,"corners":[cluster.iter().map(|&i|points[i].name).collect::<Vec<_>>() ]})
    }).collect();
    // Each hit can contribute further members of a conjunction to an existing
    // shape; keep both insertion order and first-seen order within each corner.
    let mut found: Vec<(&str, Vec<usize>, Vec<(usize,Vec<usize>)>)> = Vec::new();
    let mut lookup: HashMap<(&str,Vec<usize>),usize> = HashMap::new();
    for (size,pairs) in [(3,3),(4,6),(5,10),(6,15)] {
        if size>points.len() { continue; }
        let combos=combinations(points.len(),size);
        for &(shape,angles) in SHAPES.iter().filter(|(_,angles)|angles.len()==pairs) {
            for combo in &combos {
                let mut distances=Vec::with_capacity(pairs);
                for a in 0..size { for b in a+1..size {
                    let (p,q)=(&points[combo[a]],&points[combo[b]]);
                    distances.push((distance(p.lon,q.lon),p.radius+q.radius));
                }}
                distances.sort_by(|a,b|a.0.total_cmp(&b.0));
                if !distances.iter().zip(angles).all(|((gap,orb),angle)|(gap-(*angle as f64)).abs()<=*orb) { continue; }
                let mut group_key:Vec<_> = combo.iter().map(|&i|group_of[i]).collect();
                group_key.sort_unstable();
                let key=(shape,group_key.clone());
                let row=*lookup.entry(key).or_insert_with(|| {
                    found.push((shape,group_key,Vec::new())); found.len()-1
                });
                let seats=&mut found[row].2;
                for &point in combo {
                    let group=group_of[point];
                    if let Some((_,members))=seats.iter_mut().find(|(g,_)|*g==group) {
                        if !members.contains(&point) { members.push(point); }
                    } else { seats.push((group,vec![point])); }
                }
            }
        }
    }
    rows.extend(found.iter().map(|(name,_,corners)|json!({"name":name,"corners":corners.iter()
        .map(|(_,members)|members.iter().map(|&i|points[i].name).collect::<Vec<_>>()).collect::<Vec<_>>() })));
    let pair_count=points.iter().take_while(|point|matches!(point.name,
        "Sun"|"Moon"|"Mercury"|"Venus"|"Mars"|"Jupiter"|"Saturn"|"Uranus"|"Neptune"|"Pluto")).count();
    let pairs:Vec<_>=groups(points,pair_count,true).into_iter().filter(|group|group.len()>=2)
        .map(|group|group.iter().map(|&i|points[i].name).collect::<Vec<_>>()).collect();
    if pairs.len()>=3 { rows.push(json!({"name":"多组成对","corners":pairs})); }
    json!(rows)
}

pub(super) fn calculate(frame: &Frame, natal: &Value) -> Result<Value,String> {
    let names=["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto","North Node","Asc","MC","South Node","Pars Fortuna"];
    let fortune=natal["chart"]["objects"].as_array().and_then(|a|a.iter().find(|p|p["id"]=="Pars Fortuna"))
        .and_then(|p|p["lon"].as_f64()).ok_or("盘面细节缺少福点")?;
    let points:Vec<_>=names.into_iter().map(|name|Point { name, radius:radius(name).unwrap(), lon:match name {
        "South Node"=>norm(frame.point("North Node").lon+180.0),"Pars Fortuna"=>fortune,_=>frame.point(name).lon
    }}).collect();
    Ok(find_patterns(&points))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn geometric_patterns_match_v314_reference() {
        let fixture:Value=serde_json::from_str(include_str!("../test-data/chart-details-v314.json")).unwrap();
        for (i,case) in fixture["patternFixtures"].as_array().unwrap().iter().enumerate() {
            let points:Vec<_>=case["points"].as_object().unwrap().iter().map(|(name,lon)|Point {
                name,radius:radius(name).unwrap(),lon:lon.as_f64().unwrap()
            }).collect();
            assert_eq!(find_patterns(&points),case["expected"],"geometry fixture {i}");
        }
    }
}

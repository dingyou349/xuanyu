//! Independently implemented Windows astrostudy/pd_engine.py zodiacal / worldly
//! projection kernel. The native Swiss swe_house_pos supplies the same
//! continuous mundane house coordinate used by the PC Python source.
//! This deliberately does NOT route foreign projections through Ptolemy arcs.
//! Golden expansion tests must still compare exact live original Python output.
use super::{norm, norm180, Point};
use horosa_ephe::EphemerisSession;

pub(super) type ArcRow = (f64, String, String, String);

fn deg(x: f64) -> f64 {
    x.to_degrees()
}
fn rad(x: f64) -> f64 {
    x.to_radians()
}
/// pd_engine.ecl_to_eq uses spherical trigonometry, not swe_cotrans.
/// Preserve its operation order to keep nearly simultaneous rows in order.
fn equatorial(_ep: &EphemerisSession, lon: f64, lat: f64, eps: f64) -> (f64, f64) {
    let (l, b, e) = (rad(lon), rad(lat), rad(eps));
    let ra = deg((l.sin() * e.cos() - b.tan() * e.sin()).atan2(l.cos()));
    let decl = deg((b.sin() * e.cos() + b.cos() * e.sin() * l.sin())
        .clamp(-1.0, 1.0).asin());
    (norm(ra), decl)
}
fn ascensional_difference(dec: f64, phi: f64) -> f64 {
    deg((rad(phi).tan() * rad(dec).tan()).clamp(-1.0, 1.0).asin())
}
fn semiarc(dec: f64, phi: f64, day: bool) -> f64 {
    let ad = ascensional_difference(dec, phi);
    if day {
        90.0 + ad
    } else {
        90.0 - ad
    }
}
fn above_horizon(ra: f64, dec: f64, ramc: f64, phi: f64) -> bool {
    norm180(ramc - ra).abs() < semiarc(dec, phi, true)
}
fn min_arc(roots: &[f64], positive: bool) -> Option<f64> {
    roots
        .iter()
        .copied()
        .filter(|r| if positive { *r > 1e-6 } else { *r < -1e-6 })
        .min_by(|a, b| a.abs().total_cmp(&b.abs()))
}
pub(super) fn numerical_roots<F: Fn(f64) -> Option<f64>>(f: F, span: f64, step: f64) -> Vec<f64> {
    let mut roots = Vec::new();
    let mut x0 = -span;
    let mut f0 = f(x0);
    let n = (2.0 * span / step).floor() as usize;
    for i in 1..=n {
        let x1 = -span + i as f64 * step;
        let f1 = f(x1);
        if let (Some(v0), Some(v1)) = (f0, f1) {
            // The Windows original _find_roots scans finite Swiss
            // house positions. Swiss may fail or return NaN at circumpolar
            // latitudes: neither an invalid endpoint nor an invalid
            // midpoint is evidence of a valid directed-event arc.
            if v0.is_finite() && v1.is_finite() {
                if v0 == 0.0 {
                    roots.push(x0);
                } else if v0 * v1 < 0.0 && (v1 - v0).abs() < 90.0 {
                    let (mut lo, mut hi, mut flo) = (x0, x1, v0);
                    let mut valid = true;
                    for _ in 0..60 {
                        let mid = (lo + hi) * 0.5;
                        let Some(vm) = f(mid) else {
                            valid = false;
                            break;
                        };
                        if !vm.is_finite() {
                            valid = false;
                            break;
                        }
                        if flo * vm <= 0.0 {
                            hi = mid;
                        } else {
                            lo = mid;
                            flo = vm;
                        }
                    }
                    if valid {
                        roots.push((lo + hi) * 0.5);
                    }
                }
            }
        }
        x0 = x1;
        f0 = f1;
    }
    roots
}
fn method_house(method: &str) -> Option<u8> {
    match method {
        "placidus" => Some(b'P'),
        "regiomontanus" => Some(b'R'),
        "campanus" => Some(b'C'),
        "topocentric" => Some(b'T'),
        _ => None,
    }
}
fn mundane_pos(
    ep: &EphemerisSession,
    point: &Point,
    ramc: f64,
    phi: f64,
    eps: f64,
    code: u8,
    zodiacal: bool,
) -> Option<f64> {
    let latitude = if zodiacal { 0.0 } else { point.lat };
    ep.house_position(norm(ramc), phi, eps, point.lon, latitude, code)
        .ok()
        .map(|hp| norm((hp - 1.0) * 30.0))
}
fn arc_angle(
    ep: &EphemerisSession,
    p: &Point,
    ramc: f64,
    phi: f64,
    eps: f64,
    name: &str,
    zodiacal: bool,
) -> Option<f64> {
    let (ra, dec) = equatorial(ep, p.lon, if zodiacal { 0.0 } else { p.lat }, eps);
    let ad = ascensional_difference(dec, phi);
    let (x, target) = match name {
        "MC" => (ra, ramc),
        "IC" => (ra, norm(ramc + 180.0)),
        "Asc" => (norm(ra - ad), norm(ramc + 90.0)),
        "Desc" => (norm(ra + ad), norm(ramc - 90.0)),
        _ => return None,
    };
    Some(norm180(x - target))
}
pub(super) fn position_pole_regio(ra: f64, dec: f64, ramc: f64, phi: f64) -> f64 {
    let h = norm180(ramc - ra);
    let h_e = deg(rad(h)
        .sin()
        .atan2(rad(h).cos() + rad(phi).tan() * rad(dec).tan()));
    let ad_pole = norm180(h_e - h);
    if dec.abs() < 1e-9 {
        0.0
    } else {
        deg((rad(ad_pole).sin() / rad(dec).tan()).atan())
    }
}
pub(super) fn position_pole_topo(ra: f64, dec: f64, ramc: f64, phi: f64) -> f64 {
    let r = if above_horizon(ra, dec, ramc, phi) {
        norm180(ra - ramc) / semiarc(dec, phi, true)
    } else {
        let s = semiarc(dec, phi, false);
        if s == 0.0 {
            0.0
        } else {
            norm180(ra - (ramc + 180.0)) / s
        }
    };
    deg((r.abs() * rad(phi).tan()).atan())
}
pub(super) fn position_pole_placidus(ra: f64, dec: f64, ramc: f64, phi: f64) -> f64 {
    let (base, r) = if above_horizon(ra, dec, ramc, phi) {
        (ramc, norm180(ra - ramc) / semiarc(dec, phi, true))
    } else {
        let sa = semiarc(dec, phi, false);
        (
            ramc + 180.0,
            if sa == 0.0 {
                0.0
            } else {
                norm180(ra - (ramc + 180.0)) / sa
            },
        )
    };
    let mp = norm(base + 90.0 * r);
    let ad = norm180(ra - mp);
    if dec.abs() < 1e-9 {
        0.0
    } else {
        deg((rad(ad).sin() / rad(dec).tan()).atan())
    }
}
fn under_pole(
    ep: &EphemerisSession,
    p: &Point,
    s: &Point,
    ramc: f64,
    phi: f64,
    eps: f64,
    method: &str,
    zodiacal: bool,
) -> Option<f64> {
    let (ra_s, dec_s) = equatorial(ep, s.lon, if zodiacal { 0.0 } else { s.lat }, eps);
    let (ra_p, dec_p) = equatorial(ep, p.lon, if zodiacal { 0.0 } else { p.lat }, eps);
    let pole = match method {
        "regiomontanus" | "campanus" => position_pole_regio(ra_s, dec_s, ramc, phi),
        "topocentric" => position_pole_topo(ra_s, dec_s, ramc, phi),
        "placidus_under_pole" => position_pole_placidus(ra_s, dec_s, ramc, phi),
        _ => return None,
    };
    let xp = rad(pole).tan() * rad(dec_p).tan();
    let xs = rad(pole).tan() * rad(dec_s).tan();
    if xp.abs() >= 1.0 || xs.abs() >= 1.0 {
        return None;
    }
    Some(norm180((ra_p - deg(xp.asin())) - (ra_s - deg(xs.asin()))))
}
// 3.13 changed the Topocentric pole used by zodiacal virtual points to
// carry an east/west sign; mundane body rows still use numerical house_pos.
fn topocentric_signed_arc(ep:&EphemerisSession,p:&Point,s:&Point,ramc:f64,phi:f64,eps:f64,zodiacal:bool)->Option<f64> {
    let (ra_s, dec_s) = equatorial(ep,s.lon,if zodiacal{0.0}else{s.lat},eps);
    let (ra_p, dec_p) = equatorial(ep,p.lon,if zodiacal{0.0}else{p.lat},eps);
    let md = norm180(ra_s-ramc);
    let x = rad(phi).tan()*rad(dec_s).tan();
    let pole = if x.abs() >= 1.0 { 0.0 } else {
        let ad = deg(x.asin());
        let ratio = if md.abs() <= 90.0+ad { md.abs()/(90.0+ad) }
                    else { (180.0-md.abs())/(90.0-ad) };
        let sign = if md > 0.0 { 1.0 } else { -1.0 };
        sign*deg((rad(phi).tan()*ratio).atan())
    };
    let xp=rad(pole).tan()*rad(dec_p).tan();
    let xs=rad(pole).tan()*rad(dec_s).tan();
    if xp.abs() >= 1.0 || xs.abs() >= 1.0 { return None; }
    Some(norm180((ra_p-deg(xp.asin()))-(ra_s-deg(xs.asin()))))
}
fn topocentric_virtual_arc(ep:&EphemerisSession,p:&Point,s:&Point,ramc:f64,phi:f64,eps:f64)->Option<f64> {
    topocentric_signed_arc(ep,p,s,ramc,phi,eps,true)
}
fn dual_position_circle(
    ep: &EphemerisSession,
    p: &Point,
    s: &Point,
    ramc: f64,
    phi: f64,
    eps: f64,
) -> Vec<f64> {
    let (ra_s, dec_s) = equatorial(ep, s.lon, s.lat, eps);
    let (ra_p, dec_p) = equatorial(ep, p.lon, 0.0, eps);
    let pole = position_pole_regio(ra_p, dec_p, ramc, phi).abs();
    let t = rad(pole).tan();
    let ad_p = deg((t * rad(dec_p).tan()).clamp(-1.0, 1.0).asin());
    let ad_s = deg((t * rad(dec_s).tan()).clamp(-1.0, 1.0).asin());
    vec![
        norm180((ra_p - ad_p) - (ra_s - ad_s)),
        norm180((ra_p + ad_p) - (ra_s + ad_s)),
    ]
}
fn closed_arc(
    ep: &EphemerisSession,
    p: &Point,
    s: &Point,
    ramc: f64,
    phi: f64,
    eps: f64,
    method: &str,
) -> Option<f64> {
    match method {
        "regiomontanus" | "campanus" | "topocentric" | "placidus_under_pole" => {
            under_pole(ep, p, s, ramc, phi, eps, method, true)
        }
        "zodiacal" => {
            let (ra_s, dec_s) = equatorial(ep, s.lon, 0.0, eps);
            let (ra_p, dec_p) = equatorial(ep, p.lon, 0.0, eps);
            Some(norm180(
                (ra_p - ascensional_difference(dec_p, phi))
                    - (ra_s - ascensional_difference(dec_s, phi)),
            ))
        }
        "ra_direct" => {
            let (ra_s, _) = equatorial(ep, s.lon, 0.0, eps);
            let (ra_p, _) = equatorial(ep, p.lon, 0.0, eps);
            Some(norm180(ra_p - ra_s))
        }
        "placidus" => {
            let code = b'P';
            let target = mundane_pos(ep, s, ramc, phi, eps, code, true)?;
            let f = |a: f64| {
                mundane_pos(ep, p, ramc + a, phi, eps, code, true).map(|v| norm180(v - target))
            };
            numerical_roots(f, 179.0, 0.5)
                .into_iter()
                .min_by(|a, b| a.abs().total_cmp(&b.abs()))
                .or(Some(0.0))
        }
        _ => None,
    }
}
/// Independent original release's pd_engine.arc_for_method dispatcher.
/// Unlike ordinary direction rows, it selects the smallest signed principal
/// root even if the user disabled direct or converse ordinary rows.
pub(super) fn release_arc(
    ep:&EphemerisSession,p:&Point,s:&Point,ramc:f64,phi:f64,eps:f64,
    method:&str,zodiacal:bool
)->Option<f64>{
    if s.body=="Asc" {
        // pd_engine.arc_to_angle(..., 'ASC', zodiacal=zodiacal)
        let (ra,dec)=equatorial(ep,p.lon,if zodiacal{0.}else{p.lat},eps);
        let ad=ascensional_difference(dec,phi);
        return Some(norm180(norm(ra-ad)-norm(ramc+90.)));
    }
    match method{
        "placidus"=>{
            let code=b'P';
            let target=mundane_pos(ep,s,ramc,phi,eps,code,zodiacal)?;
            let f=|arc:f64|mundane_pos(ep,p,ramc+arc,phi,eps,code,zodiacal)
                .map(|pos|norm180(pos-target));
            numerical_roots(f,179.,0.5).into_iter()
                .min_by(|a,b|a.abs().total_cmp(&b.abs()))
                .or(Some(0.))
        },
        // The 3.13 pd_engine release dispatcher uses a signed east/west
        // Topocentric pole. The older ordinary kernel remains independent.
        "topocentric"=>topocentric_signed_arc(ep,p,s,ramc,phi,eps,zodiacal),
        "regiomontanus"|"campanus"|"placidus_under_pole"=>
            under_pole(ep,p,s,ramc,phi,eps,method,zodiacal),
        "zodiacal"=>{
            let (ra_s,dec_s)=equatorial(ep,s.lon,0.,eps);
            let (ra_p,dec_p)=equatorial(ep,p.lon,0.,eps);
            Some(norm180((ra_p-ascensional_difference(dec_p,phi))
                -(ra_s-ascensional_difference(dec_s,phi))))
        },
        "ra_direct"=>{
            let (ra_s,_)=equatorial(ep,s.lon,if zodiacal{0.}else{s.lat},eps);
            let (ra_p,_)=equatorial(ep,p.lon,if zodiacal{0.}else{p.lat},eps);
            Some(norm180(ra_p-ra_s))
        },
        _=>None
    }
}
fn numerical_arc(
    ep: &EphemerisSession,
    p: &Point,
    s: &Point,
    ramc: f64,
    phi: f64,
    eps: f64,
    method: &str,
    zodiacal: bool,
    mund_aspect: f64,
    span: f64,
    direct: bool,
) -> Option<f64> {
    let code = method_house(method)?;
    let target = norm(mundane_pos(ep, s, ramc, phi, eps, code, zodiacal)? + mund_aspect);
    let f = |a: f64| {
        mundane_pos(ep, p, ramc + a, phi, eps, code, zodiacal).map(|v| norm180(v - target))
    };
    min_arc(&numerical_roots(f, span, 1.0), direct)
}
fn source_arc(
    ep: &EphemerisSession,
    p: &Point,
    s: &Point,
    ramc: f64,
    phi: f64,
    eps: f64,
    method: &str,
    zodiacal: bool,
    is_angle: bool,
    aspect: f64,
    span: f64,
    direct: bool,
) -> Vec<f64> {
    if zodiacal && aspect == 0.0 {
        if !is_angle && (method == "regiomontanus" || method == "campanus") {
            return dual_position_circle(ep, p, s, ramc, phi, eps)
                .into_iter()
                .filter(|a| a.abs() > 1e-9)
                .map(|a| if direct { a.abs() } else { -a.abs() })
                .collect();
        }
        let value = if is_angle {
            arc_angle(ep, p, ramc, phi, eps, &s.body, true)
        } else {
            closed_arc(ep, p, s, ramc, phi, eps, method)
        };
        value
            .filter(|a| if direct { *a > 1e-9 } else { *a < -1e-9 })
            .into_iter()
            .collect()
    } else {
        numerical_arc(
            ep, p, s, ramc, phi, eps, method, zodiacal, aspect, span, direct,
        )
        .into_iter()
        .collect()
    }
}
fn is_planet(name: &str) -> bool {
    matches!(
        name,
        "Sun"
            | "Moon"
            | "Mercury"
            | "Venus"
            | "Mars"
            | "Jupiter"
            | "Saturn"
            | "Uranus"
            | "Neptune"
            | "Pluto"
    )
}
/// Exact perpredict/pd_engine family: MP fixes the significator at natal
/// RAMC while the promissor turns; RP moves both under the same RAMC+arc.
/// Keep both physical axes HOR=0 and MER=90 in pd_engine's position-circle
/// coordinates (ASC=0). Windows produces all scanned roots, not a best guess.
fn parallel_roots<F>(
    prom: &Point,
    sig: &Point,
    ramc: f64,
    axis: f64,
    is_rapt: bool,
    span: f64,
    world: F,
) -> Vec<f64>
where
    F: Fn(&Point, f64) -> Option<f64>,
{
    let target = if is_rapt {
        None
    } else {
        world(sig, ramc).map(|ws| norm(2.0 * axis - ws))
    };
    if !is_rapt && target.is_none() {
        return vec![];
    }
    numerical_roots(
        |arc| {
            let at = norm(ramc + arc);
            let wp = world(prom, at)?;
            if is_rapt {
                let ws = world(sig, at)?;
                Some(norm180(wp + ws - 2.0 * axis))
            } else {
                Some(norm180(wp - target?))
            }
        },
        span,
        1.0,
    )
}

/// Placidus' 3.13 worldly core adds the engine's horizon parallels and rapt
/// parallels after its own meridian-parallel rows. The engine uses the full
/// natal twelve-point roster, permits self-pairs, and uses mean Node.
pub(super) fn placidus_engine_parallels(
    ep:&EphemerisSession, q:&serde_json::Value, points:&[Point], significators:&[Point],
    extra_promissors:&[Point], ramc:f64, phi:f64, eps:f64, years:f64,
) -> Vec<ArcRow> {
    let flag=|key:&str| q[key].as_bool().unwrap_or(q[key].as_i64().unwrap_or(0)!=0);
    let parallel=flag("pdParallel");
    let rapt=flag("pdRaptParallel");
    if (!parallel && !rapt) || q["pdAspectSide"].as_i64()==Some(1) {return vec![];}
    let direct=q["pdDirect"].as_bool().unwrap_or(q["pdDirect"].as_i64().unwrap_or(1)!=0);
    let converse=q["pdConverse"].as_bool().unwrap_or(q["pdConverse"].as_i64().unwrap_or(1)!=0);
    let direct=direct||!converse;
    // The engine constructs one selected direction at a time before adding
    // whole-circle recurrences. Neo mode temporarily builds both directions.
    let neo=!q["pdTradConverse"].as_bool().unwrap_or(q["pdTradConverse"].as_i64().unwrap_or(1)!=0);
    let requested:Vec<&str>=q["pdSignificators"].as_array().into_iter().flatten()
        .filter_map(|x|x.as_str()).collect();
    let sigs=significators.iter().filter(|s| !s.is_angle && s.body!="Vertex"
        && (is_planet(&s.body) || matches!(s.body.as_str(),"North Node"|"Pars Fortuna")
            || requested.contains(&s.body.as_str())
            || (s.body.starts_with("Cusp") && requested.contains(&"Cusps"))
            || (s.name.starts_with("N_") && super::special_points::STARS.contains(&s.body.as_str()) && requested.contains(&"Stars"))
            || (s.body.starts_with("Pars ") && requested.contains(&"Lots"))));
    let proms=points.iter().filter(|p|is_planet(&p.body)
        || matches!(p.body.as_str(),"North Node"|"Pars Fortuna"))
        .chain(extra_promissors.iter().filter(|p|
            ["HC_","FS_","LT_"].iter().any(|prefix|p.name.starts_with(prefix))))
        .collect::<Vec<_>>();
    let span=(years+10.0).min(179.0);
    let world=|body:&Point,directed_ramc:f64|mundane_pos(ep,body,directed_ramc,phi,eps,b'P',false);
    let mut rows:Vec<ArcRow>=Vec::new();
    for s in sigs {
        for p in &proms {
            // The reference's MER rows come from the core, not this engine.
            for (axis,name,is_rapt,enabled) in [
                (0.0,"HOR",false,parallel), (0.0,"HOR",true,rapt),
                (90.0,"MER",true,rapt),
            ] {
                if !enabled {continue;}
                for arc in parallel_roots(p,s,ramc,axis,is_rapt,span,world) {
                    if arc.abs()>1e-9 && arc.abs()<=years
                        && ((arc>0.0 && (direct||neo)) || (arc<0.0 && (converse||neo))) {
                        let prefix=if is_rapt {"RP"} else {"MP"};
                        rows.push((arc,format!("{prefix}_{}_{name}",p.body),s.name.clone(),"M".into()));
                    }
                }
            }
        }
    }
    if years>180.0 {
        for (arc,prom,sig,cat) in rows.clone() {
            for m in 1.. {
                let mut added=false;
                for next in [arc+360.0*f64::from(m),arc-360.0*f64::from(m)] {
                    if next.abs()<=years {rows.push((next,prom.clone(),sig.clone(),cat.clone()));added=true;}
                }
                if !added {break;}
            }
        }
    }
    rows.retain(|r|(r.0>0.0&&direct)||(r.0<0.0&&converse));
    rows
}
/// Source parity with pd_engine.build_directions: PD/PC are strictly
/// zodiacal; antiscia and term virtual promissors remain available in either
/// mode and are projected as zodiacal points by the Windows original.
#[cfg(test)]
fn eligible_mirror_promissor(id: &str, zodiacal: bool) -> bool {
    id.starts_with("A_")
        || id.starts_with("C_")
        || (zodiacal && (id.starts_with("PD_") || id.starts_with("PC_")))
        || id.starts_with("T_")
}
/// In the Windows source PerPredict.getPrimaryDirectionByZEngine calls
/// pd_engine.build_directions with _PD_ENGINE_PROMISSORS (ten planets), plus
/// only the explicit pdPromissorTypes additions (HC/FS/LT). That EXACT
/// promissor roster generates A/C and PD/PC virtual points, independently
/// from the Ptolemy core's North Node / Pars Fortuna roster.
fn projection_virtual_points(
    prom: &[Point],
    extras: &[Point],
    q: &serde_json::Value,
    zodiacal: bool,
) -> Vec<Point> {
    let flag = |key: &str| q[key].as_bool() == Some(true)
        || q[key].as_i64().unwrap_or(0) != 0;
    let mut result = Vec::new();
    let mirror_points = |a: &str, b: &str| {
        let mut rows = Vec::with_capacity(prom.len() * 2);
        for point in prom {
            for (prefix, lon) in [
                (a, norm(180.0 - point.lon)),
                (b, norm(360.0 - point.lon)),
            ] {
                rows.push(Point {
                    name: format!("{prefix}_{}_0", point.body),
                    body: point.body.clone(),
                    lon,
                    lat: 0.0,
                    is_angle: false,
                });
            }
        }
        rows
    };
    if flag("pdAntiscia") {
        result.extend(mirror_points("A", "C"));
    }
    // In the Python build_directions, terms sit between antiscia and
    // declination parallels. The astral angles and genuine target latitudes
    // are handled later by source_arc in exactly the same way as before.
    result.extend(
        extras.iter()
            .filter(|p| p.name.starts_with("T_"))
            .cloned(),
    );
    if zodiacal && flag("pdParallel") {
        result.extend(mirror_points("PD", "PC"));
    }
    result
}
pub(super) fn compute_projection(
    ep: &EphemerisSession,
    q: &serde_json::Value,
    points: &[Point],
    significators: &[Point],
    extra_promissors: &[Point],
    ramc: f64,
    phi: f64,
    eps: f64,
    method: &str,
    years: f64,
    aspects: &[(f64, String)],
) -> Result<Vec<ArcRow>, String> {
    let in_mundo = q["pdtype"].as_i64().unwrap_or(0) == 1;
    let zodiacal = !in_mundo;
    // Original pd_engine._direction_arc sends ALL zodiacal aspects through
    // the same closed-form direction (mund_aspect=0 even for sextiles and
    // squares). These three methods do not require a Swiss house_position
    // kernel. Reject only genuinely unsupported worldly geometry.
    if method_house(method).is_none()
        && !(zodiacal
            && ["zodiacal", "ra_direct", "placidus_under_pole"].contains(&method))
    {
        return Err(format!(
            "{method} 的世俗投影需要原版宫位几何，拒绝以黄道弧冒充"
        ));
    }
    let direct = q["pdDirect"]
        .as_bool()
        .unwrap_or(q["pdDirect"].as_i64().unwrap_or(1) != 0);
    let converse = q["pdConverse"]
        .as_bool()
        .unwrap_or(q["pdConverse"].as_i64().unwrap_or(1) != 0);
    let user_direct = direct || (!direct && !converse);
    // Installed 3.13 uses the complete twelve-body roster for these
    // explicitly dispatched pd_engine paths.
    let topocentric_v313 = in_mundo && method == "topocentric";
    let zodiacal_direct_v313 = zodiacal && ["zodiacal", "ra_direct"].contains(&method);
    let neo = (topocentric_v313 || zodiacal_direct_v313) && !q["pdTradConverse"].as_bool()
        .unwrap_or(q["pdTradConverse"].as_i64().unwrap_or(1) != 0);
    let want_direct = user_direct || neo;
    let build_converse = converse || neo;
    let allowed_sig = |name: &str| {
        matches!(
            name,
            "Asc" | "MC" | "Sun" | "Moon" | "Mercury" | "Venus" | "Mars" | "Jupiter" | "Saturn"
        ) || ((topocentric_v313 || zodiacal_direct_v313) && matches!(name, "Uranus" | "Neptune" | "Pluto" | "North Node" | "Pars Fortuna"))
    };
    let requested: Vec<&str> = q["pdSignificators"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|x| x.as_str())
        .collect();
    let sigs = significators
        .iter()
        .filter(|s| {
            allowed_sig(&s.body)
                || requested.contains(&s.body.as_str())
                || (s.body.starts_with("Cusp") && requested.contains(&"Cusps"))
                || (s.name.starts_with("N_") && super::special_points::STARS.contains(&s.body.as_str())
                    && requested.contains(&"Stars"))
                || (s.body.starts_with("Pars ") && s.body != "Pars Fortuna" && requested.contains(&"Lots"))
        })
        .collect::<Vec<_>>();
    let mut prom = points
        .iter()
        .filter(|p| is_planet(&p.body)
            || ((topocentric_v313 || zodiacal_direct_v313) && matches!(p.body.as_str(), "North Node" | "Pars Fortuna")))
        .cloned()
        .collect::<Vec<_>>();
    let extras = extra_promissors
        .iter()
        .filter(|p| p.name.starts_with("HC_") || p.name.starts_with("FS_")
            || p.name.starts_with("LT_"))
        .cloned();
    prom.extend(extras);
    // Mirror IDs must be constructed from this projection's actual
    // promissor roster, never the unrelated Ptolemy N_* base point array:
    // otherwise node/fortune leak into the engine while selected cusps,
    // stars and lots silently miss their antiscia and parallel branches.
    let mirrors = projection_virtual_points(&prom, extra_promissors, q, zodiacal);
    let span = (years + 10.0).min(179.0);
    let mut rows: Vec<ArcRow> = Vec::new();
    for s in sigs {
        let is_angle = matches!(s.body.as_str(), "Asc" | "MC" | "Desc" | "IC");
        // Windows pd_engine.build_directions deliberately iterates the
        // *same* body as promissor and significator. The exact conjunction
        // root at 0 deg is filtered below, while self-sextiles/squares/
        // trines/oppositions (and position-circle dual branches) remain
        // genuine events. Never skip the whole body pair.
        for p in &prom {
            for (asp, _) in aspects {
                let combos = if *asp == 0.0 {
                    vec![(0.0, "N")]
                } else {
                    vec![(1.0, "D"), (-1.0, "S")]
                };
                for (sign, prefix) in combos {
                    let pz = Point {
                        lon: if zodiacal {
                            norm(p.lon + sign * *asp)
                        } else {
                            p.lon
                        },
                        lat: if zodiacal { 0.0 } else { p.lat },
                        ..p.clone()
                    };
                    let aspect = if zodiacal { 0.0 } else { sign * *asp };
                    // pd_engine uses Python's %d in the public ID; geometry
                    // still receives the full floating-point aspect.
                    let id = format!("{prefix}_{}_{:.0}", p.body, asp.trunc());
                    for (pos, enabled) in [(true, want_direct), (false, build_converse)] {
                        if !enabled {
                            continue;
                        }
                        for a in source_arc(
                            ep, &pz, s, ramc, phi, eps, method, zodiacal, is_angle, aspect, span,
                            pos,
                        ) {
                            if a.abs() > 1e-9 && a.abs() <= years {
                                rows.push((
                                    a,
                                    id.clone(),
                                    s.name.clone(),
                                    if zodiacal { "Z".into() } else { "M".into() },
                                ));
                            }
                        }
                    }
                }
            }
        }
        for e in &mirrors {
            for (pos, enabled) in [(true, want_direct), (false, build_converse)] {
                if !enabled {
                    continue;
                }
                let arcs = if topocentric_v313 && !is_angle {
                    topocentric_virtual_arc(ep,e,s,ramc,phi,eps).into_iter()
                        .filter(|a| if pos { *a > 1e-9 } else { *a < -1e-9 }).collect()
                } else {
                    source_arc(ep, e, s, ramc, phi, eps, method, true, is_angle, 0.0, span, pos)
                };
                for a in arcs {
                    if a.abs() > 1e-9 && a.abs() <= years {
                        rows.push((
                            a,
                            e.name.clone(),
                            s.name.clone(),
                            if zodiacal { "Z".into() } else { "M".into() },
                        ));
                    }
                }
            }
        }
        // Windows pd_engine.py::arcs_mundane_parallel / arcs_rapt_parallel:
        // physical axes HOR (ASC/DSC) and MER (MC/IC). In mundum only,
        // significators cannot be axes. Use genuine Swiss house_position;
        // no zodiacal/declination mirror substitutes are permitted.
        let want_mundane = q["pdParallel"].as_bool().unwrap_or(
            q["pdParallel"].as_i64().unwrap_or(0) != 0,
        );
        let want_rapt = q["pdRaptParallel"].as_bool().unwrap_or(
            q["pdRaptParallel"].as_i64().unwrap_or(0) != 0,
        );
        if in_mundo && (want_mundane || want_rapt)
            && !is_angle && s.body != "Vertex"
        {
            if let Some(code) = method_house(method) {
                let world = |body: &Point, directed_ramc: f64| {
                    mundane_pos(ep, body, directed_ramc, phi, eps, code, false)
                };
                // Windows pd_engine.build_directions iterates ALL enabled
                // promissors for parallel roots, including self-pairs.
                // Self-pairs may have nonzero worldly mirror roots and must
                // not inherit the core conjunction self-exclusion rule.
                // The Python build_directions also allows selected HC/FS/LT
                // promissors in world/rapt parallels. Never silently drop
                // an explicitly requested promissor role here.
                for p in &prom {
                    for (axis, axis_name) in [(0.0, "HOR"), (90.0, "MER")] {
                        for (enabled, is_rapt, prefix) in [
                            (want_mundane, false, "MP"),
                            (want_rapt, true, "RP"),
                        ] {
                            if !enabled { continue; }
                            for arc in parallel_roots(p, s, ramc, axis,
                                is_rapt, span, world) {
                                if arc.abs() > 1e-9 && arc.abs() <= years {
                                    rows.push((
                                        arc, format!("{prefix}_{}_{}", p.body, axis_name),
                                        s.name.clone(), "M".into(),
                                    ));
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    // Source _extendCorePdRecurrences: add ±360*k as separate rows, then
    // filter direct/converse *after* recurrence because recurrence may flip sign.
    if years > 180.0 {
        let base = rows.clone();
        for (a, p, s, c) in base {
            let mut m = 1;
            loop {
                let mut added = false;
                for next in [a + 360.0 * m as f64, a - 360.0 * m as f64] {
                    if next.abs() <= years {
                        rows.push((next, p.clone(), s.clone(), c.clone()));
                        added = true;
                    }
                }
                if !added {
                    break;
                }
                m += 1;
            }
        }
    }
    if neo {
        for row in &mut rows {
            if (topocentric_v313 && ["N_Asc_0", "N_Desc_0"].contains(&row.2.as_str()))
                || (zodiacal_direct_v313 && !super::mundane_alcabitius_v313::axis_name(&row.2)) {
                row.0 = -row.0;
            }
        }
    }
    rows.retain(|r| (r.0 > 0.0 && user_direct) || (r.0 < 0.0 && converse));
    if topocentric_v313 || zodiacal_direct_v313 {
        let side = q["pdAspectSide"].as_i64().unwrap_or(0);
        if side == 1 || side == 2 {
            rows.retain(|r| {
                let prefix = r.1.split('_').next().unwrap_or("");
                let asp = if ["N","D","S"].contains(&prefix) {
                    r.1.rsplit('_').next().and_then(|x| x.parse::<f64>().ok()).unwrap_or(0.0).abs()
                } else { 0.0 };
                match prefix {
                    "D" => side == 1,
                    "S" => side == 2,
                    _ if (asp-180.0).abs() < 1e-9 => true,
                    _ => side == 2 || ["N_Asc_0","N_MC_0","N_Desc_0","N_IC_0","N_Vertex_0","N_Antivertex_0"].contains(&r.2.as_str()),
                }
            });
        }
        for row in &mut rows {
            let body = row.1.split('_').nth(1).unwrap_or("");
            row.1 = super::mundane_alcabitius_v313::public_star_id(&row.1,body);
        }
    }
    rows.sort_by(|a, b| {
        a.0.abs()
            .total_cmp(&b.0.abs())
            .then(a.0.total_cmp(&b.0))
            .then(a.1.cmp(&b.1))
            .then(a.2.cmp(&b.2))
    });
    Ok(rows)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn projection_specific_fortune_rosters() {
        // Both projections use the 3.13 core roster. Compare the complete
        // original result for the same request, including all lot events.
        for method in ["regiomontanus", "topocentric"] {
            let q = serde_json::json!({"date":"1990/01/01", "time":"12:00:00",
                "zone":"+08:00", "lat":"39n54", "lon":"116e24",
                "pdYears":50, "pdaspects":[0,90], "pdFrame":"alcabitius",
                "pdProjection":method, "pdMethod":method, "pdSignificators":["Lots"]});
            let result = super::super::compute(&q).unwrap();
            let rows = result["pdlist"].as_array().unwrap();
            super::super::semiarc_zodiacal_v313_tests::assert_prior_rows(&format!("{method}-fortune"),&q,rows);
            assert!(rows.iter().any(|r| r[2] == "N_Pars Fortuna_0"), "{method}");
            assert!(rows.iter().any(|r| r[2] == "N_Pars Spirit_0"), "{method}");
        }
    }
    #[test]
    fn original_engine_preserves_source_order_for_simultaneous_axis_events() {
        let q = serde_json::json!({"date":"1990/01/01", "time":"12:00:00",
            "zone":"+08:00", "lat":"39n54", "lon":"116e24", "pdYears":50,
            "pdaspects":[0,90], "pdFrame":"alcabitius", "pdProjection":"topocentric",
            "pdMethod":"topocentric", "pdSignificators":["Desc","IC","Spirit","Syzygy","Cusps","Stars","Lots"],
            "pdPromissorTypes":["cusps","stars","lots"]});
        let result = super::super::compute(&q).unwrap();
        let rows = result["pdlist"].as_array().unwrap();
        super::super::semiarc_zodiacal_v313_tests::assert_prior_rows("topocentric-order",&q,rows);
        // Two source events share the same exact arc and date. Check their
        // order by identity instead of depending on an obsolete 3.12 index.
        let index = |sig:&str| rows.iter().position(|r|
            r[1] == "FS_Deneb Algedi_0" && r[2] == sig).unwrap();
        let first=index("N_Pars Spirit_0");
        let second=index("N_Spirit_0");
        assert!(first < second);
        assert!((rows[first][0].as_f64().unwrap()-rows[second][0].as_f64().unwrap()).abs()<1e-10);
    }
    #[test]
    fn actual_windows_swiss_mundane_and_rapt_parallels_all_root_goldens() {
        // Independently executed the unmodified Windows pd_engine.py
        // arcs_mundane_parallel/arcs_rapt_parallel/_find_roots against the
        // bundled Swiss C house_pos, not a mock house coordinate. The HOR
        // (0 deg) and MER (90 deg) axes MUST remain distinct and RP may
        // legitimately return two or three different signed roots.
        let ep = EphemerisSession::new(None).expect("Swiss real houses");
        let a = Point {name:"N_Sun_0".into(),body:"Sun".into(),
            lon:120.2,lat:1.85,is_angle:false};
        let b = Point {name:"N_Mars_0".into(),body:"Mars".into(),
            lon:246.4,lat:-0.65,is_angle:false};
        // (method, reverse promissor/significator, geolat, axis, RP?,
        //  all signed roots from original Python and REAL Swiss C).
        let cases: &[(&str,bool,f64,f64,bool,&[f64])] = &[
            ("placidus",false,37.2,0.,false,&[-37.7595020788]),
            ("placidus",false,37.2,0.,true,&[-18.87140230737,161.09639486752]),
            ("placidus",false,37.2,90.,false,&[138.8191303909]),
            ("placidus",false,37.2,90.,true,&[-120.92210057348,83.16623422346]),
            ("placidus",false,68.,90.,false,&[]),
            ("placidus",false,68.,90.,true,&[-166.21945839868]),
            ("placidus",true,68.,90.,false,&[-171.09638008248]),
            ("regiomontanus",true,37.2,90.,false,&[163.6405577947]),
            ("regiomontanus",true,37.2,90.,true,&[-124.3792179188,86.6233365542]),
            ("regiomontanus",true,68.,0.,true,&[-18.8457305308,132.0126553695,160.5536391004]),
            ("campanus",false,37.2,0.,false,&[-37.7561286639]),
            ("campanus",false,37.2,0.,true,&[-18.8668400379,161.085464581]),
            ("campanus",false,37.2,90.,false,&[137.403742597]),
            ("campanus",false,37.2,90.,true,&[-124.3792178792,86.6233365939]),
            ("topocentric",false,37.2,0.,false,&[-37.7599154319]),
            ("topocentric",false,37.2,0.,true,&[-18.8719502042,161.0972408823]),
            ("topocentric",false,37.2,90.,false,&[138.8646500778]),
            ("topocentric",false,37.2,90.,true,&[-120.8149869998,83.0588456814]),
            ("topocentric",true,68.,90.,false,&[-174.9668583291]),
            ("topocentric",true,68.,90.,true,&[-164.4043656878]),
        ];
        for &(method,reverse,phi,axis,rapt,expected) in cases {
            let (s,p) = if reverse {(&b,&a)} else {(&a,&b)};
            let code = method_house(method).expect("Swiss house method");
            let world = |point: &Point,armc:f64| {
                mundane_pos(&ep,point,armc,phi,23.44,code,false)
            };
            let got = parallel_roots(p,s,112.5,axis,rapt,179.,world);
            assert_eq!(got.len(),expected.len(),
                "{method} reverse={reverse} latitude={phi} axis={axis} rapt={rapt}: {got:?} vs {expected:?}");
            for (actual,want) in got.iter().zip(expected.iter()) {
                assert!((actual-want).abs()<1e-6,
                    "{method} reverse={reverse} latitude={phi} axis={axis} rapt={rapt}: {actual} != {want}");
            }
        }
    }

    #[test]
    fn actual_windows_swiss_house_position_four_projection_direction_goldens() {
        // Independently executed the ORIGINAL Windows pd_engine.py functions
        // norm360/norm180/_find_roots/mundane_pos/arc_numerical, connected to
        // the UNCHANGED bundled Swiss swe_house_pos C sources via an isolated
        // native test DLL. The 4 systems have distinct mundane aspect arcs.
        // Inputs: RAMC=112.5, eps=23.44; two REAL ecliptic latitudes retained
        // in mundo (S: lon120.2, lat+1.85; P: lon246.4, lat-0.65).
        //
        // No mocked house positions or invented roots. This checks native
        // Swiss numerical arcs, but NOT full dated pdlist/event generation.
        let ep = EphemerisSession::new(None).expect("Swiss numeric session");
        let a = Point {
            name: "N_Sun_0".into(), body: "Sun".into(),
            lon: 120.2, lat: 1.85, is_angle: false,
        };
        let b = Point {
            name: "N_Mars_0".into(), body: "Mars".into(),
            lon: 246.4, lat: -0.65, is_angle: false,
        };
        // (projection, reversed promissor/significator, geolat, zodiacal,
        //  worldly-aspect degree, direct?, expected source Python arc).
        let cases: &[(&str, bool, f64, bool, f64, bool, Option<f64>)] = &[
            ("placidus", false, 37.2, false, 0., true, Some(125.01483618910353)),
            ("placidus", false, 37.2, false, 60., true, Some(76.93205885984761)),
            ("placidus", false, 37.2, true, 0., true, Some(125.26138554029208)),
            ("placidus", false, 68., true, 0., true, Some(131.12234661890596)),
            ("placidus", true, 68., false, 0., false, Some(-168.27484390181)),
            ("placidus", true, 68., false, 60., false, Some(-171.79567478223)),
            ("regiomontanus", false, 37.2, false, 0., true, Some(126.43022384899)),
            ("regiomontanus", false, 37.2, false, 60., true, Some(80.53413639764)),
            ("regiomontanus", false, 37.2, true, 0., true, Some(126.58771074981)),
            ("regiomontanus", true, 37.2, false, 0., false, Some(-143.01178139327)),
            ("regiomontanus", true, 68., true, 0., false, Some(-167.69582556244)),
            ("campanus", false, 37.2, false, 0., true, Some(126.43022384899)),
            ("campanus", false, 37.2, false, 60., true, Some(82.79801225575)),
            ("campanus", false, 37.2, true, 60., true, Some(82.59317217191)),
            ("campanus", true, 37.2, false, 0., false, Some(-143.01178139327)),
            ("campanus", true, 37.2, false, 60., false, Some(-178.78166255128)),
            ("topocentric", false, 37.2, false, 0., true, Some(124.96931390528)),
            ("topocentric", false, 37.2, false, 60., true, Some(76.81951295601)),
            ("topocentric", false, 37.2, true, 0., true, Some(125.22374704816)),
            ("topocentric", true, 37.2, false, 0., false, Some(-137.3234143233)),
            ("topocentric", true, 68., false, 0., false, Some(-164.40436568783)),
            // High latitude Placidus has no confirmed root in ±179°.
            ("placidus", false, 83.5, false, 0., true, None),
            ("regiomontanus", false, 83.5, false, 0., true, None),
            ("campanus", false, 83.5, false, 0., true, None),
            ("topocentric", false, 83.5, false, 0., true, None),
        ];
        for &(method, reverse, phi, zodiacal, aspect, direct, expected) in cases {
            let (s, p) = if reverse { (&b, &a) } else { (&a, &b) };
            let actual = numerical_arc(
                &ep, p, s, 112.5, phi, 23.44, method,
                zodiacal, aspect, 179., direct,
            );
            match (actual, expected) {
                (Some(got), Some(want)) => assert!(
                    (got - want).abs() <= 1e-6,
                    "{method} reverse={reverse} phi={phi} zodiacal={zodiacal} aspect={aspect} direct={direct}: {got} != {want}"
                ),
                (None, None) => {}
                (got, want) => panic!(
                    "{method} reverse={reverse} phi={phi} zodiacal={zodiacal} aspect={aspect} direct={direct}: {got:?} != {want:?}"
                ),
            }
        }
    }

    #[test]
    fn windows_original_find_roots_six_numeric_goldens_and_polar_no_fake_arc() {
        // Directly ran the unmodified pd_engine.py::_find_roots AST from
        // Windows original, producing all of the expected arc sets below.
        // These are *root-solver* goldens, not real Swiss house-position
        // goldens. The extra None/NaN tests cover Swiss invalid coordinates
        // which the original Python normally raises instead of returning.
        let compare = |actual: Vec<f64>, golden: &[f64]| {
            assert_eq!(actual.len(), golden.len(), "{actual:?} != {golden:?}");
            for (a, b) in actual.iter().zip(golden) {
                assert!((a - b).abs() < 1e-9, "{a} != {b}");
            }
        };
        compare(numerical_roots(|a| Some(a - 23.375), 50.0, 1.0),
            &[23.375]);
        compare(numerical_roots(|a| Some(a + 12.5), 50.0, 1.0),
            &[-12.5]);
        compare(numerical_roots(
            |a| Some((a + 20.25) * (a - 37.125) * 0.01), 50.0, 1.0,
        ), &[-20.25, 37.125]);
        compare(numerical_roots(
            |a| Some((a + 190.0).rem_euclid(360.0) - 180.0), 179.0, 1.0,
        ), &[-10.0]);
        compare(numerical_roots(|a| Some(a - 7.0), 10.0, 1.0),
            &[7.0]);
        compare(numerical_roots(
            |a| Some((a * 2.0).to_radians().sin() * 37.2), 100.0, 1.0,
        ), &[-90.0, 0.0, 90.0]);
        // A vanished or invalid Swiss house position exactly at the
        // root's intermediate midpoint must NEVER become an event with
        // an invented calendar date. Old code unconditionally pushed
        // the still-wide bracket's midpoint even after break.
        for invalid in [None, Some(f64::NAN), Some(f64::INFINITY)] {
            let roots = numerical_roots(
                |a| if (a - 2.0).abs() < 1e-6 {
                    invalid
                } else {
                    Some(a - 2.0)
                },
                2.5, 1.0,
            );
            assert!(roots.is_empty(), "invalid Swiss midpoint became {roots:?}");
        }
        // Even a zero at the first scanned knot is not a valid
        // bracketing event when its neighbor has an invalid coordinate.
        assert!(numerical_roots(
            |a| if (a + 2.5).abs() < 1e-6 {
                Some(0.0)
            } else {
                None
            }, 2.5, 1.0,
        ).is_empty());
    }

    #[test]
    fn original_real_spherical_self_aspects_five_projection_goldens() {
        // Independently EXECUTED 26 Windows pd_engine.py original Python
        // functions, including ecl_to_eq, pole_regiomontanus,
        // arc_position_circle_branches, arc_topocentric, _direction_arc,
        // build_directions. This is real analytic spherical geometry with
        // true beta, NOT an invented arc/root and NOT a Swiss house golden.
        //
        // Inputs: Sun lon=120, lat=+0.52, RAMC=112.5, geolat=37.2,
        // obliquity=23.44; self sextile promissor lon=180, beta=0.
        let ep = EphemerisSession::new(None).expect("Swiss coordinate session");
        let sig = Point {
            name: "N_Sun_0".into(), body: "Sun".into(),
            lon: 120.0, lat: 0.52, is_angle: false,
        };
        let sextile = Point {
            lon: 180.0, lat: 0.0, ..sig.clone()
        };
        for method in ["regiomontanus", "campanus"] {
            let base = source_arc(&ep, &sig, &sig, 112.5, 37.2, 23.44,
                method, true, false, 0.0, 179.0, true);
            assert_eq!(base.len(), 2);
            assert!((base[0] - 0.05980251772).abs() < 1e-5, "{method}");
            assert!((base[1] - 0.17567397347).abs() < 1e-5, "{method}");
            let sext = source_arc(&ep, &sextile, &sig, 112.5, 37.2,
                23.44, method, true, false, 0.0, 179.0, true);
            assert_eq!(sext.len(), 2);
            for arc in sext {
                assert!((arc - 57.70086404188).abs() < 1e-5, "{method}: {arc}");
            }
        }
        for (method, expected) in [
            ("topocentric", 59.2739765932),
            ("zodiacal", 73.99142487998),
            ("ra_direct", 57.81860228747),
        ] {
            let arcs = source_arc(&ep, &sextile, &sig, 112.5, 37.2,
                23.44, method, true, false, 0.0, 179.0, true);
            assert_eq!(arcs.len(), 1, "{method}");
            assert!((arcs[0] - expected).abs() < 1e-5, "{method}: {}", arcs[0]);
        }
        // Most importantly test the real generator, not merely the
        // formula: Python build_directions retains N_Sun_0→N_Sun_0
        // (true-beta dual branches) plus self D/S sextiles.
        for method in ["regiomontanus", "campanus", "topocentric"] {
            let rows = compute_projection(&ep,
                &serde_json::json!({"pdtype":0,"pdDirect":1,"pdConverse":1}),
                &[sig.clone()], &[sig.clone()], &[], 112.5, 37.2,
                23.44, method, 180.0, &[(0.0,"0".into()),(60.0,"60".into()),(90.0,"90".into())])
                .expect("self-aspects projection");
            for prefix in ["D_Sun_60", "S_Sun_60"] {
                assert!(rows.iter().any(|r| r.1 == prefix && r.2 == "N_Sun_0"),
                    "{method} missing original self-aspect {prefix}");
            }
        }
    }


    #[test]
    fn windows_original_non_ptolemy_extended_promissor_mirror_roster() {
        // Independently executed the actual Windows pd_engine.py
        // build_directions AST with deterministic mock arc roots and
        // promissors Sun,Mars,Cusp2,Aldebaran,Pars Spirit.
        // Z count=25: N5 + A5 + C5 + PD5 + PC5.
        // M count=25: N5 + A5 + C5 + MP5 + RP5.
        // This is a *roster/dispatch* golden, not a Swiss numeric golden.
        let names = [
            ("Sun", "N_Sun_0", 12.0),
            ("Mars", "N_Mars_0", 142.0),
            ("Cusp2", "HC_Cusp2_0", 55.0),
            ("Aldebaran", "FS_Aldebaran_0", 75.0),
            ("Pars Spirit", "LT_Pars Spirit_0", 111.0),
        ];
        let prom = names
            .iter()
            .map(|(body, name, lon)| Point {
                name: (*name).into(),
                body: (*body).into(),
                lon: *lon,
                lat: 0.5,
                is_angle: false,
            })
            .collect::<Vec<_>>();
        let terms = vec![Point {
            name: "T_Jupiter_Aries".into(),
            body: "Jupiter".into(),
            lon: 0.0,
            lat: 0.0,
            is_angle: false,
        }];
        let q = serde_json::json!({
            "pdAntiscia":true,"pdParallel":true,"pdRaptParallel":true,
            "pdTerms":true,
        });
        for (zodiacal, expected_len) in [(true, 21), (false, 11)] {
            let result = projection_virtual_points(&prom, &terms, &q, zodiacal);
            assert_eq!(result.len(), expected_len);
            let ids = result.iter().map(|p| p.name.as_str())
                .collect::<std::collections::HashSet<_>>();
            for body in ["Sun", "Mars", "Cusp2", "Aldebaran", "Pars Spirit"] {
                for prefix in if zodiacal {
                    vec!["A", "C", "PD", "PC"]
                } else {
                    vec!["A", "C"]
                } {
                    let id = format!("{prefix}_{body}_0");
                    assert!(ids.contains(id.as_str()), "source missing {id}");
                }
            }
            assert!(ids.contains("T_Jupiter_Aries"));
            assert!(!ids.iter().any(|x| x.contains("North Node")
                || x.contains("Pars Fortuna")));
            assert!(result.iter().filter(|p|p.name.starts_with("A_")
                || p.name.starts_with("C_") || p.name.starts_with("PD_")
                || p.name.starts_with("PC_")).all(|p|p.lat==0.0));
        }
        assert!(!is_planet("North Node"));
        assert!(!is_planet("Pars Fortuna"));
        let original_default = serde_json::json!({});
        assert!(projection_virtual_points(&prom, &[], &original_default, true).is_empty());
        let only_anti = serde_json::json!({"pdAntiscia":1});
        assert_eq!(projection_virtual_points(&prom, &[], &only_anti, false).len(), 10);
    }

    #[test]
    fn windows_original_pd_declination_mundane_parallel_branch_matrix() {
        // Dispatch oracle comes from independently executing the original
        // pd_engine.py::build_directions AST using deterministic arc roots:
        // Z par=1 => N/PD/PC; M par=1 => N/MP (not PD/PC);
        // M rapt=1 => N/RP; both switches => N/MP/RP.
        // This is a source-dispatch golden, not an ephemeris numeric golden.
        for (id, zodiacal, expected) in [
            ("PD_Sun_0", true, true),
            ("PC_Moon_0", true, true),
            ("PD_Sun_0", false, false),
            ("PC_Moon_0", false, false),
            ("A_Sun_0", false, true),
            ("C_Sun_0", false, true),
            ("T_Jupiter_Aries", false, true),
            ("MP_Sun_HOR", false, false),
            ("RP_Sun_MER", true, false),
            ("FS_Aldebaran_0", true, false),
        ] {
            assert_eq!(eligible_mirror_promissor(id, zodiacal), expected, "{id}");
        }
    }

    #[test]
    fn windows_pd_engine_independent_python_ast_mundane_and_rapt_goldens() {
        // Original Python pd_engine.py AST (the real _find_roots,
        // arcs_mundane_parallel, arcs_rapt_parallel) executed independently
        // with exactly this deterministic mock mundane_pos function:
        // (lon + .5 * armc + .1 * lat) % 360.  This tests the two
        // equations and branch/axis naming WITHOUT claiming the synthetic
        // world coordinate is an astronomical Swiss golden.
        let sig = Point { name:"N_Sun_0".into(),body:"Sun".into(),
            lon:30.0,lat:0.0,is_angle:false };
        let prom = Point { name:"N_Mars_0".into(),body:"Mars".into(),
            lon:80.0,lat:0.0,is_angle:false };
        let world=|p:&Point,ramc:f64|Some(norm(p.lon+0.5*ramc+0.1*p.lat));
        let hor_m=parallel_roots(&prom,&sig,11.0,0.0,false,179.0,world);
        let hor_r=parallel_roots(&prom,&sig,11.0,0.0,true,179.0,world);
        let mer_m=parallel_roots(&prom,&sig,11.0,90.0,false,179.0,world);
        let mer_r=parallel_roots(&prom,&sig,11.0,90.0,true,179.0,world);
        assert!(hor_m.is_empty());
        assert_eq!(hor_r.len(),1);
        assert_eq!(mer_m.len(),1);
        assert_eq!(mer_r.len(),1);
        assert!((hor_r[0]+121.0).abs()<1e-9);
        assert!((mer_m[0]-118.0).abs()<1e-9);
        assert!((mer_r[0]-59.0).abs()<1e-9);
        // The two bodies moving (RP) is NOT a relabeling of the fixed
        // significator (MP), even though both share the same physical axes.
        assert_ne!(mer_r,mer_m);
    }
    #[test]
    fn source_geometry_sanity() {
        assert_eq!(norm180(360.0), 0.0);
        assert!((semiarc(0.0, 45.0, true) - 90.0).abs() < 1e-12);
        assert!(above_horizon(20.0, 0.0, 20.0, 40.0));
        assert!(!above_horizon(20.0, 0.0, 200.0, 40.0));
        assert_eq!(numerical_roots(|x| Some(x - 2.5), 10.0, 1.0).len(), 1);
        let roots = numerical_roots(|x| Some(norm180(x - 40.0)), 60.0, 1.0);
        assert_eq!(roots.len(), 1);
        assert!((roots[0] - 40.0).abs() < 1e-11);
    }
    #[test]
    fn independent_windows_churchill_authoritative_planet_arc_angles() {
        // Original astropy/tests/test_pd_churchill_reference.py:
        // 1874-11-30 01:30 UT at 51.85 N, 1.35 W
        // ☉→☿ Placidus 24.424°, Regio/Campanus 25.622°,
        // Topocentric 24.073°. Source tolerance 0.02°.
        let ep = EphemerisSession::new(None).unwrap();
        let jd = horosa_ephe::julian_day(1874, 11, 30, 1.5, true);
        let geo_lat = 51.85;
        let geo_lon = -1.35;
        let ramc = ep.houses(jd, geo_lat, geo_lon, b'P', 0).unwrap().angles[2];
        let eps = ep.planet(jd, -1, horosa_ephe::SWIEPH).unwrap()[0];
        let sun = ep.planet(jd, 0, horosa_ephe::SWIEPH).unwrap();
        let mercury = ep.planet(jd, 2, horosa_ephe::SWIEPH).unwrap();
        let p = Point {
            name: "N_Sun_0".into(),
            body: "Sun".into(),
            lon: sun[0],
            lat: sun[1],
            is_angle: false,
        };
        let sig = Point {
            name: "N_Mercury_0".into(),
            body: "Mercury".into(),
            lon: mercury[0],
            lat: mercury[1],
            is_angle: false,
        };
        for (method, want) in [
            ("regiomontanus", 25.622),
            ("campanus", 25.622),
            ("topocentric", 24.073),
        ] {
            let value = under_pole(&ep, &p, &sig, ramc, geo_lat, eps, method, false).unwrap();
            println!("Churchill {method} under-pole {value} (original {want})");
            assert!((value - want).abs() < 0.02, "{method}: {value} vs {want}");
        }
        let placidus = numerical_arc(
            &ep, &p, &sig, ramc, geo_lat, eps, "placidus", false, 0.0, 179.0, true,
        )
        .unwrap();
        println!("Churchill true-Swiss Placidus {placidus} (original 24.424)");
        assert!((placidus - 24.424).abs() < 0.02);
        let ang = [
            ("MC", 156.025),
            ("IC", -23.975),
            ("Asc", 96.316),
            ("Desc", -144.266),
        ];
        for (name, want) in ang {
            let axis = Point {
                name: format!("N_{name}_0"),
                body: name.into(),
                lon: 0.0,
                lat: 0.0,
                is_angle: true,
            };
            let value = arc_angle(&ep, &p, ramc, geo_lat, eps, &axis.body, false).unwrap();
            assert!((value - want).abs() < 0.02, "axis {name} {value} vs {want}");
        }
    }
    #[test]
    fn native_swiss_house_position_has_real_response() {
        let ep = EphemerisSession::new(None).unwrap();
        for system in [b'P', b'C', b'R', b'T'] {
            let x = ep
                .house_position(100.0, 40.0, 23.44, 123.0, 1.0, system)
                .unwrap();
            assert!(
                (1.0..=13.0).contains(&x),
                "invalid Swiss house_pos {system} {x}"
            );
        }
    }
}

#[cfg(test)]
mod release_source_method_oracles {
 use super::*;
 #[test]
 fn executed_windows_pd_engine_six_release_methods_across_zodiac_and_mundo(){
    let ep=EphemerisSession::new(None).unwrap();
    let sig=Point{name:"N_Moon_0".into(),body:"Moon".into(),
        lon:275.,lat:1.,is_angle:false};
    let prom=Point{name:"D_Mars_90".into(),body:"Mars".into(),
        lon:10.,lat:0.,is_angle:false};
    // Values independently obtained by executing original Windows
    // pd_engine.py pure-function AST without any Rust-code or Swiss
    // moon/planet data as the expected-value source.
    let values=[
      ("regiomontanus",true,85.2468308450866),
      ("regiomontanus",false,85.52629791058166),
      ("campanus",true,85.2468308450866),
      ("campanus",false,85.52629791058166),
      ("topocentric",true,87.68902119112164),
      ("topocentric",false,87.91464482668175),
      ("placidus_under_pole",true,87.55787824783408),
      ("placidus_under_pole",false,87.80019891318568),
      ("zodiacal",true,69.26902213926365),
      ("zodiacal",false,69.26902213926365),
      ("ra_direct",true,93.74233252178942),
      ("ra_direct",false,93.78315738755396),
    ];
    for (method,zodiacal,original) in values {
      let native=release_arc(&ep,&prom,&sig,123.456,39.9,23.44,method,zodiacal)
        .expect("original projection must return valid arc");
      assert!((native-original).abs()<1e-8,
        "{method}: zodiacal={zodiacal}: Rust={native} original={original}");
    }
 }
}

//! In Mundo / Ptolemy projection / Alcabitius frame, as of StarQue 3.13.
//! The source constructs aspects in mundane space, not by shifting ecliptic
//! longitudes before calculating the event.
use super::{equatorial, norm, norm180, pd_body_flags, source_closest_delta, special_points, Point, ID_NAMES};
use horosa_ephe::EphemerisSession;
use serde_json::Value;
use std::collections::BTreeMap;
use super::mundane_position_circle_v313::{self as position_circle, Kind};
use super::mundane_new_circles_v313 as new_circles;
use super::zodiacal_position_circle_v313::azimuth;

type Row = (f64, String, String, String);

#[derive(Clone, Copy)]
pub(super) enum Frame { Alcabitius, Placidus, Position(Kind), Meridian, EqualHour, Porphyry, EqualEcliptic, Morinus, Horizontal, Koch }

fn enabled(q: &Value, key: &str, default: bool) -> bool {
    match q.get(key) {
        Some(Value::Bool(v)) => *v,
        Some(Value::Number(v)) => v.as_f64().is_some_and(|x| x != 0.0),
        Some(Value::String(v)) => !matches!(v.to_ascii_lowercase().as_str(), "0" | "false" | ""),
        _ => default,
    }
}

fn position(ra: f64, ramc: f64, day_arc: f64, classic: bool) -> f64 {
    let night_arc = 180.0 - day_arc;
    if classic {
        let alpha = norm(ra);
        let r = norm(ramc);
        let asc = norm(r + day_arc);
        let ic = norm(r + 180.0);
        let desc = norm(r + day_arc + 180.0);
        let u = if asc <= alpha && alpha <= ic {
            90.0 + 90.0 * (alpha - asc) / night_arc
        } else if ic <= alpha && alpha <= desc {
            180.0 + 90.0 * (alpha - ic) / day_arc
        } else if desc <= alpha && alpha <= r {
            270.0 + 90.0 * (alpha - desc) / night_arc
        } else {
            90.0 * (alpha - r) / day_arc
        };
        return norm(u);
    }
    let x = norm(ra - ramc);
    norm(if x < day_arc {
        90.0 * x / day_arc
    } else if x < 180.0 {
        90.0 + 90.0 * (x - day_arc) / night_arc
    } else if x < 180.0 + day_arc {
        180.0 + 90.0 * (x - 180.0) / day_arc
    } else {
        270.0 + 90.0 * (x - 180.0 - day_arc) / night_arc
    })
}

fn inverse(u: f64, day_arc: f64) -> f64 {
    let u = norm(u);
    let night_arc = 180.0 - day_arc;
    if u <= 90.0 {
        u * day_arc / 90.0
    } else if u <= 180.0 {
        day_arc + (u - 90.0) * night_arc / 90.0
    } else if u <= 270.0 {
        180.0 + (u - 180.0) * day_arc / 90.0
    } else {
        180.0 + day_arc + (u - 270.0) * night_arc / 90.0
    }
}

fn classic_meridian_parallel(ra_p: f64, ra_s: f64, ramc: f64) -> f64 {
    let s = norm(ra_s);
    let ic = norm(ramc + 180.0);
    let east = ramc < s && s < ic;
    let med = (ramc-s).abs();
    let icd = (ic-s).abs();
    let target = if med <= icd {
        if east { ramc-med } else { ramc+med }
    } else if east { ic+icd } else { ic-icd };
    norm180(ra_p-target)
}

pub(super) fn ascensional_difference(decl: f64, latitude: f64) -> Option<f64> {
    let x = decl.to_radians().tan() * latitude.to_radians().tan();
    if x.abs() >= 1.0 { None } else { Some(x.asin().to_degrees()) }
}

/// 3.13 Placidus under-pole circle through the target point.
pub(crate) fn placidus_pole(ra: f64, decl: f64, ramc: f64, latitude: f64) -> Option<f64> {
    let ad = ascensional_difference(decl, latitude)?;
    let md = norm180(ra - ramc);
    let above = md.abs() <= 90.0 + ad;
    let ratio = if above { md.abs() / (90.0 + ad) }
        else { (180.0 - md.abs()) / (90.0 - ad) };
    let sign = if md > 0.0 { 1.0 } else { -1.0 };
    let base = if above { ramc } else { ramc + 180.0 };
    let target = base + sign * 90.0 * ratio * if above { 1.0 } else { -1.0 };
    let ad_pole = norm180(ra - target);
    Some(if decl.abs() < 1e-9 { 0.0 } else {
        (ad_pole.to_radians().sin() / decl.to_radians().tan()).atan().to_degrees()
    })
}

// Source Porphyry proportions use the actual ecliptic MC/ASC quadrants.
// Its classic geometry deliberately uses unwrapped differences across 0°.
fn porphyry_target(lon: f64, aspect: f64, ramc: f64, latitude: f64, eps: f64, classic: bool) -> f64 {
    let (r, e, phi) = (ramc.to_radians(), eps.to_radians(), latitude.to_radians());
    let mc = norm(r.sin().atan2(r.cos()*e.cos()).to_degrees());
    let asc = norm(r.cos().atan2(-(r.sin()*e.cos()+phi.tan()*e.sin())).to_degrees());
    let ic = norm(mc+180.0);
    let desc = norm(asc+180.0);
    let quadrants = [(mc,asc,0.0),(asc,ic,90.0),(ic,desc,180.0),(desc,mc,270.0)];
    let mut position = 0.0;
    for (index, &(start,end,base)) in quadrants.iter().enumerate() {
        let span = norm(end-start);
        let inside = if classic {
            if start < end { start <= lon && lon < end } else { lon >= start || lon < end }
        } else { norm(lon-start) < span };
        if !inside { continue; }
        position = if !classic { base+90.0*norm(lon-start)/span }
        else if start < end { norm(base+90.0*(lon-start)/span) }
        else { norm(match index {
            0 => 90.0*(lon-mc)/(end-start),
            1 => 90.0+90.0*(lon-start)/(180.0-span),
            2 => 90.0*(lon-mc)/span,
            _ => 360.0-90.0*(mc-lon)/(180.0-span),
        }) };
        break;
    }
    let target = norm(position+aspect);
    for &(start,end,base) in &quadrants {
        if target >= base && target < base+90.0 {
            let span = if classic { end-start } else { norm(end-start) };
            return norm(start+span*(target-base)/90.0);
        }
    }
    mc
}

fn ecliptic_pole_arc(lon: f64, ra: f64, decl: f64, eps: f64) -> Option<f64> {
    let (l, e) = (lon.to_radians(), eps.to_radians());
    let amplitude = e.cos().hypot(e.sin()*l.sin());
    let value = decl.to_radians().sin()/amplitude;
    if value.abs() > 1.0 { return None; }
    let beta = value.asin()-(e.sin()*l.sin()).atan2(e.cos());
    let ra_target = (l.sin()*beta.cos()*e.cos()-beta.sin()*e.sin())
        .atan2(l.cos()*beta.cos()).to_degrees();
    Some(-norm180(ra-ra_target))
}

// The 3.13 Placidus worldly dispatch places each point by its own diurnal or
// nocturnal semiarc, then applies the aspect in that four-quadrant space.
// The classic variant deliberately retains the source's historical quadrant
// and wrapping rules, including its unnormalised resulting arc.
pub(super) fn placidus_position(ra: f64, decl: f64, ramc: f64, latitude: f64, classic: bool) -> Option<f64> {
    let ad = ascensional_difference(decl,latitude)?;
    let md = norm180(ra-ramc);
    if !classic {
        if md.abs() <= 90.0+ad {
            let q = md.abs()/(90.0+ad);
            return Some(if md > 0.0 { (4.0-q).rem_euclid(4.0) } else { q });
        }
        let q = (180.0-md.abs())/(90.0-ad);
        return Some(if md > 0.0 { 2.0+q } else { 2.0-q });
    }
    let ic = norm(ramc+180.0);
    let east = ramc < ra && ra < ic;
    let med = (ramc-ra).abs();
    let icd = (ic-ra).abs();
    let fmed = if med > 180.0 { 360.0-med } else { med };
    let ficd = if icd > 180.0 { 360.0-icd } else { icd };
    let dist = if med.min(icd)>90.0 && fmed>ficd { ficd } else { med.min(icd) };
    let above = md.abs() <= 90.0+ad;
    let q = dist / if above { 90.0+ad } else { 90.0-ad };
    Some(if above { 4.0-q } else if east { 2.0+q } else { 2.0-q })
}

pub(super) fn placidus_position_ra(t: f64, decl: f64, ramc: f64, latitude: f64, classic: bool) -> Option<f64> {
    let ad = ascensional_difference(decl,latitude)?;
    let t = t.rem_euclid(4.0);
    let ic = if classic { norm(ramc+180.0) } else { ramc+180.0 };
    Some(if t <= 1.0 { ramc-t*(90.0+ad) }
         else if t <= 2.0 { ic+(2.0-t)*(90.0-ad) }
         else if t <= 3.0 { ic-(t-2.0)*(90.0-ad) }
         else { ramc+(4.0-t)*(90.0+ad) })
}

fn placidus_arc(ra_p:f64, dec_p:f64, ra_s:f64, dec_s:f64, ramc:f64,
                latitude:f64, aspect:f64, classic:bool) -> Option<f64> {
    let t = placidus_position(ra_p,dec_p,ramc,latitude,classic)?;
    let target = placidus_position_ra(t-aspect/90.0,dec_s,ramc,latitude,classic)?;
    Some(if classic { norm(ra_s)-target } else { norm180(ra_s-target) })
}

// The zodiacal classic method uses its own unwrapped quadrant conventions,
// which differ from the mundane classic position function above.
pub(super) fn zodiacal_semiarc(ra_p:f64, dec_p:f64, ra_s:f64, dec_s:f64,
                               ramc:f64, latitude:f64, classic:bool) -> Option<f64> {
    if !classic {
        let t=placidus_position(ra_p,dec_p,ramc,latitude,false)?;
        return Some(norm180(ra_s-placidus_position_ra(t,dec_s,ramc,latitude,false)?));
    }
    let ad_p=ascensional_difference(dec_p,latitude)?;
    let ad_s=ascensional_difference(dec_s,latitude)?;
    let ic=norm(ramc+180.0);
    let east=ramc<ra_p && ra_p<ic;
    let med=(ramc-ra_p).abs();
    let icd=(ic-ra_p).abs();
    let fmed=if med>180.0 {360.0-med} else {med};
    let ficd=if icd>180.0 {360.0-icd} else {icd};
    let wrap=med.min(icd)>90.0;
    let above=norm180(ra_p-ramc).abs()<=90.0+ad_p;
    let sa_p=if above {90.0+ad_p} else {90.0-ad_p};
    let target=if !wrap || fmed>ficd {
        let q=(if wrap {ficd} else {med.min(icd)})/sa_p;
        let t=if above { if east {(4.0-q).rem_euclid(4.0)} else {q} }
              else if east {2.0+q} else {2.0-q};
        placidus_position_ra(t,dec_s,ramc,latitude,true)?
    } else {
        let q=med.min(icd)/sa_p;
        if above { if east {ramc+q*(90.0+ad_s)} else {ramc-q*(90.0+ad_s)} }
        else if east {ic-q*(90.0-ad_s)} else {ic+q*(90.0-ad_s)}
    };
    Some(norm(ra_s)-target)
}

fn placidus_meridian_parallel(ra_p:f64, dec_p:f64, ra_s:f64, dec_s:f64,
                              ramc:f64, latitude:f64, classic:bool) -> Option<f64> {
    if !classic {
        let t=placidus_position(ra_p,dec_p,ramc,latitude,false)?;
        let target=placidus_position_ra((4.0-t).rem_euclid(4.0),dec_s,ramc,latitude,false)?;
        return Some(norm180(ra_s-target));
    }
    // pd_classic.semiarc_arc is intentionally distinct from its mundane
    // fraction formula, particularly when the RA interval crosses zero.
    let ad_p=ascensional_difference(dec_p,latitude)?;
    let ad_s=ascensional_difference(dec_s,latitude)?;
    let ic=norm(ramc+180.0);
    let east=ramc<ra_p && ra_p<ic;
    let med=(ramc-ra_p).abs();
    let icd=(ic-ra_p).abs();
    let fmed=if med>180.0 {360.0-med} else {med};
    let ficd=if icd>180.0 {360.0-icd} else {icd};
    let wrap=med.min(icd)>90.0;
    let above=norm180(ra_p-ramc).abs()<=90.0+ad_p;
    let sa_p=if above {90.0+ad_p} else {90.0-ad_p};
    let target=if !wrap || fmed>ficd {
        let q=(if wrap {ficd} else {med.min(icd)})/sa_p;
        let t=if above { if east {(4.0-q).rem_euclid(4.0)} else {q} }
              else if east {2.0+q} else {2.0-q};
        placidus_position_ra(t,dec_s,ramc,latitude,true)?
    } else {
        let q=med.min(icd)/sa_p;
        if above { if east {ramc+q*(90.0+ad_s)} else {ramc-q*(90.0+ad_s)} }
        else if east {ic-q*(90.0-ad_s)} else {ic+q*(90.0-ad_s)}
    };
    let old=norm(ra_s)-target;
    Some(norm180(2.0*(norm(ra_s)-ramc)-old))
}

pub(super) fn public_star_id(id: &str, body: &str) -> String {
    if !special_points::STARS.contains(&body) { return id.to_owned(); }
    for (old, new) in [("N_", "FS_"), ("D_", "FSD_"), ("S_", "FSS_")] {
        if let Some(rest) = id.strip_prefix(old) { return format!("{new}{rest}"); }
    }
    id.to_owned()
}

pub(super) fn axis_name(id: &str) -> bool {
    ["N_Asc_0", "N_MC_0", "N_Desc_0", "N_IC_0", "N_Vertex_0", "N_Antivertex_0"].contains(&id)
}

/// The source appends dates before applying nontraditional row reversals.
pub(super) fn source_date_arc(q: &Value, arc: f64, sig: &str, reverse_body: bool) -> f64 {
    let signed_axis = ["N_Asc_0", "N_Desc_0", "N_Vertex_0", "N_Antivertex_0"].contains(&sig);
    if !enabled(q, "pdTradConverse", true)
        && (signed_axis || (reverse_body && !axis_name(sig))) {
        -arc
    } else { arc }
}

pub(crate) struct PositionAdjustments {
    shifts: BTreeMap<String, (f64, f64)>,
    lunar_shift: (f64, f64),
    ignore_p: bool,
    ignore_s: bool,
}

impl PositionAdjustments {
    pub(crate) fn new(ep: &EphemerisSession, q: &Value, latitude: f64, longitude: f64,
                      birth_jd: f64, is_diurnal: bool) -> Result<Self, String> {
        let mut shifts: BTreeMap<String,(f64,f64)> = BTreeMap::new();
        let flags = pd_body_flags(q);
        if enabled(q,"pdTruePosition",false) {
            // Swiss SEFLG_TRUEPOS (16) asks for the geometric position.
            for (body,id) in ID_NAMES {
                let apparent = ep.planet(birth_jd,id,flags)?;
                let geometric = ep.planet(birth_jd,id,flags | 16)?;
                let dlat = if body == "North Node" { 0.0 } else { geometric[1]-apparent[1] };
                shifts.insert(body.into(), (source_closest_delta(apparent[0],geometric[0]),dlat));
            }
            let sun = shifts["Sun"].0;
            let moon = shifts["Moon"].0;
            shifts.insert("Pars Fortuna".into(), (if is_diurnal { moon-sun } else { sun-moon },0.0));
        }
        let lunar_shift = if enabled(q,"pdLunarParallax",false) {
            let geocentric = ep.planet(birth_jd,1,flags)?;
            ep.set_topocentric(longitude,latitude,0.0);
            let topocentric = ep.planet(birth_jd,1,flags | horosa_ephe::TOPOCENTRIC)?;
            (norm180(topocentric[0]-geocentric[0]), topocentric[1]-geocentric[1])
        } else { (0.0,0.0) };
        Ok(Self { shifts, lunar_shift, ignore_p:enabled(q,"pdIgnorePromLat",false),
                  ignore_s:enabled(q,"pdIgnoreSigLat",false) })
    }

    pub(crate) fn apply(&self, body: &str, mut lon: f64, mut lat: f64, promissor: bool) -> (f64, f64) {
        if let Some(&(dlon,dlat)) = self.shifts.get(body) { lon = norm(lon+dlon); lat += dlat; }
        if promissor && body == "Moon" { lon = norm(lon+self.lunar_shift.0); lat += self.lunar_shift.1; }
        if (promissor && self.ignore_p) || (!promissor && self.ignore_s) { lat = 0.0; }
        (lon, lat)
    }
}

pub(super) fn compute(
    ep: &EphemerisSession, q: &Value, base_points: &[Point], expanded_promissors: &[Point],
    significators: &[Point], tropical_asc: f64, tropical_mc: f64, ramc: f64, latitude: f64,
    longitude: f64, birth_jd: f64, is_diurnal: bool, eps: f64, max_arc: f64, aspects: &[(f64, String)],
    frame: Frame,
) -> Result<Vec<Row>, String> {
    let placidus = matches!(frame, Frame::Placidus);
    let classic = q["pdGeometry"].as_str().is_some_and(|s| s.eq_ignore_ascii_case("classic"));
    let trad = enabled(q, "pdTradConverse", true);
    let parallel = enabled(q, "pdParallel", false);
    let rapt = enabled(q, "pdRaptParallel", false);
    let (asc_ra, asc_decl) = equatorial(ep, tropical_asc, 0.0, eps);
    let horizon_ra = if matches!(frame,Frame::Meridian|Frame::EqualHour|Frame::Morinus) { norm(ramc+90.0) } else { asc_ra };
    let ad_asc = (asc_decl.to_radians().tan() * latitude.to_radians().tan()).clamp(-1.0, 1.0).asin().to_degrees();
    let day_arc = 90.0 + ad_asc;
    let (_,mc_decl) = equatorial(ep,tropical_mc,0.0,eps);
    let ad_mc = (mc_decl.to_radians().tan()*latitude.to_radians().tan()).clamp(-1.0,1.0).asin().to_degrees();
    // The source starts with base bodies irrespective of which aspects are
    // selected, then adds mirrors/terms and the optional cusp/star/lot points.
    let adjustments = PositionAdjustments::new(ep,q,latitude,longitude,birth_jd,is_diurnal)?;
    let adjust = |p: &mut Point, promissor: bool| {
        (p.lon,p.lat) = adjustments.apply(&p.body,p.lon,p.lat,promissor);
    };
    let mut proms: Vec<Point> = base_points.iter().cloned().map(|mut p| { adjust(&mut p,true); p }).collect();
    let mut mirrors = Vec::new();
    for p in &proms {
        for (on,a,c) in [(enabled(q,"pdAntiscia",false),"A","C"), (parallel,"PD","PC")] {
            if on {
                for (prefix,lon) in [(a,norm(180.0-p.lon)), (c,norm(360.0-p.lon))] {
                    mirrors.push(Point { name:format!("{prefix}_{}_0",p.body), body:p.body.clone(),
                        lon, lat:0.0, is_angle:false });
                }
            }
        }
    }
    proms.extend(mirrors);
    for point in expanded_promissors {
        if ["T_", "HC_", "LT_", "FS_"].iter().any(|prefix| point.name.starts_with(prefix)) {
            let mut p = point.clone();
            if let Some(rest) = p.name.strip_prefix("FS_") { p.name = format!("N_{rest}"); }
            proms.push(p);
        }
    }
    let sigs: Vec<Point> = significators.iter().filter(|p| !p.is_angle).cloned().map(|mut p| {
        // The source applies these options to natal bodies before appending
        // the optional significance points.
        if base_points.iter().any(|b| b.name == p.name) { adjust(&mut p,false); }
        p
    }).collect();
    let mut offsets: Vec<(&str,String,f64)> = Vec::new();
    for (aspect, _) in aspects {
        // _getPrimaryDirectionByMFrame converts to abs(float), and formats
        // integral values without a decimal even if the input used 45.0.
        let angle = aspect.abs();
        if angle < 1e-9 { offsets.push(("N", "0".into(), 0.0)); }
        else if (angle - 180.0).abs() < 1e-9 { offsets.push(("N", "180".into(), 180.0)); }
        else {
            let label = if angle.fract() == 0.0 {format!("{angle:.0}")} else {super::python_float_label(angle)};
            offsets.push(("D",label.clone(),-angle));
            offsets.push(("S",label,angle));
        }
    }
    let mut rows: Vec<Row> = Vec::new();
    let mut push = |arc: f64, prom: String, sig: String| {
        if arc.abs() > 1e-12 && arc.abs() <= max_arc {
            rows.push((arc, prom, sig, "M".into()));
        }
    };
    for prom in &proms {
        let (ra_p, dec_p) = equatorial(ep, prom.lon, prom.lat, eps);
        let body = &prom.body;
        let is_body = prom.name.starts_with("N_");
        for sig in &sigs {
            if body == &sig.body { continue; }
            let (ra_s, dec_s) = equatorial(ep, sig.lon, sig.lat, eps);
            if parallel && is_body {
                if matches!(frame,Frame::Horizontal|Frame::Koch) {
                    let u = if matches!(frame,Frame::Horizontal) {azimuth(ra_p,dec_p,ramc,latitude)}
                            else {new_circles::koch_position(ra_p,dec_p,ramc,latitude,ad_mc)};
                    for (target,name) in [(-u,"MER"),(180.0-u,"HOR")] {
                        let arc = if matches!(frame,Frame::Horizontal) {
                            new_circles::vertical_arc(norm(target),ra_s,dec_s,ramc,latitude)
                        } else {new_circles::koch_arc_to(target,ra_s,dec_s,ramc,latitude,ad_mc)};
                        if let Some(arc)=arc {push(arc,format!("MP_{body}_{name}"),sig.name.clone());}
                    }
                } else if let Frame::Position(kind) = frame {
                    if let Some(mer)=position_circle::meridian_parallel(ra_p,dec_p,ra_s,dec_s,ramc,latitude,kind,classic) {
                        push(mer, format!("MP_{body}_MER"), sig.name.clone());
                    }
                    if let Some(hor)=position_circle::horizon_parallel(ra_p,dec_p,ra_s,dec_s,ramc,latitude,kind) {
                        push(hor, format!("MP_{body}_HOR"), sig.name.clone());
                    }
                } else if placidus {
                    if let Some(mer)=placidus_meridian_parallel(ra_p,dec_p,ra_s,dec_s,ramc,latitude,classic) {
                        push(mer, format!("MP_{body}_MER"), sig.name.clone());
                    }
                } else {
                    let mer = if classic && matches!(frame,Frame::Morinus) {
                        ecliptic_pole_arc(norm(180.0-sig.lon),ra_p,dec_p,eps)
                    } else if classic { Some(classic_meridian_parallel(ra_p,ra_s,ramc)) }
                      else { Some(norm180(ra_p+ra_s-2.0*ramc)) };
                    if let Some(mer)=mer {push(mer, format!("MP_{body}_MER"), sig.name.clone());}
                    push(norm180(ra_p+ra_s-2.0*horizon_ra), format!("MP_{body}_HOR"), sig.name.clone());
                }
            }
            if rapt && is_body && !placidus {
                if matches!(frame,Frame::Horizontal|Frame::Koch) {
                    for (axis,name) in [(0.0,"MER"),(180.0,"HOR")] {
                        for arc in new_circles::rapt_arcs(ra_p,dec_p,ra_s,dec_s,ramc,latitude,ad_mc,axis,
                            (max_arc+10.0).min(179.0),matches!(frame,Frame::Horizontal)) {
                            push(arc,format!("RP_{body}_{name}"),sig.name.clone());
                        }
                    }
                } else if let Frame::Position(kind) = frame {
                    for (axis,name) in [(0.0,"MER"),(90.0,"HOR")] {
                        for arc in position_circle::rapt_arcs(ra_p,dec_p,ra_s,dec_s,ramc,latitude,kind,axis,(max_arc+10.0).min(179.0)) {
                            push(arc, format!("RP_{body}_{name}"), sig.name.clone());
                        }
                    }
                } else {
                    for (axis, name) in [(ramc, "MER"), (horizon_ra, "HOR")] {
                        let c = norm180(ra_p+ra_s-2.0*axis)/2.0;
                        for arc in [c,norm180(c+180.0)] {
                            push(arc, format!("RP_{body}_{name}"), sig.name.clone());
                        }
                    }
                }
            }
            let entries: Vec<(&str,String,f64)> = if is_body { offsets.clone() } else { vec![("N","0".into(),0.0)] };
            for (prefix, aspect, signed) in entries {
                let arc = if matches!(frame,Frame::Horizontal|Frame::Koch) {
                    let (rp,dp,rs,ds)=if trad {(ra_p,dec_p,ra_s,dec_s)} else {(ra_s,dec_s,ra_p,dec_p)};
                    let result=if matches!(frame,Frame::Horizontal) {
                        new_circles::horizontal_arc(rp,dp,rs,ds,ramc,latitude,signed,classic)
                    } else {new_circles::koch_arc_to(
                        new_circles::koch_position(rp,dp,ramc,latitude,ad_mc)+signed,rs,ds,ramc,latitude,ad_mc)};
                    let Some(a)=result else {continue}; a
                } else if let Frame::Position(kind) = frame {
                    let (rp,dp,rs,ds)=if trad {(ra_p,dec_p,ra_s,dec_s)} else {(ra_s,dec_s,ra_p,dec_p)};
                    let result = if classic {position_circle::classic_arc(rp,dp,rs,ds,ramc,latitude,signed,kind)}
                                 else {position_circle::arc(rp,dp,rs,ds,ramc,latitude,signed,kind)};
                    let Some(a) = result else { continue }; a
                } else if placidus {
                    let result = if trad {
                        placidus_arc(ra_p,dec_p,ra_s,dec_s,ramc,latitude,signed,classic)
                    } else {
                        placidus_arc(ra_s,dec_s,ra_p,dec_p,ramc,latitude,signed,classic)
                    };
                    let Some(a) = result else { continue }; a
                } else if matches!(frame,Frame::Meridian) {
                    norm180(ra_s-ra_p+signed)
                } else if matches!(frame,Frame::EqualHour) {
                    let e=eps.to_radians();
                    let a=ra_s.to_radians();
                    let lon=a.sin().atan2(a.cos()*e.cos())+signed.to_radians();
                    let ra=(lon.sin()*e.cos()).atan2(lon.cos()).to_degrees();
                    norm180(ra-ra_p)
                } else if matches!(frame,Frame::Porphyry|Frame::EqualEcliptic|Frame::Morinus) {
                    let target = if matches!(frame,Frame::Porphyry) {
                        porphyry_target(sig.lon,signed,ramc,latitude,eps,classic)
                    } else if matches!(frame,Frame::Morinus) {
                        let (l,e)=(sig.lon.to_radians(),eps.to_radians());
                        let z=l.sin().atan2(e.cos()*l.cos())+signed.to_radians();
                        norm((e.cos()*z.sin()).atan2(z.cos()).to_degrees())
                    } else { norm(sig.lon+signed) };
                    let Some(arc) = ecliptic_pole_arc(target,ra_p,dec_p,eps) else { continue }; arc
                } else {
                    if !(0.0..180.0).contains(&day_arc) { continue; }
                    let target = inverse(position(ra_s,ramc,day_arc,classic) + signed, day_arc);
                    norm180(ra_p - ramc - target)
                };
                let raw_id = if is_body { format!("{prefix}_{body}_{aspect}") } else { prom.name.clone() };
                push(arc, public_star_id(&raw_id,body), sig.name.clone());
            }
        }
        let ad = ascensional_difference(dec_p, latitude);
        let adc = ascensional_difference(dec_p, 90.0-latitude);
        let mut axes = vec![("MC",norm180(ra_p-ramc).abs()), ("IC",norm180(ra_p-ramc-180.0).abs())];
        if let Some(ad) = ad {
            axes.extend([("Asc",-norm180(ra_p-ad-(ramc+90.0))), ("Desc",-norm180(ra_p+ad-(ramc+270.0)))]);
        }
        if let Some(adc) = adc {
            axes.extend([("Vertex",-norm180(ra_p-adc-(ramc+270.0))), ("Antivertex",-norm180(ra_p+adc-(ramc+90.0)))]);
        }
        for (axis, arc) in axes { push(arc, public_star_id(&prom.name,body), format!("N_{axis}_0")); }
    }
    if max_arc > 180.0 {
        for (arc, prom, sig, cat) in rows.clone() {
            for m in 1.. {
                let mut added = false;
                for next in [arc+360.0*f64::from(m),arc-360.0*f64::from(m)] {
                    if next.abs() <= max_arc { rows.push((next,prom.clone(),sig.clone(),cat.clone())); added = true; }
                }
                if !added { break; }
            }
        }
    }
    if !trad {
        for row in &mut rows {
            let signed_axis = ["N_Asc_0", "N_Desc_0", "N_Vertex_0", "N_Antivertex_0"].contains(&row.2.as_str());
            let reverse_body = matches!(frame, Frame::Meridian | Frame::EqualHour | Frame::Porphyry | Frame::EqualEcliptic | Frame::Morinus) && !axis_name(&row.2);
            if signed_axis || reverse_body { row.0 = -row.0; }
        }
    }
    let direct = enabled(q,"pdDirect",true);
    let converse = enabled(q,"pdConverse",true);
    let direct = direct || !converse;
    let side = q["pdAspectSide"].as_i64().unwrap_or(0);
    rows.retain(|row| {
        if !((row.0 > 0.0 && direct) || (row.0 < 0.0 && converse)) { return false; }
        if side != 1 && side != 2 { return true; }
        let mut parts = row.1.split('_');
        let prefix = parts.next().unwrap_or("");
        let aspect = row.1.rsplit('_').next().and_then(|x| x.parse::<f64>().ok()).unwrap_or(0.0).abs();
        match prefix {
            "D" | "FSD" => side == 1,
            "S" | "FSS" => side == 2,
            "N" | "FS" if (aspect-180.0).abs() < 1e-9 => true,
            _ => side == 2 || axis_name(&row.2),
        }
    });
    Ok(rows)
}

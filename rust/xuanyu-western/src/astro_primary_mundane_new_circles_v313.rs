//! StarQue 3.13 In Mundo Horizontal and Koch geometry.
use super::{norm, norm180, zodiacal_position_circle_v313::azimuth};

pub(super) fn vertical_arc(az: f64, ra: f64, decl: f64, ramc: f64, lat: f64) -> Option<f64> {
    let (f, a, d) = (lat.to_radians(), (az + 90.0).to_radians(), decl.to_radians());
    let (nx, ny, nz) = (-a.cos()*f.sin(), -a.sin(), a.cos()*f.cos());
    let (aa, bb, cc) = (nx*d.cos(), ny*d.cos(), -nz*d.sin());
    let rr = aa.hypot(bb);
    if rr < 1e-12 || cc.abs() > rr { return None; }
    let (base, off) = (bb.atan2(aa), (cc/rr).clamp(-1.0,1.0).acos());
    let mut best: Option<f64> = None;
    for h in [base+off, base-off] {
        let target_ra = ramc-h.to_degrees();
        if norm180(azimuth(target_ra,decl,ramc,lat)-az).abs() > 1e-6 { continue; }
        let arc = norm180(ra-target_ra);
        if best.is_none_or(|b| arc.abs()<b.abs()) { best = Some(arc); }
    }
    best
}

pub(super) fn horizontal_arc(rp:f64, dp:f64, rs:f64, ds:f64, ramc:f64, lat:f64,
                              aspect:f64, classic:bool) -> Option<f64> {
    let a = azimuth(rp,dp,ramc,lat);
    let target = if classic { if lat >= 0.0 {a+aspect} else {-a+aspect} }
                 else if lat >= 0.0 {a+aspect} else {a-aspect};
    vertical_arc(norm(target),rs,ds,ramc,lat)
}

fn ad_clamped(decl:f64,lat:f64) -> f64 {
    (decl.to_radians().tan()*lat.to_radians().tan()).clamp(-1.0,1.0).asin().to_degrees()
}

pub(super) fn koch_position(ra:f64,decl:f64,ramc:f64,lat:f64,ad_mc:f64) -> f64 {
    let dsa = 90.0+ad_mc;
    let ad = ad_clamped(decl,lat);
    if norm180(ra-ramc)>0.0 {
        norm(90.0*norm(ra-ad-(ramc-ad_mc))/dsa)
    } else {
        norm(360.0-90.0*norm((ramc+ad_mc)-(ra+ad))/dsa)
    }
}

pub(super) fn koch_arc_to(u:f64,ra:f64,decl:f64,ramc:f64,lat:f64,ad_mc:f64) -> Option<f64> {
    let u=norm(u);
    let dsa=90.0+ad_mc;
    let (pole,c)=if u<=180.0 {(lat,(ramc-ad_mc)+u*dsa/90.0)}
                 else {(-lat,(ramc+ad_mc)-(360.0-u)*dsa/90.0)};
    let x=pole.to_radians().tan()*decl.to_radians().tan();
    if x.abs()>=1.0 {None} else {Some(norm180(ra-x.asin().to_degrees()-c))}
}

pub(super) fn rapt_arcs(rp:f64,dp:f64,rs:f64,ds:f64,ramc:f64,lat:f64,
                        ad_mc:f64,axis:f64,span:f64,horizontal:bool) -> Vec<f64> {
    let f=|a:f64| {
        let pos=|ra,dec| if horizontal { azimuth(ra,dec,ramc,lat) }
                          else { koch_position(ra,dec,ramc,lat,ad_mc) };
        norm180(pos(rp-a,dp)+pos(rs-a,ds)-axis)
    };
    let mut roots=Vec::new();
    let (mut x0,mut f0)=(-span,f(-span));
    for i in 1..=(2.0*span) as usize {
        let x1=-span+i as f64;
        let f1=f(x1);
        let root=if f0==0.0 {Some(x0)} else if f0*f1<0.0 && (f1-f0).abs()<90.0 {
            let (mut a,mut b,mut fa)=(x0,x1,f0);
            for _ in 0..60 {
                let mid=0.5*(a+b);
                let fm=f(mid);
                if fa*fm<=0.0 {b=mid;} else {a=mid;fa=fm;}
            }
            Some(0.5*(a+b))
        } else {None};
        if let Some(root)=root { if f(root).abs()<1e-6 { roots.push(root); } }
        (x0,f0)=(x1,f1);
    }
    roots
}

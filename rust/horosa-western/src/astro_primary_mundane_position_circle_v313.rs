//! StarQue 3.13 In Mundo Regiomontanus/Campanus position-circle geometry.
//!
//! Angles use degrees. The source chooses the half-circle containing the
//! promissor and intersects it with the significator's diurnal circle.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Kind { Regiomontanus, Campanus }

type Vec3 = [f64; 3];
fn vec(hour: f64, decl: f64) -> Vec3 {
    let (h,d)=(hour.to_radians(),decl.to_radians());
    [d.cos()*h.cos(),d.cos()*h.sin(),d.sin()]
}
fn cross(a: Vec3, b: Vec3) -> Vec3 {
    [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
}
fn dot(a: Vec3,b: Vec3) -> f64 { a[0]*b[0]+a[1]*b[1]+a[2]*b[2] }
fn norm180(x: f64) -> f64 { (x+180.0).rem_euclid(360.0)-180.0 }

pub(super) fn position(ra:f64,decl:f64,ramc:f64,lat:f64,kind:Kind)->f64 {
    let phi=lat.to_radians();
    let north=[-phi.sin(),0.0,phi.cos()];
    let x=vec(ramc-ra,decl);
    let m=cross(north,x);
    let (mut hit,reference)=match kind {
        Kind::Campanus => (cross(m,north),[phi.cos(),0.0,phi.sin()]),
        Kind::Regiomontanus => (cross(m,[0.0,0.0,1.0]),[1.0,0.0,0.0]),
    };
    if dot(cross(north,hit),m)<0.0 { hit=hit.map(|v|-v); }
    dot(hit,[0.0,-1.0,0.0]).atan2(dot(hit,reference)).to_degrees().rem_euclid(360.0)
}

pub(super) fn pole_circle_arc(ra_p:f64,decl_p:f64,ra_s:f64,decl_s:f64,ramc:f64,lat:f64)->Option<f64> {
    let phi=lat.to_radians();
    let north=[-phi.sin(),0.0,phi.cos()];
    let q=vec(ramc-ra_p,decl_p);
    let mut m=cross(north,q);
    let nm=dot(m,m).sqrt();
    if nm<1e-12{return None;}
    m=m.map(|v|v/nm);
    let (cd,sd)=(decl_s.to_radians().cos(),decl_s.to_radians().sin());
    let (a,b,c)=(m[0]*cd,m[1]*cd,-m[2]*sd);
    let rr=a.hypot(b);
    if rr<1e-12 || c.abs()>rr{return None;}
    let base=b.atan2(a);
    let off=(c/rr).clamp(-1.0,1.0).acos();
    let hs=ramc-ra_s;
    let mut best:Option<f64>=None;
    for h in [base+off,base-off] {
        let x=vec(h.to_degrees(),decl_s);
        if dot(cross(north,x),m)>0.0 {
            let arc=norm180(h.to_degrees()-hs);
            if best.is_none_or(|v|arc.abs()<v.abs()){best=Some(arc);}
        }
    }
    best
}

pub(super) fn arc_to(u:f64,ra_s:f64,decl_s:f64,ramc:f64,lat:f64,kind:Kind)->Option<f64> {
    let u=u.to_radians();
    let phi=lat.to_radians();
    let reference=if kind==Kind::Campanus {[phi.cos(),0.0,phi.sin()]}else{[1.0,0.0,0.0]};
    let east=[0.0,-1.0,0.0];
    let y=[u.cos()*reference[0]+u.sin()*east[0],
           u.cos()*reference[1]+u.sin()*east[1],
           u.cos()*reference[2]+u.sin()*east[2]];
    let h_y=y[1].atan2(y[0]).to_degrees();
    let d_y=y[2].clamp(-1.0,1.0).asin().to_degrees();
    pole_circle_arc(ramc-h_y,d_y,ra_s,decl_s,ramc,lat)
}

pub(super) fn arc(ra_p:f64,decl_p:f64,ra_s:f64,decl_s:f64,
                  ramc:f64,lat:f64,aspect:f64,kind:Kind)->Option<f64> {
    arc_to(position(ra_p,decl_p,ramc,lat,kind)+aspect,ra_s,decl_s,ramc,lat,kind)
}

// The classic source retains its literal RA comparisons and quadrant wrapping.
pub(super) fn meridian_flags(ra:f64,ramc:f64)->(f64,bool,bool,bool) {
    let ic=(ramc+180.0).rem_euclid(360.0);
    let mut east=ramc<ra && ra<ic;
    let med=(ramc-ra).abs();
    let icd=(ic-ra).abs();
    let fmed=if med>180.0 {360.0-med} else {med};
    let ficd=if icd>180.0 {360.0-icd} else {icd};
    let wrap=med.min(icd)>90.0;
    if wrap {
        let near=fmed<=ficd;
        if near {east=true;}
        (fmed.min(ficd),east,near,wrap)
    } else { (med.min(icd),east,med<=icd,wrap) }
}
fn regio_pole(ra:f64,decl:f64,ramc:f64,lat:f64)->Option<(f64,bool,bool,bool)> {
    let (md,east,near,wrap)=meridian_flags(ra,ramc);
    let zd=if md==90.0 {
        90.0-(lat.to_radians().abs().sin().atan()*decl.to_radians().tan()).to_degrees()
    } else {
        let a=(lat.to_radians().cos()*md.to_radians().tan()).atan().to_degrees();
        let b=(lat.to_radians().abs().tan()*md.to_radians().cos()).atan().to_degrees();
        let same=(decl<0.0 && lat<0.0)||(decl>=0.0 && lat>=0.0);
        let c=if same {if near {b-decl.abs()} else {b+decl.abs()}}
              else if near {b+decl.abs()} else {b-decl.abs()};
        a+(lat.to_radians().abs().sin()*md.to_radians().sin()*c.to_radians().tan()).atan().to_degrees()
    };
    let v=lat.to_radians().sin()*zd.to_radians().sin();
    if v.abs()>1.0 {None} else {Some((v.asin().to_degrees(),east,near,wrap))}
}
fn asc_diff(decl:f64,pole:f64)->Option<f64> {
    let v=decl.to_radians().tan()*pole.to_radians().tan();
    if v.abs()>1.0 {None} else {Some(v.asin().to_degrees())}
}

// Zodiacal classic uses the source's literal (unwrapped) oblique difference,
// which differs from the classic in-mundo target-circle algorithm below.
pub(super) fn classic_zodiacal_arc(ra_p:f64,decl_p:f64,ra_s:f64,decl_s:f64,
                                    ramc:f64,lat:f64)->Option<f64> {
    let (pole,east,_,_)=regio_pole(ra_p,decl_p,ramc,lat)?;
    let qp=asc_diff(decl_p,pole)?;
    let qs=asc_diff(decl_s,pole)?;
    let ws=if east {ra_s-qs} else {ra_s+qs};
    let wp=if east {ra_p-qp} else {ra_p+qp};
    Some(-(ws-wp).abs())
}
pub(super) fn classic_arc(ra_p:f64,decl_p:f64,ra_s:f64,decl_s:f64,
                          ramc:f64,lat:f64,aspect:f64,kind:Kind)->Option<f64> {
    let ra_p=ra_p.rem_euclid(360.0);
    let ra_s=ra_s.rem_euclid(360.0);
    if kind==Kind::Campanus {
        let mut u=position(ra_p,decl_p,ramc,lat,kind);
        let (_,east,near,wrap)=meridian_flags(ra_p,ramc);
        let m=norm180(u).abs();
        let u0=if near {m} else {180.0-m};
        u=if near && !wrap {if east {u0} else {-u0}}
          else if east {180.0-u0} else {180.0+u0};
        return arc_to(u+aspect,ra_s,decl_s,ramc,lat,kind);
    }
    let (pole,east,near,wrap)=regio_pole(ra_p,decl_p,ramc,lat)?;
    let qp=asc_diff(decl_p,pole)?;
    let target=(if east {ra_p-qp} else {ra_p+qp})+aspect;
    let pt=(lat.to_radians().tan()*(target-ramc).to_radians().sin().abs()).atan().to_degrees();
    let qs=asc_diff(decl_s,pt)?;
    let ic=(ramc+180.0).rem_euclid(360.0);
    let mut axis=if near {ramc} else {ic};
    if wrap {axis=ra_p-norm180(ra_p-axis);}
    let x=if ra_p>axis {target-axis} else {axis-target};
    let target_east=if wrap {
        let same=if near {0.0<x && x<180.0} else {x>0.0};
        if east {same} else {!same}
    } else if east {x>0.0} else if ic<ra_p && ra_p<ramc {-180.0<x && x<0.0}
      else {0.0<x && x<180.0};
    Some(norm180((if target_east {ra_s-qs} else {ra_s+qs})-target))
}

pub(super) fn meridian_parallel(ra_p:f64,decl_p:f64,ra_s:f64,decl_s:f64,
                                ramc:f64,lat:f64,kind:Kind,classic:bool)->Option<f64> {
    if classic {
        let ra_p=ra_p.rem_euclid(360.0);
        let ra_s=ra_s.rem_euclid(360.0);
        let (pole,east,_,_)=regio_pole(ra_p,decl_p,ramc,lat)?;
        let qp=asc_diff(decl_p,pole)?;
        let qs=asc_diff(decl_s,pole)?;
        let wp=if east {ra_p-qp} else {ra_p+qp};
        let ws=if east {ra_s+qs} else {ra_s-qs};
        return Some(norm180(ws-(2.0*ramc-wp)));
    }
    let u=position(ra_p,decl_p,ramc,lat,kind);
    arc_to(-u,ra_s,decl_s,ramc,lat,kind)
}
pub(super) fn horizon_parallel(ra_p:f64,decl_p:f64,ra_s:f64,decl_s:f64,
                               ramc:f64,lat:f64,kind:Kind)->Option<f64> {
    let u=position(ra_p,decl_p,ramc,lat,kind);
    arc_to(180.0-u,ra_s,decl_s,ramc,lat,kind)
}

pub(super) fn rapt_arcs(ra_p:f64,decl_p:f64,ra_s:f64,decl_s:f64,
                        ramc:f64,lat:f64,kind:Kind,axis:f64,span:f64)->Vec<f64> {
    let f=|a:f64| norm180(position(ra_p,decl_p,ramc+a,lat,kind)
                           +position(ra_s,decl_s,ramc+a,lat,kind)-2.0*axis);
    let mut roots=Vec::new();
    let mut d0=-span;
    let mut f0=f(d0);
    for i in 1..=(2.0*span) as usize {
        let d1=-span+i as f64;
        let f1=f(d1);
        let root=if f0==0.0 {Some(d0)} else if f0*f1<0.0 && (f1-f0).abs()<90.0 {
            let (mut a,mut b,mut fa)=(d0,d1,f0);
            for _ in 0..60 {
                let mid=0.5*(a+b);
                let fm=f(mid);
                if fa*fm<=0.0 {b=mid;} else {a=mid;fa=fm;}
            }
            Some(0.5*(a+b))
        } else {None};
        if let Some(root)=root {if f(root).abs()<1e-6 {roots.push(root);}}
        (d0,f0)=(d1,f1);
    }
    roots
}

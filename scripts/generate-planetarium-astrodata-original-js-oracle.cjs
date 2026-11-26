// Independent unchanged Windows original JS source oracles (planetarium + Astrodata).
// No mobile/Rust implementation is loaded when producing expected outputs.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const original=String.raw`C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astrostudyui\src`;
const mobile=path.resolve(__dirname,'..');
const pfile=path.join(original,'components/planetarium/planetariumProjection.js');
const afile=path.join(original,'components/astrodata/AstrodataPage.js');
const h=src=>crypto.createHash('sha256').update(src).digest('hex');
let seed=20261012>>>0;
const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
const range=(a,b)=>a+(b-a)*rnd();
(async()=>{
 const src=fs.readFileSync(pfile,'utf8'),astro=fs.readFileSync(afile,'utf8');
 const projection=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
 const astroModule={};
 const functions=astro.match(/export function (readFrameHostZoom|frameCounterZoom|frameMinHeight)\([^]*?\n\}/g);
 if(!functions||functions.length!==3)throw Error('Original Astrodata source function extraction drift');
 const source=functions.map(x=>x.replace(/^export /,'')).join('\n')+'\nastroModule.exports={readFrameHostZoom,frameCounterZoom,frameMinHeight};';
 const ctx={astroModule,getDeclaredZoom:()=>1,isFinite,Math,Number,String};
 vm.runInNewContext(source,ctx,{filename:'unchanged-original-AstrodataPage-extracted-exports'});
 const rows=[];
 const add=(family,method,args,extra)=>{
  if(method==='readFrameHostZoom'){ctx.getDeclaredZoom=()=>extra;args=[]}
  const value=(family==='planetarium'?projection:ctx.astroModule.exports)[method](...args);
  rows.push({family,method,args,...(extra!==undefined?{declaredZoom:extra}:{}),
    expected:JSON.parse(JSON.stringify(value===undefined?null:value))});
 };
 // J2000, ancient/historical, contemporary, future. Real observed geolatitudes.
 const jdSamples=[2451545,2451545.5,2461326.5,2433282.5,2378496.5,2305447.5,
   2086307.5,2816787.5,2460389.33];
 for(let i=0;i<160;i++){
  const jd=i<jdSamples.length?jdSamples[i]:range(2100000,2700000);
  const ra=range(0,360),dec=range(-85,85),lat=range(-80,80),lon=range(-179,179);
  const obs={lat,lon,height:range(0,3000)};
  for(const [method,args] of [
   ['degToRad',[ra]],['radToDeg',[ra]],['clamp',[ra,-10,120]],
   ['normalizeDegrees',[ra-720]],
   ['gmstDegrees',[jd]],['meanObliquityDeg',[jd]],['nutationLongitudeDeg',[jd]],
   ['apparentSiderealDegrees',[jd]],['atmosphericRefractionDeg',[dec]],
   ['eclipticToEquatorial',[ra,dec,jd]],['galacticToEquatorial',[ra,dec]],
   ['precessionAnglesJ2000ToDate',[jd]],['precessionMatrixJ2000ToDate',[jd]],
   ['applyPrecessionMatrixInto',[projection.precessionMatrixJ2000ToDate(jd),ra,dec,{}]],
   ['precessJ2000ToDate',[ra,dec,jd]],
   ['isJ2000Item',[{kind:i%2===0?'catalogStar':'planet',epoch:i%4===0?'J2000':'date'}]],
   ['equatorialToHorizontal',[ra,dec,jd,obs,i%2===0]],
   ['localSiderealDeg',[jd,lon]],['hourAngleDeg',[jd,lon,ra]],
   ['riseTransitSet',[ra,dec,jd,obs]],
   ['sunEclipticLongitude',[jd]],
   ['projectedEquatorialItem',[{id:'star'+i,kind:i%3===0?'catalogStar':'planet',
      epoch:i%4===0?'J2000':'date',ra,decl:dec,lon:ra,lat:dec,visible:false},jd,obs,i%2===0]]
  ])add('planetarium',method,args);
 }
 // Input/refraction/high-lat branches and odd astronomical geometry
 for(let n of [-181,-90,-1.5,-1.01,-1,-0.57,0,0.1,15,80,90,360]){
  add('planetarium','atmosphericRefractionDeg',[n]);
  add('planetarium','normalizeDegrees',[n]);
  add('planetarium','isJ2000Item',[{kind:'planet',raJ2000:n}]);
  add('planetarium','riseTransitSet',[40,n,2461326.5,{lat:89,lon:18}]);
 }
 for(let zoom of [null,undefined,0,1,1.0001,1.0009,1.001,0.5,0.8,1.2,1.5,2,0.333333,8,-1,Infinity,NaN]){
  add('astrodata','readFrameHostZoom',[],zoom);
  add('astrodata','frameCounterZoom',[zoom===undefined?null:zoom]);
  add('astrodata','frameMinHeight',[]);
 }
 const originalAssets=path.resolve(original,'../../public/astrodata');
 const actualAssets=path.join(mobile,'web/public/astrodata');
 const inventory={};
 for(const f of ['astrodata-aa.sqlite.gz','astrodata-manifest.json','astrodata-zh-vocab.json',
  'vendor/fflate.min.js','vendor/sql-wasm.js','vendor/sql-wasm.wasm','index.html']){
  const sf=fs.readFileSync(path.join(original,'../public/astrodata',f));
  const af=fs.readFileSync(path.join(actualAssets,f));
  inventory[f]={originalHash:h(sf),mobileHash:h(af),originalBytes:sf.length,mobileBytes:af.length};
 }
 const out={meta:{originalFiles:{'planetariumProjection.js':h(src),'AstrodataPage.js':h(astro)},
    methods:[...new Set(rows.map(x=>x.family+'/'+x.method))].sort(),
    sourceOriginalUnmodified:true,numberOfCases:rows.length,originalAstrodataAssetInventory:inventory,
    astrodataSourceExtraction:'exact original 3 function bodies from JSX module evaluated via vm; only host external getDeclaredZoom injected'},cases:rows};
 const dst=path.join(mobile,'web/src-tauri/test-data/planetarium-astrodata-original-js-oracle.json');
 fs.writeFileSync(dst,JSON.stringify(out));
 console.log('Source-original astro projection and astrodata:',out.meta.methods.length,'functions',rows.length,'cases');
 console.log('Astrodata asset hashes match: ',Object.fromEntries(Object.entries(inventory).map(([k,v])=>[k,v.originalHash===v.mobileHash])));
})().catch(e=>{console.error(e);process.exitCode=1});

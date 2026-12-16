/** Windows PerChart / Swiss SIDM_USER request-level parameters.
 * Never silently turn a selected user ayanamsa into Lahiri.
 * Independent of device time zone and the natal chart's house system.
 */
export type CustomAyanamsa={userAyanT0:number;userAyanDeg:number};
export function isSiderealZodiacal(value:unknown):boolean{
  return value===1||value==='1'||String(value).toLowerCase()==='sidereal';
}
// Mirror the native field priority for old and current saved-chart shapes.
export function ayanamsaParamOf(params:unknown):unknown{
  const rec=(params&&typeof params==='object'?params:{}) as Record<string,unknown>;
  const options=(rec.options&&typeof rec.options==='object'?rec.options:{}) as Record<string,unknown>;
  const pick=(key:string)=>rec[key]!==undefined?rec[key]:options[key];
  const canonical=pick('siderealAyanamsa');
  const selected=canonical===undefined||canonical===''?pick('ayanamsa'):canonical;
  if(selected===undefined||selected==='')return undefined;
  return typeof selected==='string'?(selected.trim()||'lahiri'):'lahiri';
}
// Match the native Swiss chart parameter aliases when comparing two sources.
// Unknown values stay distinct rather than being silently treated as Lahiri.
export function canonicalAyanamsa(value:unknown):string{
  const key=String(value??'').trim().toLowerCase();
  const aliases:Record<string,string>={
    chitrapaksha:'lahiri',kp:'krishnamurti',
    'krishnamurti-vp291':'krishnamurti_vp291',senthilathiban:'krishnamurti_vp291',
    truecitra:'true_citra','true-citra':'true_citra',true_chitra:'true_citra',
    truerevati:'true_revati','true-revati':'true_revati',
    fagan:'fagan_bradley','fagan-bradley':'fagan_bradley',
    icrc:'lahiri_icrc','lahiri-icrc':'lahiri_icrc',
    pushya:'true_pushya',pushya_paksha:'true_pushya',
    chandrahari:'true_mula',chandra_hari:'true_mula',sheoran:'true_sheoran',
    bhasin:'jn_bhasin',wilhelm:'galcent_mula_wilhelm',galactic:'galcent_mula_wilhelm',
    galactic_center:'galcent_0sag',
  };
  return aliases[key]??key;
}
export function customAyanamsaOf(t0:unknown,deg:unknown):CustomAyanamsa{
  const parse=(value:unknown,label:string)=>{
    if(value===null||value===undefined||typeof value==='boolean'||
       (typeof value==='string'&&value.trim()===''))
      throw Error(`自定义岁差缺少${label}；不允许回落 Lahiri`);
    const n=typeof value==='number'?value:Number(value);
    if(!Number.isFinite(n))throw Error(`自定义岁差${label}必须是有效有限数字`);
    return n;
  };
  const epoch=parse(t0,'参考历元 JD');
  const angle=parse(deg,'基准岁差角（度）');
  if(epoch<=0)throw Error('自定义岁差参考历元 JD 必须为正数');
  return {userAyanT0:epoch,userAyanDeg:angle};
}

/** Follow the retained PC source's request values, then its selected device slot. */
export function userAyanParamsFrom(getValue:(key:string)=>unknown):Partial<CustomAyanamsa>{
  const t0=Number(getValue('userAyanT0'));
  const deg=Number(getValue('userAyanDeg'));
  if(Number.isFinite(t0)&&t0>0&&Number.isFinite(deg))return {userAyanT0:t0,userAyanDeg:deg};
  try{
    const stored=JSON.parse(localStorage.getItem('horosa.astro.customAyanamsa.v1')||'{}');
    if(!Array.isArray(stored.slots)||!Number.isInteger(stored.current))return {};
    const slots=stored.slots.slice(0,10).filter((slot:unknown)=>slot&&typeof slot==='object');
    if(stored.current<0||stored.current>=slots.length)return {};
    const slot=slots[stored.current];
    if(slot?.t0===null||slot?.deg===null||slot?.t0===undefined||slot?.deg===undefined||
       `${slot.t0}`===''||`${slot.deg}`==='')return {};
    const epoch=Number(slot.t0), angle=Number(slot.deg);
    return Number.isFinite(epoch)&&epoch>0&&Number.isFinite(angle)
      ? {userAyanT0:epoch,userAyanDeg:angle} : {};
  }catch{return {};}
}
export function validateSiderealAyanamsa(
  zodiacal:unknown,ayanamsa:unknown,t0:unknown,deg:unknown,
):CustomAyanamsa|null{
  const sidereal=isSiderealZodiacal(zodiacal);
  if(!sidereal||String(ayanamsa||'').toLowerCase()!=='user')return null;
  return customAyanamsaOf(t0,deg);
}

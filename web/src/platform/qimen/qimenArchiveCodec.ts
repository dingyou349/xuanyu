/**
 * Qimen archive interchange.
 *
 * Original Windows PC models:
 * - 事局 caseadd/localCases: {caseType,sourceModule,divTime,zone,lat,lon,
 *     payload:{module,options,pan,fieldSnapshot,faRelatedPeople}}
 * - 命局 chartadd/localCharts: {birth,zone,lat,lon,
 *     payload:{qimen:{options,faRelatedPeople,version}}}
 *
 * Import never trusts saved pan as a computed result. The UI must pass the
 * recovered original time/zone/place/options through onRecalculate.
 */
export const QIMEN_ARCHIVE_KEY="horosa.qimen.all-families.cases.v1";
export const QIMEN_ARCHIVE_EXPORT_FORMAT="horosa.qimen.archive.v2";
export type QiMenArchiveCase={
 id:string;name:string;savedAt:string;
 params:Record<string,any>;
 result:Record<string,any>;
 sourceEngine:"rust"|"js"|"legacy";
 originalSource?:string;
};

const isRecord=(v:unknown):v is Record<string,any>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const unwrap=(v:unknown):unknown=>isRecord(v)&&"value" in v?v.value:v;
const source=(v:unknown):Record<string,any>=>isRecord(unwrap(v))?unwrap(v) as Record<string,any>:{};
function parseJson(v:unknown):unknown{
 if(typeof v!=="string")return v;
 try{return JSON.parse(v);}catch{return null;}
}
const dateTime=(s:unknown):{date:string;time:string}|null=>{
 if(typeof s!=="string")return null;
 const match=/^(\d{4}-\d{2}-\d{2})[T\s](\d{2}:\d{2})(:\d{2})?/.exec(s);
 if(!match)return null;
 return {date:match[1],time:match[2]+(match[3]||"")};
};
function safeParams(p:Record<string,any>):Record<string,any>|null{
 if(typeof p.date!=="string"||!/^(\d{4})-(\d\d)-(\d\d)$/.test(p.date)||
    typeof p.time!=="string"||!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(p.time)||
    !isRecord(p.options))return null;
 const [y,m,d]=p.date.split("-").map(Number);
 const dt=new Date(Date.UTC(y,m-1,d));
 if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==m-1||dt.getUTCDate()!==d)return null;
 const mode=Number(p.options.paiPanType??3);
 if(!Number.isInteger(mode)||![0,1,2,3,4,6].includes(mode))return null;
 const opts:Record<string,any>={...p.options,paiPanType:mode};
 if(opts.school==="阴盘"){opts.school="转盘";opts.qijuMethod="shuzi";}
 const out:Record<string,any>={...p,options:opts};
 const lo=out.lon??out.longitude,la=out.lat??out.latitude;
 if(lo!==undefined&&(!Number.isFinite(Number(lo))||Number(lo)<-180||Number(lo)>180))return null;
 if(la!==undefined&&(!Number.isFinite(Number(la))||Number(la)<-90||Number(la)>90))return null;
 if(out.zone!==undefined&&typeof out.zone!=="string")return null;
 return out;
}
export function normalizeQimenImportedCase(raw:unknown,index:number):QiMenArchiveCase|null{
 if(!isRecord(raw))return null;
 const r=source(raw.record||raw);
 const payload=source(parseJson(unwrap(r.payload)));
 const qimen=source(payload.qimen);
 const declaredModule=String(unwrap(r.sourceModule)??unwrap(r.caseType)??payload.module??"").toLowerCase();
 if(declaredModule&&!["dunjia","qimen"].includes(declaredModule)&&!isRecord(payload.qimen))return null;
 const savedFieldSnapshot=source(payload.fieldSnapshot);
 const boundaryKeys=["after23NewDay","lateZiHourUseNextDay","guaAfter23NewDay","timeAlg"];
 const restoredBoundary:Record<string,any>={};
 for(const k of boundaryKeys)if(savedFieldSnapshot[k]!==undefined&&savedFieldSnapshot[k]!==null)
   restoredBoundary[k]=savedFieldSnapshot[k];
 const original=isRecord(r.params)&&isRecord(r.result);
 const legacyJinhan=isRecord(r.params)&&isRecord(r.fullPan)&&isRecord(r.sourceFingerprint);
 const isWinCase=!!(r.divTime||payload.pan||r.caseType||r.sourceModule);
 const isWinChart=!!(r.birth||payload.qimen);
 const windows=isWinCase||isWinChart;
 if(!original&&!windows&&!legacyJinhan)return null;
 const stamp=dateTime(unwrap(r.divTime)||unwrap(r.birth)||unwrap(r.event)||"");
 const base=isRecord(r.params)?r.params:{};
 const extractedOptions=source(isWinChart?qimen.options:payload.options);
 const options=isRecord(base.options)?base.options:legacyJinhan?{paiPanType:6}:extractedOptions;
 if(!Object.keys(options).length)return null;
 const p=safeParams({
  ...base,
  date:base.date??stamp?.date,time:base.time??stamp?.time,
  zone:base.zone??unwrap(r.zone),
  lon:base.lon??base.longitude??unwrap(r.lon),
  lat:base.lat??base.latitude??unwrap(r.lat),
  place:base.place??unwrap(r.pos),
  gender:base.gender??unwrap(r.gender),
  ...Object.fromEntries(Object.entries(restoredBoundary).filter(([k])=>base[k]===undefined)),
  options:{...options,...restoredBoundary,...(isWinChart?{chartCategory:"ming"}:{})},
  ...(windows?{legacyFieldSnapshot:savedFieldSnapshot,faRelatedPeople:qimen.faRelatedPeople??payload.faRelatedPeople}:{})
 });
 if(!p)return null;
 const id=typeof r.id==="string"&&r.id?r.id:
  String(unwrap(r.cid)??"import-"+index);
 const name=String(unwrap(r.name)??unwrap(r.event)??r.birth??"奇门历史案例").trim().slice(0,100);
 if(!name)return null;
 // Saved Windows pan is historical evidence only, never used as current output.
 const result=original?r.result:{};
 return {
  id,name,savedAt:typeof r.savedAt==="string"?r.savedAt:new Date(0).toISOString(),
  params:p,result,
  sourceEngine:windows||legacyJinhan?"legacy":r.sourceEngine==="legacy"?"legacy":r.sourceEngine==="rust"?"rust":"js",
  originalSource:windows?(isWinChart?"Windows 玄语命盘":"Windows 玄语事盘"):
   legacyJinhan?"玄语旧版金函案例":r.originalSource
 };
}
export function decodeQimenArchiveImport(input:unknown):QiMenArchiveCase[]{
 const root=parseJson(input);
 const arrays=Array.isArray(root)?root:
  isRecord(root)?(Array.isArray(root.records)?root.records:
   Array.isArray(root.localCases)||Array.isArray(root.localCharts)||Array.isArray(root.jinhanCases)?[
     ...(Array.isArray(root.localCases)?root.localCases:[]),
     ...(Array.isArray(root.localCharts)?root.localCharts:[]),
     ...(Array.isArray(root.jinhanCases)?root.jinhanCases:[])]:
   root.record?[root.record]:[root]):[];
 if(!arrays.length||arrays.length>100)throw Error("仅支持1至100个奇门历史案例");
 const cases=arrays.map((c,i)=>normalizeQimenImportedCase(c,i));
 if(cases.some(c=>!c))throw Error("存在无效/未公开的排盘家或缺少原始时间、选项，整批未导入");
 return cases as QiMenArchiveCase[];
}
export function encodeQimenArchiveExport(cases:QiMenArchiveCase[]):string{
 return JSON.stringify({format:QIMEN_ARCHIVE_EXPORT_FORMAT,exportedAt:new Date().toISOString(),
  records:cases.map(c=>({
   id:c.id,name:c.name,savedAt:c.savedAt,params:c.params,result:c.result,
   sourceEngine:c.sourceEngine,originalSource:c.originalSource
  }))},null,2);
}

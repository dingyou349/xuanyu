/**
 * Exact re-validated source-deck Tarot reading archive.
 * Historical cached text is never displayed before recalculation with Rust.
 */
import { readJsonStorage, writeJsonStorage } from "../shared/rendererStorage";
import { sourceDeck, STARQUE_SPREADS, nativeEndpoint,
  type NativeStarqueRequest, type NativeStarqueResult } from "./starqueNativeContract";
import { isEntropySeed, TAROT_ENTROPY_BYTES } from "../../platform/castRandom";
export const STARQUE_ARCHIVE_KEY = "xuanyu.tarot.original.native-archive.v1";
/** Context is optional for v1 archives written before time/place was stored. */
export interface NativeTarotContext {
  castTime:string;
  lat:string;
  lon:string;
  zone:string;
  cityName:string;
  seedMode:"birth"|"manual"|"random"|"physical";
}
export interface NativeTarotArchive {
  version:1;
  /** Version 2 identifies reports generated after the correspondence update. */
  formatRevision?:2;
  savedAt:string;
  request:NativeStarqueRequest;
  result:NativeStarqueResult;
  context?:NativeTarotContext;
  cardStyle?:"symbol"|"real";
}
export function parseNativeTarotArchive(raw:unknown):NativeTarotArchive {
  const x=raw as NativeTarotArchive|null;
  if(!x || x.version!==1 || typeof x.savedAt!=="string" ||
    !Number.isFinite(Date.parse(x.savedAt)) || !x.request || !x.result ||
    (x.formatRevision !== undefined && x.formatRevision !== 2) ||
    (x.cardStyle !== undefined && x.cardStyle !== "symbol" && x.cardStyle !== "real"))
    throw new Error("本地塔罗历史档案版本或格式无效");
  if(x.context !== undefined) {
    const c=x.context;
    if(!c || typeof c !== "object" ||
      ![c.castTime,c.lat,c.lon,c.zone,c.cityName].every(value=>typeof value==="string" && value.length<=200) ||
      !["birth","manual","random","physical"].includes(c.seedMode))
      throw new Error("历史档案的时间地点格式无效");
  }
  const r=x.request;
  const d=sourceDeck(r.deckId);
  const isPhysical=Array.isArray(r.drawn) && r.drawn.length>0;
  if((!isPhysical && (typeof r.seed!=="string" || r.seed.length===0 ||
      r.seed.length > (isEntropySeed(r.seed) ? 4 + 2 * TAROT_ENTROPY_BYTES : 500))) ||
    !d.caps.spreads.includes(r.spreadType) || !STARQUE_SPREADS[r.spreadType] ||
    !r.settings || typeof r.settings.question!=="string" ||
    typeof r.reportOptions?.clarifier!=="boolean" ||
    (!isPhysical && x.result.endpoint!==nativeEndpoint(r.deckId) && !legacyReadingEndpoint(r.deckId,x.result.endpoint)) ||
    (isPhysical && x.result.endpoint!=="tarot/physical-local") ||
    x.result.reading?.deckId!==r.deckId ||
    (!isPhysical && x.result.reading?.seed!==r.seed) ||
    x.result.reading?.spreadType!==r.spreadType ||
    !Array.isArray(x.result.reading?.draws))
    throw new Error("历史档案请求或报告不符合牌组契约");
  if(x.result.reportLevel==="complete-native-report" &&
    (typeof x.result.reportPreview!=="string" || !x.result.reportPreview))
    throw new Error("历史档案缺失完整报告");
  if(x.result.reportLevel==="native-reading-only" && x.result.reportPreview!==null)
    throw new Error("历史档案标记状态异常");
  return x;
}
function legacyReadingEndpoint(deck:string,endpoint:string) {
  return (["visconti","minchiate"].includes(deck) && endpoint==="tarot/historical-reading") ||
    (["wirth","egyptian"].includes(deck) && endpoint==="tarot/continental-reading");
}
// Only old settings/correspondence text changed. Recompute before display and
// compare every other report field so old archives remain verifiable.
function comparableLegacyReport(report:string|null) {
  return (report || "").split("\n").filter(line=>!line.startsWith("设置:"))
    .map(line=>{
      if (!line.startsWith("| ")) return line;
      const cells=line.split("|");
      if(cells.length>=9) cells[5]="";
      return cells.join("|");
    }).join("\n");
}
export function compareNativeTarotArchive(a:NativeTarotArchive,b:NativeStarqueResult) {
  const legacyOnly=legacyReadingEndpoint(a.request.deckId,a.result.endpoint) &&
    a.result.reportLevel==="native-reading-only";
  const keys=["deckId","seed","spreadType","question","settings","draws","restIds",
    "significator","firstReversal","pairs","bottomCard","cutCard","ook","lenormand"];
  const readingMatches=legacyOnly
    ? keys.every(key=>JSON.stringify(b.reading[key])===JSON.stringify(a.result.reading[key]))
    : JSON.stringify(b.reading)===JSON.stringify(a.result.reading);
  const reportMatches=legacyOnly || (a.formatRevision===2
    ? b.reportPreview===a.result.reportPreview
    : comparableLegacyReport(b.reportPreview)===comparableLegacyReport(a.result.reportPreview));
  if(!readingMatches || !reportMatches || (!legacyOnly &&
    (b.endpoint!==a.result.endpoint || b.reportLevel!==a.result.reportLevel))) {
    throw new Error("历史记录校验异常，无法打开旧报告");
  }
}
export function saveNativeTarotArchive(r:NativeStarqueRequest,result:NativeStarqueResult,
  context?:NativeTarotContext,cardStyle?:NativeTarotArchive["cardStyle"]) {
  writeJsonStorage(STARQUE_ARCHIVE_KEY, parseNativeTarotArchive({
    version:1,formatRevision:2,savedAt:new Date().toISOString(),request:r,result,context,cardStyle,
  }));
}
export function loadNativeTarotArchive():NativeTarotArchive {
  const parsed=readJsonStorage<unknown>(STARQUE_ARCHIVE_KEY, null);
  if(parsed === null) throw new Error("没有保存过的全系塔罗本机档案");
  try {return parseNativeTarotArchive(parsed);}
  catch(e) {throw e instanceof Error?e:new Error("塔罗档案损坏");}
}
function deleteNativeTarotArchive() {
  localStorage.removeItem(STARQUE_ARCHIVE_KEY);
}

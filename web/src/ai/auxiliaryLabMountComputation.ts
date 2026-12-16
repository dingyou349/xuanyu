import { invokeAstroPredictiveNative } from "../direction/astroPredictiveNativeRpc";
import { sourceSignature } from "./sourceIdentity";
import { auxiliaryLabCalculationParams, auxiliaryLabSettingsFingerprint } from "../renderers/auxiliary/labCalculationSettings";
import { buildTransformRequest, readTransformSettings } from "../renderers/auxiliary/transform/transformSettings";
import { buildZodiacRequest, readZodiacSettings } from "../renderers/auxiliary/zodiac/zodiacSettings";
import { validateTransformRequestResult, validateZodiacResult } from "../renderers/auxiliary/labResults";
import { buildTransformSnapshotContent, buildZodiacSnapshotContent } from "../renderers/auxiliary/labSnapshot";

export const auxiliaryLabMountFingerprint=auxiliaryLabSettingsFingerprint;
type Data=Record<string,unknown>;
const asRec=(v:unknown):Data=>v&&typeof v==='object'&&!Array.isArray(v)?(v as Data):{};

/** Apply the v3.14 AI text format to both new calculations and saved exports. */
export function projectAuxiliaryLabMountText(key: string, text: string): string {
  if (key === "transformchart") {
    return text.split("\n").flatMap(line => {
      const match = /^(黄金分割点 .+?\(比例 .+?),四分投影 \+[^°]+°\):(.*)$/.exec(line);
      if (!match) return [line];
      return match[2] === "1°内无星" ? [] : [`${match[1]}):${match[2]}`];
    }).join("\n");
  }
  if (key === "zodiacsystems") {
    const lines = text.split("\n");
    const yearlySection = lines.findIndex(line => line.startsWith("[一年跨界]"));
    const snapshot = yearlySection < 0 ? lines : lines.slice(0, yearlySection);
    return snapshot.filter(line => !line.startsWith("十三宫宫头:"))
      .join("\n").replace(/\(折30° [^()]*°\)/g, "");
  }
  return text;
}

export async function computeAuxiliaryLabMount(source:Data,params:Data,method:"transformchart"|"zodiacsystems",options:{signal?:AbortSignal;invoke?:typeof invokeAstroPredictiveNative}={}):Promise<string> {
  if (options.signal?.aborted) throw Error("计算已取消");
  const sourceKey=sourceSignature(source),fingerprint=JSON.stringify(auxiliaryLabMountFingerprint([method]));
  const transform=readTransformSettings(),zodiac=readZodiacSettings();
  const srcParams=asRec(source.params),srcSettings=asRec(source.settings);
  const raw={...params,...asRec(srcParams.options),...srcParams,...srcSettings,...asRec(srcSettings[method])};
  const base=auxiliaryLabCalculationParams(raw);
  const request=method==="transformchart" ? buildTransformRequest(base,transform) : buildZodiacRequest(base,zodiac);
  const response=await (options.invoke||invokeAstroPredictiveNative)("astro_predictive_native",{method,params:request});
  if (options.signal?.aborted) throw Error("计算已取消");
  if (sourceSignature(source)!==sourceKey || JSON.stringify(auxiliaryLabMountFingerprint([method]))!==fingerprint)
    throw Error("命盘或设置已变化，请重新计算");
  if (method==="zodiacsystems") {
    const result=validateZodiacResult(response);if (result.version!==zodiac.version) throw Error("黄道版本与请求不一致");
    return projectAuxiliaryLabMountText(method, buildZodiacSnapshotContent(result));
  }
  const result=validateTransformRequestResult(response,request);
  if (result.kind!==transform.kind) throw Error("变换方法与请求不一致");
  if (result.momentFailed || !result.chart) throw Error("这张盘算不出这个时刻");
  const text=buildTransformSnapshotContent(result,transform,request);
  if (!text.includes("[宫位宫头]") || !text.includes("[变换盘]")) throw Error("变换盘正文不完整");
  return projectAuxiliaryLabMountText(method, text);
}

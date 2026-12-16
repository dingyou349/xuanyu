import type {Chart} from "../../types";
import {saveTechniqueSnapshot,invalidateTechniqueSnapshot} from "../../ai/techniqueSnapshots";
import {sourceSignature} from "../../ai/sourceIdentity";
import {artsSourceParams,artsFingerprintForParams,type ArtsModule} from "./artsFingerprint";
export function saveArtsSnapshot(module:ArtsModule,source:Chart|Record<string,unknown>,content:string,now=Date.now()){
  if(!content.trim()){invalidateTechniqueSnapshot(module);return;}
  const sourceKey=sourceSignature(source),params=artsSourceParams(source as unknown as Record<string,unknown>);
  saveTechniqueSnapshot(module,content,{sourceSignature:sourceKey,artsParams:params,
    artsSettingsFingerprint:JSON.stringify(artsFingerprintForParams(params,sourceKey,module,now))});
}

import {saveTechniqueSnapshot,invalidateTechniqueSnapshot} from "../../ai/techniqueSnapshots";
import {sourceSignature} from "../../ai/sourceIdentity";
import {artsSourceParams,artsFingerprintForParams,type ArtsModule} from "../../platform/eastasia/artsFingerprint";
export function saveArtsSnapshot(module:ArtsModule,source:Record<string,any>,content:string,now=Date.now()){
  if(!content.trim()){invalidateTechniqueSnapshot(module);return;}
  const sourceKey=sourceSignature(source),params=artsSourceParams(source);
  saveTechniqueSnapshot(module,content,{sourceSignature:sourceKey,artsParams:params,
    artsSettingsFingerprint:JSON.stringify(artsFingerprintForParams(params,sourceKey,module,now))});
}

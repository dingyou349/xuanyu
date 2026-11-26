import { createLabSettingsStore, auxiliaryLabBaseRequest } from "../labSettingsStore";
import { TRANSFORM_GROUPS } from "./transformCatalog";
export { TRANSFORM_GROUPS } from "./transformCatalog";

export type TransformKind = typeof TRANSFORM_GROUPS[number]["kinds"][number]["value"];
export type TransformOption = "planet" | "shift" | "house" | "variant";
export type TransformDefinition = {value:TransformKind;label:string;desc:string;options?:readonly TransformOption[]};
export const TRANSFORM_DEFINITIONS: readonly TransformDefinition[] = TRANSFORM_GROUPS.flatMap(group => group.kinds as readonly TransformDefinition[]);
export const TRANSFORM_PLANETS = ["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto"] as const;
export const TRANSFORM_HOUSES = [1,2,3,4,5,6,7,8,9,10,11,12] as const;
export type TransformSettings = {
  kind:TransformKind; planet:typeof TRANSFORM_PLANETS[number]; shift:boolean; house:number;
  variant:"improved"|"classic"; view:"positions"|"rulers"|"golden"|"vertical";
};
export const TRANSFORM_SETTINGS_KEY = "horosa.transform.settings.v1";
export const transformSettingsStore = createLabSettingsStore<TransformSettings>(TRANSFORM_SETTINGS_KEY, {
  kind:{label:"变换",def:"inverted",oneOf:TRANSFORM_DEFINITIONS.map(kind=>kind.value)},
  planet:{label:"基准星",def:"Moon",oneOf:TRANSFORM_PLANETS},
  shift:{label:"宫位同转",def:false,type:"boolean"},
  house:{label:"对应宫头",def:1,oneOf:TRANSFORM_HOUSES},
  variant:{label:"口径",def:"improved",oneOf:["improved","classic"]},
  view:{label:"当前表",def:"positions",oneOf:["positions","rulers","golden","vertical"]},
});
export const readTransformSettings = transformSettingsStore.read;
export const saveTransformSettings = transformSettingsStore.save;
export const resetTransformSettings = transformSettingsStore.reset;
export const transformKindDefinition = (kind: string): TransformDefinition =>
  TRANSFORM_DEFINITIONS.find(value=>value.value===kind) || TRANSFORM_DEFINITIONS[0];

export function buildTransformRequest(source:Record<string,unknown>,settings:TransformSettings):Record<string,unknown> {
  const request = auxiliaryLabBaseRequest(source);
  const definition = transformKindDefinition(settings.kind);
  request.transformKind = definition.value;
  for (const option of definition.options || []) {
    const target = {planet:"transformPlanet",shift:"transformShift",house:"transformHouse",variant:"transformVariant"}[option];
    request[target] = settings[option];
  }
  return request;
}

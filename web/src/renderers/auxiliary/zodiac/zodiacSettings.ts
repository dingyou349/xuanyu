import { createLabSettingsStore, auxiliaryLabBaseRequest } from "../labSettingsStore";
import { ZODIAC_VERSIONS } from "../transform/transformCatalog";
export { ZODIAC_VERSIONS } from "../transform/transformCatalog";

export type ZodiacSettings = { version:typeof ZODIAC_VERSIONS[number]["value"]; view:"rows"|"houses13"|"around"|"year" };
export const ZODIAC_SETTINGS_KEY = "horosa.zodiacsystems.settings.v1";
export const zodiacSettingsStore = createLabSettingsStore<ZodiacSettings>(ZODIAC_SETTINGS_KEY,{
  version:{label:"黄道版本",def:"z13a",oneOf:ZODIAC_VERSIONS.map(version=>version.value)},
  view:{label:"当前表",def:"rows",oneOf:["rows","houses13","around","year"]},
});
export const readZodiacSettings = zodiacSettingsStore.read;
export const saveZodiacSettings = zodiacSettingsStore.save;
export const resetZodiacSettings = zodiacSettingsStore.reset;
export const zodiacVersionLabel = (key:string) => ZODIAC_VERSIONS.find(version=>version.value===key)?.label || key;
export function buildZodiacRequest(source:Record<string,unknown>,settings:ZodiacSettings):Record<string,unknown> {
  return {...auxiliaryLabBaseRequest(source),zodiacVersion:settings.version};
}

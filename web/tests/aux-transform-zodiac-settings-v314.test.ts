import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  TRANSFORM_GROUPS, TRANSFORM_PLANETS, readTransformSettings, saveTransformSettings,
  resetTransformSettings, buildTransformRequest, TRANSFORM_SETTINGS_KEY,
} from "../src/renderers/auxiliary/transform/transformSettings";
import {
  ZODIAC_VERSIONS, readZodiacSettings, saveZodiacSettings, resetZodiacSettings,
  buildZodiacRequest, ZODIAC_SETTINGS_KEY,
} from "../src/renderers/auxiliary/zodiac/zodiacSettings";
import { classifyStorageKey } from "../src/renderers/astroClassical/storageKeyRegistry.js";

beforeEach(() => {
  vi.restoreAllMocks(); localStorage.clear(); resetTransformSettings(); resetZodiacSettings();
});

describe("3.14 auxiliary settings shared by pages and headless computation", () => {
  it("contains all 33 kinds and 19 versions with reference defaults", () => {
    const kinds = TRANSFORM_GROUPS.flatMap(group => group.kinds.map(kind => kind.value));
    expect(new Set(kinds).size).toBe(33);
    expect(kinds).toEqual(expect.arrayContaining(["persona", "epoch", "secondFocus", "houseTopocentric"]));
    expect(TRANSFORM_PLANETS).toHaveLength(10);
    expect(new Set(ZODIAC_VERSIONS.map(version => version.value)).size).toBe(19);
    expect(readTransformSettings()).toEqual({kind:"inverted",planet:"Moon",shift:false,house:1,variant:"improved",view:"positions"});
    expect(readZodiacSettings()).toEqual({version:"z13a",view:"rows"});
    for (const key of [TRANSFORM_SETTINGS_KEY,ZODIAC_SETTINGS_KEY]) {
      expect(classifyStorageKey(key)).toMatchObject({kind:"settings",backup:true});
    }
  });

  it("validates values strictly and retains only settings in storage", () => {
    localStorage.setItem(TRANSFORM_SETTINGS_KEY,JSON.stringify({v:1,values:{
      kind:"epoch",planet:"Pluto",house:"4",shift:1,variant:"invented",view:"golden",date:"private birth",
    }}));
    expect(readTransformSettings()).toEqual({kind:"epoch",planet:"Pluto",house:1,shift:false,variant:"improved",view:"golden"});
    saveTransformSettings({house:4,shift:true});
    const saved = JSON.parse(localStorage.getItem(TRANSFORM_SETTINGS_KEY)!);
    expect(saved.values).not.toHaveProperty("date");
    expect(readTransformSettings()).toMatchObject({kind:"epoch",planet:"Pluto",house:4,shift:true});
    localStorage.setItem(ZODIAC_SETTINGS_KEY,"{broken");
    expect(readZodiacSettings()).toEqual({version:"z13a",view:"rows"});
    saveZodiacSettings({version:"z14",view:"around"});
    expect(readZodiacSettings()).toEqual({version:"z14",view:"around"});
  });

  it("sends only the current transform's options and removes stale nested fields", () => {
    const source = {date:"1975/02/10",time:"21:15:00",zone:"-08:00",lat:"47n36",lon:"122w20",
      transformPlanet:"Sun",transformHouse:10,options:{transformPlanet:"Mars",transformShift:1,
        transformVariant:"classic",zodiacVersion:"z14",orbScale:0.75,termsVariant:0}};
    const settings = {...readTransformSettings(),planet:"Venus",shift:true,house:4,variant:"classic"} as const;
    expect(buildTransformRequest(source,settings)).toEqual({date:source.date,time:source.time,zone:source.zone,
      lat:source.lat,lon:source.lon,orbScale:0.75,termsVariant:0,transformKind:"inverted",transformVariant:"classic"});
    expect(buildTransformRequest(source,{...settings,kind:"superimposed"})).toMatchObject({transformPlanet:"Venus",transformShift:true});
    expect(buildTransformRequest(source,{...settings,kind:"epoch"})).toMatchObject({transformHouse:4});
    expect(buildTransformRequest(source,{...settings,kind:"vertical"})).not.toHaveProperty("transformPlanet");
    expect(buildTransformRequest(source,{...settings,kind:"planetCentered"})).not.toHaveProperty("transformShift");
    expect(source.options.transformPlanet).toBe("Mars");
    expect(buildZodiacRequest(source,{version:"z13b",view:"year"})).toEqual({date:source.date,time:source.time,
      zone:source.zone,lat:source.lat,lon:source.lon,orbScale:0.75,termsVariant:0,zodiacVersion:"z13b"});
  });

  it("keeps page and headless settings consistent when persistent storage fails", () => {
    const set = vi.spyOn(Storage.prototype,"setItem").mockImplementation(() => { throw new DOMException("blocked","SecurityError"); });
    saveTransformSettings({kind:"persona",planet:"Saturn"});
    saveZodiacSettings({version:"z12f",view:"houses13"});
    expect(readTransformSettings()).toMatchObject({kind:"persona",planet:"Saturn"});
    expect(readZodiacSettings()).toEqual({version:"z12f",view:"houses13"});
    set.mockRestore();
    resetTransformSettings(); resetZodiacSettings();
    expect(readTransformSettings().kind).toBe("inverted");
    expect(readZodiacSettings().version).toBe("z13a");
  });
});

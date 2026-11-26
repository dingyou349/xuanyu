import { describe, expect, it } from "vitest";
import { validateModuleInput } from "../src/catalog/input.js";
import { mapModuleArguments } from "../src/catalog/arguments.js";
import { parseJsonBody, stringifyJsonTree } from "../src/lib/jsonRaw.js";

const body = (date: string, kind = "astrology", options?: Record<string, unknown>) => parseJsonBody(JSON.stringify({kind, name:"历史日期",
  params:{date,time:"12:00:00",zone:"+08:00",latitude:30,longitude:120,gender:"male",...(options ? {options} : {})}}));

describe("v3.12 civil dates and India options across the Node calculation adapter", () => {
  it("accepts Julian leap days and signed years, preserving Python historical years", () => {
    for (const date of ["1500-02-29","1582-10-04","1582-10-15","-0044-03-15","-0001-02-29","10001-03-15","-12000-01-01","10000-02-29","-12001-02-29"])
      expect(mapModuleArguments(validateModuleInput(body(date))).date).toBe(date);
    expect(mapModuleArguments(validateModuleInput(body("-0044-03-15","taiyi"))).year).toBe(-44);
    expect(mapModuleArguments(validateModuleInput(body("10001-03-15","taiyi"))).year).toBe(10001);
    expect(mapModuleArguments(validateModuleInput(body("-12000-01-01","taiyi"))).year).toBe(-12000);
  });
  it("rejects the missing reform days and zero year", () => {
    for (const date of ["1582-10-05","1582-10-14","0000-01-01","-0000-01-01","00000-01-01","-00000-01-01","1900-02-29","10001-02-29","-12000-02-29","100001-01-01"])
      expect(() => validateModuleInput(body(date))).toThrow();
  });
  it("preserves five-digit option dates in paired and predictive forwarding", () => {
    const second = { secondDate: "-12000-01-01", secondTime: "12:00:00", secondZone: "+08:00", secondLatitude: 30, secondLongitude: 120, secondGender: "female" };
    expect(mapModuleArguments(validateModuleInput(body("10001-03-15","synastry",second))).outer).toMatchObject({ date: "-12000-01-01" });
    expect(mapModuleArguments(validateModuleInput(body("1990-01-01","solararc",{ targetDate:"10001-03-15", targetTime:"12:00:00" }))).datetime).toBe("10001-03-15 12:00:00");
  });
  it("passes non-default India settings through without injecting defaults", () => {
    const options={chartnum:9,indiaAyanamsa:"krishnamurti",dashaSystem:"yogini",dashaYearLength:360,
      dashaVariants:'{"deeptadiKhala":"debilitation"}',vargaVariant:'{"5":"parashara"}'};
    expect(JSON.parse(stringifyJsonTree(mapModuleArguments(validateModuleInput(body("1990-01-01","india",options)))))).toMatchObject(options);
    expect(validateModuleInput(body("1990-01-01","india")).options).toEqual({});
  });
});

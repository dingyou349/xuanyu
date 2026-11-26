import { expect, it } from "vitest";
import { serializeOptions } from "../src/ModuleForm";
import type { ModuleDefinition, OptionField } from "../src/types";
function options(field: OptionField, input: string) {
  const data = new FormData();
  data.set(`option.${field.key}`, input);
  return serializeOptions(data, {
    kind: "test",
    label: "test",
    group: "test",
    description: "test",
    coverage: "complete-core",
    optionFields: [field],
  } as ModuleDefinition);
}
it.each(["-12:01", "-13:00", "+14:01", "+15:00", "+8:00"])(
  "timezone %s outside server bounds fails before calculation",
  (zone) => {
    expect(() =>
      options(
        { key: "targetZone", label: "目标时区", type: "zone", required: true },
        zone,
      ),
    ).toThrow("目标时区");
  },
);
it.each(["-12:00", "+14:00", "+05:45"])(
  "valid timezone %s remains literal",
  (zone) => {
    expect(
      options(
        { key: "targetZone", label: "目标时区", type: "zone", required: true },
        zone,
      ),
    ).toEqual({ targetZone: zone });
  },
);
it.each(["0000-01-01", "2026-02-30"])(
  "invalid date %s is rejected like fixed server input",
  (date) => {
    expect(() =>
      options(
        { key: "targetDate", label: "目标日期", type: "date", required: true },
        date,
      ),
    ).toThrow("目标日期");
  },
);
it("unknown fields are excluded and optional blank input is omitted", () => {
  const data = new FormData();
  data.set("option.url", "https://evil.test");
  data.set("option.targetZone", "");
  expect(
    serializeOptions(data, {
      kind: "secondary",
      label: "secondary",
      group: "test",
      description: "test",
      coverage: "complete-core",
      optionFields: [
        { key: "targetZone", label: "目标时区", type: "zone", required: false },
      ],
    }),
  ).toEqual({});
});
it.each(["10001-03-15","-12000-01-01","1500-02-29","-0001-02-29"])("civil option date %s preserves its full literal",date=>{
  expect(options({key:"targetDate",label:"目标日期",type:"date",required:true,maxLength:10},date)).toEqual({targetDate:date});
});
it.each(["1582-10-10","00000-01-01","-00000-01-01","10001-02-29","-12000-02-29"])("nonexistent civil option date %s is rejected",date=>{
  expect(()=>options({key:"targetDate",label:"目标日期",type:"date",required:true},date)).toThrow();
});

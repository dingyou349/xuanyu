import React from "react";
import { expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { setZeriScanMoment } from "./helpers/zeriTime";
import { chooseSelectValue } from "./helpers/select";
import { BaziZeriPanel } from "../src/renderers/zeri/BaziZeriPanel";
import { computeBaziScanPan } from "../src/platform/zeri/baziZeriScanEngine.js";
import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { zeriGeoFromChart } from "../src/renderers/zeri/zeriPanelBits";

it("八字旧找局结果预览沿用当次时区、经度与口径，当前设置仍可继续用于下一次扫描", async () => {
  __resetAiSnapshots();
  render(<BaziZeriPanel dateStr="2026-10-17" timeStr="09:20" zone="+08:00" chart={{params:{latitude:30,longitude:120}} as any} />);
  chooseSelectValue("时间算法", "0");
  fireEvent.change(screen.getByLabelText("找局经度"), { target: { value: "0" } });
  setZeriScanMoment("结束", { time: "12:00" });
  fireEvent.click(screen.getByRole("button", { name: "找局" }));
  await waitFor(() => expect(screen.getAllByTitle("以时段起始时刻起盘预览").length).toBeGreaterThan(0), {timeout: 20000});
  chooseSelectValue("天医口径", "ziping");
  chooseSelectValue("时间算法", "1");
  fireEvent.click(screen.getByRole("tab", { name: "扫描设置" }));
  fireEvent.change(screen.getByLabelText("找局经度"), { target: { value: "120" } });
  fireEvent.click(screen.getByRole("tab", { name: /找局结果/ }));
  expect(screen.getByText(/上一次找局/)).toBeTruthy();
  fireEvent.click(screen.getAllByTitle("以时段起始时刻起盘预览")[0]);
  const banner = screen.getByText(/找局预览：/).textContent!;
  const moment = banner.match(/(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}(?::\d{2})?)/)!;
  const frozen = {timeAlg:0, after23NewDay:1, lateZiHourUseNextDay:1, godKeyPos:"年", tianyiSchool:"xieji"};
  const expected: any = computeBaziScanPan({zone:"+08:00", lon:0, gpsLon:0, lat:30, gpsLat:30, ad:1}, frozen, moment[1], moment[2]);
  for (const [label,key] of [["日柱","day"],["时柱","time"]] as const) {
    const row = screen.getByText(label).parentElement!;
    expect(row.textContent).toContain(expected.four[key].ganzi);
  }
  const previewSchool = screen.getByRole("combobox", { name: "天医口径" });
  expect(previewSchool).toHaveAttribute("data-value", "xieji");
  expect(previewSchool).toBeDisabled();
  expect(collectAiSnapshots()[0].text).toContain("真太阳时");
  expect(collectAiSnapshots()[0].text).toContain("天医 协纪");
  fireEvent.click(screen.getByRole("tab", {name:"扫描设置"}));
  const liveSchool = screen.getByRole("combobox", { name: "找局天医口径" });
  expect(liveSchool).toHaveAttribute("data-value", "ziping");
  expect(liveSchool).toBeEnabled();
  fireEvent.click(screen.getByRole("button", {name:"返回宿主时刻"}));
  expect(screen.getByRole("combobox", { name: "天医口径" })).toHaveAttribute("data-value", "ziping");
});


it("宿主盘的方向格式经纬度参与真太阳时计算", () => {
  render(<BaziZeriPanel dateStr="2026-10-17" timeStr="09:20" zone="+08:00" chart={{params:{lat:"30n00",lon:"10e30"}} as any} />);
  expect((screen.getByLabelText("找局纬度") as HTMLInputElement).value).toBe("30");
  expect((screen.getByLabelText("找局经度") as HTMLInputElement).value).toBe("10.5");
  chooseSelectValue("时间算法", "0");
  const options = {timeAlg:0, after23NewDay:1, lateZiHourUseNextDay:1, godKeyPos:"年", tianyiSchool:"xieji"};
  const expected: any = computeBaziScanPan({zone:"+08:00", lon:"10e30", lat:"30n00", ad:1}, options, "2026-10-17", "09:20:00");
  const clock: any = computeBaziScanPan({zone:"+08:00", ad:1}, {...options,timeAlg:1}, "2026-10-17", "09:20:00");
  expect(expected.four.time.ganzi).not.toBe(clock.four.time.ganzi);
  expect(screen.getByText("时柱").parentElement!.textContent).toContain(expected.four.time.ganzi);
});

it("择日继承坐标只接受对应方向及合法度分", () => {
  expect(zeriGeoFromChart({ params: { lat: "30S30", lon: "0W30" } })).toMatchObject({ lat: "-30.5", lon: "-0.5" });
  expect(zeriGeoFromChart({ params: { lat: "90n00", lon: "180e00" } })).toMatchObject({ lat: "90", lon: "180" });
  for (const [lat, lon] of [["30e10", "120n00"], ["30n60", "10w60"], ["90n01", "180e01"], ["91", "181"]]) {
    expect(zeriGeoFromChart({ params: { lat, lon } })).toMatchObject({ lat: "", lon: "" });
  }
});

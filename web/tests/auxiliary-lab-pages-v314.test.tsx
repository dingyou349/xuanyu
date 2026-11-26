import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { chooseOpenOption } from "./helpers/select";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TransformChartPanel } from "../src/renderers/auxiliary/transform/TransformChartPanel";
import { ZodiacSystemsPanel } from "../src/renderers/auxiliary/zodiac/ZodiacSystemsPanel";
import { readTransformSettings, resetTransformSettings, saveTransformSettings } from "../src/renderers/auxiliary/transform/transformSettings";
import { resetZodiacSettings } from "../src/renderers/auxiliary/zodiac/zodiacSettings";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { validateTransformResult, validateZodiacResult, validateTransformRequestResult } from "../src/renderers/auxiliary/labResults";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("../src/direction/astroPredictiveNativeRpc",() => ({invokeAstroPredictiveNative:rpc}));
vi.mock("../src/renderers/relative/ReferenceSingleWheel",() => ({ReferenceSingleWheel:({chartData,placeholder}:any) => chartData ? <div aria-label="真实变换轮盘">{chartData.result.chart.objects[0].lon}</div> : placeholder}));
const transform = JSON.parse(readFileSync(resolve(process.cwd(),"../rust/horosa-western/test-data/transform-v314.json"),"utf8")).cases;
const zodiac = JSON.parse(readFileSync(resolve(process.cwd(),"../rust/horosa-western/test-data/zodiac-systems-v314.json"),"utf8")).cases;
const source = {kind:"astrology",name:"reference natal",calculationId:"lab-v314",params:{date:"1975/02/10",time:"21:15:00",zone:"-08:00",lat:"47n36",lon:"122w20",hsys:1},result:{chart:{objects:[]}}};
beforeEach(() => { rpc.mockReset(); localStorage.clear(); resetTransformSettings(); resetZodiacSettings(); __resetTechniqueSnapshots(); });
afterEach(cleanup);

it("validates every independently recorded native payload", () => {
  for (const item of transform) {
    expect(() => validateTransformResult(item.result),item.name).not.toThrow();
    expect(() => validateTransformRequestResult(item.result,item.params),item.name).not.toThrow();
  }
  for (const item of zodiac) expect(() => validateZodiacResult(item.result),item.name).not.toThrow();
});

it("rejects a plausible partial chart or a different birth source",()=>{
  const wrong=structuredClone(transform[0].result);
  wrong.chart.chart.objects=wrong.chart.chart.objects.slice(0,1);
  expect(()=>validateTransformResult(wrong)).toThrow();
  const mismatched=structuredClone(transform[0].result);
  mismatched.chart.params.birth="1985-02-10 21:15:00";
  expect(()=>validateTransformRequestResult(mismatched,transform[0].params)).toThrow(/来源/);
});

it("exposes both auxiliary routes, all 33 methods and relevant controls, without fetching when only the table changes", async () => {
  expect(TECHNIQUE_MENU.find(item=>item.id==="auxchart")?.subtabs).toEqual(expect.arrayContaining([
    expect.objectContaining({id:"transformchart",variant:"transformchart"}),expect.objectContaining({id:"zodiacsystems",variant:"zodiacsystems"})]));
  rpc.mockImplementation((_name:any,{params}:any) => Promise.resolve(transform.find((item:any)=>item.name === `north-${params.transformKind}`)?.result || transform[0].result));
  render(<TransformChartPanel chart={source} chartParams={source.params} sourceChart={source} />);
  await screen.findByLabelText("真实变换轮盘");
  expect(rpc.mock.calls[0][1].params).toMatchObject({transformKind:"inverted",transformVariant:"improved"});
  expect(rpc.mock.calls[0][1].params).not.toHaveProperty("transformPlanet");
  expect(screen.queryByRole("combobox",{name:"基准星"})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab",{name:"黄金分割"}));
  expect(await screen.findByRole("table",{name:"黄金分割点"})).toBeInTheDocument();
  expect(rpc).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("combobox",{name:"变换"}));
  expect(screen.getAllByRole("option")).toHaveLength(33);
  chooseOpenOption("垂直黄道盘");
  await screen.findByRole("tab",{name:"赤纬两解"});
  fireEvent.click(screen.getByRole("tab",{name:"赤纬两解"}));
  expect(await screen.findByRole("table",{name:"赤纬相同的两解"})).toBeInTheDocument();
  act(() => {saveTransformSettings({kind:"inverted"});});
  await waitFor(() => expect(screen.queryByRole("tab",{name:"赤纬两解"})).not.toBeInTheDocument());
  expect(await screen.findByRole("table",{name:"变换前后位置"})).toBeInTheDocument();
  expect(readTransformSettings().view).toBe("positions");
});

it("shows an unsolved epoch without the previous wheel or AI snapshot", async () => {
  rpc.mockResolvedValueOnce(transform[0].result).mockResolvedValueOnce({kind:"epoch",momentFailed:true});
  render(<TransformChartPanel chart={source} chartParams={source.params} sourceChart={source} />);
  await screen.findByLabelText("真实变换轮盘");
  expect(loadTechniqueSnapshot("transformchart")?.invalidated).not.toBe(true);
  act(() => {saveTransformSettings({kind:"epoch"});});
  await screen.findByText(/算不出这个时刻/);
  expect(screen.queryByLabelText("真实变换轮盘")).not.toBeInTheDocument();
  expect(loadTechniqueSnapshot("transformchart")?.invalidated).toBe(true);
});

it("renders all four zodiac tables and 19 versions, including keyboard-readable ring data", async () => {
  rpc.mockImplementation((_name:any,{params}:any) => Promise.resolve(zodiac.find((item:any)=>item.name===params.zodiacVersion).result));
  render(<ZodiacSystemsPanel chart={source} chartParams={source.params} sourceChart={source} />);
  await screen.findByRole("table",{name:"各点落段"});
  expect(screen.getByRole("img",{name:/黄道环/})).toBeInTheDocument();
  const sun = screen.getByRole("button",{name:/太阳 回归黄经/});
  act(() => sun.focus()); expect(screen.getByRole("status",{name:"黄道环读数"})).toHaveTextContent("太阳");
  const aries=screen.getByRole("button",{name:/白羊 · .*°起 · 长/});
  act(()=>aries.focus());expect(screen.getByRole("status",{name:"黄道环读数"})).toHaveTextContent("白羊 ·");
  for (const [label,title] of [["十三宫","十三宫"],["上次与下次","上次与下次换星座"],["一年跨界","此后一年的跨界"]]) {
    fireEvent.click(screen.getByRole("tab",{name:label})); expect(await screen.findByRole("table",{name:title})).toBeInTheDocument();
  }
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(loadTechniqueSnapshot("zodiacsystems")?.content).toContain("[一年跨界]");
  fireEvent.click(screen.getByRole("combobox",{name:"黄道版本"}));
  expect(screen.getAllByRole("option")).toHaveLength(19);
  chooseOpenOption("十四星座 · 等分");
  await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
  expect(rpc.mock.calls[1][1].params.zodiacVersion).toBe("z14");
});

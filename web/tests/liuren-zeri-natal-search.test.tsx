import { expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { LiuRenZeriPanel } from "../src/renderers/zeri/LiuRenZeriPanel";
import { BaziZeriPanel } from "../src/renderers/zeri/BaziZeriPanel";
import { ZiweiZeriPanel } from "../src/renderers/zeri/ZiweiZeriPanel";
import { SanshiZeriPanel } from "../src/renderers/zeri/SanshiZeriPanel";
import { computeLiurengScanPan } from "../src/platform/zeri/liurengZeriScanV3132.js";
import { makeLiurengZeriEvalCtx } from "../src/platform/zeri/liurengZeriConditionTypes.js";

vi.mock("../src/renderers/zeri/ConditionBuilder", () => ({ ConditionBuilder: () => <div>条件</div> }));
vi.mock("../src/renderers/zeri/ZeriScanWorkbench", async (importOriginal) => {
  const React = await import("react");
  return { ...await importOriginal<typeof import("../src/renderers/zeri/ZeriScanWorkbench")>(), ZeriScanWorkbench: (props: any) => {
    const [frozen, setFrozen] = React.useState<any>(null);
    return <div><output data-testid="scan-natal">{JSON.stringify(props.options._natal || null)}</output>
      <button onClick={() => setFrozen({ options: JSON.parse(JSON.stringify(props.options)), geo: { lat: "30", lon: "120", zone: "+08:00", pos: "测试" } })}>冻结找局</button>
      <button onClick={() => props.onLoadScheme({ config: { options: {}, natal: frozen?.options._natal, natalInput: frozen?.options._natalInput } })}>载入有本命方案</button>
      <button onClick={() => props.onLoadScheme({ config: { options: {} } })}>载入旧方案</button>
      <button onClick={() => props.onPreviewMoment("2026-11-08 13:00:00", frozen)}>采用冻结结果</button></div>;
  } };
});

function setBirth(digits: string) {
  fireEvent.doubleClick(screen.getByRole("button", { name: "本命出生" }));
  fireEvent.change(screen.getByLabelText("本命出生快捷时间"), { target: { value: digits } });
}

it.each([
  { Panel: BaziZeriPanel, label: "八字", fields: { yearZhi: "午", dayGan: expect.any(String), dayZhi: expect.any(String) } },
  { Panel: ZiweiZeriPanel, label: "紫微", fields: { mingZhi: expect.stringMatching(/^[子丑寅卯辰巳午未申酉戌亥]$/) } },
  { Panel: SanshiZeriPanel, label: "三式", fields: { mingZhi: "午", bornYear: 1990, male: true } },
])("$label 独立解析本命、冻结结果及回载方案", ({ Panel, fields }) => {
  const pick = vi.fn();
  render(<Panel compact dateStr="2026-11-07" timeStr="10:00:00" zone="+08:00" onPickSearch={pick} />);
  setBirth("19900518083000");
  fireEvent.click(screen.getByRole("button", { name: "解析本命" }));
  const natal = JSON.parse(screen.getByTestId("scan-natal").textContent!);
  expect(natal).toMatchObject({ ...fields, label: expect.any(String) });
  fireEvent.click(screen.getByRole("button", { name: "冻结找局" }));
  setBirth("19920518083000");
  expect(screen.getByTestId("scan-natal")).toHaveTextContent("null");
  fireEvent.click(screen.getByRole("button", { name: "采用冻结结果" }));
  expect(pick).toHaveBeenCalledWith(expect.objectContaining({ dateStr: "2026-11-08" }), expect.objectContaining({ _natal: natal }));
  fireEvent.click(screen.getByRole("button", { name: "载入有本命方案" }));
  expect(screen.getByRole("button", { name: "本命出生" })).toHaveTextContent("1990-05-18 08:30");
  expect(JSON.parse(screen.getByTestId("scan-natal").textContent!)).toEqual(natal);
  fireEvent.click(screen.getByRole("button", { name: "载入旧方案" }));
  expect(screen.getByRole("button", { name: "本命出生" })).toHaveTextContent("出生时间");
  expect(screen.getByTestId("scan-natal")).toHaveTextContent("null");
});

it("本命字段可单击编辑分钟但不展示时区或秒", () => {
  render(<LiuRenZeriPanel compact dateStr="2026-11-07" timeStr="10:00:00" zone="-05:30" />);
  expect(screen.getByRole("button", { name: "本命出生" })).toHaveTextContent("出生时间");
  expect(screen.getByRole("button", { name: "解析本命" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "本命出生" }));
  const editor = within(screen.getByRole("dialog", { name: "本命出生时间编辑器" }));
  expect(editor.getByRole("combobox", { name: "小时" })).toHaveAttribute("data-value", "12");
  expect(editor.getByRole("combobox", { name: "分钟" })).toHaveAttribute("data-value", "0");
  expect(editor.queryByRole("combobox", { name: "秒" })).toBeNull();
  expect(editor.queryByRole("combobox", { name: "时区" })).toBeNull();
});

it("快捷本命时间保留页面时区，按分钟解析并补零秒", () => {
  render(<LiuRenZeriPanel compact dateStr="2026-11-07" timeStr="10:00:00" zone="-05:30" />);
  setBirth("19900518083045");
  expect(screen.getByTestId("scan-natal")).toHaveTextContent("null");
  fireEvent.click(screen.getByRole("button", { name: "解析本命" }));
  expect(JSON.parse(screen.getByTestId("scan-natal").textContent!)).toMatchObject({
    birth: { date: "1990-05-18", time: "08:30:00", zone: "-05:30" },
  });
});

it("解析独立的用事人本命，并在选用结果时保留找局冻结值", () => {
  const onPick = vi.fn();
  render(<LiuRenZeriPanel compact chart={{ params: { latitude: 30, longitude: 120 } }} dateStr="2026-11-07" timeStr="10:00:00" zone="+08:00" onPickSearch={onPick} />);
  expect(screen.getByTestId("scan-natal")).toHaveTextContent("null");
  setBirth("19900518083000");
  fireEvent.click(screen.getByRole("button", { name: "解析本命" }));
  const natal = JSON.parse(screen.getByTestId("scan-natal").textContent!);
  expect(natal).toMatchObject({ bornYear: 1990, male: true, birth: { date: "1990-05-18", time: "08:30:00", zone: "+08:00" } });
  expect(natal.mingZhi).toMatch(/^[子丑寅卯辰巳午未申酉戌亥]$/);
  const pan = computeLiurengScanPan({ zone: "+08:00", gpsLat: 30, gpsLon: 120, ad: 1 }, {}, "2026-11-07", "10:00:00");
  const at2026 = makeLiurengZeriEvalCtx({ ...pan, _natal: natal, _candY: 2026 }).xingnian();
  const at2027 = makeLiurengZeriEvalCtx({ ...pan, _natal: natal, _candY: 2027 }).xingnian();
  expect(at2026).toMatch(/^[子丑寅卯辰巳午未申酉戌亥]$/);
  expect(at2027).not.toBe(at2026);
  fireEvent.click(screen.getByRole("button", { name: "冻结找局" }));
  setBirth("19920518083000");
  expect(screen.getByTestId("scan-natal")).toHaveTextContent("null");
  fireEvent.click(screen.getByRole("button", { name: "采用冻结结果" }));
  expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ dateStr: "2026-11-08" }), expect.objectContaining({ _natal: natal }));
});

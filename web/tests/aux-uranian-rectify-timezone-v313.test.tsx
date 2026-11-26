import React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { UranianRectifyPanel } from "../src/renderers/germany/UranianRectifyPanel";

afterEach(cleanup);

it("校时事件使用出生时区对应的瞬间，并按该弧度判断命中", () => {
  const localBirth = new Date(1990, 0, 1, 12);
  // Always choose a zone far from the test runner's local zone, including on UTC CI hosts.
  const zoneHours = -localBirth.getTimezoneOffset() / 60 > 0 ? -12 : 14;
  const zone = zoneHours < 0 ? "-12:00" : "+14:00";
  const birthInstant = Date.UTC(1990, 0, 1, 12) - zoneHours * 3600000;
  const rate = 0.9856473;
  const event = Array.from({ length: 365 }, (_, i) => new Date(2010, 0, i + 1)).find(date => {
    const referenceArc = (date.getTime() - birthInstant) / (86400000 * 365.2422) * rate;
    const localArc = (date.getTime() - localBirth.getTime()) / (86400000 * 365.2422) * rate;
    return referenceArc.toFixed(2) !== localArc.toFixed(2);
  });
  expect(event).toBeDefined();
  const referenceArc = (event!.getTime() - birthInstant) / (86400000 * 365.2422) * rate;
  const localArc = (event!.getTime() - localBirth.getTime()) / (86400000 * 365.2422) * rate;
  const direction = Math.sign(localArc - referenceArc);
  // The correct result is just inside the orb; interpreting the birth in the
  // browser zone would move the same factor just outside it.
  const sun = referenceArc - direction * (1 - Math.abs(localArc - referenceArc) / 2);
  const eventDate = [event!.getFullYear(), String(event!.getMonth() + 1).padStart(2, "0"),
    String(event!.getDate()).padStart(2, "0")].join("-");

  render(<UranianRectifyPanel params={{ date: "1990-01-01", time: "12:00:00", zone }}
    points={[{ id: "MC", lon: 0 }, { id: "Sun", lon: sun }]} base={90} orb={1} saKey="naibod"
    storedEvents={[{ label: "跨时区事件", date: eventDate, type: "other" }]} onEvents={vi.fn()}
    name={id => id || ""} openPanels={["rectify"]} onPanelOpen={vi.fn()} />);

  const row = within(screen.getByRole("table")).getByText("跨时区事件").closest("tr")!;
  expect(row.cells[1]).toHaveTextContent(referenceArc.toFixed(2));
  expect(row.cells[2]).toHaveTextContent("MC → Sun");
});

it("档案出生字符串带正号时仍可计算事件弧", () => {
  const expectedArc = (new Date(2010, 0, 6).getTime() - Date.UTC(1990, 0, 1, 12)) /
    (86400000 * 365.2422) * 0.9856473;
  render(<UranianRectifyPanel params={{ birth: "+1990/01/01 12:00:00", zone: "+00:00" }}
    points={[{ id: "MC", lon: 0 }]} base={90} orb={1} saKey="naibod"
    storedEvents={[{ label: "档案事件", date: "2010-01-06", type: "other" }]} onEvents={vi.fn()}
    name={id => id || ""} openPanels={["rectify"]} onPanelOpen={vi.fn()} />);
  const row = within(screen.getByRole("table")).getByText("档案事件").closest("tr")!;
  expect(row.cells[1]).toHaveTextContent(expectedArc.toFixed(2));
});

it("公元前出生以民用历和半小时时区计算", () => {
  // Reference DateTime: 1 BCE January 1 at noon has JD 1721058 before the zone offset.
  const birthInstant = (1721058 - 5.5 / 24 - 2440587.5) * 86400000;
  const expectedArc = (new Date(2010, 0, 6).getTime() - birthInstant) /
    (86400000 * 365.2422) * 0.9856473;
  render(<UranianRectifyPanel params={{ date: "0001-01-01", time: "12:00:00", ad: -1, zone: "+05:30" }}
    points={[{ id: "MC", lon: 0 }]} base={90} orb={1} saKey="naibod"
    storedEvents={[{ label: "古代事件", date: "2010-01-06", type: "other" }]} onEvents={vi.fn()}
    name={id => id || ""} openPanels={["rectify"]} onPanelOpen={vi.fn()} />);
  const row = within(screen.getByRole("table")).getByText("古代事件").closest("tr")!;
  expect(row.cells[1]).toHaveTextContent(expectedArc.toFixed(2));
});

it("缺少出生时区时不以浏览器时区代算", () => {
  render(<UranianRectifyPanel params={{ date: "1990-01-01", time: "12:00:00" }}
    points={[{ id: "MC", lon: 0 }]} base={90} orb={1} saKey="naibod"
    storedEvents={[{ label: "缺时区", date: "2010-01-06", type: "other" }]} onEvents={vi.fn()}
    name={id => id || ""} openPanels={["rectify"]} onPanelOpen={vi.fn()} />);
  const row = within(screen.getByRole("table")).getByText("缺时区").closest("tr")!;
  expect(row.cells[1]).toHaveTextContent("—");
  expect(row.cells[2]).toHaveTextContent("无命中");
});

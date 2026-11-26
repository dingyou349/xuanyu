import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/moduleForm/completeModuleDirectory";

const mocks = vi.hoisted(() => ({ publicApi: vi.fn() }));
vi.mock("../src/api", () => ({ publicApi: mocks.publicApi }));
import { useTechniqueCalculation } from "../src/hooks/useTechniqueCalculation";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119,
  gender: "male", hsys: 0, zodiacal: 1,
  options: { secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00",
    secondLatitude: 26, secondLongitude: 119, secondGender: "female" } };

beforeEach(() => {
  vi.clearAllMocks();
  // The strict calculation endpoint returns only its allowed fields.
  mocks.publicApi.mockResolvedValue({ kind: "synastry", name: "甲", params, result: { inner: {}, outer: {} } });
});

it("重算换人后保留页面黄道与流派口径供派生盘使用", async () => {
  const openResult = vi.fn();
  const hook = renderHook(() => useTechniqueCalculation({
    modules: COMPLETE_MODULE_DIRECTORY, chart: { kind: "synastry", name: "甲", params, result: {} } as any,
    activeProfile: { ...params, name: "甲" } as any,
    setKind: vi.fn(), setMobileView: vi.fn(), setShowTimeEdit: vi.fn(), setCoordinatesCollapsed: vi.fn(),
    setWorkspaceWide: vi.fn(), setNotice: vi.fn(), openResult,
  }));
  const selected = { ...params, siderealAyanamsa: "fagan_bradley", termsVariant: 0, triplicity: "Dorothean", lotReversal: 1,
    secondName: "新乙", options: { ...params.options, secondName: "新乙" } };
  act(() => hook.result.current.triggerTechnique("synastry", selected as any, "甲", { force: true }));
  await waitFor(() => expect(openResult).toHaveBeenCalledTimes(1));
  expect(openResult.mock.calls[0][0].params).toMatchObject({ hsys: 0, zodiacal: 1, siderealAyanamsa: "fagan_bradley",
    termsVariant: 0, triplicity: "Dorothean", lotReversal: 1, secondName: "新乙" });
});

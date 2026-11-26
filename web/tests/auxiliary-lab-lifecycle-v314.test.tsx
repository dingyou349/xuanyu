import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createElement } from "react";
import { TechniqueVisibility } from "../src/pages/technique/TechniqueVisibility";
import { useAuxiliaryLabResult } from "../src/renderers/auxiliary/useAuxiliaryLabResult";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative: rpc }));
const validate = (raw: unknown) => {
  if (typeof raw !== "string") throw Error("missing result");
  return raw;
};
const deferred = () => {
  let resolve!: (value: string) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<string>((yes, no) => {resolve = yes; reject = no;});
  return {promise,resolve,reject};
};
const defaults = {method:"transformchart" as const, params:{transformKind:"inverted"}, sourceKey:"source-a", hasBirth:true, active:true, validate,
  onResult:(value:string) => { saveTechniqueSnapshot("transformchart",value); }};
beforeEach(() => { rpc.mockReset(); __resetTechniqueSnapshots(); });
afterEach(cleanup);

it("does not calculate while the parent is hidden, then ignores an obsolete source response", async () => {
  const first = deferred(), second = deferred(); rpc.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const wrapper = ({children,visible}:any) => createElement(TechniqueVisibility.Provider,{value:visible},children);
  let visible = false;
  const { result, rerender } = renderHook((props:typeof defaults) => useAuxiliaryLabResult(props),
    {initialProps:defaults,wrapper:({children}) => wrapper({children,visible})});
  expect(rpc).not.toHaveBeenCalled();
  visible = true; rerender(defaults);
  await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
  rerender({...defaults,sourceKey:"source-b",params:{transformKind:"vertical"}});
  await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
  await act(async () => second.resolve("new source"));
  expect(result.current.result).toBe("new source");
  await act(async () => first.resolve("obsolete"));
  expect(result.current.result).toBe("new source");
  expect(loadTechniqueSnapshot("transformchart")?.content).toBe("new source");
});

it("clears the old result and AI on settings errors, supports retry, and drops hidden responses", async () => {
  const failure = deferred(), hidden = deferred(); rpc.mockResolvedValueOnce("first").mockReturnValueOnce(failure.promise)
    .mockResolvedValueOnce("retried").mockReturnValueOnce(hidden.promise);
  const { result, rerender } = renderHook((props:typeof defaults) => useAuxiliaryLabResult(props),{initialProps:defaults});
  await waitFor(() => expect(result.current.result).toBe("first"));
  const changed = {...defaults,params:{transformKind:"epoch"}}; rerender(changed);
  expect(result.current.result).toBeUndefined();
  await act(async () => failure.reject(Error("native unavailable")));
  expect(result.current.error).toContain("native unavailable");
  expect(loadTechniqueSnapshot("transformchart")?.invalidated).toBe(true);
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.result).toBe("retried"));
  rerender({...changed,params:{transformKind:"persona"}});
  rerender({...changed,params:{transformKind:"persona"},active:false});
  await act(async () => hidden.resolve("hidden response"));
  expect(result.current.result).toBeUndefined();
  expect(loadTechniqueSnapshot("transformchart")?.invalidated).toBe(true);
});

it("rejects malformed payloads and never calculates with incomplete natal input", async () => {
  rpc.mockResolvedValue({chart:null});
  const { result, rerender } = renderHook((props:typeof defaults) => useAuxiliaryLabResult(props),{initialProps:{...defaults,hasBirth:false}});
  expect(rpc).not.toHaveBeenCalled();
  rerender(defaults);
  await waitFor(() => expect(result.current.error).toContain("missing result"));
  expect(loadTechniqueSnapshot("transformchart")).toBeNull();
});

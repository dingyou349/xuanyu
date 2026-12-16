import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { loadWasmCore } from "../../web/src/platform/wasmCore.ts";
import { compareFinalResponse } from "../reference-test-workflow/adapters/reference-final.mjs";

const contract = new URL("../../rust/xuanyu-contract/", import.meta.url);
async function readJson(relative) {
  return JSON.parse(await readFile(new URL(relative, contract), "utf8"));
}

const native = "/api/v1/predict/native";
function request(core, path, bodyText) {
  const response = core.request(`{"path":${JSON.stringify(path)},"body":${bodyText}}`);
  const separator = response.indexOf("\n");
  if (separator !== 3) throw new Error(`Invalid WASM response status for ${path}`);
  return { httpStatus: Number(response.slice(0, separator)), decodedText: response.slice(separator + 1) };
}

function responses(core, endpoint, params) {
  return [
    [`/api/v1/${endpoint}`, params],
    [native, `{"endpoint":${JSON.stringify(endpoint)},"params":${params}}`],
  ].map(([path, body]) => [path, request(core, path, body)]);
}

export async function replayFormulaWasm(core) {
  const totals = {};
  const failures = [];
  function check(group, id, differences) {
    const total = totals[group] ??= { passed: 0, failed: 0 };
    if (differences.length === 0) {
      total.passed++;
    } else {
      total.failed++;
      failures.push({ group, id, differences });
    }
  }

  const endpoint = "reference/java/calc/calculate";
  const direct = `/api/v1/${endpoint}`;
  const signed = await readJson("test-data/formula-calculate-final.json");
  if (signed.cases.length === 0) throw new Error("Signed formula replay has no cases");
  for (const reference of signed.cases) {
    for (const [path, candidate] of responses(core, endpoint, reference.requestText)) {
      check(path, reference.id, compareFinalResponse({ reference, candidate }).differences);
    }
  }

  const formula = await readJson("src/data/reference-catalogues/mxparser-4.4.2-formula.json");
  if (formula.length === 0) throw new Error("Formula catalogue is empty");
  const help = { httpStatus: 200, decodedText: JSON.stringify({ ResultCode: 0, Result: { formula } }) };
  for (const [path, candidate] of responses(core, "reference/java/calc/formula", "{}")) {
    check("help", path, compareFinalResponse({ reference: help, candidate }).differences);
  }

  const jvm = await readJson("test-data/formula-calculation-oracle.json");
  const constants = await readJson("src/data/reference-catalogues/mxparser-4.4.2-constants.json");
  if (jvm.referenceRevision !== signed.referenceRevision) throw new Error("Formula replay revisions differ");
  for (const [group, cases] of [
    ["reference", jvm.cases],
    ["operators", await readJson("test-data/formula-operators-oracle.json")],
    ["numberTheory", await readJson("test-data/formula-number-theory-oracle.json")],
    ["special", await readJson("test-data/formula-special-function-oracle.json")],
    ["constants", Object.entries(constants).map(([expression, value]) => ({ expression, result: String(value) }))],
  ]) {
    if (cases.length === 0) throw new Error(`Formula replay has no ${group} cases`);
    for (const { expression, vars, result } of cases) {
      const error = result.startsWith("error:");
      const value = Number(result);
      const expected = error
        ? [500, { ResultCode: 9999, Result: result.slice(6) }]
        : [200, { ResultCode: 0, Result: { value: Number.isFinite(value) ? value : result } }];
      const candidate = request(core, direct, JSON.stringify({ expression, vars }));
      const actual = [candidate.httpStatus, JSON.parse(candidate.decodedText)];
      check(group, { expression, vars }, isDeepStrictEqual(expected, actual) ? [] : [{ expected, actual }]);
    }
  }
  const passed = Object.values(totals).reduce((count, group) => count + group.passed, 0);
  return { referenceRevision: signed.referenceRevision, passed, totals, failures };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const wasmPath = process.argv[2] ??
    resolve(process.env.CARGO_TARGET_DIR || "target", "wasm32-unknown-unknown/abi/xuanyu_core_abi.wasm");
  const bytes = await readFile(wasmPath);
  const wasmSha256 = createHash("sha256").update(bytes).digest("hex");
  const core = await loadWasmCore({
    wasmUrl: "https://test.invalid/engine.wasm",
    wasmBytes: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  });
  core.setNow("2026-11-28T12:00:00+08:00");
  const { referenceRevision, totals, failures } = await replayFormulaWasm(core);
  console.log(JSON.stringify({ referenceRevision, wasmSha256, totals }));
  for (const failure of failures) console.error(JSON.stringify(failure));
  if (failures.length > 0) process.exitCode = 1;
}

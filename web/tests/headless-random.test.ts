import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { buildSavedLiuyaoContext } from "../src/ai/savedLiuyaoContext";
import { buildRandomCase } from "../src/headless/random";
import type { HeadlessWebContext } from "../src/headless/types";
import { seedDisplayText } from "../src/platform/castRandom";
import { parseNativeTarotArchive } from "../src/renderers/tarot/starqueNativeArchive";

const now = "2026-05-04T02:00:30.000Z";
const timePlace = { divTime: "2026-05-04 10:00:30", zone: "+08:00", gpsLat: 39.9, gpsLon: 116.4 };
const nativeTestUrl = process.env.HOROSA_MOUNT_TEST_URL;
const args = (caseType: string, method?: string) => ({ now, args: { ...timePlace, caseType, method, question: "示例问题" } });
const fixture = () => {
  const requestCore = vi.fn();
  const ctx: HeadlessWebContext = { requestCore, core: vi.fn(), now: () => new Date(now), signal: new AbortController().signal, readRecord: () => undefined, progress: vi.fn() };
  return { ctx, requestCore };
};

describe("software casting uses the workbench replay inputs", () => {
  it.each(["yarrow", "coins"] as const)("casts and reopens the frozen LiuYao %s lines", async method => {
    const { ctx, requestCore } = fixture();
    const out = await buildRandomCase(args("liuyao", method), ctx);
    expect(out).toMatchObject({ method, module: "guazhan", params: { options: { castMode: method } } });
    const expected = method === "yarrow"
      ? { yao: expect.arrayContaining([expect.any(Number)]), yarrowRolls: expect.any(Array) }
      : { coins: expect.arrayContaining([expect.any(Number)]), coinFaces: expect.any(Array) };
    expect(out.inputs).toMatchObject(expected);
    const stored = JSON.parse(JSON.stringify({ params: out.params, result: out.result }));
    const replay = buildSavedLiuyaoContext(stored);
    expect(replay.status).toBe("ready");
    expect(replay.content).toBe(out.snapshot);
    expect(requestCore).not.toHaveBeenCalled();
  });

  it("freezes the three LingQi layers and validates their matching native reading", async () => {
    const { ctx, requestCore } = fixture();
    requestCore.mockImplementation(async (path, body) => {
      if (path === "/api/v1/charts/calculate") return { result: { liureng: {
        nongli: { dayGanZi: "戊辰", year: "丙午", monthInt: 3, dayInt: 18 },
        fourColumns: Object.fromEntries(["丙午", "壬辰", "戊辰", "丁巳"].map((ganzi, i) => [["year", "month", "day", "time"][i], { ganzi }])),
      } } };
      expect(body.endpoint).toBe("lingqijing/pan");
      return { ResultCode: 0, Result: { counts: body.params.counts, faces: body.params.faces, index: 1, name: "乾元",
        yaoci: "元亨利贞", source: "Original StarQue Lingqi Jing public-domain 125-reading corpus" } };
    });
    const out = await buildRandomCase(args("lingqi"), ctx);
    const faces = out.inputs.faces as boolean[][];
    expect(faces).toHaveLength(3);
    expect(faces.every(row => row.length === 4 && row.every(coin => typeof coin === "boolean"))).toBe(true);
    expect(out.inputs.counts).toEqual(faces.map(row => row.filter(Boolean).length));
    expect(out.result).toMatchObject({ counts: out.inputs.counts, faces: out.inputs.faces, lingqiWorkspace: { question: "示例问题" } });
    expect(out.snapshot).toContain("四柱:丙午年 壬辰月 戊辰日 丁巳时");
  });

  it.each(["jingjue", "taixuan"] as const)("stores the complete native %s seed and reading", async caseType => {
    const { ctx, requestCore } = fixture();
    requestCore.mockImplementation(async (path, body) => {
      expect(path).toBe(`/api/v1/reference/python/${caseType}/pan`);
      expect(body).toMatchObject({ year: 2026, month: 5, day: 4, hour: 10 });
      const seed = body.seed;
      const cast = caseType === "jingjue" ? { seed, key: "123", remainders: [1, 2, 3], gua: { name: "辰", text: "示例卦辞" } }
        : { digits: [1, 2, 3, 1], guaNumber: 1231, allLines: Array.from({ length: 9 }, (_, i) => ({ name: `${i}`, content: "辞" })), gua: { name: "中", text: "辞" } };
      const preview = caseType === "jingjue" ? "[起课]\n[卦辞]\n[三分]\n卦键：123\n干卦：辰" : "[起盘]\n[玄首]\n[方州部家]\n[表]\n筮得：1231\n首：中";
      return { ResultCode: 0, Result: { dateStr: "2026-05-04", timeStr: "10:00:30", seed, [caseType]: cast,
        snapshot: `起筮种子：${seedDisplayText(seed)}\n${preview}` } };
    });
    const out = await buildRandomCase(args(caseType), ctx);
    expect(out.inputs.seed).toMatch(/^tr1-[0-9a-f]{64}$/);
    expect(out.result.seed).toBe(out.inputs.seed);
    expect(out.params.options).toMatchObject({ seed: out.inputs.seed });
    expect(out.snapshot).toContain(seedDisplayText(out.inputs.seed as string));
  });

  it("saves the full Tarot tape with a workbench-compatible archive", async () => {
    const { ctx, requestCore } = fixture();
    requestCore.mockImplementation(async (path, body) => {
      expect(path).toBe("/api/v1/predict/native");
      expect(body.endpoint).toBe("tarot/complete-core-reading");
      const { seed, deckId, spreadType } = body.params;
      return { ResultCode: 0, Result: { completeCoreReportAvailable: true, reportPreview: "塔罗完整测试报告",
        reading: { deckId, spreadType, seed, draws: [0, 1, 2].map(cardId => ({ cardId, card: { id: cardId }, isReversed: false, position: { label: "牌位" } })) } } };
    });
    const out = await buildRandomCase(args("tarot"), ctx);
    const snapshot = parseNativeTarotArchive((out.result.tarot as { nativeSnapshot: unknown }).nativeSnapshot);
    expect(snapshot.request.seed).toMatch(/^tr1-[0-9a-f]{2688}$/);
    expect(snapshot.request.seed).toBe(out.inputs.seed);
    expect(snapshot.context).toMatchObject({ castTime: timePlace.divTime, seedMode: "random" });
    expect(out.snapshot).toBe("塔罗完整测试报告");
  });

  it("passes the frozen Geomancy seed to its native calculation and saves its shield export", async () => {
    const { ctx, requestCore } = fixture();
    const recorded = JSON.parse(gunzipSync(readFileSync("../rust/horosa-contract/test-data/backend-geomancy-real-current-source.json.gz")).toString("utf8"));
    const envelope = recorded.cases.find((row: { id: string }) => row.id === "shanghai-whole_sign").sourceResponse;
    requestCore.mockImplementation(async (path, body) => {
      expect(path).toBe("/api/v1/reference/python/geomancy/reading");
      expect(body).toMatchObject({ castMethod: "rng", question: "示例问题", questionType: "custom",
        readingScope: "L3", zodiacSystem: "classical", planetaryChart: false });
      const response = structuredClone(envelope);
      response.Result.reading.seed = body.seed;
      response.Result.reading.question = body.question;
      return response;
    });
    const out = await buildRandomCase(args("geomancy"), ctx);
    expect(out.inputs.seed).toMatch(/^tr1-[0-9a-f]{384}$/);
    expect(out.result.reading).toMatchObject({ seed: out.inputs.seed });
    expect(out.snapshot).toContain("示例问题");
  });

  it.skipIf(!nativeTestUrl).each(["lingqi", "jingjue", "taixuan", "tarot", "geomancy"])("replays the actual native %s request without drawing again", async caseType => {
    const { ctx, requestCore } = fixture();
    const native = async (path: string, body: unknown) => {
      const result = await fetch(new URL(path, nativeTestUrl), { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(body) });
      const value = await result.json();
      expect(result.ok, JSON.stringify(value)).toBe(true);
      return value;
    };
    requestCore.mockImplementation(native);
    const out = await buildRandomCase(args(caseType), ctx);
    const [path, input] = requestCore.mock.calls.at(-1)!;
    const replay = await native(path, input);
    if (caseType === "tarot") {
      const archived = parseNativeTarotArchive((out.result.tarot as { nativeSnapshot: unknown }).nativeSnapshot);
      expect(replay.Result.reading).toEqual(archived.result.reading);
      expect(replay.Result.reportPreview).toBe(out.snapshot);
    } else if (caseType === "lingqi") {
      const { lingqiWorkspace, ...pan } = out.result;
      expect(lingqiWorkspace).toBeDefined();
      expect(replay.Result).toEqual(pan);
    } else {
      expect(replay.Result).toEqual(out.result);
    }
  });
});

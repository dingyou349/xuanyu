import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createHeadlessServer } from "../src/headless/server.js";
import { createLocalStore } from "../src/headless/store.js";
import { electionTools } from "../src/headless/tools/election.js";

const toolToken = "test-election-private-read-credential";
const headers = { authorization: "Bearer " + toolToken };
const natal = { event: "marriage", year: 2026, persons: [{ birth: "1990-05-18 23:30:00" }] };
const source = { kind: "timepoint", divTime: "2026-01-01 12:00:00", gpsLat: 30, gpsLon: 120 };

describe("headless election tool registration", () => {
  it("allows inline calculations, gates each archive access and validates the v3.15 schemas", async () => {
    const directory = await mkdtemp(join(tmpdir(), "horosa-headless-election-"));
    const store = await createLocalStore(directory);
    const web = vi.fn(async (operation: string) => ({ ok: true, data: { operation } }));
    const service = await createHeadlessServer({ store, tools: electionTools, toolToken, web });
    const call = (name: string, payload: Record<string, unknown>) => service.app.inject({
      method: "POST", url: "/api/v1/tools/" + name, headers, payload,
    });
    try {
      const catalog = await service.app.inject({ url: "/api/v1/tools", headers });
      expect(catalog.json().tools.map(({ name }: { name: string }) => name))
        .toEqual(["search_rizi", "scan_election_moments", "cast_fengshui"]);
      expect((await call("search_rizi", natal)).json()).toMatchObject({ ok: true, data: { operation: "searchRizi" } });
      expect((await call("scan_election_moments", { source })).json()).toMatchObject({ ok: true, data: { operation: "scanElectionMoments" } });
      expect((await call("cast_fengshui", { school: "luopan", showDefaults: true })).json()).toMatchObject({ ok: true, data: { operation: "castFengshui" } });

      expect((await call("search_rizi", { ...natal, persons: [{ recordId: "local-chart" }] })).json().error.code).toBe("E_TOOL_DISABLED");
      expect((await call("scan_election_moments", { source: { kind: "record", cid: "local-case" } })).json().error.code).toBe("E_TOOL_DISABLED");
      expect((await call("scan_election_moments", { source, options: { natalRecordId: "local-chart" } })).json().error.code).toBe("E_TOOL_DISABLED");

      expect((await call("scan_election_moments", { source, limit: 18 })).statusCode).toBe(422);
      expect((await call("cast_fengshui", { school: "unknown" })).statusCode).toBe(422);
      expect(web).toHaveBeenCalledTimes(3);
    } finally {
      await service.close();
      await rm(directory, { recursive: true, force: true });
    }
  });
});

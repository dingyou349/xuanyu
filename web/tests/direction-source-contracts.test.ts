/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { afterEach, describe, expect, it } from "vitest";
import { sourceSignature } from "../src/ai/sourceIdentity";
import { __resetAiSnapshots, registerAiSnapshot } from "../src/ai/snapshotRegistry";
import { __resetTechniqueSnapshots, clearDirectionSnapshotSource, invalidateTechniqueSnapshot, loadTechniqueSnapshot, saveTechniqueSnapshot, setDirectionSnapshotSource } from "../src/ai/techniqueSnapshots";
import { extractChartTechniqueContext } from "../src/aiTechniqueContext";
import { buildPairTechniqueContext } from "../src/ai/pairContext";
import { temporaryDirectionSource } from "../src/direction/temporaryDirectionSource";
import { type WorkbenchView } from "../src/routes/workbenchSession";
import { readFileSync } from "node:fs";
import path from "node:path";

describe("direction-snapshot-source", () => {
const params = { date: "1991/08/21", time: "14:30:00", zone: "+08:00" };
const chartA = { kind: "astrology", calculationId: "A", params, result: { objects: [] } };
const chartB = { kind: "astrology", calculationId: "B", params, result: { objects: [] } };

afterEach(() => {
  __resetAiSnapshots();
  __resetTechniqueSnapshots();
});

describe("direction source scope", () => {
  it("invalidates on request start and rejects missing or late sources without affecting other modules", () => {
    expect(sourceSignature(chartA)).not.toBe(sourceSignature(chartB));
    setDirectionSnapshotSource(chartA);
    saveTechniqueSnapshot("solarreturn", "A", { sourceSignature: sourceSignature(chartA) });
    setDirectionSnapshotSource(null);
    expect(loadTechniqueSnapshot("solarreturn")?.invalidated).toBe(true);
    expect(saveTechniqueSnapshot("solarreturn", "late A", { sourceSignature: sourceSignature(chartA) })).toBeNull();
    expect(saveTechniqueSnapshot("qimen", "independent")).not.toBeNull();
    setDirectionSnapshotSource(chartB);
    expect(saveTechniqueSnapshot("solarreturn", "missing identity")).toBeNull();
    expect(saveTechniqueSnapshot("solarreturn", "B", { sourceSignature: sourceSignature(chartB) })).not.toBeNull();
    expect(saveTechniqueSnapshot("solarreturn", "late A", { sourceSignature: sourceSignature(chartA) })).toBeNull();
    expect(loadTechniqueSnapshot("solarreturn")?.content).toBe("B");
    invalidateTechniqueSnapshot("solarreturn", sourceSignature(chartA));
    expect(loadTechniqueSnapshot("solarreturn")?.invalidated).not.toBe(true);
    clearDirectionSnapshotSource();
    expect(saveTechniqueSnapshot("solarreturn", "outside direction")).not.toBeNull();
  });

  it("filters mounted and persisted records by the exact ready source in direction AI", () => {
    const signature = sourceSignature(chartB);
    saveTechniqueSnapshot("solarreturn", "B persistent", { sourceSignature: signature });
    saveTechniqueSnapshot("qimen", "unscoped persistent");
    registerAiSnapshot("solarreturn.old", () => ({ id: "solarreturn.old", title: "old", text: "A mounted", sourceSignature: sourceSignature(chartA) }));
    registerAiSnapshot("solarreturn.missing", () => ({ id: "solarreturn.missing", title: "missing", text: "missing mounted" }));
    registerAiSnapshot("solarreturn.current", () => ({ id: "solarreturn.current", title: "current", text: "B mounted", sourceSignature: signature }));
    registerAiSnapshot("lunarreturn.current", () => ({ id: "lunarreturn.current", title: "other technique", text: "B unselected", sourceSignature: signature }));
    const context = extractChartTechniqueContext(chartB, ["solarreturn", "qimen"], { requiredSourceSignature: signature });
    expect(context.fullText).toContain("B persistent");
    expect(context.fullText).toContain("B mounted");
    expect(context.fullText).not.toContain("A mounted");
    expect(context.fullText).not.toContain("B unselected");
    expect(context.fullText).not.toContain("missing mounted");
    expect(context.fullText).not.toContain("unscoped persistent");
    const fromAi = buildPairTechniqueContext(chartB, null, ["solarreturn"], { requiredSourceSignature: signature });
    expect(fromAi.fullText).toContain("B persistent");
    expect(fromAi.fullText).not.toContain("B mounted");
    expect(fromAi.fullText).not.toContain("A mounted");
    const liveOnly = buildPairTechniqueContext(chartB, null, ["solarreturn"], { requiredSourceSignature: signature, snapshots: [] });
    expect(liveOnly.fullText).toContain("B mounted");
    for (const other of ["B persistent", "A mounted", "missing mounted", "B unselected"]) {
      expect(liveOnly.fullText).not.toContain(other);
    }
  });
});
});

describe("direction-temporary-source", () => {
function view(params: Record<string, unknown>, extra: Record<string, unknown> = {}): WorkbenchView {
  return {
    provenance: {origin:"anonymous"}, temporaryOwnerKey:"owner-a",
    chart: {kind:"astrology", name:"临时盘", coreVersion:"test", calculatedAt:"2026-01-01T00:00:00Z",
      params: {date:"1990-01-01", time:"12:00:00", zone:"+08:00", gender:"male",
        latitude:0, longitude:0, ...params}, result:{}, ...extra} as WorkbenchView["chart"],
  };
}

describe("临时星运来源", () => {
  it("保留精确输入坐标并接受服务返回的方向度分坐标", () => {
    const source = temporaryDirectionSource(view({lat:"33s52", latitude:-33-52/60,
      lon:"151e13", longitude:151+13/60}, {sourceCoordinates:{lat:-33.8688, lon:151.2093}}), "v1", "owner-a");
    expect(source?.profile).toMatchObject({latitude:-33.8688, longitude:151.2093});
    expect(temporaryDirectionSource(view({}), "v2", "owner-a")?.profile).toMatchObject({latitude:0, longitude:0});
  });

  it("拒绝其他档案、无身份的旧盘和不一致或损坏的输入", () => {
    expect(temporaryDirectionSource(view({}), "v1", "owner-b")).toBeNull();
    expect(temporaryDirectionSource({...view({}), temporaryOwnerKey:undefined}, "v1", "owner-a")).toBeNull();
    expect(temporaryDirectionSource(view({latitude:null}), "v1", "owner-a")).toBeNull();
    expect(temporaryDirectionSource(view({zone:"+14:30"}), "v1", "owner-a")).toBeNull();
    expect(temporaryDirectionSource(view({time:"27:00"}), "v1", "owner-a")).toBeNull();
    expect(temporaryDirectionSource(view({lat:"33s52", latitude:30}), "v1", "owner-a")).toBeNull();
    expect(temporaryDirectionSource(view({}, {sourceCoordinates:{lat:22, lon:0}}), "v1", "owner-a")).toBeNull();
  });

  it("保留单独记录的公元前纪元", () => {
    expect(temporaryDirectionSource(view({date:"0044-03-15", ad:-1}), "v1", "owner-a")?.profile.date)
      .toBe("-0044-03-15");
  });
});
});

describe("direction-retained-layout", () => {
const styles = readFileSync(path.resolve(process.cwd(), 'src/styles/modules/direction/direction.css'), 'utf8');
afterEach(()=>document.querySelectorAll('[data-retained-layout-test]').forEach(node=>node.remove()));

it('实际星运样式隐藏保留面板及失效命盘，重新激活后恢复布局',()=>{
 const style=document.createElement('style');style.dataset.retainedLayoutTest='';style.textContent=styles;document.head.appendChild(style);
 const host=document.createElement('div');host.dataset.retainedLayoutTest='';
 host.innerHTML='<main class="direction-stage-main" hidden><section class="zr-panel">后台运期</section></main><section class="zr-panel" hidden>旧命盘</section>';
 document.body.appendChild(host);
 const main=host.querySelector('main')!,invalid=host.querySelector(':scope > section') as HTMLElement;
 expect(getComputedStyle(main).display).toBe('none');
 expect(getComputedStyle(invalid).display).toBe('none');
 main.hidden=false;invalid.hidden=false;
 expect(getComputedStyle(main).display).toBe('flex');
 expect(getComputedStyle(invalid).display).toBe('grid');
});
});

import { fireEvent, render, screen, within } from "@testing-library/react";
import { createElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { archiveRepository } from "../src/archive/repository";
import {
  CLAIM_KINDS,
  COND_NAME,
  EVENT_SELECT_OPTIONS,
  RESULT_NAME,
  SAMPLE_PRESETS,
  draftFromQuote,
  statementForKind,
  withExcludedMany,
  withQuoteCriteria,
} from "../src/verify/claimDraft";
import { CLAIM_GROUPS, VerifyClaimList, claimGroup, sortClaims } from "../src/verify/VerifyClaimList";
import { VerifyResults, withRateCond } from "../src/verify/VerifyResults";
import { VerifyWorkspace } from "../src/verify/VerifyWorkspace";
import { NAV_OPEN_VERIFY_EVENT } from "../src/verify/verifyNav";
import { buildClaimDraftFromDianji } from "../src/verify/verifyPresets";
import {
  CLAIM_ANCHOR_DRIFT_MAX,
  createClaimEntry,
  getDraft,
  listClaims,
  lockClaim,
  matchClaimFromSource,
  recordClaimRun,
  type VerifyClaimEntry,
} from "../src/verify/verifyStore";

function makeAssocRun(extra: Record<string, any> = {}, runExtra: Record<string, any> = {}) {
  return {
    at: Date.now() - 500,
    mode: "app" as const,
    claimFp: "a".repeat(64),
    cases: 60,
    correction: "bonferroni",
    statements: [
      {
        id: "s1",
        kind: "association" as const,
        title: "关联测试",
        params: { alternative: "greater", alpha: "0.01", minCases: 30, minSupport: 5 },
        population: 60,
        whereUnknown: 0,
        unknown: 0,
        n: 60,
        table: { featureAndLabel: 20, featureOnly: 10, labelOnly: 10, neither: 20 },
        rateWithFeature: "0.666667",
        rateWithoutFeature: "0.333333",
        baseRate: "0.5",
        lift: "1.333",
        oddsRatio: "4.0",
        p: "1.0e-4",
        threshold: "1.0e-2",
        significant: true,
        liftOk: true,
        verdict: "holds" as const,
        ...extra,
      },
    ],
    definitions: [
      { name: COND_NAME, yes: 30, no: 30, unknown: 0 },
      { name: RESULT_NAME, yes: 30, no: 30, unknown: 0 },
    ],
    names: {},
    ...runExtra,
  };
}

describe("v3.16.1 Verify Proof Desk: draft/dedup, 4-group list, P1-P6 visual editor, EvidenceChain & D2 preservation", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("exports CLAIM_KINDS, EVENT_SELECT_OPTIONS, SAMPLE_PRESETS and builds quote drafts without sun_leo placeholder", () => {
    expect(CLAIM_KINDS.map((k) => k.value)).toEqual(["association", "implication", "rate"]);
    expect(SAMPLE_PRESETS.map((s) => s.key)).toEqual(["aa", "aaa"]);
    expect(EVENT_SELECT_OPTIONS.map((g) => g.label)).toEqual(["常见", "其余类型"]);
    const totalEvents = EVENT_SELECT_OPTIONS.reduce((sum, g) => sum + g.options.length, 0);
    expect(totalEvents).toBe(142);

    const base = draftFromQuote({ quote: "伤官见官，为祸百端" });
    const divorceVal = EVENT_SELECT_OPTIONS[0].options.find((o) => o.label === "离婚")!.value;
    const filled = withQuoteCriteria(base, {
      technique: "ziwei",
      contains: "化忌 擎羊",
      eventType: divorceVal,
      sample: "aaa",
    });
    expect(filled.define[COND_NAME]).toEqual({ technique: "ziwei", contains: ["化忌", "擎羊"] });
    expect(filled.define[RESULT_NAME]).toEqual({ event: { type: divorceVal, flags: "i" } });
    expect(filled.cases.limit).toBe(500);
    expect(filled.cases.celebrities.rodden).toEqual(["AA", "A"]);

    // buildClaimDraftFromDianji must NOT inject hardcoded sun_leo placeholder
    const bridged = buildClaimDraftFromDianji({
      sourceBookId: "sanming",
      sourceBookTitle: "三命通会",
      sourceChapter: 2,
      sourceChapterTitle: "卷三",
      sourceParagraph: 5,
      sourceQuote: "凡命带伤官者，多主变动",
      bookCategory: "八字命理",
      chapterTexts: ["", "", "", "", "", "前文略凡命带伤官者，多主变动后文略"],
    });
    expect(bridged.claim.define.sun_leo).toBeUndefined();
    expect(bridged.claim.define[COND_NAME].technique).toBe("bazi");
    expect(bridged.source.anchor).toMatchObject({
      para: 5,
      exact: "凡命带伤官者，多主变动",
      prefix: "前文略",
      suffix: "后文略",
    });

    // statementForKind preserves predicate names across all 3 kinds
    const asRate = statementForKind(filled.statements[0], "rate")!;
    expect(asRate.kind).toBe("rate");
    expect(asRate.where).toBe(COND_NAME);
    expect(asRate.feature).toBe(RESULT_NAME);
    const asImpl = statementForKind(asRate, "implication")!;
    expect(asImpl.kind).toBe("implication");
    expect(asImpl.if).toBe(COND_NAME);
    expect(asImpl.then).toBe(RESULT_NAME);

    // withExcludedMany updates define, description, and statement.where
    const excluded = withExcludedMany(filled, ["adb-42"], "出生时刻存疑");
    expect(excluded.define["排除的例"]).toEqual({ field: "id", in: ["adb-42"] });
    expect(excluded.description).toContain("排除 adb-42：出生时刻存疑");
    expect(excluded.statements[0].where).toEqual({ not: "排除的例" });
  });

  it("deduplicates Dianji quote claims via W3C anchors within CLAIM_ANCHOR_DRIFT_MAX=3 and text re-anchoring", () => {
    expect(CLAIM_ANCHOR_DRIFT_MAX).toBe(3);
    const entry = createClaimEntry({
      title: "伤官断语",
      claim: draftFromQuote({ quote: "伤官见官为祸百端" }),
      quote: "伤官见官为祸百端",
      source: {
        sourceBookId: "ziping",
        sourceBookTitle: "子平真诠",
        sourceChapter: 1,
        sourceParagraph: 10,
        sourceQuote: "伤官见官为祸百端",
        anchor: {
          para: 10,
          start: 4,
          end: 12,
          exact: "伤官见官为祸百端",
          prefix: "论格局：",
          suffix: "，唯金水例外",
        },
      },
    });
    const list = [entry];

    // Exact match with upstream { book, chapter, anchor } shape
    expect(
      matchClaimFromSource(list, {
        book: "ziping",
        chapter: 1,
        anchor: { para: 10, start: 4, end: 12, exact: "伤官见官为祸百端", prefix: "论格局：", suffix: "，唯金水例外" },
      })?.id,
    ).toBe(entry.id);

    // Drift of 3 paragraphs with matching prefix+suffix -> matches
    expect(
      matchClaimFromSource(list, {
        book: "ziping",
        chapter: 1,
        anchor: { para: 13, start: 0, end: 8, exact: "伤官见官为祸百端", prefix: "论格局：", suffix: "，唯金水例外" },
      })?.id,
    ).toBe(entry.id);

    // Drift of 4 paragraphs (> CLAIM_ANCHOR_DRIFT_MAX) without texts -> does NOT match
    expect(
      matchClaimFromSource(list, {
        book: "ziping",
        chapter: 1,
        anchor: { para: 14, start: 0, end: 8, exact: "伤官见官为祸百端", prefix: "论格局：", suffix: "，唯金水例外" },
      }),
    ).toBeNull();

    // With chapterTexts, both anchors resolve to the moved paragraph -> matches!
    const texts = Array.from({ length: 16 }, (_, i) => (i === 12 ? "论格局：伤官见官为祸百端，唯金水例外" : `第${i}段`));
    expect(
      matchClaimFromSource(
        list,
        {
          book: "ziping",
          chapter: 1,
          anchor: { para: 14, start: 0, end: 8, exact: "伤官见官为祸百端", prefix: "论格局：", suffix: "，唯金水例外" },
        },
        "伤官见官为祸百端",
        texts,
      )?.id,
    ).toBe(entry.id);
  });

  it("groups claims into 4 distinct verdict groups (keeping 显著支持 and 未见反例 separate) with filter, search, sort & keyboard nav", () => {
    expect(CLAIM_GROUPS.map((g) => g.label)).toEqual(["显著支持", "未见反例", "未支持", "未判"]);
    const makeEntry = (id: string, title: string, createdAt: number, lastRun: any = null): VerifyClaimEntry => ({
      id,
      title,
      claim: draftFromQuote({ quote: title }),
      locked: null,
      lastRun,
      runLog: [],
      versions: [],
      createdAt,
      updatedAt: createdAt,
    });

    const cHolds = makeEntry("c1", "关联显著", 100, makeAssocRun());
    const cUnrefuted = makeEntry("c2", "蕴含未见反例", 200, {
      ...makeAssocRun(),
      statements: [{ id: "s1", kind: "implication", title: "", params: {}, population: 40, whereUnknown: 0, unknown: 0, support: 20, counterexamples: 0, verdict: "holds" }],
    });
    const cFail = makeEntry("c3", "有反例断语", 300, {
      ...makeAssocRun(),
      statements: [{ id: "s1", kind: "implication", title: "", params: {}, population: 40, whereUnknown: 0, unknown: 0, support: 20, counterexamples: 2, verdict: "refuted" }],
    });
    const cOpen = makeEntry("c4", "尚未验证断语", 400, null);

    expect(claimGroup(cHolds)).toBe("holds");
    expect(claimGroup(cUnrefuted)).toBe("unrefuted");
    expect(claimGroup(cFail)).toBe("fail");
    expect(claimGroup(cOpen)).toBe("open");
    expect(claimGroup({ lastRun: { ...makeAssocRun(), trial: true } })).toBe("open");

    // Stable default sort by createdAt desc
    expect(sortClaims([cHolds, cOpen, cFail], "created").map((c) => c.id)).toEqual(["c4", "c3", "c1"]);

    const onSelect = vi.fn();
    render(
      createElement(VerifyClaimList, {
        claims: [cHolds, cUnrefuted, cFail, cOpen],
        selectedId: "c1",
        onSelect,
        onCreate: vi.fn(),
        collapsed: false,
        onToggleCollapse: vi.fn(),
      }),
    );

    // Filter chip narrows to 未见反例 only
    fireEvent.click(screen.getByRole("button", { name: "未见反例 1" }));
    expect(screen.getByText("蕴含未见反例")).toBeTruthy();
    expect(screen.queryByText("关联显著")).toBeNull();

    // Reset filter and search
    fireEvent.click(screen.getByRole("button", { name: "全部 4" }));
    fireEvent.change(screen.getByLabelText("搜断语（名称、原句、书名）"), { target: { value: "反例断语" } });
    expect(screen.getByText("有反例断语")).toBeTruthy();
    expect(screen.queryByText("关联显著")).toBeNull();

    // Clear search and verify ArrowDown / End / Home keyboard navigation
    fireEvent.change(screen.getByLabelText("搜断语（名称、原句、书名）"), { target: { value: "" } });
    const listEl = screen.getByTestId("verify-claim-list").querySelector("ul")!;
    fireEvent.keyDown(listEl, { key: "ArrowDown" });
    expect(onSelect).toHaveBeenCalledWith("c2");
    fireEvent.keyDown(listEl, { key: "End" });
    expect(onSelect).toHaveBeenCalledWith("c4");
    fireEvent.keyDown(listEl, { key: "Home" });
    expect(onSelect).toHaveBeenCalledWith("c1");
  });

  it("renders 6-step EvidenceChain with conditional P1-P6 premise refs and accurate verdictGloss", () => {
    const claim = draftFromQuote({ quote: "示例" });
    const run = withRateCond(makeAssocRun(), claim)!;
    const { rerender } = render(createElement(VerifyResults, { run, refsFor: "s1" }));

    const chain = screen.getByTestId("verify-evidence-chain");
    expect(chain.textContent).toContain("起盘");
    expect(chain.textContent).toContain("判据");
    expect(chain.textContent).toContain("计数");
    expect(chain.textContent).toContain("比较");
    expect(chain.textContent).toContain("检验");
    expect(chain.textContent).toContain("裁决");
    expect(chain.textContent).toContain("P1 P5");
    expect(chain.textContent).toContain("P6");

    // Stale results must hide premise refs
    rerender(createElement(VerifyResults, { run, refsFor: "s1", stale: true }));
    expect(screen.getByTestId("verify-evidence-chain").textContent).not.toContain("用到前提");

    // Significant but liftOk=false must NOT say 不显著
    const liftMissRun = withRateCond(makeAssocRun({ verdict: "not_supported", significant: true, liftOk: false }), claim)!;
    rerender(createElement(VerifyResults, { run: liftMissRun }));
    const liftText = screen.getByTestId("verify-evidence-chain").textContent || "";
    expect(liftText).toContain("统计上显著，但没到命题要求的倍数");
    expect(liftText).not.toContain("不显著");

    // Holm sequential stop gloss
    const holmRun = withRateCond(
      makeAssocRun(
        { verdict: "not_supported", significant: false, p: "5.0e-3" },
        { correction: "holm", hints: { s1: { sequentialStop: true } } },
      ),
      claim,
    )!;
    rerender(createElement(VerifyResults, { run: holmRun }));
    expect(screen.getByTestId("verify-evidence-chain").textContent).toContain("Holm 逐步校正");
  });

  it("supports P1-P6 visual Token editing, undo/redo, locked dirty drafts, collapsible 高级 JSON, counterexample exclusion, Dianji dedup, and preserves 事盘回访统计", () => {
    const baseClaim = {
      title: "验证台联调断语",
      cases: { celebrities: { rodden: ["AA"], withTime: true }, limit: 200 },
      clock: { now: "2030-06-01 12:00", tz: "Asia/Shanghai" },
      correction: "bonferroni",
      define: {
        [COND_NAME]: { field: "hasTime", eq: "true" },
        [RESULT_NAME]: { field: "gender", eq: "female" },
      },
      statements: [{ id: "s1", kind: "implication", title: "凡有时刻皆女", if: COND_NAME, then: RESULT_NAME, minSupport: 1 }],
    };
    const entry = createClaimEntry({ title: "验证台联调断语", claim: baseClaim });
    const locked = lockClaim(entry.id)!;
    recordClaimRun(entry.id, {
      at: Date.now() - 1000,
      mode: "app",
      claimFp: locked.locked!.fp,
      cases: 2,
      correction: "bonferroni",
      statements: [
        {
          id: "s1",
          kind: "implication",
          title: "凡有时刻皆女",
          params: { minSupport: 1 },
          population: 2,
          whereUnknown: 0,
          unknown: 0,
          support: 2,
          counterexamples: 1,
          counterexampleKeys: ["adb-99"],
          verdict: "refuted",
        },
      ],
      definitions: [
        { name: COND_NAME, yes: 2, no: 0, unknown: 0 },
        { name: RESULT_NAME, yes: 1, no: 1, unknown: 0 },
      ],
      names: { "adb-99": "测试反例甲" },
    });

    render(createElement(VerifyWorkspace));

    // Proof Desk 3-column structure + P1-P6 + 别人怎么复核 + 锁定与留档
    const editor = screen.getByTestId("verify-premise-editor");
    expect(editor.textContent).toContain("P1");
    expect(editor.textContent).toContain("P6");
    expect(screen.getByTestId("verify-evidence-column").textContent).toContain("别人怎么复核");
    expect(screen.getByTestId("verify-archive-section").textContent).toContain(locked.locked!.fp.slice(0, 8));

    // Visual Token edit: switch 问法 from 是否全都 -> 比较两组 on a locked claim -> persists dirty draft
    fireEvent.click(within(editor).getByRole("button", { name: /问法：是否全都/ }));
    fireEvent.click(screen.getByRole("button", { name: /比较两组/ }));
    expect(getDraft(entry.id)).not.toBeNull();
    expect(editor.textContent).toContain("已锁定：改动暂存为待定新版");

    // Undo restores locked clean state, Redo restores draft!
    fireEvent.click(within(editor).getByRole("button", { name: "撤销" }));
    expect(getDraft(entry.id)).toBeNull();
    fireEvent.click(within(editor).getByRole("button", { name: "重做" }));
    expect(getDraft(entry.id)).not.toBeNull();

    // Collapsible 高级 JSON drawer opens, inspects & applies valid JSON
    fireEvent.click(within(editor).getByRole("button", { name: /高级 JSON/ }));
    const textarea = screen.getByLabelText("高级 JSON 命题规则") as HTMLTextAreaElement;
    const editedObj = JSON.parse(textarea.value);
    editedObj.cases.limit = 150;
    fireEvent.change(textarea, { target: { value: JSON.stringify(editedObj, null, 2) } });
    fireEvent.click(screen.getByRole("button", { name: "应用 JSON 改动" }));
    expect(getDraft(entry.id)?.claim.cases.limit).toBe(150);

    // Clickable counterexample exclusion writes 排除的例
    fireEvent.click(screen.getByRole("button", { name: "资料有误，排除…" }));
    const exDialog = within(screen.getByRole("dialog", { name: /排除 1 例/ }));
    fireEvent.change(exDialog.getByLabelText("排除原因"), { target: { value: "生时有误" } });
    fireEvent.click(exDialog.getByRole("button", { name: "确认排除" }));
    expect(getDraft(entry.id)?.claim.define["排除的例"]).toEqual({ field: "id", in: ["adb-99"] });

    // Dianji bridge deduplication: firing same anchor twice creates only 1 new claim
    const bridgePayload = {
      sourceBookId: "sanming",
      sourceBookTitle: "三命通会",
      sourceChapter: 0,
      sourceParagraph: 1,
      sourceQuote: "食神有气胜财官",
      anchor: { para: 1, start: 0, end: 7, exact: "食神有气胜财官", prefix: "", suffix: "" },
    };
    const countBefore = listClaims().length;
    window.dispatchEvent(new CustomEvent(NAV_OPEN_VERIFY_EVENT, { detail: bridgePayload }));
    expect(listClaims().length).toBe(countBefore + 1);
    window.dispatchEvent(new CustomEvent(NAV_OPEN_VERIFY_EVENT, { detail: bridgePayload }));
    expect(listClaims().length).toBe(countBefore + 1);

    // Preserved xuanyu-unique tab: 事盘回访统计 (VerifyCaseOutcomeTab) & 回收站
    const listLocalSpy = vi.spyOn(archiveRepository, "listLocal").mockResolvedValue([]);
    try {
      fireEvent.click(screen.getByRole("button", { name: "回收站" }));
      expect(screen.getByRole("dialog", { name: "已删除断语回收站" })).toBeTruthy();
      fireEvent.keyDown(document.body, { key: "Escape" });

      fireEvent.click(screen.getByRole("tab", { name: "事盘回访统计" }));
      expect(screen.getByTestId("verify-case-outcome-tab")).toBeTruthy();
    } finally {
      listLocalSpy.mockRestore();
    }
  });
});

import { describe, expect, it } from "vitest";
import {
  ANGAN_MODE_OPTIONS,
  QIJU_METHOD_SHIJIA_OPTIONS,
  godsPresetApplies,
  qijuMethodOptionPatch,
  yinpanTimeJu,
} from "../src/platform/qimen/DunJiaOptions.js";
import { calcDunJia, panAnGan } from "../src/platform/qimen/DunJiaCalc.js";
import { anGanLines } from "../src/platform/qimen/qimenOverlays.js";
import {
  isZhangShengGanKey,
  resolveZhangShengKey,
  zhangShengBranchOf,
  zhangShengKeyLabel,
  zhangShengKeyShort,
  zhangShengPhaseOf,
} from "../src/platform/liureng/LRZhangSheng.js";
import { jinKouPhaseTable } from "../src/platform/jinkou/JinKouCalc.js";
import {
  drawnCountOf,
  drawnFits,
  parseCardRef,
  resolveCardRef,
  resolveDrawnInput,
} from "../src/renderers/tarot/engine/manualDraw.js";
import { buildReading } from "../src/renderers/tarot/engine/reading.js";
import { computeTimingLines } from "../src/renderers/tarot/engine/timingMethods.js";
import { getDeckCards } from "../src/renderers/tarot/engine/deckRegistry.js";
import { buildTarotSnapshotText } from "../src/ai/tarotSnapshot";
import { originalDefaults, readNativeStarque, sourceDeck } from "../src/renderers/tarot/starqueNativeContract";
import { resolveMoonVoc as resolveElectionMoonVoc } from "../src/platform/election/moon.js";
import { resolveMoonVoc as resolveHoraryMoonVoc } from "../src/platform/horary/moon.js";
import { markZRSpecialFlags } from "../src/ai/original/predictive/zrSnapshot";
import { baziOriginalPillarGua } from "../src/platform/baziOfflineGuaOriginal";
import { calcFourPillarShenSha, sanqiArrangement } from "../src/platform/zeri/baziShenShaLocal.js";
import { detectPatterns } from "../src/renderers/ziwei/ziweiPatterns";
import {
  applyCaseVerdict,
  caseMatchesOutcome,
  caseVerdictOf,
  judgedBeforehand,
  judgmentLocked,
  outcomeDateBeforeCast,
  statsExclusionReason,
  validOutcomeDate,
} from "../src/archive/caseOutcome";
import {
  archivesToCsv,
  archivesToMarkdown,
  archivesToNdjson,
  conversationsToCsv,
  conversationsToJson,
  conversationsToMarkdown,
  conversationsToNdjson,
} from "../src/archive/interchangeExport";
import type { ArchiveRecord } from "../src/archive/types";
import type { ChatSession } from "../src/aiModelService";

describe("XingQue v3.16.0 frontend sync", () => {
  describe("Qimen yinpan_time & 4 new anGan modes", () => {
    it("exposes yinpan_time and applies linked preset on enter/leave", () => {
      expect(QIJU_METHOD_SHIJIA_OPTIONS.some((o: any) => o.value === "yinpan_time")).toBe(true);
      expect(ANGAN_MODE_OPTIONS.map((o: any) => o.value)).toEqual(
        expect.arrayContaining([
          "zhishi_fei_yiqi",
          "zhishi_fei_yiqi_quan",
          "zhishi_fei_yiqi_tong",
          "yinpan_yingan",
        ]),
      );
      const enter = qijuMethodOptionPatch("qijuMethod", "yinpan_time", { qijuMethod: "zhirun" });
      expect(enter).toMatchObject({
        qijuMethod: "yinpan_time",
        school: "转盘",
        jiGongMode: "kun",
        godsPreset: "baihu_xuanwu",
        anGanMode: "yinpan_yingan",
      });
      const leave = qijuMethodOptionPatch("qijuMethod", "chaibu", {
        qijuMethod: "yinpan_time",
        school: "转盘",
        jiGongMode: "kun",
        godsPreset: "baihu_xuanwu",
        anGanMode: "yinpan_yingan",
      });
      expect(leave).toMatchObject({
        qijuMethod: "chaibu",
        anGanMode: "off",
      });
      expect(godsPresetApplies({ school: "转盘" })).toBe(true);
      expect(godsPresetApplies({ school: "飞盘" })).toBe(false);
      expect(godsPresetApplies({ school: "混合", mixShen: "fei" })).toBe(false);
    });

    it("computes yinpanTimeJu and all 4 new anGan modes cleanly", () => {
      const ju = yinpanTimeJu({ monthNum: 4, dayNum: 15 }, { year: "甲辰", time: "庚午" });
      // 甲辰年支辰=5, 月=4, 日=15, 午=7 => sum=31 => 31 % 9 = 4
      expect(ju).toEqual({ ju: 4, parts: [5, 4, 15, 7], sum: 31 });

      const baseCtx = {
        dipanGua: { 坎: "戊", 坤: "己", 震: "庚", 巽: "辛", 中: "壬", 乾: "癸", 兑: "丁", 艮: "丙", 离: "乙" },
        tianpanGua: { 坎: "戊", 坤: "己", 震: "庚", 巽: "辛", 中: "壬", 乾: "癸", 兑: "丁", 艮: "丙", 离: "乙" },
        yy: "阳",
        shiGan: "乙",
        shiDun: "戊",
        zhishiGong: "震",
        zhifuGong: "坎",
        jiGong: "坤",
      };
      for (const mode of ["zhishi_fei_yiqi", "zhishi_fei_yiqi_quan", "zhishi_fei_yiqi_tong", "yinpan_yingan"]) {
        const result = panAnGan(mode, baseCtx);
        expect(result).toBeTruthy();
        expect(Object.keys(result!).length).toBeGreaterThanOrEqual(8);
      }
      const lines = anGanLines({ 坎: "甲", 中: "戊", 离: "癸" }, null, "阴盘隐干");
      expect(lines).toEqual(["暗干：阴盘隐干", "暗干分布：坎甲、中戊、离癸"]);
    });

    it("calcDunJia produces yinpan_time board with anGan and center palace fly anGan", () => {
      const fields = {
        date: { value: { format: (fmt: string) => (fmt === "YYYY-MM-DD" ? "2026-06-25" : "2026-06-25 12:00:00"), zone: "+08:00" } },
        time: { value: { format: () => "12:00:00" } },
      };
      const nongli = {
        year: "丙午",
        yearJieqi: "丙午",
        monthGanZi: "甲午",
        dayGanZi: "甲子",
        time: "庚午",
        month: "五月",
        day: "十一",
        monthNum: 5,
        dayNum: 11,
        jieqi: "夏至",
        birth: "2026-06-25 12:00:00",
      };
      const pan = calcDunJia(fields, nongli, {
        paiPanType: 3,
        qijuMethod: "yinpan_time",
        school: "转盘",
        godsPreset: "baihu_xuanwu",
        anGanMode: "yinpan_yingan",
      });
      expect(pan).toBeTruthy();
      expect(pan.yinYangDun).toBe("阴遁");
      expect(pan.cells.filter((c: any) => c.anGan).length).toBeGreaterThanOrEqual(8);

      const flyPan = calcDunJia(fields, nongli, {
        paiPanType: 3,
        qijuMethod: "yinpan_time",
        school: "转盘",
        anGanMode: "zhishi_fei_yiqi",
      });
      const center = flyPan.cells.find((c: any) => c.palaceNum === 5);
      expect(center?.anGan).toBeTruthy();
    });
  });

  describe("LiuRen & JinKou ten-stem twelve life stages", () => {
    it("computes Yang forward and Yin reverse ten-stem life stages", () => {
      expect(isZhangShengGanKey("乙")).toBe(true);
      expect(isZhangShengGanKey("木")).toBe(false);
      // 甲生亥顺行：沐浴子、冠带丑、临官寅、帝旺卯
      expect(zhangShengBranchOf("甲", "长生")).toBe("亥");
      expect(zhangShengBranchOf("甲", "临官")).toBe("寅");
      // 乙生午逆行：沐浴巳、冠带辰、临官卯、帝旺寅
      expect(zhangShengBranchOf("乙", "长生")).toBe("午");
      expect(zhangShengBranchOf("乙", "沐浴")).toBe("巳");
      expect(zhangShengBranchOf("乙", "临官")).toBe("卯");
      expect(zhangShengPhaseOf("乙", "卯")).toBe("临官");
      // 戊随丙生寅顺行；己随丁生酉逆行
      expect(zhangShengBranchOf("戊", "长生")).toBe("寅");
      expect(zhangShengBranchOf("己", "长生")).toBe("酉");
      expect(zhangShengBranchOf("己", "沐浴")).toBe("申");
      expect(resolveZhangShengKey("auto", "乙", "土")).toBe("木");
      expect(resolveZhangShengKey("auto_gan", "乙", "土")).toBe("乙");
      expect(zhangShengKeyLabel("乙")).toBe("十干·乙（阴逆）");
      expect(zhangShengKeyShort("乙")).toBe("乙干");

      const jkTable = jinKouPhaseTable("乙", "shen");
      expect(jkTable["长生"]).toBe("午");
      expect(jkTable["沐浴"]).toBe("巳");
    });
  });

  describe("Tarot physical deck manual entry", () => {
    it("parses and resolves card names, orientations, and deck constraints", async () => {
      expect(parseCardRef("权杖5逆")).toEqual({ ref: "权杖5", reversed: true });
      expect(parseCardRef("逆位 愚者")).toEqual({ ref: "愚者", reversed: true });
      expect(parseCardRef("Five of Wands rev")).toEqual({ ref: "Five of Wands", reversed: true });
      expect(parseCardRef("正义")).toEqual({ ref: "正义", reversed: undefined });

      const c1 = resolveCardRef("rws", "权杖五");
      expect(c1.ok && c1.card.sid).toBe("wands_05");
      expect(drawnCountOf("three")).toBe(3);
      expect(drawnCountOf("first_reversal")).toBeNull();

      const resolved = resolveDrawnInput("rws", "three", ["愚者", "魔术师逆", "女祭司"], { reversals: true });
      expect(resolved.ok).toBe(true);
      expect(drawnFits("rws", "three", resolved.drawn, { reversals: true }).ok).toBe(true);
      expect(drawnFits("rws", "three", [resolved.drawn[0], resolved.drawn[0], resolved.drawn[2]], { reversals: true }).ok).toBe(false);
      expect(drawnFits("golden_dawn", "opening_of_key", resolved.drawn, { reversals: true }).ok).toBe(false);

      const reading = buildReading("rws", "three", "", { reversals: true, showBottomCard: true, showCutCard: true, drawn: resolved.drawn });
      expect(reading.manual).toBe(true);
      expect(reading.seed).toBe("");
      expect(reading.restIds).toEqual([]);
      expect(reading.bottomCard).toBeNull();
      expect(reading.cutCard).toBeNull();
      expect(reading.draws[1].isReversed).toBe(true);

      const timingLines = computeTimingLines(reading, getDeckCards("rws"), "major_number");
      expect(timingLines[0]).toContain("实体牌局");

      const nativeSettings = { ...originalDefaults(sourceDeck("rws")), question: "测试实体牌", reversals: true };
      const nativeRes = await readNativeStarque({
        deckId: "rws",
        spreadType: "three",
        seed: "",
        drawn: resolved.drawn,
        settings: nativeSettings,
        reportOptions: { clarifier: false },
      });
      expect(nativeRes.endpoint).toBe("tarot/physical-local");
      expect(nativeRes.reading.manual).toBe(true);
      const snap = buildTarotSnapshotText(nativeRes, {
        deckId: "rws",
        spreadType: "three",
        seed: "",
        drawn: resolved.drawn,
        settings: nativeSettings,
        reportOptions: { clarifier: false },
      });
      expect(snap).toContain("实体牌：按报出的牌面成阵");
    });
  });

  describe("v3.16.0 frontend calculation mirrors", () => {
    it("matches corrected Bazi gua, shensha, Moon VoC, ZR LB, and Ziwei pattern semantics", () => {
      expect(baziOriginalPillarGua("丙", "寅").gua64.name).toBe("艮艮");
      expect(baziOriginalPillarGua("己", "巳").gua64.name).toBe("离巽");

      const four = {
        year: { stem: { cell: "辛" }, branch: { cell: "丑" } },
        month: { stem: { cell: "壬" }, branch: { cell: "寅" } },
        day: { stem: { cell: "癸" }, branch: { cell: "卯" } },
        time: { stem: { cell: "甲" }, branch: { cell: "辰" } },
      };
      expect(sanqiArrangement(four)).toEqual([
        expect.objectContaining({ pillars: "年月日", stems: "辛壬癸", set: "辛壬癸", order: "顺布" }),
      ]);
      const shenSha = calcFourPillarShenSha(four);
      expect(shenSha.year).toContain("三奇");
      expect(shenSha.month).toContain("三奇");
      expect(shenSha.day).toContain("三奇");

      const vocFacts = {
        planets: {
          moon: {
            lon: 28,
            signlon: 28,
            sign: "aries",
            speed: 13.2,
            vocModes: { classic: [true, false], by_sign_perfect: [false, false] },
          },
          sun: { lon: 40, speed: 1.0 },
        },
        meta: {},
      };
      expect(resolveElectionMoonVoc(vocFacts, { vocMode: "classic" }).voc).toBe(true);
      expect(resolveElectionMoonVoc(vocFacts, { vocMode: "classic", vocIncludeOuter: true }).voc).toBe(false);
      expect(resolveElectionMoonVoc(vocFacts, { vocMode: "by_sign_perfect" }).voc).toBe(false);
      expect(resolveHoraryMoonVoc(vocFacts, { vocMode: "lilly" }).voc).toBe(true);

      const signs = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
      const zrPeriods = Array.from({ length: 14 }, (_, idx) => ({
        level: 2,
        sign: signs[idx < 12 ? idx : (idx - 12 + 6) % 12],
      }));
      const marked = markZRSpecialFlags(zrPeriods, 0);
      expect(marked[12].isLB).toBe(true);
      expect(marked[13].isLB).toBeFalsy();

      const patterns = detectPatterns({
        cells: [
          { index: 0, cellIndex: 0, stem: "甲", branch: "子", name: "命宫", isBody: false, majorStars: [{ name: "紫微" }], minorStars: [], adjStars: [] },
          { index: 4, cellIndex: 4, stem: "戊", branch: "辰", name: "官禄", isBody: true, majorStars: [{ name: "武曲" }], minorStars: [], adjStars: [] },
        ],
      });
      expect(Array.isArray(patterns)).toBe(true);
    });
  });

  describe("Case verdict pre-registration lock & multi-format exports", () => {
    const sampleCase: ArchiveRecord = {
      formatVersion: 1,
      id: "11111111-1111-4111-8111-111111111111",
      createdAt: "2026-06-01T10:00:00.000Z",
      updatedAt: "2026-06-01T10:00:00.000Z",
      recordType: "case",
      name: "求职面试占",
      kind: "qimen",
      notes: "复试问成败，带\"引号\"与,逗号",
      settings: {},
      deletedAt: null,
      tags: ["求职"],
      pinned: false,
      group: "实占",
      memos: {},
      chart: {
        kind: "qimen",
        name: "求职面试占",
        coreVersion: "test",
        calculatedAt: "2026-06-01T10:00:00.000Z",
        params: {
          date: "2026-06-01",
          time: "10:00:00",
          zone: "+08:00",
          gender: "male",
          latitude: 30.25,
          longitude: 120.16,
        },
        result: {},
      },
    };

    it("enforces pre-registration locking, history archival, and stats eligibility", () => {
      expect(validOutcomeDate("2026-06-10")).toBe(true);
      expect(validOutcomeDate("2026-02-30")).toBe(false);
      expect(outcomeDateBeforeCast(sampleCase, "2026-05-30")).toBe(true);
      expect(outcomeDateBeforeCast(sampleCase, "2026-06-05")).toBe(false);

      // Step 1: record initial judgment while pending
      const step1 = applyCaseVerdict(
        sampleCase,
        { askCategory: "求职", judgmentText: "初五得消息，终成", status: "pending", date: "", note: "" },
        "2026-06-01 10:05:00",
      );
      expect(step1.ok).toBe(true);
      if (!step1.ok) return;
      const rec1: ArchiveRecord = { ...sampleCase, memos: step1.nextMemos };
      expect(judgmentLocked(caseVerdictOf(rec1))).toBe(false);
      expect(caseMatchesOutcome(rec1, "pending")).toBe(true);

      // Step 2: record outcome later -> beforehand valid, judgment locks
      const step2 = applyCaseVerdict(
        rec1,
        { askCategory: "求职", judgmentText: "初五得消息，终成", status: "hit", date: "2026-06-05", note: "如期录用" },
        "2026-06-06 09:00:00",
      );
      expect(step2.ok).toBe(true);
      if (!step2.ok) return;
      const rec2: ArchiveRecord = { ...rec1, memos: step2.nextMemos };
      const v2 = caseVerdictOf(rec2);
      expect(judgmentLocked(v2)).toBe(true);
      expect(judgedBeforehand(v2)).toBe(true);
      expect(statsExclusionReason(v2)).toBe("");
      expect(caseMatchesOutcome(rec2, "hit")).toBe(true);
      expect(caseMatchesOutcome(rec2, "pending")).toBe(false);

      // Step 3: switching back to pending does NOT unlock judgment
      const step3 = applyCaseVerdict(
        rec2,
        { askCategory: "求职", judgmentText: "偷偷修改", status: "pending", date: "2026-06-05", note: "" },
        "2026-06-07 09:00:00",
      );
      expect(step3.ok).toBe(true);
      if (!step3.ok) return;
      const rec3: ArchiveRecord = { ...rec2, memos: step3.nextMemos };
      expect(caseVerdictOf(rec3).judgment?.text).toBe("初五得消息，终成");
      expect(judgmentLocked(caseVerdictOf(rec3))).toBe(true);

      // Step 4: explicit reviseJudgment archives old text and marks revisedAfterOutcome
      const step4 = applyCaseVerdict(
        rec2,
        { askCategory: "求职", judgmentText: "修订断语", status: "hit", date: "2026-06-05", note: "如期录用", reviseJudgment: true },
        "2026-06-07 10:00:00",
      );
      expect(step4.ok).toBe(true);
      if (!step4.ok) return;
      const v4 = caseVerdictOf({ ...rec2, memos: step4.nextMemos });
      expect(v4.judgment?.revisedAfterOutcome).toBe(true);
      expect(v4.judgment?.history).toEqual([{ text: "初五得消息，终成", at: "2026-06-01 10:05:00" }]);
      expect(statsExclusionReason(v4)).toBe("回填结果后改过断语");
    });

    it("uses the reference local timestamp rules for imported verdicts", () => {
      const imported = (judgedAt: string, firstAt: string) => caseVerdictOf({
        judgment: { text: "事前记录", at: judgedAt },
        outcome: { status: "hit", firstAt },
      });

      expect(judgedBeforehand(imported("0099-12-31 23:59:59", "0100-01-01 00:00:00"))).toBe(true);
      expect(judgedBeforehand(imported("2026-02-30 00:00:00", "2026-03-05 00:00:00"))).toBe(false);
      expect(judgedBeforehand(imported("2026/6-1 9:05:01", "2026-06-01 10:00:00"))).toBe(true);
    });

    it("exports archives and conversations cleanly to CSV, JSON, NDJSON, and Markdown", () => {
      const applied = applyCaseVerdict(
        sampleCase,
        { askCategory: "求职", judgmentText: "必成", status: "hit", date: "2026-06-05", note: "已发录用" },
        "2026-06-05 12:00:00",
      );
      expect(applied.ok).toBe(true);
      if (!applied.ok) return;
      const enriched: ArchiveRecord = { ...sampleCase, memos: applied.nextMemos };

      const csv = archivesToCsv([enriched]);
      expect(csv.startsWith("\uFEFF")).toBe(true);
      expect(csv).toContain("问事类别,当时断语,断语时间,结果,应期,结果说明");
      expect(csv).toContain('"复试问成败，带""引号""与,逗号"');
      expect(csv).toContain("应验");

      const ndjson = archivesToNdjson([enriched]);
      expect(JSON.parse(ndjson.trim()).id).toBe(enriched.id);

      const md = archivesToMarkdown([enriched]);
      expect(md).toContain("## 求职面试占");
      expect(md).toContain("- 问事类别：求职");
      expect(md).toContain("- 结果：应验 · 应期 2026-06-05 · 已发录用");

      const sessions: ChatSession[] = [
        {
          id: "chat-1",
          title: "奇门求职问策",
          createdAt: 1780000000000,
          updatedAt: 1780000001000,
          messages: [
            { id: "m1", role: "user", content: "这次复试能过吗？", createdAt: 1780000000000 },
            { id: "m2", role: "assistant", content: "开门得奇，多半可成。", createdAt: 1780000001000 },
          ],
        },
      ];
      expect(JSON.parse(conversationsToJson(sessions)).sessions).toHaveLength(1);
      expect(JSON.parse(conversationsToNdjson(sessions).trim()).id).toBe("chat-1");
      const convCsv = conversationsToCsv(sessions);
      expect(convCsv.startsWith("\uFEFF")).toBe(true);
      expect(convCsv).toContain("奇门求职问策");
      expect(convCsv).toContain("开门得奇，多半可成。");
      const convMd = conversationsToMarkdown(sessions);
      expect(convMd).toContain("# 奇门求职问策");
      expect(convMd).toContain("## assistant");
    });
  });
});

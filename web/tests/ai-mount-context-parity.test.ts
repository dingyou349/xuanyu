import { describe, expect, it } from "vitest";
import { preparePairTechniqueResults } from "../src/ai/pairComputation";
import { buildIndiaSnapshotTextGuarded } from "../src/ai/original/eastern";
import moduleResults from "./fixtures/module-results.json";
import pcFixture from "../../pc-contract/fixtures/complete-natal.json";
import { techniqueSnapshotMatchesChart } from "../src/ai/techniqueSnapshots";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import guolaoChart from './fixtures/ai-guolao-full-chart-synthetic.json';
import guolaoSiderealChart from './fixtures/ai-guolao-sidereal-chart-synthetic.json';
import { syntheticZiweiContract } from './fixtures/syntheticZiweiContract';

const kinOracle: { cases: any[] } = JSON.parse(readFileSync(resolve(process.cwd(), '../rust/xuanyu-contract/tests/data/ai-qizhengkin-mount-v313.json'), 'utf8'));

const synthetic = {
  id: "parity-a", name: "合成甲", kind: "astrology", result: {},
  params: { date: "2000-01-01", time: "12:34:56", zone: "+08:00", latitude: 26.0764, longitude: 119.3152, gender: "male" },
};
const qizhengSynthetic = { ...synthetic, params: { ...synthetic.params, latitude: 26 + 4 / 60, longitude: 119 + 19 / 60 } };

describe("挂载上下文口径", () => {
  it("旧版存进坚七政槽位的果老快照不会冒充坚七政", () => {
    const record = { module: 'qizhengkin', version: 1 as const, content: '果老结果', createdAt: '', meta: { tab: 'guolao-full' } };
    expect(techniqueSnapshotMatchesChart(record, synthetic)).toBe(false);
  });
  it("果老与坚七政独立计算，坚七政只挂载同源盘面正文", async () => {
    const item = kinOracle.cases.find(c => c.params.date === '1990-01-01' && c.params.gender === 'male');
    const input = { ...synthetic, params: item.params, settings: { qizhengkin: { qizhengKinCurrentYear: 2026 } } };
    const pan = { ...item.pan, snapshot: item.snapshot };
    const calls: string[] = [];
    const result = await preparePairTechniqueResults(input, null, ["qizhengkin"], {
      calculate: async (kind) => { calls.push(kind); return { result: pan }; },
    });
    expect(calls).toEqual(["qizhengkin"]);
    expect(result.self.qizhengkin?.status).toBe("ready");
    expect(result.self.qizhengkin?.content).toBe(item.snapshot);
    expect(result.self.qizhengkin?.content).toContain("[星曜]");
    expect(result.self.qizhengkin?.content).not.toContain('"snapshot"');
  });

  it("坚七政自动计算不得把错误性别或其他来源的盘面当作当前案例", async () => {
    const input = { ...synthetic, params: { ...synthetic.params, date: "1990-01-01", time: "12:00:00", latitude: 39.9, longitude: 116.4, gender: "female" } };
    const result = await preparePairTechniqueResults(input, null, ["qizhengkin"], {
      calculate: async () => ({ result: { ...moduleResults.qizhengkin, snapshot: "[起盘]\n男\n[星曜]\n太阳" } }),
    });
    expect(result.self.qizhengkin?.status).toBe("missing");
  });

  it("七政自动挂载使用果老完整盘，输出可核验的盘面而不是另一引擎的原始 JSON", async () => {
    const input = { ...synthetic, params: { ...synthetic.params, date: '1990-07-15', time: '12:00:00',
      latitude: 39.9, longitude: 116.4, doubingSu28: 2 } };
    const calls: string[] = [];
    const result = await preparePairTechniqueResults(input, null, ["qizheng"], {
      calculate: async (kind) => {
        calls.push(kind);
        return { result: guolaoChart };
      },
    });
    // The same source supplies a natal chart and a chart for the current transit.
    expect(calls).toEqual(["guolao-full", "guolao-full"]);
    expect(result.self.qizheng?.status).toBe("ready");
    expect(result.self.qizheng?.sourceNote).toContain("四柱：");
    expect(result.self.qizheng?.content).toContain("北计南罗");
    expect(result.self.qizheng?.content).toContain("太阳");
    expect(result.self.qizheng?.sourceNote).toContain("计都：黄经 308.13°");
    expect(result.self.qizheng?.content).toContain("[七政四余宫位与二十八宿星曜]");
    expect(result.self.qizheng?.content).not.toContain('"snapshot"');
    expect(result.self.qizheng?.content).not.toContain('"qizheng"');
  });

  it("七政沿用此盘的宿度及罗计设置，不把另一种罗计身份写进上下文", async () => {
    const input = { ...qizhengSynthetic, settings: { qizhengkin: {
      doubingSu28: 4, guolaoAyanamsa: "raman", guolaoLifeMode: "yumao", guolaoNodeMode: "north_rahu",
    } } };
    let request: any;
    const result = await preparePairTechniqueResults(input, null, ["qizheng"], {
      calculate: async (_kind, params) => { request = params; return { result: guolaoSiderealChart }; },
    });
    expect(request).toMatchObject({ doubingSu28: 4, zodiacal: 1, siderealAyanamsa: "raman", guolaoLifeMode: "yumao" });
    expect(result.self.qizheng?.content).toContain("北罗南计");
    expect(result.self.qizheng?.sourceNote).toContain("计都：黄经 282.65°");
  });

  it("七政自动挂载拒绝来自其他出生时间或缺少关键星体的盘", async () => {
    const foreign = { ...qizhengSynthetic, params: { ...qizhengSynthetic.params, date: "1990-01-01" } };
    const result = await preparePairTechniqueResults(foreign, null, ["qizheng"], {
      calculate: async () => ({ result: pcFixture.result.primary.response.Result }),
    });
    expect(result.self.qizheng?.status).toBe("missing");
    const wrongPlace = { ...qizhengSynthetic, params: { ...qizhengSynthetic.params, longitude: 116.4 } };
    const otherPlace = await preparePairTechniqueResults(wrongPlace, null, ["qizheng"], {
      calculate: async () => ({ result: pcFixture.result.primary.response.Result }),
    });
    expect(otherPlace.self.qizheng?.status).toBe("missing");
    const empty = await preparePairTechniqueResults(qizhengSynthetic, null, ["qizheng"], {
      calculate: async () => ({ result: { chart: { objects: [] } } }),
    });
    expect(empty.self.qizheng?.status).toBe("missing");
  });

  it("印度占星各处盘面说明采用同一恒星黄道和印度宫制", () => {
    const fields = {
      indiaAyanamsa: { value: "raman" },
      indiaHsys: { value: 7 },
    };
    const content = buildIndiaSnapshotTextGuarded(moduleResults.india, fields, 1);
    const calibreLines = content.match(/^(?:回归黄道|恒星黄道).*$/gm) || [];
    expect(calibreLines.length).toBeGreaterThan(1);
    expect(calibreLines.every((line) => line.includes("恒星黄道") && line.includes("Raman") && line.includes("Sripati"))).toBe(true);
  });

  it("八字自动挂载沿用参考端长生默认，并保留显式选择的阴阳顺逆", async () => {
    const defaults = await preparePairTechniqueResults(synthetic, null, ["bazi"]);
    expect(defaults.self.bazi?.status).toBe("ready");
    expect(defaults.self.bazi?.content).toContain("时间基准：真太阳时(经度+均时差校正)；晚子时归次日：是；23 点换日：是");
    expect(defaults.self.bazi?.content).toContain("| 年柱 | 己卯 | 乙官 | 劫·官 | 城头土 | 死 | 沐浴 | 沐浴 | 申酉 |");
    expect(defaults.self.bazi?.content).toContain("小运（逐年，与流年并列）：");
    expect(defaults.self.bazi?.content).toContain("| 2026 | 27 | 辛卯 | 丙午 |");
    expect(defaults.self.bazi?.content).toContain("2026-丙午");

    const selected = await preparePairTechniqueResults({ ...synthetic, settings: { bazi: { phaseType: 2 } } }, null, ["bazi"]);
    expect(selected.self.bazi?.content).toContain("| 年柱 | 己卯 | 乙官 | 劫·官 | 城头土 | 死 | 沐浴 | 病 | 申酉 |");
  });

  it("八字默认日界和真太阳时参与排盘，显式设置仍可覆盖", async () => {
    const nearDayBoundary = { ...synthetic, params: { ...synthetic.params, time: "23:30:00" } };
    const shifted = await preparePairTechniqueResults(nearDayBoundary, null, ["bazi"]);
    const civil = await preparePairTechniqueResults({ ...nearDayBoundary, settings: { bazi: { after23NewDay: 0 } } }, null, ["bazi"]);
    expect(shifted.self.bazi?.content).toContain("| 日柱 | 己未 |");
    expect(civil.self.bazi?.content).toContain("| 日柱 | 戊午 |");

    const nearHourBoundary = { ...synthetic, params: { ...synthetic.params, time: "01:03:00" } };
    const solar = await preparePairTechniqueResults(nearHourBoundary, null, ["bazi"]);
    const clock = await preparePairTechniqueResults({ ...nearHourBoundary, settings: { bazi: { timeAlg: 1 } } }, null, ["bazi"]);
    expect(solar.self.bazi?.content).toMatch(/\| 时柱 \| .子 \|/);
    expect(clock.self.bazi?.content).toMatch(/\| 时柱 \| .丑 \|/);
  });

  it("紫微自动挂载默认按生年支取命主，并以案例生年推算各限年份", async () => {
    const result = await preparePairTechniqueResults(synthetic, null, ["ziwei"], { calculate: syntheticZiweiContract });
    expect(result.self.ziwei?.status).toBe("ready");
    expect(result.self.ziwei?.content).toContain("命主：文曲");
    expect(result.self.ziwei?.content).toContain("命局：阴男 土五局");
    expect(result.self.ziwei?.content).toContain("午时");
    expect(result.self.ziwei?.content).toContain("| 5~14 | 命 | 庚午 | 2003-癸未");
    expect(result.self.ziwei?.content).toContain("四柱：己卯 丙子 戊午 戊午");
    expect(result.self.ziwei?.content).toContain("[八字大运]");
    expect(result.self.ziwei?.content).toContain("| 9 | 2008 | 乙亥 |");
    expect(result.self.ziwei?.content).toContain("[命中格局]");
    expect(result.self.ziwei?.content).toContain("府相朝垣");
  });

  it("紫微挂载保留命宫支取命主的显式设置", async () => {
    const input = { ...synthetic, settings: { ziwei: { lifeMasterBy: "ming_branch" } } };
    const result = await preparePairTechniqueResults(input, null, ["ziwei"], { calculate: syntheticZiweiContract });
    expect(result.self.ziwei?.status).toBe("ready");
    expect(result.self.ziwei?.content).toContain("命主：破军");
  });

  it("紫微快照使用此盘所选流派和选项，并在下一张盘恢复默认口径", async () => {
    const input = { ...synthetic, settings: { ziwei: {
      sihuaSchool: "zhongzhou", lifeMasterBy: "ming_branch", yearBoundary: "lichun",
      tianmaBasis: "year", childLimit: true,
    } } };
    const configured = await preparePairTechniqueResults(input, null, ["ziwei"], { calculate: syntheticZiweiContract });
    expect(configured.self.ziwei?.status).toBe("ready");
    expect(configured.self.ziwei?.content).toContain("四化流派：中州派");
    expect(configured.self.ziwei?.content).toContain("命主取法=命宫支(经典法)");
    expect(configured.self.ziwei?.content).toContain("定年界线=立春(八字口径)");
    expect(configured.self.ziwei?.content).toContain("天马=年支三合马");
    expect(configured.self.ziwei?.content).toContain("童限(上大限前逐岁本命宫)");

    const defaults = await preparePairTechniqueResults(synthetic, null, ["ziwei"], { calculate: syntheticZiweiContract });
    expect(defaults.self.ziwei?.content).toContain("四化流派：通用·飞星");
    expect(defaults.self.ziwei?.content).not.toContain("命主取法=命宫支(经典法)");
    expect(defaults.self.ziwei?.content).not.toContain("定年界线=立春(八字口径)");
    expect(defaults.self.ziwei?.content).not.toContain("天马=年支三合马");
    expect(defaults.self.ziwei?.content).not.toContain("童限(上大限前逐岁本命宫)");
  });

  it("紫微运限年份来自实际出生年，不回退到固定年份", async () => {
    const input = { ...synthetic, params: { ...synthetic.params, date: "1990-05-18" } };
    const result = await preparePairTechniqueResults(input, null, ["ziwei"], { calculate: syntheticZiweiContract });
    expect(result.self.ziwei?.status).toBe("ready");
    const row = result.self.ziwei?.content.match(/\| (\d+)~\d+ \| [^|]+ \| [^|]+ \| (\d{4})-/);
    expect(row).not.toBeNull();
    expect(Number(row?.[2])).toBe(1990 + Number(row?.[1]) - 1);
  });

  it("皇极命盘挂载输出盘面与所选章节，不附未选正文或后台原始数据", async () => {
    const sections = [
      { title: "起盘", rows: ["起卦时间", "农历", "节气", "旺", "相", "年柱", "月柱", "日柱", "时柱", "分柱"].map((label) => ({ label, value: label === "起卦时间" ? "2000-01-01 12:34" : "有效值" })) },
      { title: "元会运世", rows: ["会", "运", "世"].map((label) => ({ label, value: "有效值" })) },
      { title: "天道卦", rows: ["正卦", "运卦", "世卦", "旬卦"].map((label) => ({ label, value: "有效值" })) },
      { title: "人事卦", rows: ["年卦", "月卦", "日卦", "时卦", "分卦"].map((label) => ({ label, value: "有效值" })) },
    ];
    const pan = { dateStr: "2000-01-01", timeStr: "12:34:56", historyYear: 2000, history: [], sections,
      classics: { selectedKey: "huangji_jingshi_shu", content: "不应注入整部典籍",
        meta: [{ key: "huangji_jingshi_shu", title: "皇极经世书", author: "邵雍", description: "所选典籍" }],
        sections: [{ title: "第一节", content: "所选章节正文" }, { title: "第二节", content: "未选章节正文" }] },
      fullText: "不应注入后台原文" };
    const result = await preparePairTechniqueResults(synthetic, null, ["huangji"], { calculate: async () => ({ result: pan }) });
    expect(result.self.huangji?.status).toBe("ready");
    expect(result.self.huangji?.content).toContain("[元会运世]");
    expect(result.self.huangji?.content).toContain("[人事卦]");
    expect(result.self.huangji?.content).toContain("[经典原文]");
    expect(result.self.huangji?.content).toContain("所选章节正文");
    expect(result.self.huangji?.content).not.toContain("未选章节正文");
    expect(result.self.huangji?.content).not.toContain("不应注入");
    expect(result.self.huangji?.content).not.toContain('"sections"');
  });

  it("皇极命盘挂载拒绝时间不符或缺少关键盘面字段的结果", async () => {
    const result = await preparePairTechniqueResults(synthetic, null, ["huangji"], {
      calculate: async () => ({ result: { dateStr: "2001-01-01", timeStr: "12:34:56", sections: [{ title: "起盘", rows: [] }] } }),
    });
    expect(result.self.huangji?.status).toBe("missing");
  });
});

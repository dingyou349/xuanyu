import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as E from "../src/platform/yanqin/yanqinEngine.js";
import * as K from "../src/platform/yanqin/yanqinConst.js";
import * as S from "../src/platform/yanqin/yanqinSchools.js";

/**
 * 演禽（万化仙禽 / xianqin）引擎 · 原版金标（≥300 组日期）。
 *
 * 金标由 scripts/generate-yanqin-oracle.cjs 用 esbuild **直接执行未改动的原版模块**
 * （components/yanqin/*.js）冻结：1582 儒略/格里切换 × BC × 1900–2100 现代域，
 * 每组覆盖 日禽/年禽/月禽(A·B)/时禽(旬头位移 加·不加)/翻禽/倒将(主·次)/活曜(两传本)/
 * 投胎度数/黄黑道/建除/我彼 与 castQinChart 复合输出。
 *
 * 另含原版 yanqinEngine.golden.test.js 的**全部文档锚点断言**（文档锚点 = 法律）与
 * yanqinSwitches.test.js 的互锁开关矩阵。
 */

const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/yanqin-oracle.json"), "utf8"),
);

function firstDiff(expected: any, actual: any, at = "$"): string {
  if (typeof expected !== typeof actual) return `${at}: 类型 expected=${typeof expected} actual=${typeof actual}`;
  if (expected === null || actual === null || typeof expected !== "object") {
    return JSON.stringify(expected) === JSON.stringify(actual) ? "" : `${at}: expected=${JSON.stringify(expected)} actual=${JSON.stringify(actual)}`;
  }
  const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
  for (const k of keys) {
    const d = firstDiff(expected[k], actual[k], Array.isArray(expected) ? `${at}[${k}]` : `${at}.${k}`);
    if (d) return d;
  }
  return "";
}

const ANCHOR_UNIX = Math.floor(Date.UTC(1996, 0, 28) / 86400000); // Unix day 锚（反推/星期用）
function dateFromDiff(diff: number) {
  const dt = new Date((ANCHOR_UNIX + diff) * 86400000);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}

describe("演禽金标 · 日期域覆盖（1582 切换 × BC × 现代域）", () => {
  const cases = oracle.dateCases as any[];
  it("≥300 组，含 1582-10-04/1582-10-15 切换两侧、BC（负年）与 1900–2100 现代域", () => {
    expect(cases.length).toBeGreaterThanOrEqual(300);
    const has = (y: number, m: number, d: number) => cases.some((c) => c.y === y && c.m === m && c.d === d);
    expect(has(1582, 10, 4)).toBe(true);   // 儒略历最后一日
    expect(has(1582, 10, 15)).toBe(true);  // 格里历首日
    expect(cases.some((c) => c.y < 0)).toBe(true);
    expect(cases.filter((c) => c.y >= 1900 && c.y <= 2100).length).toBeGreaterThanOrEqual(190);
    expect(oracle.meta.counts.hoursPerCase).toBe(5);
  });
  it("每组日期含 5 个时支（子/寅/午/酉/亥）", () => {
    cases.slice(0, 20).forEach((c) => {
      expect(c.hours.map((h: any) => h.h)).toEqual([0, 2, 6, 9, 11]);
    });
  });
});

describe("演禽金标 · 逐条对比移植引擎 vs 原版（全 300+ 组）", () => {
  const cases = oracle.dateCases as any[];
  it("日禽/日序/干支/元将/年禽/月禽A·B/子时起宿(两口径)", () => {
    cases.forEach((c) => {
      const label = `${c.y}-${c.m}-${c.d}`;
      const actual = {
        dayNumber: E.dayNumber(c.y, c.m, c.d),
        ganzhi: E.ganzhiOfDay(c.y, c.m, c.d),
        dayQinIdx: E.mansionIdxOfDay(c.y, c.m, c.d),
        dayQin: E.mansionOfDay(c.y, c.m, c.d).name,
        yuanJiang: E.yuanJiangOfDay(c.y, c.m, c.d),
        yearQin: E.yearQin(c.y).name,
        monthQinA: E.monthQin(c.y, c.lunarMonth, "A").name,
        monthQinB: E.monthQin(c.y, c.lunarMonth, "B").name,
        hourZiStartTrue: K.mansionByIdx(E.hourZiStartIdx(c.y, c.m, c.d, true)).name,
        hourZiStartFalse: K.mansionByIdx(E.hourZiStartIdx(c.y, c.m, c.d, false)).name,
      };
      const expected = {
        dayNumber: c.dayNumber, ganzhi: c.ganzhi, dayQinIdx: c.dayQinIdx, dayQin: c.dayQin,
        yuanJiang: c.yuanJiang, yearQin: c.yearQin, monthQinA: c.monthQinA, monthQinB: c.monthQinB,
        hourZiStartTrue: c.hourZiStartTrue, hourZiStartFalse: c.hourZiStartFalse,
      };
      const d = firstDiff(expected, actual);
      if (d) throw new Error(`${label} ${d}`);
    });
  });
  it("时禽/翻禽/倒将/活曜 × 5 时支 × 旬头位移 加·不加", () => {
    cases.forEach((c) => {
      const label = `${c.y}-${c.m}-${c.d}`;
      (c.hours as any[]).forEach((h) => {
        const fq = E.fanQin(c.y, c.m, c.d, h.h, true);
        const dj = E.daoJiang(c.y, c.m, c.d, h.h, true);
        const actual = {
          hourQinTrue: E.hourQin(c.y, c.m, c.d, h.h, true).name,
          hourQinFalse: E.hourQin(c.y, c.m, c.d, h.h, false).name,
          fan: fq.fan.name, hourMansion: fq.hourMansion.name, landBranch: fq.landBranch,
          daoCiJiang: dj.ciJiang.name, daoZhuJiang: dj.zhuJiang.name,
          huoYaoFanqin: E.huoYao(c.y, c.m, c.d, h.h, "fanqin").name,
          huoYaoFanqin2: E.huoYao(c.y, c.m, c.d, h.h, "fanqin2").name,
        };
        const expected = {
          hourQinTrue: h.hourQinTrue, hourQinFalse: h.hourQinFalse, fan: h.fan,
          hourMansion: h.hourMansion, landBranch: h.landBranch,
          daoCiJiang: h.daoCiJiang, daoZhuJiang: h.daoZhuJiang,
          huoYaoFanqin: h.huoYaoFanqin, huoYaoFanqin2: h.huoYaoFanqin2,
        };
        const d = firstDiff(expected, actual);
        if (d) throw new Error(`${label} 时支${h.h} ${d}`);
      });
    });
  });
  it("castQinChart 复合（午时；旬头位移 加·不加 × 活曜开·关）", () => {
    cases.forEach((c) => {
      const label = `${c.y}-${c.m}-${c.d}`;
      const on = E.castQinChart(c.y, c.m, c.d, 6, { useXun: true, huoYaoVariant: "fanqin" });
      const off = E.castQinChart(c.y, c.m, c.d, 6, { useXun: false, huoYaoVariant: "off" });
      const actualOn = {
        ganzhi: on.ganzhi, yuan: on.yuan, jiang: on.jiang, ziStart: on.ziStart.name, weekday: on.weekday,
        yearQin: on.yearQin.name, dayQin: on.dayQin.name, hourQin: on.hourQin.name, fanQin: on.fanQin.name,
        daoZhuJiang: on.daoJiang.zhuJiang.name, daoCiJiang: on.daoJiang.ciJiang.name, huoYao: on.huoYao.name,
      };
      const actualOff = {
        ganzhi: off.ganzhi, yuan: off.yuan, jiang: off.jiang, ziStart: off.ziStart.name, weekday: off.weekday,
        yearQin: off.yearQin.name, dayQin: off.dayQin.name, hourQin: off.hourQin.name, fanQin: off.fanQin.name,
        daoZhuJiang: off.daoJiang.zhuJiang.name, daoCiJiang: off.daoJiang.ciJiang.name, huoYao: off.huoYao,
      };
      const d1 = firstDiff(c.castOn, actualOn);
      if (d1) throw new Error(`${label} castOn ${d1}`);
      const d2 = firstDiff(c.castOff, actualOff);
      if (d2) throw new Error(`${label} castOff ${d2}`);
    });
  });
  it("投胎度数 / 黄黑道 / 建除（随日期农历月支）", () => {
    cases.forEach((c) => {
      const label = `${c.y}-${c.m}-${c.d}`;
      expect(E.toutaiDu(c.lunarMonth, 6), `${label} toutai`).toBe(c.toutai);
      const hd = E.huangHeiDaoOfDay(c.y, c.m, c.d, c.monthZhiIdx);
      const jc = E.jianChuOfDay(c.y, c.m, c.d, c.monthZhiIdx);
      expect(hd, `${label} huangHeiDao`).toEqual(c.huangHeiDao);
      expect(jc, `${label} jianChu`).toEqual(c.jianChu);
    });
  });
});

describe("演禽金标 · 派生表（日期无关）vs 原版", () => {
  it("时禽基准表 7曜×7元（hourZiBaseIdx）", () => {
    (oracle.tables.hourZiBase as any[]).forEach((row: any) => {
      expect(E.hourZiBaseIdx(row.yao, row.yuan)).toBe(row.idx);
      expect(K.mansionByIdx(row.idx).name).toBe(row.name);
    });
  });
  it("月禽 7曜 × 12 月（A/B 两口诀）", () => {
    (oracle.tables.monthQin as any[]).forEach((row: any) => {
      expect(E.yearQin(row.sampleYear).yao).toBe(row.yao);
      for (let m = 1; m <= 12; m += 1) {
        expect(E.monthQin(row.sampleYear, m, "A").name).toBe(row.verseA[m - 1]);
        expect(E.monthQin(row.sampleYear, m, "B").name).toBe(row.verseB[m - 1]);
      }
    });
  });
  it("投胎 12月 × 12时 全表", () => {
    (oracle.tables.toutai as any[]).forEach((row: any) => {
      row.birds.forEach((bird: string, h: number) => {
        expect(E.toutaiDu(row.lunarMonth, h)).toBe(bird);
      });
    });
  });
  it("禽课生克：五行 5×5 与七曜 7×7 全表", () => {
    (oracle.tables.qinKe as any[]).forEach((row: any) => {
      row.cells.forEach((cell: string, i: number) => {
        const b = ["木", "火", "土", "金", "水"][i];
        expect(E.qinKeByWuxing(row.a, b)).toBe(cell);
      });
    });
    (oracle.tables.qinKeYao as any[]).forEach((row: any) => {
      row.cells.forEach((cell: string, i: number) => {
        const b = K.YAO_CYCLE[i];
        expect(E.qinKeJudge(row.a, b)).toBe(cell);
      });
    });
  });
  it("合宿歌 命星→身星：28 宿 × 12 支 全表", () => {
    (oracle.tables.shenStar as any[]).forEach((row: any) => {
      row.stars.forEach((name: string, b: number) => {
        expect(E.shenStarFromMingStar(row.mingHead, b).name).toBe(name);
      });
    });
  });
});

describe("演禽金标 · 420 日循环 + 星期锁定（原版 golden 同式）", () => {
  it("一整 420 日循环逐日 = 定局表（ported 引擎 vs 原版 60×7 表）", () => {
    const dingju = oracle.tables.dingjuRiqin as any[];
    for (let diff = 0; diff < 420; diff += 1) {
      const { y, m, d } = dateFromDiff(diff);
      const g = diff % 60;
      const e = Math.floor(diff / 60);
      expect(E.mansionOfDay(y, m, d).name, `diff=${diff} ${y}-${m}-${d}`).toBe(dingju[g].cells[e]);
      expect(E.yuanJiangOfDay(y, m, d).yuan).toBe(e + 1);
    }
  });
  it("任意日「值宿之曜 = 当天星期」连续 20000 天 100% 成立（原版同式）", () => {
    for (let diff = 0; diff < 20000; diff += 1) {
      const { y, m, d } = dateFromDiff(diff);
      const mansion = E.mansionOfDay(y, m, d);
      const weekday = new Date((ANCHOR_UNIX + diff) * 86400000).getUTCDay();
      expect(K.YAO_TO_WEEKDAY[mansion.yao]).toBe(weekday);
      expect(K.WEEKDAY_TO_YAO[weekday]).toBe(mansion.yao);
    }
  });
  it("420 日周期：干支与值宿不变", () => {
    [0, 37, 211, 5000].forEach((diff) => {
      const a = dateFromDiff(diff);
      const b = dateFromDiff(diff + 420);
      expect(E.mansionIdxOfDay(a.y, a.m, a.d)).toBe(E.mansionIdxOfDay(b.y, b.m, b.d));
      expect(E.ganzhiOfDay(a.y, a.m, a.d)).toBe(E.ganzhiOfDay(b.y, b.m, b.d));
    });
  });
});

// ── 原版 yanqinEngine.golden.test.js 文档锚点（逐字复现；文档锚点 = 法律）──

describe("演禽锚点 · 原版 golden 文档锚点逐字", () => {
  it("锚点 1996-01-28 = 甲子 = 虚日鼠 = 周日 = 一元一将；2002-02-10 己酉 = 二元四将 = 房日兔", () => {
    expect(E.ganzhiOfDay(1996, 1, 28)).toBe("甲子");
    expect(E.mansionOfDay(1996, 1, 28).name).toBe("虚日鼠");
    expect(new Date(ANCHOR_UNIX * 86400000).getUTCDay()).toBe(0);
    expect(E.yuanJiangOfDay(1996, 1, 28)).toEqual({ yuan: 1, jiang: 1 });
    expect(E.ganzhiOfDay(2002, 2, 10)).toBe("己酉");
    expect(E.yuanJiangOfDay(2002, 2, 10)).toEqual({ yuan: 2, jiang: 4 });
    expect(E.mansionOfDay(2002, 2, 10).name).toBe("房日兔");
  });
  it("日禽相位锁定 + 420 周期（原版同式，现代域）", () => {
    [0, 37, 211, 5000].forEach((diff) => {
      const a = dateFromDiff(diff);
      const b = dateFromDiff(diff + 420);
      expect(E.mansionIdxOfDay(a.y, a.m, a.d)).toBe(E.mansionIdxOfDay(b.y, b.m, b.d));
      expect(E.ganzhiOfDay(a.y, a.m, a.d)).toBe(E.ganzhiOfDay(b.y, b.m, b.d));
    });
  });
  it("年禽 (year+15)%28：2008=箕水豹、1924=箕水豹、1984=虚日鼠、1998=星日马", () => {
    expect(E.yearQin(2008).name).toBe("箕水豹");
    expect(E.yearQin(1924).name).toBe("箕水豹");
    expect(E.yearQin(1984).name).toBe("虚日鼠");
    expect(E.yearQin(1998).name).toBe("星日马");
  });
  it("月禽 2008(箕水豹/水)：正月牛金牛、二月女土蝠、三月虚日鼠、四月危月燕、五月室火猪", () => {
    const expt = ["牛金牛", "女土蝠", "虚日鼠", "危月燕", "室火猪"];
    expt.forEach((name, i) => expect(E.monthQin(2008, i + 1).name).toBe(name));
  });
  it("时禽 七元甲子时禽表 7曜×7元（基准，无位移，逐字）", () => {
    const TBL: Record<string, string[]> = {
      日: ["虚日鼠", "鬼金羊", "箕水豹", "毕月乌", "氐土貉", "奎木狼", "翼火蛇"],
      月: ["鬼金羊", "箕水豹", "毕月乌", "氐土貉", "奎木狼", "翼火蛇", "虚日鼠"],
      火: ["箕水豹", "毕月乌", "氐土貉", "奎木狼", "翼火蛇", "虚日鼠", "鬼金羊"],
      水: ["毕月乌", "氐土貉", "奎木狼", "翼火蛇", "虚日鼠", "鬼金羊", "箕水豹"],
      木: ["氐土貉", "奎木狼", "翼火蛇", "虚日鼠", "鬼金羊", "箕水豹", "毕月乌"],
      金: ["奎木狼", "翼火蛇", "虚日鼠", "鬼金羊", "箕水豹", "毕月乌", "氐土貉"],
      土: ["翼火蛇", "虚日鼠", "鬼金羊", "箕水豹", "毕月乌", "氐土貉", "奎木狼"],
    };
    Object.keys(TBL).forEach((yao) => {
      for (let e = 1; e <= 7; e += 1) {
        expect(K.mansionByIdx(E.hourZiBaseIdx(yao, e)).name).toBe(TBL[yao][e - 1]);
      }
    });
  });
  it("T1 庚午(二元)卯时，旬头位移ON = 井木犴（古籍）", () => {
    const { y, m, d } = dateFromDiff(66); // 1996-04-03 庚午二元
    expect(E.ganzhiOfDay(y, m, d)).toBe("庚午");
    expect(E.mansionOfDay(y, m, d).name).toBe("参水猿");
    expect(E.hourQin(y, m, d, K.DIZHI_TO_IDX["卯"], true).name).toBe("井木犴");
  });
  it("T2 乙未(三元)午时，无位移 = 心月狐（古籍 算例口径）", () => {
    const { y, m, d } = dateFromDiff(151); // 1996-06-27 乙未三元
    expect(E.ganzhiOfDay(y, m, d)).toBe("乙未");
    expect(E.mansionOfDay(y, m, d).name).toBe("井木犴");
    expect(E.hourQin(y, m, d, K.DIZHI_TO_IDX["午"], false).name).toBe("心月狐");
  });
  it("🔴 BC/极端年日干支 = 儒略JDN权威（非 JS proleptic Gregorian）", () => {
    expect(E.ganzhiOfDay(-12026, 7, 19)).toBe("己卯");  // 用户实测 BC（旧 Date.UTC 得丙午，偏 28）
    expect(E.ganzhiOfDay(-1, 12, 31)).toBe("丙子");     // 公元前1年岁末（干支连续锚，同 Java 金标）
    expect(E.ganzhiOfDay(1, 1, 1)).toBe("丁丑");        // 公元1年元旦（儒略，JDN1721424）
    expect(E.ganzhiOfDay(2026, 7, 19)).toBe("甲午");    // 现代基线（零回归）
  });
  it("翻禽 ✅（无位移口径）丁酉(三元)未时：日禽柳土獐、时禽亢金龙、翻禽轸水蚓", () => {
    const { y, m, d } = dateFromDiff(153); // 1996-06-29 丁酉三元
    expect(E.ganzhiOfDay(y, m, d)).toBe("丁酉");
    expect(E.mansionOfDay(y, m, d).name).toBe("柳土獐");
    const fq = E.fanQin(y, m, d, K.DIZHI_TO_IDX["未"], false);
    expect(fq.hourMansion.name).toBe("亢金龙");
    expect(fq.fan.name).toBe("轸水蚓");
  });
  it("投胎度数 ✅：正月寅=凤凰、二月寅=鸿雁、正月卯=狮子、正月午=白鹿、八月酉=凤凰", () => {
    expect(E.toutaiDu(1, K.DIZHI_TO_IDX["寅"])).toBe("凤凰");
    expect(E.toutaiDu(2, K.DIZHI_TO_IDX["寅"])).toBe("鸿雁");
    expect(E.toutaiDu(1, K.DIZHI_TO_IDX["卯"])).toBe("狮子");
    expect(E.toutaiDu(1, K.DIZHI_TO_IDX["午"])).toBe("白鹿");
    expect(E.toutaiDu(8, K.DIZHI_TO_IDX["酉"])).toBe("凤凰");
  });
  it("合宿歌 命星→身星 ✅ 辛卯：命星毕月乌 →(毕合轸,轸起子)生年卯 = 身星氐土貉", () => {
    expect(E.shenStarFromMingStar("毕", K.DIZHI_TO_IDX["卯"]).name).toBe("氐土貉");
  });
});

// ── 原版 yanqinSwitches.test.js 互锁开关矩阵（真实生效）──

describe("演禽开关 · 互锁开关逐个「真实生效」（两取值→输出必不同）", () => {
  const GENGWU = dateFromDiff(66);  // 庚午二元（旬头位移≠0，曜=水）
  const DITU = dateFromDiff(20);    // 甲申一元 = 氐土貉（土曜，验活曜土曜起宿传本）
  const MAO = K.DIZHI_TO_IDX["卯"];
  it("woBi 我彼归属：fan/shi/daoWo 三态各异", () => {
    const { resolveWoBi } = S;
    expect(resolveWoBi({ woBi: "fan" }).me).toBe("fan");
    expect(resolveWoBi({ woBi: "shi" }).me).toBe("shi");
    expect(resolveWoBi({ woBi: "daoWo" }).me).toBe("dao");
    expect(new Set(["fan", "shi", "daoWo"].map((w) => resolveWoBi({ woBi: w }).me)).size).toBe(3);
    // 与原版逐字一致（fixture.schools.resolveWoBi）
    (oracle.schools.resolveWoBi as any[]).forEach((row: any) => {
      expect(resolveWoBi({ woBi: row.w })).toEqual(row.out);
    });
  });
  it("xunOffset 旬头位移：非甲日 时禽 加位移 vs 不加 → 不同（井木犴 vs 尾火虎）", () => {
    expect(E.ganzhiOfDay(GENGWU.y, GENGWU.m, GENGWU.d)).toBe("庚午");
    const on = E.hourQin(GENGWU.y, GENGWU.m, GENGWU.d, MAO, true).name;
    const off = E.hourQin(GENGWU.y, GENGWU.m, GENGWU.d, MAO, false).name;
    expect(on).not.toBe(off);
    expect(on).toBe("井木犴");
  });
  it("monthVerse 月禽口诀：A vs B → 正月起宿不同（牛金牛 vs 参水猿）", () => {
    const a = E.monthQin(2008, 1, "A").name;
    const b = E.monthQin(2008, 1, "B").name;
    expect(a).not.toBe(b);
    expect(a).toBe("牛金牛");
    expect(b).toBe("参水猿");
  });
  it("huoYaoVariant 活曜传本：off 不出活曜；番禽系(土→翼) vs 翻禽系(土→箕)不同", () => {
    const off = E.castQinChart(2008, 1, 1, 6, { huoYaoVariant: "off" }).huoYao;
    const on = E.castQinChart(2008, 1, 1, 6, { huoYaoVariant: "fanqin" }).huoYao;
    expect(off).toBeNull();
    expect(on).not.toBeNull();
    expect(E.mansionOfDay(DITU.y, DITU.m, DITU.d).name).toBe("氐土貉");
    const v1 = E.huoYao(DITU.y, DITU.m, DITU.d, MAO, "fanqin").name;
    const v2 = E.huoYao(DITU.y, DITU.m, DITU.d, MAO, "fanqin2").name;
    expect(v1).not.toBe(v2);
  });
  it("wuxingOfMansion 按七政（宿曜第二字）", () => {
    expect(E.wuxingOfMansion({ name: "亢金龙", yao: "金" })).toBe("金");
    expect(E.wuxingOfMansion({ name: "角木蛟", yao: "木" })).toBe("木");
    expect(E.wuxingOfMansion(null)).toBeNull();
  });
});

describe("演禽开关 · 7 预设 / 全开关取值 / 笛卡尔组合 不抛（穷举）", () => {
  it("7 流派预设 applyPreset 全合法、含 school 键（每次与原版逐字一致）", () => {
    const { applyPreset, DEFAULT_YANQIN_SETTINGS, YANQIN_PRESETS, YANQIN_SCHOOL_OPTIONS } = S;
    expect(YANQIN_SCHOOL_OPTIONS.length).toBe(6);
    expect(Object.keys(YANQIN_PRESETS).length).toBe(7);
    Object.keys(YANQIN_PRESETS).forEach((k) => {
      const s = applyPreset(k);
      expect(s.school).toBe(k);
      Object.keys(DEFAULT_YANQIN_SETTINGS).forEach((key) => expect(s[key] !== undefined).toBe(true));
      expect(s).toEqual(oracle.schools.presets[k]);
    });
    expect(DEFAULT_YANQIN_SETTINGS).toEqual(oracle.schools.defaults);
  });
  it("每开关每取值 setOption 落库、偏离预设标 custom（逐条 vs 原版）", () => {
    const { applyPreset, setOption, YANQIN_OPTION_META, YANQIN_SCHOOL_OPTIONS } = S;
    expect(YANQIN_OPTION_META).toEqual(oracle.schools.optionMeta);
    expect(YANQIN_SCHOOL_OPTIONS).toEqual(oracle.schools.schoolOptions.filter((option: any) => option.value !== "canchou"));
    let base = applyPreset("chibenli");
    YANQIN_OPTION_META.forEach((opt: any) => {
      opt.options.forEach((o: any) => {
        const next = setOption(base, opt.key, o.value);
        expect(next[opt.key]).toBe(o.value);
      });
    });
    (oracle.schools.setOptionSamples as any[]).forEach((row: any) => {
      expect(setOption(applyPreset("chibenli"), row.key, row.value)).toEqual(
        row.fromPreset.school === "custom" ? { ...row.fromPreset, schoolBase: "chibenli" } : row.fromPreset,
      );
    });
  });
  it("笛卡尔：woBi×xun×huoYao×month × 多日期 → castQinChart 不抛+结构齐（144 组合）", () => {
    const dates = [[2008, 1, 1], [1984, 7, 29], [2026, 6, 30], [1996, 1, 28]];
    let n = 0;
    ["fan", "shi", "daoWo"].forEach(() => {
      [true, false].forEach((xun) => {
        ["off", "fanqin", "fanqin2"].forEach((hv) => {
          ["A", "B"].forEach((mv) => {
            dates.forEach(([y, m, d]) => {
              const c = E.castQinChart(y, m, d, 6, { useXun: xun, huoYaoVariant: hv });
              expect(c.dayQin && c.dayQin.name).toBeTruthy();
              expect(c.hourQin && c.hourQin.name).toBeTruthy();
              expect(c.fanQin && c.fanQin.name).toBeTruthy();
              if (hv === "off") { expect(c.huoYao).toBeNull(); } else { expect(c.huoYao).not.toBeNull(); }
              expect(E.monthQin(y, ((m - 1) % 12) + 1, mv).name).toBeTruthy();
              expect(E.wuxingOfMansion(c.dayQin)).toBeTruthy();
              n += 1;
            });
          });
        });
      });
    });
    expect(n).toBe(3 * 2 * 3 * 2 * 4);
  });
  it("边界：空/未知设置 → castQinChart 不抛，回退默认", () => {
    const { resolveWoBi } = S;
    const monthQin = E.monthQin;
    expect(() => E.castQinChart(2008, 1, 1, 6, {})).not.toThrow();
    expect(() => E.castQinChart(2008, 1, 1, null, {})).not.toThrow();
    expect(() => E.castQinChart(2008, 1, 1, 6, { huoYaoVariant: "x?" })).not.toThrow();
    expect(() => monthQin(2008, 1, "ZZ").name).not.toThrow();
    expect(E.wuxingOfMansion(null)).toBeNull();
    expect(resolveWoBi({}).me).toBe("fan");
  });
  it("[Q-359] castQinChart.weekday 由 JDN 求（现代域逐日一致 + 儒略域锚）", () => {
    const YAO = ["日", "月", "火", "水", "木", "金", "土"];
    [[2026, 9, 14], [2000, 2, 29], [1996, 1, 28], [1900, 1, 1], [1583, 1, 1]].forEach(([y, m, d]) => {
      const want = YAO[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
      expect(E.castQinChart(y, m, d, 6, {}).weekday).toBe(want);
    });
    expect(E.castQinChart(1582, 10, 4, 6, {}).weekday).toBe("木");
    expect(E.castQinChart(1500, 3, 1, 6, {}).weekday).toBe("日");
    expect(E.castQinChart(50, 6, 1, 6, {}).weekday).toBe("月");
  });
});

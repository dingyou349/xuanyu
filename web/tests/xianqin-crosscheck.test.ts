import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import migrations from "./fixtures/eastern-v3132-source-updates.json";
import { restoreHistoricalSource } from "./helpers/restoreHistoricalSource";
import { restoreProjectDisplaySource } from "./helpers/restoreProjectDisplaySource";

/**
 * 演禽（万化仙禽 / xianqin）· vendored 逐字随包证据 + 原版 crossCheck 基准复现。
 *
 * ① vendored 校验：web/src/platform/yanqin/*.js 还原登记的版本及显示适配后与原版 astrostudyui 逐字一致——零算法变更文件
 *    sha256 直接相等；有声明变更（import 路径）的文件按 fixture 记录的 normalizations 逆向回放
 *    后 sha256 相等（变更逐条可逆、可审计）。
 * ② 原版 components/yanqin/__tests__/yanqinCrossCheck.test.js 的全部断言逐字复现
 *    （简繁字序 / 合宿 14 对 / 三十六禽 / 讹字归一 / 十二宫字位 / 黄黑道建除 / 数据完整性 /
 *    定局表生成器 / 汪绂五行 / 拆字 / 宿曜三九）。
 */
const oracle: any = JSON.parse(
  readFileSync(path.resolve(process.cwd(), "tests/fixtures/yanqin-oracle.json"), "utf8"),
);
const PORTED_DIR = path.resolve(process.cwd(), "src/platform/yanqin");

import * as E from "../src/platform/yanqin/yanqinEngine.js";
import * as K from "../src/platform/yanqin/yanqinConst.js";
import * as C from "../src/platform/yanqin/chaiziEngine.js";
import * as X from "../src/platform/yanqin/xiuyaoEngine.js";
import * as D from "../src/platform/yanqin/yanqinData.js";

const sha256hex = (buf: Buffer | string) => createHash("sha256").update(buf).digest("hex");
const occurrences = (text: string, needle: string) => {
  if (!needle) return 0;
  let n = 0;
  let at = text.indexOf(needle);
  while (at >= 0) { n += 1; at = text.indexOf(needle, at + needle.length); }
  return n;
};

describe("演禽 · vendored 逐字随包（sha256 + 声明变更可逆回放）", () => {
  const files = Object.entries(oracle.meta.files as Record<string, any>);
  it("fixture 登记 ≥9 件（8 引擎件 + lunarDomainGuard）", () => {
    expect(files.length).toBeGreaterThanOrEqual(9);
  });
  files.forEach(([name, meta]) => {
    it(`${name} 逆向回放 → 原版 sha256 相等`, () => {
      if (name === "lunarDomainGuard.js") {
        const shim = readFileSync(path.join(PORTED_DIR, name), "utf8").replace(/\r\n/g, "\n");
        expect(shim, `${name} 必须为规范重导出 shim`).toBe('export * from "../zeri/lunarDomainGuard.js";\n');
        const canonical = path.resolve(PORTED_DIR, "../zeri/lunarDomainGuard.js");
        const canonicalText = restoreProjectDisplaySource(readFileSync(canonical), canonical).toString("utf8");
        const markAt = canonicalText.indexOf("vendored-body-begin ──");
        expect(markAt, "规范来源缺正文标记").toBeGreaterThanOrEqual(0);
        const lineEnd = canonicalText.indexOf("\n", markAt);
        const body = canonicalText.slice(lineEnd + 1);
        expect(sha256hex(Buffer.from(body, "utf8"))).toBe(meta.originalSha256);
        return;
      }
      const bytes = restoreProjectDisplaySource(readFileSync(path.join(PORTED_DIR, name)), path.join(PORTED_DIR, name));
      const migration = name === "yanqinSchools.js" ? migrations.files["web/src/platform/yanqin/yanqinSchools.js"]
        : name === "yanqinSnapshot.js" ? migrations.files["web/src/platform/yanqin/yanqinSnapshot.js"] : null;
      const text = migration ? restoreHistoricalSource(bytes, migration, name) : bytes.toString("utf8");
      // 3.13.2 变更还原后，再与历史原版金标逐字核对。
      expect(sha256hex(Buffer.from(text, "utf8"))).toBe(meta.vendoredSha256);
      let restored = text;
      (meta.normalizations as any[]).forEach((op: any, i: number) => {
        expect(op.op).toBe("sub");
        const n = occurrences(restored, op.to);
        expect(n, `${name} 逆向 op#${i}: 期望 ${op.count} 处 ${op.to}，实得 ${n}`).toBe(op.count);
        restored = restored.split(op.to).join(op.from);
      });
      expect(sha256hex(Buffer.from(restored, "utf8"))).toBe(meta.originalSha256);
    });
  });
  it("变更面登记：仅 yanqinStore（safeStorage 路径）与 yanqinSnapshot（lunarDomainGuard 路径）有 1 处 import 归一", () => {
    const withOps = files.filter(([, m]: [string, any]) => m.normalizations.length > 0).map(([n]) => n).sort();
    expect(withOps).toEqual(["yanqinSnapshot.js", "yanqinStore.js"]);
    files.forEach(([name, m]: [string, any]) => {
      if (m.normalizations.length === 0) expect(m.vendoredSha256).toBe(m.originalSha256);
    });
  });
});

// ── 原版 crossCheck（WP-0b / WP-2 / WP-3 / WP-6 / WP-10 / WP-5·7·8 / WP-11 / WP-17 / WP-20 / WP-21）──

// 后端繁体 28 宿（镜像 chinstar.py QIN_NAMES，idx 顺序）；改后端字序须同步改此镜像→红灯提醒双改。
const BACKEND_QIN_NAMES = [
  "角木蛟", "亢金龍", "氐土貉", "房日兔", "心月狐", "尾火虎", "箕水豹",
  "斗木獬", "牛金牛", "女土蝠", "虛日鼠", "危月燕", "室火豬", "壁水貐",
  "奎木狼", "婁金狗", "胃土雉", "昴日雞", "畢月烏", "觜火猴", "參水猿",
  "井木犴", "鬼金羊", "柳土獐", "星日馬", "張月鹿", "翼火蛇", "軫水蚓",
];
const HEAD_S2T: Record<string, string> = { 虚: "虛", 娄: "婁", 毕: "畢", 参: "參", 张: "張", 轸: "軫" };
const headT = (s: string) => HEAD_S2T[s] || s;

describe("演禽 · 简繁双表字序一致（WP-0b 交叉校验）", () => {
  it("两表皆 28 宿、同长", () => {
    expect(K.MANSIONS.length).toBe(28);
    expect(BACKEND_QIN_NAMES.length).toBe(28);
  });
  it("逐宿字序对齐：曜字（第二字）简繁同形 → 必逐位相等", () => {
    K.MANSIONS.forEach((m: any, i: number) => {
      expect(m.name[1]).toBe(BACKEND_QIN_NAMES[i][1]);
    });
  });
  it("逐宿字序对齐：宿名首字 简→繁 映射逐位相等", () => {
    K.MANSIONS.forEach((m: any, i: number) => {
      expect(headT(m.name[0])).toBe(BACKEND_QIN_NAMES[i][0]);
    });
  });
  it("七曜循环恒为「木金土日月火水」（两表共有铁律）", () => {
    const CYCLE = ["木", "金", "土", "日", "月", "火", "水"];
    K.MANSIONS.forEach((m: any, i: number) => { expect(m.yao).toBe(CYCLE[i % 7]); });
  });
});

describe("演禽 · 合宿 12/14 差异固化（WP-0b 待核）", () => {
  const BACKEND_PAIRING_HEADS = [
    ["角", "昴"], ["亢", "胃"], ["氐", "娄"], ["房", "奎"], ["心", "壁"], ["室", "尾"],
    ["箕", "危"], ["斗", "虚"], ["牛", "女"], ["毕", "轸"], ["星", "井"], ["柳", "鬼"],
  ];
  it("系统B 合宿 14 对（地支六合，全 28 宿配对）", () => {
    expect(K.HESU_PAIRS.length).toBe(14);
    const covered = new Set<string>();
    K.HESU_PAIRS.forEach(([a, b]: string[]) => { covered.add(a); covered.add(b); });
    expect(covered.size).toBe(28);
  });
  it("系统A 后端 12 对，较系统B 缺【参—张】【觜—翼】（待核，非本期改）", () => {
    expect(BACKEND_PAIRING_HEADS.length).toBe(12);
    const backendHeads = new Set<string>();
    BACKEND_PAIRING_HEADS.forEach(([a, b]) => { backendHeads.add(a); backendHeads.add(b); });
    const front = new Set<string>();
    K.HESU_PAIRS.forEach(([a, b]: string[]) => { front.add(a); front.add(b); });
    const missing = [...front].filter((h) => !backendHeads.has(h)).sort();
    expect(missing).toEqual(["参", "张", "翼", "觜"].sort());
  });
});

describe("演禽 · 三十六禽 golden（WP-2 古籍）", () => {
  it("12 支各 3 禽（旦/中/暮）", () => {
    const keys = Object.keys(K.THIRTYSIX_QIN);
    expect(keys.length).toBe(12);
    keys.forEach((k: string) => {
      const e = K.THIRTYSIX_QIN[k];
      expect(typeof e.dan).toBe("string");
      expect(typeof e.zhong).toBe("string");
      expect(typeof e.mu).toBe("string");
    });
  });
  it("生肖轮位：四正在仲、四季在旦、四孟在暮（古籍分布）", () => {
    const SX: Record<string, string> = { 子: "鼠", 丑: "牛", 寅: "虎", 卯: "兔", 辰: "龙", 巳: "蛇", 午: "马", 未: "羊", 申: "猴", 酉: "鸡", 戌: "狗", 亥: "猪" };
    ["子", "午", "卯", "酉"].forEach((z) => expect(K.THIRTYSIX_QIN[z].zhong).toBe(SX[z]));
    ["丑", "辰", "未", "戌"].forEach((z) => expect(K.THIRTYSIX_QIN[z].dan).toBe(SX[z]));
    ["寅", "巳", "申", "亥"].forEach((z) => expect(K.THIRTYSIX_QIN[z].mu).toBe(SX[z]));
  });
  it("锚点逐字：子=燕鼠伏翼、巳=鳝蚯蚓蛇、亥=豕貐猪", () => {
    expect(K.THIRTYSIX_QIN["子"]).toEqual({ dan: "燕", zhong: "鼠", mu: "伏翼" });
    expect(K.THIRTYSIX_QIN["巳"]).toEqual({ dan: "鳝", zhong: "蚯蚓", mu: "蛇" });
    expect(K.THIRTYSIX_QIN["亥"]).toEqual({ dan: "豕", zhong: "貐", mu: "猪" });
  });
});

describe("演禽 · 讹字归一 golden（WP-3 古籍附录B）", () => {
  const CASES: Array<[string, string]> = [
    ["氐土骆", "氐土貉"], ["氐土络", "氐土貉"], ["氏土狢", "氐土貉"],
    ["牛金羊", "牛金牛"], ["昂日鸡", "昴日鸡"], ["毕月鸟", "毕月乌"],
    ["枊土獐", "柳土獐"], ["栁土獐", "柳土獐"], ["嘴火猴", "觜火猴"],
    ["井木豻", "井木犴"], ["井木干", "井木犴"], ["斗木蟹", "斗木獬"],
    ["壁水㺄", "壁水貐"], ["壁水狳", "壁水貐"], ["房日兎", "房日兔"], ["翌火蛇", "翼火蛇"],
  ];
  it("讹字全名 → 标准全名", () => {
    CASES.forEach(([raw, std]) => {
      const r = K.normalizeMansion(raw);
      expect(r && r.name).toBe(std);
    });
  });
  it("🔴 鬼金羊 是定名不可误归一（与“牛金羊”讹字区分）", () => {
    expect(K.normalizeMansion("鬼金羊").name).toBe("鬼金羊");
  });
  it("标准全名直通 / 单字首字 / 繁体首字桥", () => {
    expect(K.normalizeMansion("角木蛟").name).toBe("角木蛟");
    expect(K.normalizeMansion("虚").name).toBe("虚日鼠");
    expect(K.normalizeMansion("虛").name).toBe("虚日鼠");
    expect(K.normalizeMansion("昂").name).toBe("昴日鸡");
    expect(K.normalizeMansion("无此宿")).toBeNull();
  });
  it("金标全集（fixture.tables.normalizeMansion）：移植结果与原版逐条一致", () => {
    (oracle.tables.normalizeMansion as any[]).forEach((row: any, i: number) => {
      const got = K.normalizeMansion(row.raw);
      const norm = got ? { idx: got.idx, name: got.name } : null;
      expect(norm, `case#${i} raw=${JSON.stringify(row.raw)}`).toEqual(row.got);
    });
  });
});

describe("演禽 · 十二宫字位 golden（WP-6 古籍）", () => {
  it("12 字位「贵劫文伤印权孤福寿空暗刑」+ 六吉六凶", () => {
    expect(K.YANQIN_12GONG_ZIWEI.map((x: any) => x.zi).join("")).toBe("贵劫文伤印权孤福寿空暗刑");
    const ji = K.YANQIN_12GONG_ZIWEI.filter((x: any) => x.ji).map((x: any) => x.zi);
    const xiong = K.YANQIN_12GONG_ZIWEI.filter((x: any) => !x.ji).map((x: any) => x.zi);
    expect(ji.sort()).toEqual(["贵", "文", "印", "权", "福", "寿"].sort());
    expect(xiong.sort()).toEqual(["劫", "伤", "孤", "空", "暗", "刑"].sort());
    expect(K.ziweiByPos(0).zi).toBe("贵");
    expect(K.ziweiByPos(13).zi).toBe("劫");
  });
  it("金标 -25..25 环绕（fixture.tables.ziweiByPos）", () => {
    (oracle.tables.ziweiByPos as any[]).forEach((row: any) => {
      expect(K.ziweiByPos(row.pos)).toEqual({ zi: row.zi, ji: row.ji });
    });
  });
});

describe("演禽 · 黄黑道/建除 golden（WP-10 古籍·可算）", () => {
  it("建除：月建位起「建」顺数（正月寅→寅日建/卯除/丑闭）", () => {
    expect(E.jianChu(2, 2).shen).toBe("建");
    expect(E.jianChu(2, 3).shen).toBe("除");
    expect(E.jianChu(2, 1).shen).toBe("闭");
    expect(K.JIANCHU_12.join("")).toBe("建除满平定执破危成收开闭");
  });
  it("黄黑道：正月（寅）青龙在子=黄道吉；寅日=天刑黑道", () => {
    const c = E.huangHeiDao(2, 0);
    expect(c.shen).toBe("青龙");
    expect(c.huang).toBe(true);
    const x = E.huangHeiDao(2, 2);
    expect(x.shen).toBe("天刑");
    expect(x.huang).toBe(false);
    expect(K.HUANGDAO_12SHEN.length).toBe(12);
  });
  it("12×12 全表 vs 原版（fixture.tables.huangHeiDao / jianChu）", () => {
    (oracle.tables.huangHeiDao as any[]).forEach((row: any) => {
      row.cells.forEach((cell: any, dz: number) => {
        expect(E.huangHeiDao(row.monthZhiIdx, dz)).toEqual(cell);
      });
    });
    (oracle.tables.jianChu as any[]).forEach((row: any) => {
      row.cells.forEach((cell: any, dz: number) => {
        expect(E.jianChu(row.monthZhiIdx, dz)).toEqual(cell);
      });
    });
  });
});

describe("演禽 · 古籍语料 + 克应/分类占（WP-5/7/8 数据完整性 + 原版数据 vs 逐字随包件）", () => {
  it("吞啖诀十二支位 12 支齐 + 三十六禽喜好 12 支各化境+3禽", () => {
    expect(Object.keys(D.TUNDAN_JUE_12ZHI).length).toBe(12);
    expect(Object.keys(D.THIRTYSIX_XIHAO).length).toBe(12);
    Object.values(D.THIRTYSIX_XIHAO).forEach((e: any) => {
      expect(typeof e.place).toBe("string");
      expect(e.qin.length).toBe(3);
    });
  });
  it("克应妙诀 18 宿坐实（至毕）+ 后10宿待校清单", () => {
    expect(Object.keys(D.KEYING_MIAOJUE).length).toBe(18);
    expect(D.KEYING_MIAOJUE["角"]).toContain("雷鸣");
    expect(D.KEYING_MIAOJUE["毕"]).toContain("轻风");
    expect(D.KEYING_PENDING).toEqual(["昴", "觜", "参", "井", "鬼", "柳", "星", "张", "翼", "轸"]);
    D.KEYING_PENDING.forEach((h: string) => expect(D.KEYING_MIAOJUE[h]).toBeUndefined());
  });
  it("分类占补 地理/寇盗/远行/追逃 4 类（pending 待校标记）", () => {
    const keys = D.FENLEI_ZHAN.map((x: any) => x.key);
    ["dili", "koudao", "yuanxing", "zhuitao"].forEach((k) => expect(keys).toContain(k));
    D.FENLEI_ZHAN.filter((x: any) => ["dili", "koudao", "yuanxing", "zhuitao"].includes(x.key))
      .forEach((x: any) => { expect(x.pending).toBe(true); expect(x.text).toContain("待校"); });
  });
  it("数据面全量 vs 原版金标（zhiri 28 宿/sishi/suobo/tundan/xihao/zongze 逐项）", () => {
    const d = oracle.data;
    expect(D.ZHIRI_JIXIONG.length).toBe(d.zhiriCount);
    expect(D.ZHIRI_JIXIONG.map((x: any) => ({ head: x.head, nature: x.nature, yi: x.yi, ji: x.ji }))).toEqual(d.zhiriHeads);
    expect(D.SISHI_COLS).toEqual(d.sishiCols);
    expect(D.SISHI_YIJI).toEqual(d.sishi);
    expect(D.SUOBO_POSITIONS).toEqual(d.suoboPositions);
    expect(Object.keys(D.SUOBO_DETAIL)).toEqual(d.suoboKeys);
    expect(D.QIZHENG_CHANGSHENG).toEqual(d.qizhengChangsheng);
    expect(D.TUNDAN_GE).toEqual(d.tundanGe);
    expect(D.TUNDAN_JUE_12ZHI).toEqual(d.tundanJue12Zhi);
    expect(D.THIRTYSIX_XIHAO).toEqual(d.thirtysixXihao);
    expect(D.FENLEI_ZHAN.map((x: any) => x.key)).toEqual(d.fenleiKeys);
    expect(Object.keys(D.KEYING_MIAOJUE)).toEqual(d.keyingKeys);
    expect(D.KEYING_PENDING).toEqual(d.keyingPending);
    expect(D.ZHANDUAN_ZONGZE).toBe(d.zhanduanZongze);
    expect(D.ANJIN_FUDUAN_NOTE).toBe(d.anjinNote);
    expect(D.LIU_E_QIN_CANDIDATE).toEqual(d.liuEQin);
  });
});

describe("演禽 · 定局表生成器 golden（WP-11 古籍·零新算法）", () => {
  it("日禽 60×7：甲子行=虚奎毕鬼翼氐箕、乙丑一元=危月燕、己酉二元=房日兔", () => {
    const ri = E.dingjuRiqin();
    expect(ri.length).toBe(60);
    expect(ri[0].ganzhi).toBe("甲子");
    expect(ri[0].cells).toEqual(["虚日鼠", "奎木狼", "毕月乌", "鬼金羊", "翼火蛇", "氐土貉", "箕水豹"]);
    expect(ri[1].cells[0]).toBe("危月燕");
    expect(ri.find((r: any) => r.ganzhi === "己酉").cells[1]).toBe("房日兔");
  });
  it("月禽 7×12：水曜正月=牛金牛、日曜正月=角木蛟", () => {
    const yue = E.dingjuYueqin("A");
    expect(yue.length).toBe(7);
    expect(yue.find((r: any) => r.yao === "水").cells[0]).toBe("牛金牛");
    expect(yue.find((r: any) => r.yao === "日").cells[0]).toBe("角木蛟");
  });
  it("年禽三元 1864-2043：三元甲子锚 1864氐/1924箕/1984虚、2008箕", () => {
    const n = E.dingjuNianqin(1864, 2043);
    expect(n.length).toBe(180);
    const at = (y: number) => n.find((x: any) => x.year === y).name;
    expect(at(1864)).toBe("氐土貉");
    expect(at(1924)).toBe("箕水豹");
    expect(at(1984)).toBe("虚日鼠");
    expect(at(2008)).toBe("箕水豹");
  });
  it("四季旺 seasonOfMansionHead：角春/奎冬/房夏/尾秋", () => {
    expect(E.seasonOfMansionHead("角")).toBe("春");
    expect(E.seasonOfMansionHead("奎")).toBe("冬");
    expect(E.seasonOfMansionHead("房")).toBe("夏");
    expect(E.seasonOfMansionHead("尾")).toBe("秋");
  });
  it("全表 vs 原版（dingjuRiqin / dingjuYueqin A·B / dingjuNianqin / season）", () => {
    expect(E.dingjuRiqin()).toEqual(oracle.tables.dingjuRiqin);
    expect(E.dingjuYueqin("A")).toEqual(oracle.tables.dingjuYueqinA);
    expect(E.dingjuYueqin("B")).toEqual(oracle.tables.dingjuYueqinB);
    expect(E.dingjuNianqin(1864, 2043)).toEqual(oracle.tables.dingjuNianqin);
    (oracle.tables.season as any[]).forEach((row: any) => {
      expect(E.seasonOfMansionHead(row.head)).toBe(row.season);
    });
  });
});

describe("演禽 · 汪绂五行重配 golden（WP-17）", () => {
  it("qinWuxing=wangfu：亢火/牛木 override，余宿回退七政", () => {
    const kang = K.MANSIONS.find((m: any) => m.name[0] === "亢");
    const niu = K.MANSIONS.find((m: any) => m.name[0] === "牛");
    const jiao = K.MANSIONS.find((m: any) => m.name[0] === "角");
    expect(E.wuxingOfMansion(kang)).toBe("金");
    expect(E.wuxingOfMansion(kang, "wangfu")).toBe("火");
    expect(E.wuxingOfMansion(niu, "wangfu")).toBe("木");
    expect(E.wuxingOfMansion(jiao, "wangfu")).toBe("木");
  });
  it("28 宿 × (std|wangfu) 全表 vs 原版", () => {
    (oracle.tables.wuxing as any[]).forEach((row: any) => {
      const m = K.MANSIONS.find((x: any) => x.name === row.name);
      expect(E.wuxingOfMansion(m)).toBe(row.std);
      expect(E.wuxingOfMansion(m, "wangfu")).toBe(row.wangfu);
    });
  });
});

describe("演禽 · 拆字演禽 golden（WP-20 古籍例）", () => {
  it("报数8·木字(横竖撇捺)→遇星斗木獬/流星女奎娄觜/主星觜火猴", () => {
    const r = C.chaiziChart(8, ["土", "木", "金", "火"]);
    expect(r.yuXing.name).toBe("斗木獬");
    expect(r.liuXing.map((x: any) => x.name)).toEqual(["女土蝠", "奎木狼", "娄金狗", "觜火猴"]);
    expect(r.zhuXing.name).toBe("觜火猴");
  });
  it("笔画配政 + 八门（开休生吉/死惊伤凶）", () => {
    expect(C.STROKE_TO_YAO["撇"]).toBe("金");
    expect(C.STROKE_TO_YAO["捺"]).toBe("火");
    expect(C.BAMEN.length).toBe(8);
    expect(C.BAMEN.filter((b: any) => b.ji === "吉").map((b: any) => b.name).sort()).toEqual(["休", "开", "生"].sort());
  });
  it("全量金标（strokeToYao/labels/bamen/起盘 cases）vs 原版", () => {
    expect(C.STROKE_TO_YAO).toEqual(oracle.chaizi.strokeToYao);
    expect(C.STROKE_LABELS).toEqual(oracle.chaizi.strokeLabels);
    expect(C.BAMEN).toEqual(oracle.chaizi.bamen);
    (oracle.chaizi.cases as any[]).forEach((cs: any, i: number) => {
      const r = C.chaiziChart(cs.num, cs.yaos);
      expect({ yuXing: r.yuXing.name, liuXing: r.liuXing.map((x: any) => x.name), zhuXing: r.zhuXing.name },
        `chaizi case#${i} num=${cs.num}`).toEqual({ yuXing: cs.yuXing, liuXing: cs.liuXing, zhuXing: cs.zhuXing });
    });
  });
});

describe("演禽 · 宿曜道三九 golden（WP-21 古籍）", () => {
  it("27宿去牛·昴起", () => {
    expect(X.XIUYAO_27.length).toBe(27);
    expect(X.XIUYAO_27[0]).toBe("昴");
    expect(X.XIUYAO_27.includes("牛")).toBe(false);
  });
  it("三九：昴命→业翼胎斗（每9宿）", () => {
    const sj = X.sanjiu("昴");
    expect(sj.ming).toBe("昴");
    expect(sj.ye).toBe("翼");
    expect(sj.tai).toBe("斗");
    expect(X.xiangXing("昴", "昴").key).toBe("命");
    expect(X.xiangXing("昴", "翼").key).toBe("業");
    expect(X.xiangXing("昴", "斗").key).toBe("胎");
  });
  it("27 宿三九全表 + 729 通相性 vs 原版", () => {
    expect(X.XIUYAO_27).toEqual(oracle.xiuyao.list27);
    expect(X.XIANGXING_MEANING).toEqual(oracle.xiuyao.meaning);
    (oracle.xiuyao.sanjiu as any[]).forEach((row: any) => {
      const sj = X.sanjiu(row.head);
      expect({ ming: sj.ming, ye: sj.ye, tai: sj.tai }).toEqual({ ming: row.ming, ye: row.ye, tai: row.tai });
    });
    const bi = oracle.xiuyao.xiangXing as any[];
    expect(bi.length).toBe(729);
    bi.forEach((row: any) => {
      const r = X.xiangXing(row.a, row.b);
      expect({ distance: r.distance, key: r.key, meaning: r.meaning }, `${row.a}→${row.b}`)
        .toEqual({ distance: row.distance, key: row.key, meaning: row.meaning });
    });
  });
});

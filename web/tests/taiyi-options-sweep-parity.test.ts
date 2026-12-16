/**
 * 太乙「选项扫描」一致性门禁（离线可跑）。
 *
 * 标准（用户口径）：**所有选项下，两端算出来的结果都要一致** —— 逐字节一致，
 * 不是「文件一致」。参考端太乙页显示的盘来自**后端**（`TaiYiCalc.js::fetchTaiyiPan`
 * → `normalizeBackendPan(pan.palace16)`），所以「两端一致」＝
 * 「参考端后端盘」≡「本端后端盘」，再经同一条客户端装配链路呈现。
 *
 * 金标 `tests/fixtures/taiyi-options-sweep-golden.json` 由
 * `node scripts/audit/gen-taiyi-options-sweep.mjs` 生成：该脚本**同时**打参考端
 * Python kintaiyi（19089）与本端 Rust（8090），逐项比对，不一致就失败且**不落盘**。
 * 本用例离线消费它，钉住两件事：
 *   ① 金标里两端原值确实相等（防止有人只改一侧把偏差固化）；
 *   ② 界面装配链路的出口 —— `resolveTaiyiDisplayPan` 必须以**后端盘**为底再盖流派，
 *      并且显示出来的 palace16 就是参考端那张（不是本地移植引擎的兜底盘）。
 *
 * 🔴 禁止改金标来迁就实现：不一致就是实现要改。
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { resolveTaiyiDisplayPan } from "../src/platform/taiyi/displayPan";
import {
  buildTaiyiBackendRequest,
  TAIYI_OPTION_KEYS,
  TAIYI_PARAM_KEYS,
} from "../src/platform/taiyi/backendRequest";

interface Row {
  palace?: string;
  items?: string[];
}
interface Side {
  palace16: Row[];
  palaceMarks: Record<string, string>;
  kook: Record<string, unknown> | null;
}
interface SweepCase {
  id: string;
  request: {
    date: string;
    time: string;
    zone: string;
    latitude: number;
    longitude: number;
    options: { style: number; tn: number };
    sex: number;
  };
  reference: Side;
  rust: Side;
}

const golden = JSON.parse(
  readFileSync(resolve(process.cwd(), "tests/fixtures/taiyi-options-sweep-golden.json"), "utf8"),
) as { schema: number; verifiedEqual: boolean; cases: SweepCase[] };

const sorted = (set: Set<string>) => [...set].sort();

describe("太乙选项扫描 · 两端结果一致", () => {
  it("金标结构完整，且标记为「生成时已逐项校验相等」", () => {
    expect(golden.schema).toBe(1);
    expect(golden.verifiedEqual).toBe(true);
    // 扫描空间：5 计类 × 4 积年法 × 2 时刻 + 命法男女 × 2 时刻
    expect(golden.cases.length).toBe(44);
    for (const c of golden.cases) {
      expect(c.reference.palace16.length, `${c.id} 参考端十六宫`).toBe(17);
      expect(c.rust.palace16.length, `${c.id} 本端十六宫`).toBe(17);
    }
  });

  it("扫描确实覆盖了每个计类与每个积年法", () => {
    const styles = new Set(golden.cases.map((c) => c.request.options.style));
    const tns = new Set(golden.cases.map((c) => c.request.options.tn));
    expect([...styles].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5]);
    expect([...tns].sort((a, b) => a - b)).toEqual([0, 1, 2, 3]);
    // 命法（style=5）男女都扫到了
    const lifeSex = new Set(
      golden.cases.filter((c) => c.request.options.style === 5).map((c) => c.request.sex),
    );
    expect([...lifeSex].sort((a, b) => a - b)).toEqual([0, 1]);
  });

  for (const c of golden.cases) {
    it(`${c.id}：两端十六宫 / 神位表逐项相等`, () => {
      const refMap = new Map(c.reference.palace16.map((r) => [String(r.palace), sorted(new Set(r.items ?? []))]));
      const rustMap = new Map(c.rust.palace16.map((r) => [String(r.palace), sorted(new Set(r.items ?? []))]));
      expect([...rustMap.keys()].sort()).toEqual([...refMap.keys()].sort());
      for (const [palace, refItems] of refMap) {
        expect(rustMap.get(palace), `${c.id} 第「${palace}」宫`).toEqual(refItems);
      }
      expect(c.rust.palaceMarks).toEqual(c.reference.palaceMarks);
    });
  }
});

describe("太乙显示盘装配 · 与参考端同序（后端盘为底 + 流派覆盖）", () => {
  const backendPan = {
    _origin: "backend",
    taiyiPalace: "艮",
    skyeyes: "巽",
    kook: { yinYang: "阳", num: 31 },
    palace16: [{ palace: "艮", items: ["太乙"] }],
  };
  const localPan = {
    _origin: "local",
    taiyiPalace: "酉",
    skyeyes: "乾",
    kook: { yinYang: "阳", num: 31 },
    palace16: [{ palace: "酉", items: ["太乙"] }],
  };

  it("后端可达：以后端盘为底，且不降级", () => {
    const r = resolveTaiyiDisplayPan({ backendPan, localPan, school: null });
    expect(r.source).toBe("backend");
    expect(r.degraded).toBe(false);
    expect(r.pan).toBe(backendPan);
  });

  it("流派非默认：覆盖层盖在**后端盘**上，不是本地盘", () => {
    const basePalaceSnapshot = structuredClone(backendPan.palace16);
    const r = resolveTaiyiDisplayPan({ backendPan, localPan, school: { wenchang: "重留" } });
    expect(r.source).toBe("backend");
    expect(r.schoolApplied).toBe(true);
    // v3.16.1 applyTaiyiSchool 基于后端底盘重建 palace16 且不篡改原对象
    expect(r.pan!._origin).toBe("backend");
    expect(r.pan!.taiyiPalace).toBe("艮");
    expect(r.pan!.palace16).toHaveLength(17);
    expect((r.pan!.palace16 as Row[]).find((row: Row) => row.palace === "艮")?.items).toContain("太乙");
    expect((r.pan!.palace16 as Row[]).find((row: Row) => row.palace === "酉")?.items ?? []).not.toContain("太乙");
    expect(backendPan.palace16).toEqual(basePalaceSnapshot);
  });

  it("流派全默认：等价空操作，盘面引用不变（原版语义）", () => {
    const r = resolveTaiyiDisplayPan({
      backendPan,
      localPan,
      school: { jishen: "default", wenchang: "default" },
    });
    expect(r.schoolApplied).toBe(false);
    expect(r.pan).toBe(backendPan);
  });

  it("后端不可达：降级到本地盘并如实标记", () => {
    const r = resolveTaiyiDisplayPan({ backendPan: null, localPan, school: null });
    expect(r.source).toBe("local");
    expect(r.degraded).toBe(true);
    expect(r.pan).toBe(localPan);
  });

  it("两侧都没有盘：不伪造，返回 none", () => {
    const r = resolveTaiyiDisplayPan({ backendPan: null, localPan: null, school: null });
    expect(r.pan).toBeNull();
    expect(r.source).toBe("none");
    expect(r.degraded).toBe(true);
  });

  // 用金标真值跑一遍出口：喂进本端后端盘，显示出来的必须就是参考端那张盘。
  for (const c of golden.cases) {
    it(`${c.id}：显示盘 = 参考端盘`, () => {
      const r = resolveTaiyiDisplayPan({
        backendPan: { kook: c.rust.kook, palace16: c.rust.palace16, palaceMarks: c.rust.palaceMarks },
        // 本地兜底盘刻意用参考端盘来「污染」：若装配链路错拿了本地盘，下面的断言就会暴露
        localPan: { kook: c.reference.kook, palace16: c.reference.palace16 },
        school: null,
      });
      expect(r.source).toBe("backend");
      expect(r.degraded).toBe(false);
      const shown = new Map((r.pan!.palace16 as Row[]).map((row) => [String(row.palace), sorted(new Set(row.items ?? []))]));
      const want = new Map(c.reference.palace16.map((row) => [String(row.palace), sorted(new Set(row.items ?? []))]));
      expect([...shown.keys()].sort()).toEqual([...want.keys()].sort());
      for (const [palace, items] of want) expect(shown.get(palace), `${c.id} 第「${palace}」宫`).toEqual(items);
      expect(r.pan!.palaceMarks).toEqual(c.reference.palaceMarks);
    });
  }
});

describe("太乙后端请求体 · 契约形状回归", () => {
  // 这个请求体写错过两次，且错法都是「静默退化」：契约判 INVALID_INPUT → 恒 400 →
  // 调用侧 catch 吞掉 → 界面退回本地装配盘，看着有盘、其实已经不是参考端那张。
  // 契约见 rust/xuanyu-contract/src/lib.rs::validate 与 TAIYI_FIELDS。
  const req = buildTaiyiBackendRequest({
    params: {
      date: "1990-01-01",
      time: "12:00:00",
      zone: "+08:00",
      latitude: 39.9,
      longitude: 116.4,
      gender: "female",
      // 档案里可能残留的旧顶层键：必须被剔掉，否则 only_fields 直接判非法
      style: 3,
      tn: 0,
      sex: 1,
      school: { jishen: "逆" },
      options: { style: 9, tn: 9 },
      name: "档案名",
    },
    style: 1,
    tn: 2,
    sex: 0,
  });

  it("params 顶层只出现契约白名单键", () => {
    expect(Object.keys(req.params).every((k) => (TAIYI_PARAM_KEYS as readonly string[]).includes(k))).toBe(true);
    expect(Object.keys(req.params).sort()).toEqual(
      ["date", "gender", "latitude", "longitude", "options", "time", "zone"].sort(),
    );
  });

  it("options 只含 style / tn，且取面板当前值（不是档案里的旧值）", () => {
    expect(Object.keys(req.params.options as object).every((k) => (TAIYI_OPTION_KEYS as readonly string[]).includes(k))).toBe(true);
    expect(req.params.options).toEqual({ style: 1, tn: 2 });
  });

  it("性别由面板 sex 映射到 gender（契约无 sex 键）", () => {
    expect(req.params.sex).toBeUndefined();
    expect(req.params.school).toBeUndefined();
    expect(req.params.gender).toBe("female");
    expect(buildTaiyiBackendRequest({ params: {}, style: 3, tn: 0, sex: 1 }).params.gender).toBe("male");
  });

  it("kind 固定 taiyi，name 取自档案", () => {
    expect(req.kind).toBe("taiyi");
    expect(req.name).toBe("档案名");
  });
});

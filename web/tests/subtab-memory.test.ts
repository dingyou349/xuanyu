import { beforeEach, describe, expect, it } from "vitest";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";
import {
  SUBTAB_GROUP_IDS,
  SUBTAB_LEGAL,
  clearSubTabMemory,
  firstSubTab,
  peekSubTabMemory,
  recallSubTab,
  rememberSubTab,
  resolveSubTab,
  restoredSubTab,
} from "../src/design/subTabMemory";

const byId = (id: string) => TECHNIQUE_MENU.find((item) => item.id === id)!;

describe("子页签合法集（单一真值源）", () => {
  it("合法集只从 TECHNIQUE_MENU 派生，不另写一份", () => {
    const withSubtabs = TECHNIQUE_MENU.filter((item) => item.subtabs?.length);
    expect(SUBTAB_GROUP_IDS).toEqual(withSubtabs.map((item) => item.id));
    for (const item of withSubtabs) {
      expect(SUBTAB_LEGAL[item.id]).toEqual(item.subtabs!.map((tab) => tab.id));
      expect(new Set(SUBTAB_LEGAL[item.id]).size).toBe(item.subtabs!.length);
    }
  });

  it("按参考端实际显示顺序排列子页签，首项作为回落", () => {
    expect(SUBTAB_LEGAL.auxchart).toEqual([
      "germanytech",
      "hellenastro",
      "dwadasamsa",
      "locastro",
      "relocation",
      "harmonic",
      "draconic",
      "otherbu",
      "horary",
      "election",
      "mundane",
      "babylon",
      "transformchart",
      "zodiacsystems",
    ]);
    expect(SUBTAB_LEGAL.cnyibu).toEqual([
      "suzhan",
      "jinkou",
      "tongshefa",
      "huangji",
      "wuzhao",
      "taixuan",
      "guice",
      "xiaoliuren",
      "xiaochengtu",
      "feigong",
      "jingjue",
      "shenyishu",
      "geomancy",
      "lingqi",
    ]);
    expect(SUBTAB_LEGAL.zeri).toEqual([
      "tianxing",
      "qimenzeri",
      "huanglizeri",
      "bazizeri",
      "taiyizeri",
      "ziweizeri",
      "liurengzeri",
      "sanshizeri",
      "qizhengzeri",
      "indiazeri",
    ]);
    expect(SUBTAB_LEGAL.cntradition).toEqual(["guasym", "cuangong12", "pithy"]);
    expect(SUBTAB_LEGAL.calendar).toEqual(["nongli", "huangli", "tongshu", "rizi"]);
    // 合盘七档与参考端 SubTabRegistry 一致，仍以 Comp 为首档。
    expect(SUBTAB_LEGAL.relativechart).toEqual([
      "Comp",
      "Composite",
      "Synastry",
      "TimeSpace",
      "Marks",
      "Score",
      "Ashtakoota",
    ]);
  });

  it("每个子页签都能在所属菜单里解析到 id / label / kind", () => {
    for (const id of SUBTAB_GROUP_IDS) {
      const menu = byId(id);
      for (const tab of menu.subtabs ?? []) {
        expect(tab.id.length).toBeGreaterThan(0);
        expect(tab.label.length).toBeGreaterThan(0);
        expect(Boolean(tab.kind || tab.page || id === "direction")).toBe(true);
      }
    }
  });
});

describe("子页签记忆（remember / recall）", () => {
  beforeEach(() => clearSubTabMemory());

  it("firstSubTab 取数组首项，未知组返回空串", () => {
    expect(firstSubTab("cnyibu")).toBe("suzhan");
    expect(firstSubTab("auxchart")).toBe("germanytech");
    expect(firstSubTab("does-not-exist")).toBe("");
  });

  it("非法 current 回落到首档", () => {
    expect(resolveSubTab("cnyibu", "nope")).toBe("suzhan");
    expect(resolveSubTab("cnyibu", "lingqi")).toBe("lingqi");
  });

  it("切走再切回：记住的子页签优先于首档", () => {
    rememberSubTab("cnyibu", "geomancy");
    expect(peekSubTabMemory("cnyibu")).toBe("geomancy");
    // current 非法（共享单槽被别的主菜单覆写成 germanytech 之类）也不许被打回首档。
    expect(recallSubTab("cnyibu", "germanytech")).toBe("geomancy");
    expect(recallSubTab("cnyibu", null)).toBe("geomancy");
  });

  it("非法值不写入记忆，记忆按组隔离", () => {
    rememberSubTab("cnyibu", "tianxing"); // 属于 zeri 组
    expect(peekSubTabMemory("cnyibu")).toBeNull();
    rememberSubTab("zeri", "tianxing");
    rememberSubTab("cnyibu", "jinkou");
    expect(recallSubTab("zeri", null)).toBe("tianxing");
    expect(recallSubTab("cnyibu", null)).toBe("jinkou");
  });

  it("current 合法时优先 current（用户本次选择先于记忆）", () => {
    rememberSubTab("cnyibu", "geomancy");
    expect(recallSubTab("cnyibu", "wuzhao")).toBe("wuzhao");
  });

  it("fallback 参数只在合法时生效", () => {
    expect(recallSubTab("cntradition", null, "pithy")).toBe("pithy");
    expect(recallSubTab("cntradition", null, "bogus")).toBe("guasym");
  });

  it("温启快照里已下架的子页签回落首档，未登记组原样保留", () => {
    expect(restoredSubTab("cnyibu", "removed-in-old-version")).toBe("suzhan");
    expect(restoredSubTab("cnyibu", "lingqi")).toBe("lingqi");
    expect(restoredSubTab("astrochart", "whatever")).toBe("whatever");
  });
});

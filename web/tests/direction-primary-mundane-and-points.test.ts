import { beforeEach, describe, expect, it, vi } from "vitest";
import { PD_SIGNIFICATOR_OPTIONS, PD_PROMISSOR_TYPE_OPTIONS } from "../src/direction/directionConstants";
import { fetchPrimaryDirections, formatPdRawRow, parsePromittor, parseSignificator } from "../src/direction/primaryDirectionEngine";

const bridge = vi.hoisted(() => ({ enabled: true, invoke: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => bridge.enabled,
  invokeUniversalBackendRpc: bridge.invoke,
}));

beforeEach(() => { bridge.enabled = true; bridge.invoke.mockReset(); });

describe("主限法世俗平行/急动平行真实标识兼容", () => {
  const params = {
    date: "1990/03/15", time: "12:30:00", zone: "+08:00", lat: "39N54", lon: "116E28",
    pdProjection: "placidus", pdtype: 1, pdParallel: 1, pdRaptParallel: 1, pdYears: 100,
  };
  beforeEach(() => {
    bridge.invoke.mockResolvedValue({
      pdlist: [[12.5, "MP_Sun_HOR", "N_Moon_0", "M", "2002-09-17 00:00:00"], [-5.25, "RP_Mars_MER", "N_Saturn_0", "M", "1995-06-01 00:00:00"]],
      count: 2, projection: "placidus", limitations: [],
    });
  });

  it("按两个物理轴与独立两种平行类型正确显示", () => {
    const hor = parsePromittor("MP_Sun_HOR");
    expect(hor.text).toMatch(/世俗平行·地平轴（ASC–DSC）/);
    expect(hor.aspectGlyph).toBe("∥");
    const mer = parsePromittor("RP_Mars_MER");
    expect(mer.text).toMatch(/急动平行·子午轴（MC–IC）/);
    expect(mer.aspectGlyph).toBe("∥");
    expect(parsePromittor("MP_Moon_MER").text).toContain("子午轴");
    expect(parsePromittor("RP_Venus_HOR").text).toContain("地平轴");
  });

  it("五列事件仍保留原弧符号、M世俗类别及准确列字段", () => {
    const mp = formatPdRawRow([12.5, "MP_Sun_HOR", "N_Moon_0", "M", "2002-09-17 00:00:00"], 1, null);
    const rp = formatPdRawRow([-5.25, "RP_Mars_MER", "N_Saturn_0", "M", "1995-06-01 00:00:00"], 2, null);
    expect(mp).toMatchObject({ degree: 12.5, isConverse: false, category: "M", promittorId: "MP_Sun_HOR" });
    expect(rp).toMatchObject({ degree: -5.25, isConverse: true, category: "M", promittorId: "RP_Mars_MER" });
    expect(mp.promittorText).toContain("地平轴");
    expect(rp.promittorText).toContain("子午轴");
    expect(mp.lensCoords).toBeNull();
  });

  it("世俗Placidus两开关不降级为黄道伪事件且保留范围提示", async () => {
    const out = await fetchPrimaryDirections(params);
    expect(bridge.invoke).toHaveBeenCalledWith("astro_predictive_native", { method: "primary_direction", params });
    expect(out.rows).toHaveLength(2);
    expect(out.rows[0].promittorText).toContain("地平轴");
    expect(out.rows[1].promittorText).toContain("子午轴");
    expect(out.warning).toMatch(/世界平行／急动平行已完成 1990 年 Campanus／Regiomontanus 对应五字段出生盘校验/);
    expect(out.warning).toMatch(/其他方法参数矩阵仍待验/);
    expect(out.error).toBeUndefined();
  });

  it("网页环境同样请求真实瑞士主限，不使用合成MP/RP行", async () => {
    bridge.enabled = false;
    const out = await fetchPrimaryDirections(params);
    expect(bridge.invoke).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({ method: "primary_direction" }));
    expect(out.rows).toHaveLength(2);
    expect(out.rows[0].promittorId).toContain("MP_");
    expect(out.rows[1].promittorId).toContain("RP_");
  });
});

describe("星运主限15恒星与阿拉伯点全目录特殊迫星/应星", () => {
  const birth = { date: "1990/03/15", time: "12:30:00", zone: "+08:00", lat: "39N54", lon: "116E28", pdProjection: "ptolemy", pdYears: 100, pdtype: 0 };
  beforeEach(() => {
    bridge.invoke.mockResolvedValue({
      pdlist: [[12.125, "FS_Aldebaran_0", "N_Moon_0", "Z", "2002-05-01 00:00:00"], [-9.875, "LT_Pars Spirit_0", "N_Asc_0", "Z", "1999-11-12 00:00:00"], [7.25, "N_Spica_0", "N_Pars Eros_0", "Z", "1997-07-18 00:00:00"]],
      count: 3, projection: "ptolemy", limitations: [],
    });
  });

  it("Windows已有两个可勾选清单，默认未激活不混入原版主集合", () => {
    const sig = PD_SIGNIFICATOR_OPTIONS.map(x => x.value);
    const prom = PD_PROMISSOR_TYPE_OPTIONS.map(x => x.value);
    expect(sig).toContain("Stars"); expect(sig).toContain("Lots");
    expect(prom).toContain("stars"); expect(prom).toContain("lots");
  });

  it("原版FS恒星与LT阿拉伯点独立标识对应真实技法语义", () => {
    expect(parsePromittor("FS_Aldebaran_0").text).toBe("恒星 Aldebaran");
    expect(parsePromittor("FS_Deneb Algedi_0").text).toBe("恒星 Deneb Algedi");
    expect(parsePromittor("LT_Pars Spirit_0").text).toBe("Spirit 点");
    expect(parsePromittor("LT_Pars Eros_0").text).toBe("Eros 点");
    expect(parseSignificator("N_Spica_0").text).toContain("Spica");
    expect(parseSignificator("N_Pars Eros_0").text).toContain("Pars Eros");
  });

  it("真实参数传递四个独立开关，不能用恒星近似角度伪造五列行", async () => {
    const params = { ...birth, pdSignificators: ["Stars", "Lots"], pdPromissorTypes: ["stars", "lots"] };
    const res = await fetchPrimaryDirections(params);
    expect(bridge.invoke).toHaveBeenCalledWith("astro_predictive_native", { method: "primary_direction", params });
    expect(res.rows).toHaveLength(3);
    expect(res.rows[0].promittorId).toBe("FS_Aldebaran_0");
    expect(res.rows[1].promittorId).toBe("LT_Pars Spirit_0");
    expect(res.rows[2].significatorId).toBe("N_Pars Eros_0");
    expect(res.rows[1].isConverse).toBe(true);
    expect(res.rows.every(row => row.lensCoords === null)).toBe(true);
  });

  it("网页与原生在异常恒星目录报错时都拒绝虚假事件", async () => {
    bridge.enabled = false;
    bridge.invoke.mockRejectedValueOnce(new Error("Swiss 原版 15 恒星全不可用"));
    const web = await fetchPrimaryDirections({ ...birth, pdPromissorTypes: ["stars"] });
    expect(web.rows).toHaveLength(0); expect(web.error).toContain("全不可用");
    expect(bridge.invoke).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({ method: "primary_direction" }));
    bridge.enabled = true;
    bridge.invoke.mockRejectedValue(new Error("Swiss 原版 15 恒星全不可用"));
    const err = await fetchPrimaryDirections({ ...birth, pdPromissorTypes: ["stars"] });
    expect(err.rows).toHaveLength(0); expect(err.error).toContain("全不可用");
  });
});

import {beforeEach,describe,expect,it,vi} from "vitest";
import {fetchPrimaryDirections,formatPdRawRow,parsePromittor} from
 "../src/direction/primaryDirectionEngine";
const mock=vi.hoisted(()=>({enabled:true,invoke:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:()=>mock.enabled,invokeUniversalBackendRpc:mock.invoke
}));
const params={date:"1990/03/15",time:"12:30:00",zone:"+08:00",
 lat:"39N54",lon:"116E28",pdProjection:"placidus",pdtype:1,
 pdParallel:1,pdRaptParallel:1,pdYears:100};
beforeEach(()=>{
 mock.enabled=true;
 mock.invoke.mockReset().mockResolvedValue({
  pdlist:[
   [12.5,"MP_Sun_HOR","N_Moon_0","M","2002-09-17 00:00:00"],
   [-5.25,"RP_Mars_MER","N_Saturn_0","M","1995-06-01 00:00:00"]
  ],count:2,projection:"placidus",limitations:[],
 });
});
describe("主限法世俗平行/急动平行真实标识兼容",()=>{
 it("按两个物理轴与独立两种平行类型正确显示",()=>{
  const hor=parsePromittor("MP_Sun_HOR");
  expect(hor.text).toMatch(/世俗平行·地平轴（ASC–DSC）/);
  expect(hor.aspectGlyph).toBe("∥");
  const mer=parsePromittor("RP_Mars_MER");
  expect(mer.text).toMatch(/急动平行·子午轴（MC–IC）/);
  expect(mer.aspectGlyph).toBe("∥");
  expect(parsePromittor("MP_Moon_MER").text).toContain("子午轴");
  expect(parsePromittor("RP_Venus_HOR").text).toContain("地平轴");
 });
 it("五列事件仍保留原弧符号、M世俗类别及准确列字段",()=>{
  const mp=formatPdRawRow([12.5,"MP_Sun_HOR","N_Moon_0","M",
   "2002-09-17 00:00:00"],1,null);
  const rp=formatPdRawRow([-5.25,"RP_Mars_MER","N_Saturn_0","M",
   "1995-06-01 00:00:00"],2,null);
  expect(mp).toMatchObject({degree:12.5,isConverse:false,
   category:"M",promittorId:"MP_Sun_HOR"});
  expect(rp).toMatchObject({degree:-5.25,isConverse:true,
   category:"M",promittorId:"RP_Mars_MER"});
  expect(mp.promittorText).toContain("地平轴");
  expect(rp.promittorText).toContain("子午轴");
  expect(mp.lensCoords).toBeNull();
 });
 it("世俗Placidus两开关不降级为黄道伪事件且保留范围提示",async()=>{
  const out=await fetchPrimaryDirections(params);
  expect(mock.invoke).toHaveBeenCalledWith("astro_predictive_native",{
   method:"primary_direction",params
  });
  expect(out.rows).toHaveLength(2);
  expect(out.rows[0].promittorText).toContain("地平轴");
  expect(out.rows[1].promittorText).toContain("子午轴");
  expect(out.warning).toMatch(/世界平行／急动平行已完成 1990 年 Campanus／Regiomontanus 对应五字段出生盘校验/);
  expect(out.warning).toMatch(/其他方法参数矩阵仍待验/);
  expect(out.error).toBeUndefined();
 });
 it("网页环境同样请求真实瑞士主限，不使用合成MP/RP行",async()=>{
  mock.enabled=false;
  const out=await fetchPrimaryDirections(params);
  expect(mock.invoke).toHaveBeenCalledWith("astro_predictive_native",
   expect.objectContaining({method:"primary_direction"}));
  expect(out.rows).toHaveLength(2);
  expect(out.rows[0].promittorId).toContain("MP_");
  expect(out.rows[1].promittorId).toContain("RP_");
 });
});

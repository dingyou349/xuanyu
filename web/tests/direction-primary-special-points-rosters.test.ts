import {beforeEach,describe,expect,it,vi} from "vitest";
import {PD_SIGNIFICATOR_OPTIONS,PD_PROMISSOR_TYPE_OPTIONS} from
 "../src/direction/directionConstants";
import {fetchPrimaryDirections,parsePromittor,parseSignificator} from
 "../src/direction/primaryDirectionEngine";
const bridge=vi.hoisted(()=>({invoke:vi.fn(),tauri:true}));
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:()=>bridge.tauri,invokeUniversalBackendRpc:bridge.invoke
}));
const birth={date:"1990/03/15",time:"12:30:00",zone:"+08:00",
 lat:"39N54",lon:"116E28",pdProjection:"ptolemy",
 pdYears:100,pdtype:0};
beforeEach(()=>{bridge.tauri=true;bridge.invoke.mockReset().mockResolvedValue({
 pdlist:[
 [12.125,"FS_Aldebaran_0","N_Moon_0","Z","2002-05-01 00:00:00"],
 [-9.875,"LT_Pars Spirit_0","N_Asc_0","Z","1999-11-12 00:00:00"],
 [7.25,"N_Spica_0","N_Pars Eros_0","Z","1997-07-18 00:00:00"]
 ],count:3,projection:"ptolemy",limitations:[]
})});
describe("星运主限15恒星与阿拉伯点全目录特殊迫星/应星",()=>{
 it("Windows已有两个可勾选清单，默认未激活不混入原版主集合",()=>{
  const sig=PD_SIGNIFICATOR_OPTIONS.map(x=>x.value);
  const prom=PD_PROMISSOR_TYPE_OPTIONS.map(x=>x.value);
  expect(sig).toContain("Stars");
  expect(sig).toContain("Lots");
  expect(prom).toContain("stars");
  expect(prom).toContain("lots");
 });
 it("原版FS恒星与LT阿拉伯点独立标识对应真实技法语义",()=>{
  expect(parsePromittor("FS_Aldebaran_0").text).toBe("恒星 Aldebaran");
  expect(parsePromittor("FS_Deneb Algedi_0").text).toBe("恒星 Deneb Algedi");
  expect(parsePromittor("LT_Pars Spirit_0").text).toBe("Spirit 点");
  expect(parsePromittor("LT_Pars Eros_0").text).toBe("Eros 点");
  expect(parseSignificator("N_Spica_0").text).toContain("Spica");
  expect(parseSignificator("N_Pars Eros_0").text).toContain("Pars Eros");
 });
 it("真实参数传递四个独立开关，不能用恒星近似角度伪造五列行",async()=>{
  const params={...birth,pdSignificators:["Stars","Lots"],
   pdPromissorTypes:["stars","lots"]};
  const res=await fetchPrimaryDirections(params);
  expect(bridge.invoke).toHaveBeenCalledWith("astro_predictive_native",{
   method:"primary_direction",params
  });
  expect(res.rows).toHaveLength(3);
  expect(res.rows[0].promittorId).toBe("FS_Aldebaran_0");
  expect(res.rows[1].promittorId).toBe("LT_Pars Spirit_0");
  expect(res.rows[2].significatorId).toBe("N_Pars Eros_0");
  expect(res.rows[1].isConverse).toBe(true);
  expect(res.rows.every(row=>row.lensCoords===null)).toBe(true);
 });
 it("网页与原生在异常恒星目录报错时都拒绝虚假事件",async()=>{
  bridge.tauri=false;
  bridge.invoke.mockRejectedValueOnce(new Error("Swiss 原版 15 恒星全不可用"));
  const web=await fetchPrimaryDirections({...birth,pdPromissorTypes:["stars"]});
  expect(web.rows).toHaveLength(0);
  expect(web.error).toContain("全不可用");
  expect(bridge.invoke).toHaveBeenCalledWith("astro_predictive_native",
   expect.objectContaining({method:"primary_direction"}));
  bridge.tauri=true;
  bridge.invoke.mockRejectedValue(new Error("Swiss 原版 15 恒星全不可用"));
  const err=await fetchPrimaryDirections({...birth,pdPromissorTypes:["stars"]});
  expect(err.rows).toHaveLength(0);
  expect(err.error).toContain("全不可用");
 });
});

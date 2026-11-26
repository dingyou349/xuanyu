import React from "react";
import {describe,it,expect,vi} from "vitest";
import {render,screen,fireEvent} from "@testing-library/react";
import {QiMenNinePalaceBoard} from "../src/renderers/QiMenNinePalaceBoard";
import oracle from "../../rust/horosa-qimen/test-data/qimen-jinhan-windows-original-function-oracle.json";
import {fetchPrimaryDirections,formatPdRawRow} from "../src/direction/primaryDirectionEngine";
describe("五板块优先：金函日家源真值 UI 与星运主限拒绝伪造",()=>{
 it("金函直读取完整九宫：阴阳盘、门星喜神吉时、原典，不套用时家伪值符",()=>{
  const entry=oracle.cases[0];
  const pan={...entry.expected,algorithmProvenance:"星阙六十甲子金函 Rust"};
  render(<QiMenNinePalaceBoard chart={{
   params:{date:"2026-01-01",time:"12:00",zone:"+08:00",longitude:116.4,latitude:39.9,
    options:{paiPanType:6,jinhanMenPai:"book"}},
   result:{nativeOriginalSource:true,pan,selected:{}}
  }}/>);
  const board=screen.getByLabelText("金函日家奇门完整原生盘");
  expect(board.textContent).toContain("金函");
  expect(board.textContent).toContain(pan.jinhan.jiShi);
  expect(board.textContent).toContain(pan.jinhan.shiText);
  const cols=screen.getByLabelText("金函日家奇门九宫");
  expect(cols.querySelectorAll("button")).toHaveLength(9);
  fireEvent.click(screen.getByRole("button",{name:"金函巽宫"}));
  expect(screen.getByLabelText("金函日家奇门判读").textContent).toContain(entry.expected.cells[0].door);
  expect(screen.getByLabelText("金函日家奇门判读").textContent).toContain(entry.expected.cells[0].tianXing);
  expect(board.textContent).not.toContain("值符星宫");
 });
 it("阴盘与全顺门派不能把书表直录混为同一盘",()=>{
  const entry=oracle.cases.find(c=>c.dayGz==="乙丑"&&!c.yang&&c.menPai==="shun")!;
  const pan={...entry.expected,algorithmProvenance:" Rust"};
  render(<QiMenNinePalaceBoard chart={{params:{options:{paiPanType:6,jinhanMenPai:"shun"}},
   result:{nativeOriginalSource:true,pan}}}/>);
  expect(screen.getByLabelText("金函日家奇门完整原生盘").textContent).toContain("阴盘");
  expect(screen.getByLabelText("金函日家奇门完整原生盘").textContent).toContain("全顺变体");
  expect(screen.getByRole("button",{name:"金函坎宫"}).textContent).toContain(
    pan.cells.find(x=>x.palaceNum===8)?.tianXing
  );
 });
 it("星运主限不输出按年龄循环制造的星体事件或经纬度",async()=>{
  const result=await fetchPrimaryDirections({
    date:"2026/05/18",time:"10:30:00",zone:"+08:00",lat:39.9,lon:116.4,
    pdYears:100,pdDirect:1,pdConverse:1,pdAntiscia:1
  });
  expect(result.rows).toEqual([]);
  // 浏览器拒绝伪造主限事件：提示必须明确"需要原生瑞士星历、不显示模拟事件"
  expect(result.error).toMatch(/原生瑞士星历|不显示模拟事件/);
  const row=formatPdRawRow([1.23,"N_Sun_0","N_Moon_0","Z","2026-05-18 10:30:00"],0,null);
  expect(row.lensCoords).toBeNull();
  expect(row.pole).toBe("—");
 });
});

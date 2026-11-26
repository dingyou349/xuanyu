import React from "react";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {fireEvent,render,screen,within} from "@testing-library/react";
import {QiMenJinhanNativeBoard} from "../src/renderers/qimen/QiMenJinhanNativeBoard";
import {chooseSelectValue} from "./helpers/select";
import {buildDunJiaSnapshotText} from "../src/platform/qimen/DunJiaCalc";
import sourceBirth from "../../rust/horosa-qimen/test-data/qimen-jinhan-birth-original-source-oracle.json";
import old240 from "../../rust/horosa-qimen/test-data/qimen-jinhan-windows-original-function-oracle.json";
const cases=sourceBirth.cases;
const localKey="horosa.qimen.jinhan.saved-cases.v1";
const params={date:"2026-05-18",time:"10:30:00",zone:"+08:00",lon:116.4,lat:39.9,
 options:{paiPanType:6,jinhanMenPai:"book",timeAlg:1,after23NewDay:0}};
const pan={...cases.find(x=>x.nativeInput.date==="2026-05-18"&&x.nativeInput.options.jinhanMenPai==="book")!.expected,
 algorithmProvenance:"独立源验收金函"};
function chart(p=pan){return {params,result:{nativeOriginalSource:true,pan:p}} as any}
beforeEach(()=>localStorage.removeItem(localKey));
afterEach(()=>vi.restoreAllMocks());
describe("金函日家：一整个技法的起盘、双门派、九宫、源文字、存储闭环",()=>{
 it("不是分散函数：全部60甲子*阴阳*双门派原始九宫和138条真实生日盘的源快照原文一致",()=>{
  expect(old240.cases).toHaveLength(240);
  expect(cases).toHaveLength(322);
  for(const [i,x] of cases.entries()){
   expect(x.expected.cells).toHaveLength(9);
   expect(buildDunJiaSnapshotText(x.expected),String(i)).toBe(x.snapshot);
   expect(x.snapshot).toContain("【日家占方（古籍金函系）】");
   expect(x.snapshot).toContain(x.expected.jinhan.xiShen);
   expect(x.snapshot).toContain(x.expected.jinhan.jiShi);
   expect(x.snapshot).toContain(x.expected.jinhan.shiText);
  }
 });
 it("完整九宫判读和切换书表/全顺门派会保留原始时空并触发真正重新起盘",()=>{
  const recalc=vi.fn();
  render(<QiMenJinhanNativeBoard chart={chart()} onRecalculate={recalc}/>);
  const board=screen.getByLabelText("金函日家奇门完整原生盘");
  expect(board.textContent).toContain("日家·古籍金函系");
  expect(board.textContent).toContain(pan.jinhan.daJiFang);
  expect(board.textContent).toContain(pan.jinhan.shiText);
  expect(screen.getByLabelText("金函日家奇门九宫").querySelectorAll("button")).toHaveLength(9);
  fireEvent.click(screen.getByRole("button",{name:"金函巽宫"}));
  expect(screen.getByLabelText("金函日家奇门判读").textContent).toContain(pan.cells[0].tianXing);
  fireEvent.click(screen.getByText("案例与盘面文本"));
  chooseSelectValue("金函日家门派","shun");
  expect(recalc).toHaveBeenCalledTimes(1);
  expect(recalc.mock.calls[0][0]).toMatchObject({date:params.date,time:params.time,zone:params.zone,
   options:{paiPanType:6,jinhanMenPai:"shun",timeAlg:1}});
 });
 it("九宫按实际方位排列，并提供手机起局设置",()=>{
  render(<QiMenJinhanNativeBoard chart={chart()} onRecalculate={vi.fn()}/>);
  const cells=within(screen.getByLabelText("金函日家奇门九宫")).getAllByRole("button");
  expect(cells.map(cell=>cell.getAttribute("aria-label"))).toEqual([
   "金函巽宫","金函离宫","金函坤宫","金函震宫","金函中宫","金函兑宫","金函艮宫","金函坎宫","金函乾宫",
  ]);
  expect(cells[0]).toHaveTextContent("巽");
  expect(cells[1]).toHaveTextContent("离");
  expect(cells[2]).toHaveTextContent("坤");
  expect(cells[6]).toHaveTextContent("艮");
  expect(cells[7]).toHaveTextContent("坎");
  expect(cells[8]).toHaveTextContent("乾");
  fireEvent.click(screen.getByRole("button",{name:"起局设置"}));
  expect(screen.getByRole("dialog",{name:"遁甲设置抽屉"})).toBeInTheDocument();
 });
 it("八宫显示金函实际门星；缺少天地奇仪时不声称六害已排除",()=>{
  render(<QiMenJinhanNativeBoard chart={chart()} onRecalculate={vi.fn()}/>);
  fireEvent.click(screen.getByRole("button",{name:"金函巽宫"}));
  fireEvent.click(screen.getByRole("tab",{name:/八宫/}));
  const detail=screen.getByLabelText("金函八宫详情");
  expect(detail).toHaveTextContent(pan.cells[0].tianXing);
  expect(detail).toHaveTextContent(pan.cells[0].door);
  expect(detail).not.toHaveTextContent("神曜安宁");
  fireEvent.click(screen.getByRole("tab",{name:"化解"}));
  expect(screen.getByRole("status")).toHaveTextContent("无法完整判断六害");
  expect(screen.queryByText(/本盘未检出击刑/)).not.toBeInTheDocument();
 });
 it("盘面缺失后恢复不会违反组件状态顺序",()=>{
  const view=render(<QiMenJinhanNativeBoard chart={chart()} onRecalculate={vi.fn()}/>);
  view.rerender(<QiMenJinhanNativeBoard chart={{params,result:{pan:{isJinhan:true,cells:[]}}} as any}/>);
  expect(screen.getByRole("alert")).toHaveTextContent("拒绝使用模拟九宫");
  view.rerender(<QiMenJinhanNativeBoard chart={chart()} onRecalculate={vi.fn()}/>);
  expect(screen.getByLabelText("金函日家奇门九宫")).toBeInTheDocument();
 });
 it("完整源文本逐字展示，命名案例可本地保存、重启重新计算恢复，不回放静态JSON",()=>{
  const recalc=vi.fn(),save=vi.fn();
  const ui=render(<QiMenJinhanNativeBoard chart={chart()} onRecalculate={recalc} onSave={save}/>);
  fireEvent.click(screen.getByText("案例与盘面文本"));
  fireEvent.click(screen.getByRole("button",{name:"完整盘文本"}));
  const text=(screen.getByLabelText("金函日家完整盘文本") as HTMLTextAreaElement).value;
  expect(text).toBe(buildDunJiaSnapshotText(pan));
  fireEvent.change(screen.getByLabelText("金函案例名称"),{target:{value:"夏日金函"}});
  fireEvent.click(screen.getByRole("button",{name:"保存完整金函案例"}));
  expect(save).toHaveBeenCalledTimes(1);
  const cases=JSON.parse(localStorage.getItem(localKey)||"[]");
  expect(cases).toHaveLength(1);
  expect(cases[0]).toMatchObject({name:"夏日金函",params,sourceFingerprint:{
   dayGz:pan.jinhan.dayGz,pantype:pan.jinhan.pantype,menPai:"book"}});
  expect(cases[0].fullPan.jinhan.shiText).toEqual(pan.jinhan.shiText);
  expect(cases[0].snapshot).toEqual(buildDunJiaSnapshotText(pan));
  ui.unmount();
  render(<QiMenJinhanNativeBoard chart={chart()} onRecalculate={recalc}/>);
  fireEvent.click(screen.getByText("案例与盘面文本"));
  chooseSelectValue("已存金函案例",cases[0].id);
  fireEvent.click(screen.getByRole("button",{name:"原始时空重算恢复"}));
  expect(recalc).toHaveBeenCalledWith(params);
  expect(screen.getByRole("status").textContent).toContain("重新计算");
  fireEvent.click(screen.getByRole("button",{name:"删除案例"}));
  expect(JSON.parse(localStorage.getItem(localKey)||"[]")).toEqual([]);
 });
 it("正式Rust整盘优先使用原生全文，并存档原生文本而不重新调用JS格式化",()=>{
  const original=buildDunJiaSnapshotText(pan);
  const returned={params,result:{nativeOriginalSource:true,pan,
   snapshotText:original+"【Rust原生校验】",snapshotEngine:"rust-original-windows-jinhan"}} as any;
  render(<QiMenJinhanNativeBoard chart={returned} onRecalculate={vi.fn()}/>);
  fireEvent.click(screen.getByText("案例与盘面文本"));
  fireEvent.click(screen.getByRole("button",{name:"完整盘文本"}));
  expect((screen.getByLabelText("金函日家完整盘文本") as HTMLTextAreaElement).value)
   .toBe(original+"【Rust原生校验】");
  fireEvent.click(screen.getByRole("button",{name:"保存完整金函案例"}));
  expect(JSON.parse(localStorage.getItem(localKey)||"[]")[0].snapshot).toBe(original+"【Rust原生校验】");
 });
 it("没有排盘回调时不伪装已经切换，缺真实参数不得假保存",()=>{
  const incomplete={result:{nativeOriginalSource:true,pan},params:{options:{paiPanType:6}}} as any;
  render(<QiMenJinhanNativeBoard chart={incomplete}/>);
  fireEvent.click(screen.getByText("案例与盘面文本"));
  chooseSelectValue("金函日家门派","shun");
  expect(screen.getByRole("status",{name:/不能切换后伪造/})).toBeVisible();
  fireEvent.click(screen.getByRole("button",{name:"保存完整金函案例"}));
  expect(screen.getByRole("status",{name:/缺少原始公历日期/})).toBeVisible();
  expect(localStorage.getItem(localKey)).toBeNull();
 });
 it("源结果缺九宫拒绝显示成真的金函盘",()=>{
  render(<QiMenJinhanNativeBoard chart={{params,result:{nativeOriginalSource:false,pan:{isJinhan:true,cells:[]}}} as any}/>);
  expect(screen.getByRole("alert").textContent).toContain("拒绝使用模拟九宫");
 });
});

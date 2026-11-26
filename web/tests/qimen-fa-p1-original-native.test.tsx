import React from "react";
import {beforeEach,describe,expect,it,vi} from "vitest";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {QiMenFaP1NativePanel} from "../src/renderers/qimen/QiMenFaP1NativePanel";
import {isTauri,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
vi.mock("../src/platform/tauriBridge",()=>({isTauri:vi.fn(),invokeUniversalBackendRpc:vi.fn()}));
const rpc=vi.mocked(invokeUniversalBackendRpc);
const base=({key,tian,di,men,god="",xing="蓬",danger=false}:any)=>({
 pKey:key,tian,di,men,xing,shen:god,jiXing:danger,ruMu:false,menPo:false,isKong:false,isMa:false,
 pm:{key,number:4,name:key,direction:"正东"},isZF:false,isZS:false,interaction:null});
const evaluations:any[]=[
 base({key:"巽",tian:"甲",di:"己",men:"休",god:"符",danger:true}),
 base({key:"離",tian:"丁",di:"壬",men:"生"}),
 base({key:"坤",tian:"庚",di:"乙",men:"伤",god:"虎"}),
 base({key:"震",tian:"丙",di:"辛",men:"杜"}),
 base({key:"中",tian:"己",di:"甲",men:"景"}),
 base({key:"兌",tian:"乙",di:"庚",men:"死"}),
 base({key:"艮",tian:"壬",di:"丁",men:"惊"}),
 base({key:"坎",tian:"辛",di:"丙",men:"开"}),
 base({key:"乾",tian:"戊",di:"癸",men:"休"})];
beforeEach(()=>{
 vi.resetAllMocks();vi.mocked(isTauri).mockReturnValue(true);
 rpc.mockImplementation(async (action,query)=>{
  expect(action).toBe("dunjia/fa-p1-original-native");
  const {method,family,args}=query as any;
  expect(method).toBe("buildFaP1P2NativeBatch");
  expect(family).toBe("calc");
  expect(args[0].cells[0]).toMatchObject({palaceNum:1,tianGan:"甲",diGan:"己",door:"休"});
  expect(args[0].jiXingPalaces).toContain(1);
  const out={
   dangers:[{type:"击刑",oneChar:"刑",symbol:"甲",severity:6,note:"争执损耗",palaceName:"巽"}],
   wuHe:{pairs:[{ganA:"甲",ganB:"己",palaceA:1,palaceB:5,nameA:"巽",nameB:"中",sameP:false}],tianDiHe:[]},
   panType:{type:"伏吟",text:"天地盘干重叠"},guGua:[],
   jieHua:[{palaceName:"巽",tianGan:"甲",worstSeverity:6,mie:["移出危险物"],placements:[{where:"本宫",text:"古籍解化"}],notes:["击刑危害最烈"]}],
   protect:[{label:args[1].topic,gan:"甲",palaceNum:1,palaceName:"巽",advice:"宜解化"}],
   doc:["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"].map(gan=>({gan,text:gan+"物象"}))
  };
  return {ResultCode:0,Result:out,fullQimenModuleAvailable:false} as any;
 });
});
describe("奇门法奇门 P1 全盘分析 Windows 源/移动输入交互",()=>{
 it("一盘八宫映射→危险五合伏反吟→本宫筛选→十干物象，全部从原生 RPC",async()=>{
  render(<QiMenFaP1NativePanel evaluations={evaluations}/>);
  fireEvent.click(screen.getByRole("button",{name:"计算荀爽法判读"}));
  await waitFor(()=>expect(screen.getByLabelText("奇门荀爽法计算结果")).toBeTruthy());
  expect(screen.getByText(/伏吟／反吟：伏吟/)).toBeTruthy();
  expect(screen.getByText(/六害：1条/)).toBeTruthy();
  expect(screen.getByLabelText("荀爽六害本宫原文").textContent).toContain("争执损耗");
  const first=screen.getByRole("radio",{name:"巽宫",checked:true});
  first.focus();fireEvent.keyDown(first,{key:"ArrowRight"});
  await waitFor(()=>expect(screen.getByRole("radio",{name:"离宫",checked:true})).toHaveFocus());
  expect(screen.getByLabelText("荀爽六害本宫原文").textContent).toContain("当前无六害");
  expect(screen.queryByLabelText("荀爽法结构化结果")).not.toBeInTheDocument();
  fireEvent.click(screen.getByText("十干五合、天地合宫和孤寡化解"));
  expect(screen.getByText(/甲己：巽1／中5/)).toBeVisible();
  expect(rpc.mock.calls).toHaveLength(1);
  expect(screen.getByLabelText("荀爽法解化方案").textContent).toContain("无解化条目");
  fireEvent.click(screen.getByRole("radio",{name:"巽宫"}));
  expect(screen.getByLabelText("荀爽法解化方案").textContent).toContain("移出危险物");
 });
 it("切换成新的真实盘时撤销旧判读，必须重新调用 Rust，不自动伪造",async()=>{
  const {rerender}=render(<QiMenFaP1NativePanel evaluations={evaluations}/>);
  fireEvent.click(screen.getByRole("button",{name:"计算荀爽法判读"}));
  await waitFor(()=>expect(screen.getByLabelText("奇门荀爽法计算结果")).toBeTruthy());
  const next=evaluations.map(x=>({...x}));next[0].tian="壬";
  rerender(<QiMenFaP1NativePanel evaluations={next}/>);
  await waitFor(()=>expect(screen.queryByLabelText("奇门荀爽法计算结果")).toBeNull());
 });
 it("主题及命事模式真正传保护清单，切换选项会撤销过期判读",async()=>{
  render(<QiMenFaP1NativePanel evaluations={evaluations}/>);
  fireEvent.click(screen.getByRole("button",{name:"计算荀爽法判读"}));
  await waitFor(()=>expect(screen.getByLabelText("奇门荀爽法计算结果")).toBeTruthy());
  fireEvent.change(screen.getByLabelText("荀爽法奇门预测主题"),{target:{value:"career"}});
  fireEvent.change(screen.getByLabelText("荀爽法奇门命事盘"),{target:{value:"ming"}});
  expect(screen.queryByLabelText("奇门荀爽法计算结果")).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"计算荀爽法判读"}));
  await waitFor(()=>expect(screen.getByLabelText("奇门荀爽法计算结果")).toBeTruthy());
  const call=rpc.mock.calls[rpc.mock.calls.length-1];
  expect(call?.[1]).toMatchObject({family:"calc",method:"buildFaP1P2NativeBatch",args:[expect.anything(),{topic:"career",chartCategory:"ming"}]});
 });
 it("带真实四柱盘时走 P3 全入口，呈现财富事业婚恋而非伪造",async()=>{
  const pan={cells:[1,2,3,4,5,6,7,8,9].map((palaceNum,i)=>({palaceNum,tianGan:"甲乙丙丁戊己庚辛壬"[i],diGan:"戊",door:"生",god:i===0?"符":"合"})),
   ganzhi:{year:"甲子",month:"庚申",day:"乙酉",time:"丁亥"}};
  rpc.mockImplementationOnce(async(action,query)=>{
   expect(action).toBe("dunjia/fa-p1-original-native");
   expect(query).toMatchObject({family:"calc",method:"buildFaQimenAnalysis",args:[pan,{topic:"wealth",chartCategory:"shi"}]});
   return {ResultCode:0,fullQimenModuleAvailable:false,Result:{
    dangers:[],wuHe:{pairs:[],tianDiHe:[]},panType:{type:null,text:""},guGua:[],jieHua:[],protect:[],
    yongShen:{yongShenText:"用神：乙干",dayGan:{symbol:"乙",palaceName:"离"},timeGan:{symbol:"丁",palaceName:"震"}},
    wealth:{month:{zhi:"申",relation:"月令克用神"},industryHint:"行业取象",items:[{name:"戊·本钱",note:"存款",symbol:"戊",palaceName:"中",hazards:[]}],ganCai:[]},
    career:{industryHint:"事业原文",items:[],fuShi:[],zhuGan:[]},
    romance:{zhengYuan:[],taoHua:{muYu:{zhi:"巳",palaceName:"巽"}},trouble:["伏吟原文"],zhanTaoHua:"守正缘"}
   }} as any;
  });
  render(<QiMenFaP1NativePanel evaluations={evaluations} pan={pan}/>);
  fireEvent.click(screen.getByRole("button",{name:"计算荀爽法判读"}));
  await waitFor(()=>expect(screen.getByLabelText("荀爽法奇门P3分论")).toBeTruthy());
  expect(screen.getByText("用神：乙干")).toBeTruthy();
  const originalP3=screen.getByLabelText("荀爽法奇门P3分论").textContent||"";
  expect(originalP3).toContain("戊·本钱");
  expect(originalP3).toContain("事业原文");
  expect(originalP3).toContain("守正缘");
  expect(screen.queryByText(/分论需要完整四柱/)).toBeNull();
 });
 it("原始盘四柱缺失或非法时严格不触发 P3，而只使用既有 P1/P2",async()=>{
  const pan={cells:Array.from({length:9},(_,i)=>({palaceNum:i+1,tianGan:"甲",diGan:"己"})),ganzhi:{year:"甲子",month:"乙丑",day:"甲卯",time:"丁亥"}};
  rpc.mockImplementationOnce(async(_action,query)=>{
   expect(query).toMatchObject({family:"calc",method:"buildFaP1P2NativeBatch",args:[pan,{topic:"wealth",chartCategory:"shi"}]});
   return {ResultCode:0,fullQimenModuleAvailable:false,Result:{dangers:[],wuHe:{pairs:[],tianDiHe:[]},panType:{type:null,text:""},jieHua:[],protect:[],guGua:[],doc:[]}} as any;
  });
  render(<QiMenFaP1NativePanel evaluations={evaluations} pan={pan}/>);
  expect(screen.getByText(/分论需要完整四柱/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"计算荀爽法判读"}));
  await waitFor(()=>expect(screen.getByLabelText("奇门荀爽法计算结果")).toBeTruthy());
  expect(screen.queryByLabelText("荀爽法奇门P3分论")).toBeNull();
 });
 it("不足八宫拒绝发送，网页路径也不会伪造判读",()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  render(<QiMenFaP1NativePanel evaluations={[evaluations[0]]}/>);
  fireEvent.click(screen.getByRole("button",{name:"计算荀爽法判读"}));
  expect(screen.getByRole("status").textContent).toContain("不足八宫");
  expect(rpc).not.toHaveBeenCalled();
 });
});

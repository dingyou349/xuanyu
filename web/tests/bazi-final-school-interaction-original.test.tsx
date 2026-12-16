import React,{useState} from "react";
import {afterEach,describe,it,expect,vi} from "vitest";
import {render,screen,fireEvent,waitFor,within} from "@testing-library/react";
import {baziStyleOnSchoolChange} from "../src/renderers/bazi/baziSchoolStyleOriginal";
import {BaZiStudio} from "../src/renderers/bazi/BaZiStudio";
import {BaZiAncientBoard} from "../src/renderers/bazi/BaZiAncientBoard";
import {DEFAULT_BAZI_OPT,type BaZiOpt} from "../src/renderers/bazi/settings/baziSettingsConstants";
import {resetStudioPreferencesForTest} from "../src/hooks/useStudioPreferences";
import {chooseSelectOption,openSelect} from "./helpers/select";

const columns:any={
  year:{ganzi:"甲子",stem:{cell:"甲",relative:"比肩"},branch:{cell:"子"},
    stemInBranch:[],naying:"海中金",nayingPhase:"死",ganziPhase:"沐浴"},
  month:{ganzi:"丙寅",stem:{cell:"丙"},branch:{cell:"寅"},
    stemInBranch:[],naying:"炉中火",nayingPhase:"长生"},
  day:{ganzi:"甲辰",stem:{cell:"甲"},branch:{cell:"辰"},
    stemInBranch:[],naying:"覆灯火",nayingPhase:"冠带"},
  time:{ganzi:"庚午",stem:{cell:"庚"},branch:{cell:"午"},
    stemInBranch:[],naying:"路旁土",nayingPhase:"帝旺"},
  tai:{ganzi:"乙巳",stem:{cell:"乙"},branch:{cell:"巳"},
    stemInBranch:[],naying:"覆灯火",nayingPhase:"临官"},
};
const sample:any={fourColumns:columns,nongli:{year:1990,month:"四月",day:"廿四"},
  direction:[],smallDirection:[],
  gejuYongShen:{schools:[{school:"格局派",verdict:"正官格",
    xi:["金","土"],ji:["木"],note:"原典喜忌"}]},
  mangpai:{cells:[{role:"主",label:"日柱"},{role:"宾",label:"年柱"}]},
};
function Studio(){
  const [opt,setOpt]=useState<BaZiOpt>({...DEFAULT_BAZI_OPT,school:"zonghe"});
  const [style,setStyle]=useState<"fine"|"simple"|"ancient">("fine");
  const [drawer,setDrawer]=useState(false);
  return <>
    <output data-testid="style">{style}</output>
    <BaZiStudio baziResult={sample} columns={columns}
      chartName="样例" chartParams={{date:"1990-05-18",time:"12:00:00",zone:"+08:00"}}
      baziChartStyle={style} setBaziChartStyle={setStyle}
      baziOpt={opt} setBaziOpt={setOpt}
      showMobileSettingsDrawer={drawer} setShowMobileSettingsDrawer={setDrawer}/>
  </>;
}
function enterProStudio() {
  const pro = screen.queryByRole("radio", { name: /专业/ });
  if (pro) fireEvent.click(pro);
}
function openSettings() {
  const pin = screen.queryByRole("button", { name: /固定左侧参数栏/ });
  if (pin) {
    fireEvent.click(pin);
    return;
  }
  const btn = screen.queryByRole("button", { name: /命盘参数|八字参数/ });
  if (btn) fireEvent.click(btn);
}
afterEach(() => {
  localStorage.clear();
  resetStudioPreferencesForTest();
  vi.unstubAllGlobals();
});
describe("八字最后功能覆盖审计：原版纳音古法流派/盘式联动与古法流派提示",()=>{
  it("盘式和手机流派通过共享单选组暴露选中状态并支持键盘", async()=>{
    const desktop = render(<Studio/>);
    enterProStudio();
    const styles=screen.getByRole("radiogroup",{name:"盘式切换"});
    const fine=within(styles).getByRole("radio",{name:"细盘",checked:true});
    fine.focus();fireEvent.keyDown(fine,{key:"ArrowRight"});
    const simple=within(styles).getByRole("radio",{name:"简盘"});
    await waitFor(()=>expect(simple).toHaveFocus());
    expect(simple).toBeChecked();
    fireEvent.keyDown(simple,{key:"ArrowRight"});
    const ancient=within(styles).getByRole("radio",{name:"古法盘"});
    await waitFor(()=>expect(ancient).toHaveFocus());
    expect(ancient).toBeChecked();
    expect(screen.getByTestId("style").textContent).toBe("ancient");
    expect(localStorage.getItem("baziChartStyle")).toBe("ancient");
    desktop.unmount();

    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    render(<Studio/>);
    enterProStudio();
    const schools=screen.getByRole("radiogroup",{name:"主用流派速切"});
    const general=within(schools).getByRole("radio",{name:"综合总论",checked:true});
    general.focus();fireEvent.keyDown(general,{key:"ArrowRight"});
    const next=within(schools).getByRole("radio",{name:"扶抑定用"});
    await waitFor(()=>expect(next).toHaveFocus());
    expect(next).toBeChecked();
    localStorage.removeItem("baziChartStyle");
  });
  it("再次选择当前盘式和流派仍保留手动操作行为",()=>{
    localStorage.removeItem("baziChartStyle");
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    render(<Studio/>);
    enterProStudio();
    fireEvent.click(within(screen.getByRole("radiogroup",{name:"盘式切换"})).getByRole("radio",{name:"细盘"}));
    expect(localStorage.getItem("baziChartStyle")).toBe("fine");
    const schools=screen.getByRole("radiogroup",{name:"主用流派速切"});
    fireEvent.click(within(schools).getByRole("radio",{name:"纳音古法"}));
    expect(screen.getByTestId("style")).toHaveTextContent("fine");
    const marks=screen.getByRole("button",{name:"主宾喜忌"});
    expect(marks).toHaveAttribute("aria-pressed","true");
    fireEvent.click(marks);
    expect(marks).toHaveAttribute("aria-pressed","false");
    fireEvent.click(within(schools).getByRole("radio",{name:"纳音古法"}));
    expect(marks).toHaveAttribute("aria-pressed","true");
    localStorage.removeItem("baziChartStyle");
  });
  it("原版 BaZi.js: 切入纳音临时切古法盘，离开恢复此前细盘，不污染存储盘式",()=>{
    const initial={...DEFAULT_BAZI_OPT,school:"zonghe" as const};
    const na={...initial,school:"nayin" as const};
    const ge={...initial,school:"geju" as const};
    const a=baziStyleOnSchoolChange(initial,na,{
      currentStyle:"fine",restoreStyle:null,userStyleTouched:false});
    expect(a).toEqual({style:"ancient",restoreStyle:"fine"});
    expect(baziStyleOnSchoolChange(na,ge,{
      currentStyle:a.style,restoreStyle:a.restoreStyle,userStyleTouched:false}))
      .toEqual({style:"fine",restoreStyle:null});
    expect(baziStyleOnSchoolChange(initial,na,{
      currentStyle:"simple",restoreStyle:null,userStyleTouched:true}))
      .toEqual({style:"simple",restoreStyle:null});
    expect(baziStyleOnSchoolChange(na,ge,{
      currentStyle:"ancient",restoreStyle:null,userStyleTouched:false}))
      .toEqual({style:"ancient",restoreStyle:null});
  });
  it("桌面三栏真实交互：流派切换自动入古法、离开恢复，手动选择最高优先",()=>{
    render(<Studio/>);
    enterProStudio();
    openSettings();
    expect(screen.getByTestId("style").textContent).toBe("fine");
    fireEvent.click(screen.getByRole("tab",{name:"口径"}));
    chooseSelectOption("主用流派","纳音古法");
    expect(screen.getByTestId("style").textContent).toBe("ancient");
    expect(document.querySelector(".xuanyu-bazi-ancient")).not.toBeNull();
    chooseSelectOption("主用流派","月令格局");
    expect(screen.getByTestId("style").textContent).toBe("fine");
    fireEvent.click(screen.getByRole("radio",{name:"简盘"}));
    expect(screen.getByTestId("style").textContent).toBe("simple");
    chooseSelectOption("主用流派","纳音古法");
    expect(screen.getByTestId("style").textContent).toBe("simple");
  });
  it("时间算法原版3项可选、春分定卯时原版未实现项保留但禁用",()=>{
    render(<Studio/>);
    enterProStudio();
    openSettings();
    openSelect("时间算法");
    const options=screen.getAllByRole("option");
    expect(options.map(x=>x.textContent)).toEqual(["真太阳时","平太阳时","直接时间","春分定卯时（未实现）"]);
    expect(options[3]).toHaveAttribute("aria-disabled","true");
    expect(options.slice(0,3).every(x=>x.getAttribute("aria-disabled")!=="true")).toBe(true);
  });
  it("原版古法盘格局派喜忌说明与关闭流派标记的交互一致",()=>{
    const {rerender}=render(<BaZiAncientBoard baziResult={sample}
      school="geju" showSchoolMarks/>);
    expect(screen.getByText("格局派·正官格")).toBeTruthy();
    expect(screen.getByText("喜 金·土")).toBeTruthy();
    expect(screen.getByText("忌 木")).toBeTruthy();
    rerender(<BaZiAncientBoard baziResult={sample} school="geju" showSchoolMarks={false}/>);
    expect(screen.queryByText("格局派·正官格")).toBeNull();
    rerender(<BaZiAncientBoard baziResult={sample} school="mangpai" showSchoolMarks/>);
    expect(screen.getByText("盲派")).toBeTruthy();
    expect(screen.getByText(/主位 日柱/)).toBeTruthy();
    rerender(<BaZiAncientBoard baziResult={sample} school="nayin" showSchoolMarks/>);
    expect(screen.queryByText("盲派")).toBeNull();
  });
});

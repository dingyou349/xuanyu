/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, it, expect } from "vitest";
import { originalPrimaryEventAnnotations } from "../src/direction/astroPrimaryEventAnnotations";
import { originalPrimaryFrameScheduler } from "../src/direction/astroPrimaryFrameScheduler";
import { originalPrimaryLiftLuma, originalPrimaryPointVisual, originalPrimaryMovingVisual, ORIGINAL_PD_POINT_COLORS } from "../src/direction/astroPrimaryPointVisualsOriginal";

describe("direction-primary-event-annotations", () => {
describe("主限球面所选事件的参考标注",()=>{
 it("黄道相位的迫星、应星、坐标和位置圈使用真实事件语义",()=>{
  expect(originalPrimaryEventAnnotations({
   promId:"S_Pluto_90",sigId:"N_North Node_0",category:"Z",kind:"hour-circle",
   lon:317.083333,lat:15.283333,ra:319.533333,decl:-15.716667
  })).toEqual({
   prom:"迫星·冥王星·90°",sig:"应星·北交",
   coordinates:"λ=317°05′ β=15°17′ · α=319°32′ δ=-15°43′",
   encounter:"黄道取相位 90° · 时圈相遇"
  });
 });
 it("合相、世俗、特殊点与角分进位沿用参考文案",()=>{
  expect(originalPrimaryEventAnnotations({
   promId:"N_Moon_0",sigId:"N_Cusp2_0",category:"M",kind:"sampled",
   lon:-.001,lat:-1.9999,ra:12.9999,decl:-.5
  })).toEqual({
   prom:"迫星·月亮·合",sig:"应星·第2宫头",
   coordinates:"λ=360°00′ β=-2°00′ · α=13°00′ δ=-0°30′",
   encounter:"世俗相位 合(半弧比例)"
  });
  expect(originalPrimaryEventAnnotations({
   promId:"FS_Aldebaran_0",sigId:"A_Asc",category:"Z",kind:"horizon-east",
   lon:69,lat:0,ra:70,decl:22
  })).toMatchObject({prom:"迫星·Aldebaran",sig:"应星·上升",encounter:"地平·升相遇"});
 });
 it("南半球读法只旋转黄经标注，其他坐标保持物理值",()=>{
  const event={promId:"N_Moon_0",sigId:"A_Asc",category:"Z",kind:"horizon-east" as const,
   lon:317.083333,lat:15.283333,ra:319.533333,decl:-15.716667};
  expect(originalPrimaryEventAnnotations({...event,labelTurn:180}).coordinates)
   .toBe("λ=137°05′ β=15°17′ · α=319°32′ δ=-15°43′");
  expect(originalPrimaryEventAnnotations({...event,labelTurn:NaN}).coordinates)
   .toBe("λ=317°05′ β=15°17′ · α=319°32′ δ=-15°43′");
 });
});
});

describe("direction-primary-original-glyph-wake", () => {
/** Fixed expected colors executed directly from Windows
 * astro3d/labelSprite.js::liftLuma (same original source, not this helper). */
describe("Windows主限原版发光星象字形与亮度金标",()=>{
 it("原版十星、四轴、南北交点颜色及虚点三种类别",()=>{
  expect(ORIGINAL_PD_POINT_COLORS.Sun).toBe("#ffd24d");
  expect(ORIGINAL_PD_POINT_COLORS.Moon).toBe("#e8ecf2");
  expect(ORIGINAL_PD_POINT_COLORS.Mercury).toBe("#9db4d8");
  expect(ORIGINAL_PD_POINT_COLORS.Mars).toBe("#e05a4e");
  expect(ORIGINAL_PD_POINT_COLORS.Jupiter).toBe("#e8a04c");
  expect(ORIGINAL_PD_POINT_COLORS.Saturn).toBe("#c9b178");
  expect(ORIGINAL_PD_POINT_COLORS.Uranus).toBe("#6fd6d0");
  expect(ORIGINAL_PD_POINT_COLORS.Neptune).toBe("#5f8fe0");
  expect(ORIGINAL_PD_POINT_COLORS.Pluto).toBe("#9a6fb0");
  expect(ORIGINAL_PD_POINT_COLORS.MC).toBe("#ffd700");
  expect(ORIGINAL_PD_POINT_COLORS["North Node"]).toBe("#a99ac6");
  expect(originalPrimaryPointVisual("N_Sun_0","planet")).toMatchObject({
   text:"A",astroFont:true,color:"#ffd24d",size:.058,isVirtual:false});
  expect(originalPrimaryPointVisual("N_Aldebaran_0","star")).toMatchObject({
   text:"★毕宿五",astroFont:true,size:.045,isVirtual:false});
  expect(originalPrimaryPointVisual("D_Saturn_60","aspect")).toMatchObject({
   text:"GP",astroFont:true,color:"#8a8a8a",size:.04,isVirtual:true});
  expect(originalPrimaryPointVisual("S_Mars_90","aspect").text).toBe("ER");
  expect(originalPrimaryPointVisual("N_Moon_180","aspect").text).toBe("BW");
  expect(originalPrimaryPointVisual("A_Venus_0","antiscia")).toMatchObject({
   isVirtual:true,color:"#8a8a8a",size:.008});
  expect(originalPrimaryPointVisual("T_Sun_0","term")).toMatchObject({
   isVirtual:true,color:"#8a8a8a",size:.008});
  expect(originalPrimaryPointVisual("N_MC_0","angle").text).toBe("1");
  expect(originalPrimaryPointVisual("HC_Cusp2_0","cusp")).toMatchObject({
   text:"2宫",astroFont:false});
  expect(originalPrimaryMovingVisual("S_Pluto_90","aspect")).toEqual({
   text:"JR",astroFont:true,size:.06,minSize:8.5});
  expect(originalPrimaryMovingVisual("A_Venus","antiscia")).toMatchObject({
   text:"金星·映",astroFont:false,size:.046});
  expect(originalPrimaryMovingVisual("C_Venus","antiscia").text).toBe("金星·反映");
  expect(originalPrimaryMovingVisual("T_Sun_Aries","term").text).toBe("太阳·界");
 });
 it("直接执行Windows原版liftLuma的独立 HSL 数值：不能用RGB混亮代替",()=>{
  for(const [source,reference] of [
   ["#ffd24d","#ffd24d"],["#e05a4e","#e15d51"],
   ["#5f8fe0","#5f8fe0"],["#9a6fb0","#a37bb7"],
   ["#8a8a8a","#999999"],["#ffff00","#ffff33"],
  ])expect(originalPrimaryLiftLuma(source)).toBe(reference);
  expect(originalPrimaryLiftLuma("#e05a4e",0)).toBe("#e05a4e");
 });
});
describe("Windows主限天球唤醒渲染和GPU生命周期",()=>{
 const setup=()=>{
  let seq=0,frames=0;
  const queue=new Map<number,()=>void>();
  const request=(cb:()=>void)=>{const id=++seq;queue.set(id,cb);return id;};
  const cancel=(id:number)=>{queue.delete(id);};
  const draw=()=>{frames++;};
  const step=()=>{
   const it=queue.entries().next();
   if(it.done)return false;
   const [id,cb]=it.value;queue.delete(id);cb();return true;
  };
  const scheduler=originalPrimaryFrameScheduler(request,cancel,draw);
  return {scheduler,step,queue,draws:()=>frames};
 };
 it("无交互绝无后台RAF，多个唤醒请求折叠为单个定额帧",()=>{
  const t=setup();
  expect(t.queue.size).toBe(0);
  t.scheduler.wake(3);t.scheduler.wake(1);t.scheduler.wake(2);
  expect(t.queue.size).toBe(1);
  for(let i=0;i<3;i++)expect(t.step()).toBe(true);
  expect(t.draws()).toBe(3);
  expect(t.queue.size).toBe(0);
  expect(t.step()).toBe(false);
  expect(t.scheduler.snapshot().pending).toBe(false);
  t.scheduler.wake(1);t.step();
  expect(t.draws()).toBe(4);
 });
 it("丢失上下文暂停并取消挂起帧，恢复再唤醒，不会重复积累",()=>{
  const t=setup();t.scheduler.wake(6);
  expect(t.queue.size).toBe(1);
  t.scheduler.pause();
  expect(t.queue.size).toBe(0);
  t.scheduler.wake(2);
  expect(t.step()).toBe(false);
  expect(t.scheduler.snapshot().paused).toBe(true);
  t.scheduler.resume();
  expect(t.queue.size).toBe(1);
  for(let i=0;i<6;i++)t.step();
  expect(t.draws()).toBe(6);
  expect(t.queue.size).toBe(0);
 });
 it("卸载释放调度请求，卸载后按钮或异步尾帧绝不重新渲染",()=>{
  const t=setup();t.scheduler.wake(10);
  expect(t.queue.size).toBe(1);
  t.scheduler.dispose();
  expect(t.queue.size).toBe(0);
  t.scheduler.wake(12);t.scheduler.resume();
  expect(t.step()).toBe(false);
  expect(t.draws()).toBe(0);
  expect(t.scheduler.snapshot()).toEqual({
   pending:false,frames:0,paused:true,disposed:true});
 });
});
});

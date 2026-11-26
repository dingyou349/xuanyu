/** Original PDSphereEngine wake/needsFrames:
 * no continuous RAF while idle, one pending RAF per canvas, and no callbacks
 * after loss/disposal. Suppress drawing during WebGL context loss. */
export function originalPrimaryFrameScheduler(
 request:(frame:()=>void)=>number,
 cancel:(id:number)=>void,
 draw:()=>void
){
 let id:number|null=null,frames=0,paused=false,disposed=false;
 const pump=()=>{
  id=null;
  if(paused||disposed)return;
  draw();
  frames=Math.max(0,frames-1);
  if(frames>0)schedule();
 };
 const schedule=()=>{
  if(id===null&&!paused&&!disposed)id=request(pump);
 };
 const wake=(count=2)=>{
  if(disposed)return;
  if(!Number.isFinite(count)||count<=0)return;
  frames=Math.max(frames,Math.min(60,Math.ceil(count)));
  schedule();
 };
 const pause=()=>{
  if(disposed)return;
  paused=true;
  if(id!==null){cancel(id);id=null;}
 };
 const resume=()=>{
  if(disposed)return;
  paused=false;wake(3);
 };
 const dispose=()=>{
  if(id!==null){cancel(id);id=null;}
  paused=true;disposed=true;frames=0;
 };
 return {wake,pause,resume,dispose,
  snapshot:()=>({pending:id!==null,frames,paused,disposed})};
}

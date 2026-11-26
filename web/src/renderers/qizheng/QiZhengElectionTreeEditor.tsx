import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import React,{useEffect,useState} from "react";
export type ElectionCondition={type:string;params?:Record<string,unknown>;conditions?:ElectionCondition[]};
const OPS=["all","any","not","xor"];
const LEAVES=["body_in_gong","body_in_xiu","dignity","dignity_seven","deg_lord",
 "speed_state","combust","day_night","asc_gong","body_rel","hua_lu"];
const REQUIRED:Record<string,string[]>={
 body_in_gong:["body","values"],body_in_xiu:["body","values"],
 dignity:["body","values"],dignity_seven:["body","values"],deg_lord:["body","values"],
 speed_state:["body"],combust:["body"],day_night:[],asc_gong:["values"],
 body_rel:["bodyA","bodyB"],hua_lu:["values"]
};
const DEFAULT_LEAF:ElectionCondition={type:"body_in_gong",params:{body:"日",values:["戌"]}};
export function validateElectionTree(value:unknown):ElectionCondition{
 let leaves=0;
 function parse(node:unknown,depth:number):ElectionCondition{
  if(depth>15)throw new Error("原生条件树最多嵌套15层");
  if(!node||typeof node!=="object"||Array.isArray(node))throw new Error("条件树节点必须为对象");
  const n=node as Record<string,unknown>;
  if(typeof n.type!=="string")throw new Error("条件类型不能为空");
  if(OPS.includes(n.type)){
   if(!Array.isArray(n.conditions)||n.conditions.length===0||n.conditions.length>24){
    throw new Error("逻辑组合至少包含一项，最多24项");
   }
   if(n.type==="not"&&n.conditions.length!==1)throw new Error("NOT必须恰好包含一项");
   return {type:n.type,conditions:n.conditions.map(c=>parse(c,depth+1))};
  }
  if(!LEAVES.includes(n.type))throw new Error("未支持的判据："+n.type);
  if(!n.params||typeof n.params!=="object"||Array.isArray(n.params))throw new Error("叶子参数必须是对象");
  const params=n.params as Record<string,unknown>;
  if(Object.hasOwn(params,"intervals"))throw new Error("禁止导入伪造的预计算区间");
  for(const key of REQUIRED[n.type]){
   if(!Object.hasOwn(params,key))throw new Error("判据缺少参数："+key);
  }
  leaves+=1;
  if(leaves>24)throw new Error("一次最多扫描24个真实叶条件");
  return {type:n.type,params:{...params}};
 }
 return parse(value,0);
}
function NodeEditor({node,depth,root,onChange,onDelete,newLeaf}:{
 node:ElectionCondition;depth:number;root:boolean;
 onChange:(next:ElectionCondition)=>void;onDelete:()=>void;newLeaf:()=>ElectionCondition;
}){
 const group=OPS.includes(node.type);
 const children=node.conditions||[];
 function replace(i:number,next:ElectionCondition){
  onChange({...node,conditions:children.map((n,j)=>j===i?next:n)});
 }
 function remove(i:number){onChange({...node,conditions:children.filter((_,j)=>j!==i)})}
 return <div aria-label={root?"择日根逻辑组":group?"择日嵌套逻辑组":"择日叶条件"}
  style={{borderLeft:"2px solid #aaa",paddingLeft:12,margin:"6px 0",display:"grid",gap:7}}>
  <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
   {group?<label>组合<ShadcnNativeSelect unstyled aria-label={root?"择日根组逻辑":"择日子组逻辑"} value={node.type} onChange={e=>{
    if(e.target.value==="not"&&children.length!==1)return;
    onChange({...node,type:e.target.value});
   }}>
    {OPS.map(x=><option key={x} value={x} disabled={x==="not"&&children.length!==1}>
     {x==="all"?"全部 AND":x==="any"?"任一 OR":x==="not"?"取反 NOT":"奇数命中 XOR"}</option>)}
   </ShadcnNativeSelect></label>:<span><strong>{node.type}</strong></span>}
   {!root&&<ShadcnButton unstyled type="button" onClick={onDelete}>删除此条件</ShadcnButton>}
  </div>
  {group?<>
    {children.map((child,i)=><NodeEditor key={i} node={child} depth={depth+1} root={false}
      onChange={next=>replace(i,next)} onDelete={()=>remove(i)} newLeaf={newLeaf}/>)}
    {depth<15&&(node.type!=="not"||children.length===0)&&<div style={{display:"flex",gap:8}}>
      <ShadcnButton unstyled type="button" onClick={()=>onChange({...node,conditions:[...children,newLeaf()]})}>添加子判据</ShadcnButton>
      <ShadcnButton unstyled type="button" onClick={()=>onChange({...node,conditions:[...children,{type:"all",conditions:[newLeaf()]}]})}>添加嵌套组</ShadcnButton>
    </div>}
   </>:<LeafJson node={node} onChange={onChange}/>}
 </div>;
}
function LeafJson({node,onChange}:{node:ElectionCondition;onChange:(node:ElectionCondition)=>void}){
 const [draft,setDraft]=useState(JSON.stringify(node.params||{},null,2));
 const [error,setError]=useState("");
 useEffect(()=>{setDraft(JSON.stringify(node.params||{},null,2));setError("")},[node.type,node.params]);
 return <div>
   <ShadcnTextarea unstyled aria-label={"判据参数JSON "+node.type} value={draft} onChange={e=>setDraft(e.target.value)}
    rows={3} style={{maxWidth:"100%",width:330,fontSize:12}}/>
   <ShadcnButton unstyled type="button" onClick={()=>{
    try{
     const parsed=JSON.parse(draft) as unknown;
     const valid=validateElectionTree({type:node.type,params:parsed});
     onChange(valid);setError("");
    }catch(e){setError(e instanceof Error?e.message:String(e))}
   }}>应用参数</ShadcnButton>
   {error&&<span role="alert">{error}</span>}
 </div>;
}
export function QiZhengElectionTreeEditor({value,onChange,newLeaf}:{
 value:ElectionCondition;onChange:(value:ElectionCondition)=>void;newLeaf:()=>ElectionCondition;
}){
 const [draft,setDraft]=useState(JSON.stringify(value,null,2));
 const [error,setError]=useState("");
 useEffect(()=>{setDraft(JSON.stringify(value,null,2))},[value]);
 return <section aria-label="七政多条件可视编辑器" style={{display:"grid",gap:8,border:"1px solid var(--xy-border-strong)",padding:9}}>
  <p style={{margin:0,fontSize:12}}>按原版 AND / OR / NOT / XOR 创建任意嵌套条件；叶参数可单独修改。高级 JSON 可导入整个条件树，实际计算会再次由 Rust 验证。</p>
  <NodeEditor node={value} depth={0} root onChange={onChange} onDelete={()=>{}} newLeaf={newLeaf}/>
  <details>
   <summary>高级：导入或编辑完整条件树 JSON</summary>
   <ShadcnTextarea unstyled aria-label="条件树 JSON" value={draft} onChange={e=>setDraft(e.target.value)}
    rows={12} style={{width:"100%",fontFamily:"monospace",fontSize:12}}/>
   <ShadcnButton unstyled type="button" onClick={()=>{
     try{
      const data=validateElectionTree(JSON.parse(draft));
      onChange(data);setError("");
     }catch(e){setError(e instanceof Error?e.message:String(e))}
   }}>应用条件树 JSON</ShadcnButton>
  </details>
  {error&&<p role="alert">{error}</p>}
 </section>;
}

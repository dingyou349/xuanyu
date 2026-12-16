import {useEffect,useState} from "react";
import {Table} from "@/components/ui/table";
import {invokeUniversalBackendRpc} from "../../platform/tauriBridge";
type Column={ganzi:string;naying:string};
type Columns={year:Column;month:Column;day:Column;time:Column};
type OriginalSourceResponse={ResultCode:number;Result:unknown;completeModuleAvailable:false};
export function JieQiOriginalFourColumnsPanel({sourceItem}:{sourceItem:unknown}){
 const [cols,setCols]=useState<Columns|null>(null);
 const [message,setMessage]=useState("");
 const hasSource=sourceItem&&typeof sourceItem==="object"&&!Array.isArray(sourceItem)&&
  ["bazi","nongli","fourColumns"].some(k=>k in sourceItem);
 const key=hasSource?JSON.stringify(sourceItem):"";
 useEffect(()=>{
  setCols(null);setMessage("");
  if(!hasSource||!key)return;
  // 网页与桌面同源：trad/source-multi 已接入 /predict/native，失败时下方显式未取数。
  let active=true;
  void (async()=>{
   const first=await invokeUniversalBackendRpc<OriginalSourceResponse>("trad/source-multi",{
     family:"jieqi",method:"getJieqiFourColumns",args:[JSON.parse(key)]
   });
   if(first?.ResultCode!==0||first.completeModuleAvailable!==false)
    throw Error("节气四柱提取不可用");
   if(!first.Result)return;
   const next=await invokeUniversalBackendRpc<OriginalSourceResponse>("trad/source-multi",{
     family:"jieqi",method:"compactFourColumns",args:[first.Result]
   });
   if(next?.ResultCode!==0||next.completeModuleAvailable!==false)
    throw Error("节气四柱标准化不可用");
   if(active)setCols(next.Result as Columns);
  })().catch(e=>{if(active)setMessage(e instanceof Error?e.message:String(e))});
  return()=>{active=false};
 },[hasSource,key]);
 if(!hasSource)return null;
 return <section aria-label="节气盘四柱" className="result-block">
  <h4>节气盘四柱</h4>
  {message&&<p role="status">{message}</p>}
  {cols&&<Table density="compact" containerProps={{className:"table-scroll"}}><thead><tr>
   {(["year","month","day","time"] as const).map((k,i)=><th key={k} scope="col">{["年柱","月柱","日柱","时柱"][i]}</th>)}
   </tr></thead><tbody><tr>
   {(["year","month","day","time"] as const).map(k=><td key={k}>{cols[k]?.ganzi||"未提供"} {cols[k]?.naying||""}</td>)}
   </tr></tbody></Table>}
 </section>
}

import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { Table as SharedTable } from "@/components/ui/table";
import { useId, type ReactNode } from "react";
import { Field, FieldLabel } from "../../components/ui/field";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger } from "../../components/ui/select";
import { Button } from "../../components/ui/button";

type Choice = {value:string;label:string};
export function LabSelect({label,value,groups,onChange}:{label:string;value:string;groups:{label?:string;items:readonly Choice[]}[];onChange:(value:string)=>void}) {
  const id=useId(), selected=groups.flatMap(group=>group.items).find(item=>item.value===value);
  return <Field><FieldLabel htmlFor={id}>{label}</FieldLabel>
    <Select value={value} onValueChange={next => {if (typeof next === "string") onChange(next);}}>
      <SelectTrigger id={id}>{selected?.label || value}</SelectTrigger>
      <SelectContent>{groups.map((group,index)=><SelectGroup key={group.label || index}>
        {group.label && <SelectLabel>{group.label}</SelectLabel>}
        {group.items.map(item=><SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>)}
      </SelectGroup>)}</SelectContent>
    </Select>
  </Field>;
}

export function LabNotice({title,hasBirth,reason,natalLoading,natalError,onRetryNatal,error,retry,unsolved}: {
  title:string;hasBirth:boolean;reason?:string;natalLoading?:boolean;natalError?:string;onRetryNatal?:()=>void;
  error?:string;retry:()=>void;unsolved?:boolean;
}) {
  const message=natalLoading ? "正在计算本命基准盘…" : natalError ? `本命基准盘计算失败：${natalError}` :
    !hasBirth ? reason || "缺少真实本命及完整出生资料" : error ? `${title}计算失败：${error}` :
    unsolved ? "这张盘算不出这个时刻，高纬的受孕盘常有这种情况。" : `正在计算${title}…`;
  const failed=!natalLoading && !!(natalError || hasBirth && error);
  const pending=!!natalLoading || hasBirth && !natalError && !error && !unsolved;
  const retryAction=(natalError && onRetryNatal || error) ? <Button type="button" onClick={natalError ? onRetryNatal : retry}>重试</Button> : undefined;
  return <div className="grid min-h-48 min-w-0 place-items-center p-4 text-center wrap-anywhere"><ResultFeedback compact loading={pending} loadingText={message}
    error={failed ? message : undefined} empty={!pending && !failed ? message : undefined} action={retryAction}/></div>;
}

export function LabTable({title,note,headers,children,empty=false,fitToPane=false}:{
  title:string;note?:string;headers:string[];children:ReactNode;empty?:boolean;fitToPane?:boolean;
}) {
  return <InspectorSection title={title} description={note}>
      <SharedTable density="compact" fitToPane={fitToPane} aria-label={title}>
        <thead><tr>{headers.map(header=><th scope="col" key={header}>{header}</th>)}</tr></thead>
        <tbody>{empty ? <tr><td colSpan={headers.length}>搜索范围内无结果</td></tr> : children}</tbody>
      </SharedTable>
  </InspectorSection>;
}

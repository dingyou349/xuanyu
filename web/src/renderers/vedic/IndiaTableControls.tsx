import {useMemo,useSyncExternalStore,type ReactNode} from 'react';
import {FieldGroup} from '../../components/ui/field';
import {Empty,EmptyHeader,EmptyTitle,EmptyDescription} from '../../components/ui/empty';
import {Table,TableHeader,TableHead,TableBody,TableRow,TableCell} from '../../components/ui/table';
import {LabSelect} from '../auxiliary/LabControls';
import {indiaTableSettingsStore} from '../../platform/india/indiaTableSettings';
import './india-tables.css';

export function useIndiaTableSettings(){
  const serialized=useSyncExternalStore(indiaTableSettingsStore.subscribe,indiaTableSettingsStore.serialized,indiaTableSettingsStore.serialized);
  return useMemo(()=>JSON.parse(serialized) as ReturnType<typeof indiaTableSettingsStore.read>,[serialized]);
}
export function IndiaTableSelect({label,value,options,onChange}:{label:string;value:string|number;options:readonly {value:string|number;label:string}[];onChange:(v:string)=>void}){
  return <LabSelect label={label} value={String(value)} groups={[{items:options.map(o=>({value:String(o.value),label:o.label}))}]} onChange={onChange}/>;
}
export function IndiaTableFields({children}:{children:ReactNode}){return <FieldGroup className="india-table-fields">{children}</FieldGroup>;}
export function IndiaTableEmpty({title,description}:{title:string;description?:string}){
  return <Empty className="india-table-empty"><EmptyHeader><EmptyTitle>{title}</EmptyTitle>{description&&<EmptyDescription>{description}</EmptyDescription>}</EmptyHeader></Empty>;
}
export function IndiaDataTable({title,headers,rows,maxHeight}:{title:string;headers:string[];rows:ReactNode[][];maxHeight?:number}){
  return <Table className="india-data-table" aria-label={title} stickyHeader stickyFirstColumn
    containerProps={{className:'india-table-scroll',role:'region',tabIndex:0,'aria-label':`${title}表格，可滚动`,style:maxHeight?{maxHeight}:undefined}}>
    <TableHeader><TableRow>{headers.map((h,i)=><TableHead key={i} scope="col">{h}</TableHead>)}</TableRow></TableHeader>
    <TableBody>{rows.length?rows.map((row,i)=><TableRow key={i}>{row.map((cell,j)=><TableCell key={j}>{cell??'—'}</TableCell>)}</TableRow>):<TableRow><TableCell colSpan={headers.length}>这段时间里没有所选的穿界事件</TableCell></TableRow>}</TableBody>
  </Table>;
}

import {useState,type ReactNode} from 'react';
import {Button} from '../ui/button';
import {Table,TableBody,TableCell,TableHead,TableHeader,TableRow} from '../ui/table';
export type NativeColumn={key:string;title:ReactNode;note?:string;render?:(value:any,row:Record<string,any>)=>ReactNode;numeric?:boolean};
export function ResultTable({title,columns,rows,weather=false,pageSize:requestedPageSize=50}:{title:string;columns:NativeColumn[];rows:Record<string,any>[];weather?:boolean;pageSize?:number}){
  const pageSize=Number.isFinite(requestedPageSize)&&requestedPageSize>0?Math.floor(requestedPageSize)||1:50;
  const [page,setPage]=useState(0),last=Math.max(0,Math.ceil(rows.length/pageSize)-1),current=Math.min(page,last);
  const shown=rows.slice(current*pageSize,(current+1)*pageSize);
  return <>
    <p className="native-table-note">内容较宽时可横向滚动，首列固定。</p>
    <Table aria-label={title} density="compact" stickyHeader stickyFirstColumn wrap={weather} className={`native-result-table${weather?' native-result-table--weather':''}`} containerProps={{className:'native-result-scroll',role:'region',tabIndex:0,'aria-label':`${title}，可横向和纵向滚动`}}>
      <TableHeader><TableRow>{columns.map(c=><TableHead key={c.key} scope="col" className={c.numeric?'native-number':undefined}>{c.note?<span tabIndex={0} title={c.note} className="native-column-note">{c.title}</span>:c.title}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{shown.length?shown.map((row,i)=><TableRow key={current*pageSize+i} data-highlighted={row.state?true:undefined}>{columns.map(c=><TableCell key={c.key} className={c.numeric?'native-number':undefined}>{c.render?c.render(row[c.key],row):row[c.key]??'—'}</TableCell>)}</TableRow>):<TableRow><TableCell colSpan={Math.max(1,columns.length)}>暂无数据</TableCell></TableRow>}</TableBody>
    </Table>
    {rows.length>pageSize&&<nav className="xy-table-pages native-table-pages" aria-label={`${title}分页`}>
      <span role="status">第 {current*pageSize+1}–{Math.min((current+1)*pageSize,rows.length)} 行，共 {rows.length} 行</span>
      <div><Button variant="outline" size="sm" disabled={current===0} onClick={()=>setPage(0)}>首页</Button><Button variant="outline" size="sm" disabled={current===0} onClick={()=>setPage(current-1)}>上一页</Button>
        <Button variant="outline" size="sm" disabled={current===last} onClick={()=>setPage(current+1)}>下一页</Button><Button variant="outline" size="sm" disabled={current===last} onClick={()=>setPage(last)}>末页</Button></div>
    </nav>}
  </>;
}

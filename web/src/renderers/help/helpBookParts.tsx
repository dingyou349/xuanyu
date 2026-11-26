import type {ReactNode,Key} from 'react';
export {MUTED,BORDER,GOLD,h,p,ul,li,card,ct,body,title,wrap} from './helpDocStyle';
import './help-book.css';

export function kv(label:ReactNode,value:ReactNode,key?:Key){return <div key={key} className="help-book-kv"><span>{label}</span><span>{value}</span></div>;}
export function Lead({children}:{children:ReactNode}){return <p className="help-book-lead">{children}</p>;}
export function Section({title,children}:{title:string;children:ReactNode}){return <section className="help-book-section"><h3>{title}</h3>{children}</section>;}
export function Tip({tone='tip',label,children}:{tone?:'tip'|'note'|'warn';label?:string;children:ReactNode}){return <aside className={`help-book-tip is-${tone}`}><strong>{label??(tone==='warn'?'注意':tone==='note'?'说明':'提示')}</strong> {children}</aside>;}
export function Steps({items}:{items:ReactNode[]}){return <ol className="help-book-steps">{items.map((text,index)=><li key={index}>{text}</li>)}</ol>;}
export function OptionTable({rows,columns=[{key:'name',title:'选项'},{key:'values',title:'取值'},{key:'def',title:'缺省'},{key:'effect',title:'作用'}]}:{rows:Record<string,ReactNode>[];columns?:{key:string;title:string}[]}){
  return <div className="help-book-options" role="region" aria-label="选项说明，可横向滚动" tabIndex={0}><table><thead><tr>{columns.map(column=><th key={column.key} scope="col">{column.title}</th>)}</tr></thead>
    <tbody>{rows.map((row,index)=><tr key={index}>{columns.map(column=><td key={column.key}>{row[column.key]}</td>)}</tr>)}</tbody></table></div>;
}

// Explicit allowlist: these display components have no hooks or side effects.
[Lead,Section,Tip,Steps,OptionTable].forEach(component=>Object.assign(component,{__helpPure:true}));

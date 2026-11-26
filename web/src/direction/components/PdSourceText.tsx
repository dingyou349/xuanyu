import React from 'react';
// @ts-expect-error the source astrology font table is JavaScript
import {AstroMsg} from '../../renderers/astroClassical/astroText';
import {getCelestialGlyph,PD_ASPECT_GLYPHS} from '../directionConstants';
import {primarySourceBodies,primarySourceText} from '../pdOriginalTable';

export function PdBodyGlyph({body,label}:{body:string;label?:string}){
 const text=label??getCelestialGlyph(body),code=(AstroMsg as Record<string,string>)[body];
 if(typeof code!=='string'||code.length!==1)return <>{text}</>;
 return <span className="pd-source-text"><span className="pd-source-glyph" data-primary-source-glyph={body}
  aria-hidden="true">{code}</span><span className="pd-source-readable">{text}</span></span>;
}

/** Keep the readable Unicode text for assistive technology, while showing the
 * reference's bundled astrology font glyphs in the visible table. */
export function PdSourceText({id}:{id:string}){
 const label=primarySourceText(id),bodies=primarySourceBodies(id);
 const [prefix,,degree='0']=id.split('_');
 const aspect=['D','S','N'].includes(prefix)&&degree!=='0'?PD_ASPECT_GLYPHS[Number(degree)]:undefined;
 let offset=0;
 let styled=false;
 const parts:React.ReactNode[]=[];
 const appendText=(text:string)=>{
  const token=aspect?`${aspect}${degree}`:'';
  const at=token?text.indexOf(token):-1;
  if(at<0){parts.push(text);return;}
  parts.push(text.slice(0,at),<span key="aspect" className="pd-source-aspect">{aspect}</span>,
   <span key="degree" className="pd-source-degree">{degree}</span>,text.slice(at+token.length));
  styled=true;
 };
 bodies.forEach((body,index)=>{
  const code=(AstroMsg as Record<string,string>)[body];
  // Multi-character names such as 宿命点 are already readable system text.
  if(typeof code!=='string'||code.length!==1)return;
  const token=getCelestialGlyph(body),position=label.indexOf(token,offset);
  if(!token||position<0)return;
  appendText(label.slice(offset,position));
  parts.push(<span key={`${index}-${body}`} className="pd-source-glyph"
   data-primary-source-glyph={body}>{code}</span>);
  styled=true;
  offset=position+token.length;
 });
 appendText(label.slice(offset));
 if(!styled)return <>{label}</>;
 return <span className="pd-source-text"><span className="pd-source-visible" aria-hidden="true">{parts}</span>
  <span className="pd-source-readable">{label}</span></span>;
}

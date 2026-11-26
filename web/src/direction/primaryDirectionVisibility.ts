// Display selection from the installed 3.13 primary-direction table. The
// native engine and sky keep their complete event lists; this is a table rule.
type Row = {promittorId:string; significatorId:string};
type Options = {
  pdMethod?:string; pdProjection?:string; pdTerms?:number|boolean;
  pdAntiscia?:number|boolean; pdSignificators?:string[]; showPdBounds?:number|boolean;
  pdFramework?:string; pdtype?:number;
};
const core = new Set(['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus',
  'Neptune','Pluto','North Node','Pars Fortuna','Asc','MC','Vertex']);
const planets = /^(Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto)$/;
const base = (id:string) => {
  const parts=id.split('_');
  return parts.length<3 ? id : parts.slice(1,-1).join('_').trim();
};

export function primaryVisibleRows<T extends Row>(rows:T[], options:Options):T[] {
  // Dedicated bounds/release frameworks and term directions return their own
  // native event rosters, not the ordinary core aspect roster.
  if((options.pdFramework&&options.pdFramework!=='aspect')||options.pdtype===2||options.pdtype===3)return rows;
  const method=options.pdProjection==='horosa_legacy' ? 'horosa_legacy' : options.pdMethod || 'core_alchabitius';
  if(method!=='core_alchabitius')return rows;
  const terms=options.pdTerms===1||options.pdTerms===true;
  const antiscia=options.pdAntiscia===1||options.pdAntiscia===true;
  const showBounds=options.showPdBounds!==0&&options.showPdBounds!==false;
  const selected=options.pdSignificators||[];
  return rows.filter(({promittorId:prom,significatorId:sig})=>{
    const bound=prom.startsWith('T_')||sig.startsWith('T_');
    const sigBase=sig.split('_')[1]||'';
    const extra=/^(HC|FS|FSD|FSS|LT|PD|PC|MP|RP)_/.test(prom)
      || (['Desc','IC','Syzygy','Spirit'].some(name=>selected.includes(name)&&sigBase===name))
      || (selected.includes('Cusps')&&/^Cusp\d+$/.test(sigBase))
      || ((selected.includes('Stars')||selected.includes('Lots'))&&!!sigBase&&!planets.test(sigBase));
    if((bound||!core.has(base(prom))||!core.has(base(sig)))&&!(terms&&bound)&&!extra)return false;
    if(!showBounds&&!terms&&bound)return false;
    if(!antiscia&&(/^(A|C)_/.test(prom)||/^(A|C)_/.test(sig)))return false;
    return true;
  });
}

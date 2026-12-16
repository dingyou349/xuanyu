const fs=require('fs');
const path=require('node:path');
const base=path.resolve(__dirname,'../../.runtime/core/90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30');
const dicts=JSON.parse(fs.readFileSync(base+'/python/Lib/site-packages/zhconv/zhcdict.json','utf8'));
const merged={...dicts.zh2Hans, ...dicts.zh2CN};
// 保留多字 key===value 的**恒等条目**：zhconv 用「最长前缀匹配」，恒等长词条会压住短词的误转换
// （例：乾→干 与 乾卦→乾卦 并存，取长者 → 乾卦 不被转成 干卦）；单字恒等与 None 分支等价，可省略。
const entries=Object.entries(merged).filter(([k,v])=>k&&v&&(k!==v||[...k].length>1));
entries.sort((a,b)=> (b[0].length-a[0].length) || (a[0]<b[0]?-1:1));
const esc=s=>s.replace(/\\/g,'\\\\').replace(/"/g,'\\"');
const lines=entries.map(([k,v])=>`    ("${esc(k)}","${esc(v)}"),`);
const out=`// ─── 中文繁→简转换表（机械提取，勿手改）─────────────────────────────────\n// 来源：.runtime/core/90269b7e…/python/Lib/site-packages/zhconv/zhcdict.json\n//       zh2Hans ∪ zh2CN（即 zhconv.convert(s,"zh-cn") 的合并字典，${entries.length} 条；保留多字恒等条目，省略单字恒等条目）。\n// 用法：display_text() 内按「最长前缀匹配」逐字转换，等价 zhconv 的 maximal forward matching。\n// 注意：仅保留多字 key===value 恒等条目（长词优先匹配所需）；单字恒等条目与 None 分支数学等价，已省略。\n// 生成：node scripts/kin-contract-tables/gen-zh-cn-table.js\npub(crate) static ZH_CN: &[(&str, &str)] = &[\n${lines.join('\n')}\n];\n`;
fs.writeFileSync(process.env.TEMP+'/kinport/zh_cn_table.rs',out,'utf8');
console.log('entries',entries.length,'bytes',fs.statSync(process.env.TEMP+'/kinport/zh_cn_table.rs').size);

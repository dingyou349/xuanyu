const fs=require('fs');
const data=JSON.parse(fs.readFileSync(process.env.TEMP+'/kinport/twogan.json','utf8'));
const KEYS=["判斷","命格","基業","兄弟","行藏","婚姻","子息","收成"];
const esc=s=>s.replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/\r/g,'').replace(/\n/g,'\\n');
const rows=Object.keys(data).sort().map(k=>{
  const v=data[k];
  const parts=KEYS.map(key=>{
    const val=v[key];
    if (Array.isArray(val)) return val.map(x=>String(x)).join('\u0002');
    return val===undefined||val===null ? '' : String(val);
  });
  return `    ("${esc(k)}","${esc(parts.join('\u0001'))}"),`;
});
const out=`// ─── 鬼谷分定经「两头钳」组合库（机械提取，勿手改）──────────────────────\n// 来源：.runtime/core/90269b7e…/project/vendor/kinastro/astro/fendjing/data/twogan.pickle\n// 原结构：dict[str, dict]，键 = 年干+时干（10×10=100 条），值含 判斷/命格(list)/基業/兄弟/行藏/婚姻/子息/收成。\n// 编码：字段以 \\u{1} 连接，命格多行以 \\u{2} 连接（避免在源码里展开 100×8 段正文）。\nstatic TWOGAN: &[(&str, &str)] = &[\n${rows.join('\n')}\n];\nstatic TWOGAN_FIELDS: [&str; 8] = ["判斷", "命格", "基業", "兄弟", "行藏", "婚姻", "子息", "收成"];\n`;
fs.writeFileSync(process.env.TEMP+'/kinport/twogan_table.rs',out,'utf8');
console.log('entries',rows.length,'bytes',fs.statSync(process.env.TEMP+'/kinport/twogan_table.rs').size);

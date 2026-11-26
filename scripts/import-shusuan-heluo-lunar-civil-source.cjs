/** Source-executed lunar-javascript 1.7.7, never Rust-computed fixtures.
 * This is a separate civil lunar calendar; original HeLuo lunar-day
 * correspondence is NOT attested in the reference HeLuoMain source.
 */
const fs=require("fs"),path=require("path");
const {Solar,LunarYear}=require("../web/node_modules/lunar-javascript");
const root=path.resolve(__dirname,"..");
const starts=[
 [2020,5,21],[2023,3,20],[2023,4,18],[2025,6,22],
 [2026,2,15],[2033,12,20],[2034,1,18],
 [1990,5,18],[2000,2,27],[1900,1,29],[2099,12,19],
 [1801,4,3],[2397,12,21],[2017,7,20],[2012,5,20],
];
const cases=[];
for(const [year,month,day] of starts){
  for(let offset=-2;offset<=6;offset++){
    const solar=Solar.fromYmd(year,month,day).next(offset);
    const s=solar.toYmd();
    const lunar=solar.getLunar();
    const ly=LunarYear.fromYear(lunar.getYear());
    const target=ly.getMonths().filter(m=>
      m.getYear()===lunar.getYear()&&m.getMonth()===lunar.getMonth());
    if(target.length!==1)throw Error("Original lunar month missing/duplicate "+s);
    const expected={
      gregorianDate:s,lunarYear:lunar.getYear(),
      lunarMonth:lunar.getMonth(),lunarDay:lunar.getDay(),
      isLeap:lunar.getMonth()<0,monthLength:target[0].getDayCount(),
      isSmallMonth:target[0].getDayCount()===29,
      lunarYearText:lunar.getYearInChinese(),
      lunarMonthText:lunar.getMonthInChinese()+"月",
      lunarDayText:lunar.getDayInChinese(),
      heLuoIndexMapped:false,
    };
    cases.push({date:s,expected});
  }
}
const output=path.join(root,"web/src-tauri/test-data/shusuan-heluo-lunar-civil-original-oracle.json");
fs.writeFileSync(output,JSON.stringify({
  provenance:"unmodified pinned lunar-javascript 1.7.7 Solar/LunarYear source execution",
  note:"Independent civil lunar data only; NOT original HeLuo flow-day mapping.",
  cases,
})+"\n");
const summary=cases.reduce((a,c)=>(a[c.expected.isLeap?"leap":c.expected.isSmallMonth?"small":"big"]++,a),{leap:0,small:0,big:0});
console.log("Original civil lunar calendar oracle",cases.length,summary,"bytes",fs.statSync(output).size);

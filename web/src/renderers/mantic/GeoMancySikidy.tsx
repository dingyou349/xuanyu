import type { SikidyResult } from "../../platform/geomancy/sikidy";

// The source gives names and meanings, but does not pair these names with figures.
const MALAGASY_NAMES: ReadonlyArray<readonly [string, string, boolean?]> = [
  ["Taraiky", "消瘦；道路"], ["Alohotsy", "钱；不幸", true], ["Karija", "奴；冷语"], ["Adalo", "首领／子；泪", true],
  ["Alakaosy", "子；恶念", true], ["Alatsimay", "奴；恶念"], ["Adabara", "至圣／神"], ["Alokola", "屋；食"],
  ["Alikasajy", "符咒；哀悼"], ["Alabiavo", "水灵；喜"], ["Alahijana", "女；死"], ["Alahamora", "占者；群；忧"],
  ["Alikisy", "地；吉"], ["Alahasady", "食；怒", true], ["Asombola", "丰盛", true], ["Alakarabo", "盗；不幸", true],
];

export function GeoMancySikidy({ result }: { result: SikidyResult }) {
  const hits = Array.from({ length: 15 }, (_, i) => String(i + 2)).filter((key) => result.compare[key].equal);
  return <section className="xy-geomancy-sikidy" aria-label="异或表盘">
    <p className="xy-geomancy-sikidy-status">三道校验：<strong data-valid={result.valid}>{result.valid ? "通过" : "未过"}</strong>
      {result.red_sikidy && <strong className="xy-geomancy-sikidy-red">红 Sikidy（大凶）</strong>}</p>
    <div className="xy-geomancy-sikidy-grid">
      {Array.from({ length: 16 }, (_, index) => {
        const number = index + 1, column = result.columns[String(number)], prince = result.princes.includes(number);
        return <article className={`xy-geomancy-sikidy-column ${prince ? "is-prince" : "is-slave"}`} key={number}
          aria-label={`第 ${number} 列 ${column.name}，${prince ? "诸侯" : "奴隶"}，从上到下${column.rows.map((row) => row ? "单点" : "双点").join("、")}`}>
          <div className="xy-geomancy-sikidy-dots" aria-hidden="true">{column.rows.map((row, i) =>
            <div className="xy-geomancy-sikidy-dotrow" key={i}><span />{row === 0 && <span />}</div>)}</div>
          <div className="xy-geomancy-sikidy-meta"><span>{number}</span><strong>{column.name}</strong><small>{column.meaning}</small></div>
        </article>;
      })}
    </div>
    <div className="xy-geomancy-sikidy-compare">
      <h3>列比对 · 问者列对各主题列（15 组）</h3>
      {hits.length ? <div className="xy-geomancy-sikidy-hits">
        {hits.map((key) => <div className="xy-geomancy-sikidy-hit" key={key}>
          <strong>第 {key} 列 · {result.columns[key].name}</strong><span>{result.columns[key].meaning}</span>
        </div>)}
        <p>问者列与以上各列同形 —— 事之所系即在此。</p>
      </div> : <p>问者列与各主题列皆不同形：无直指之应，当以诸侯／奴隶分野与全局形势断。</p>}
    </div>
    <details className="xy-geomancy-sikidy-names">
      <summary>十六图形马达加斯加名（参考名录）</summary>
      <div className="xy-geomancy-sikidy-name-grid">{MALAGASY_NAMES.map(([name, meaning, lunar]) =>
        <div className="xy-geomancy-sikidy-name" key={name}><strong>{name}{lunar && <span>月</span>}</strong><span>{meaning}</span></div>)}</div>
      <p>区域差异大；所据基准仅载名与词义、未载其与十六图形之配对，故不作配对显示。</p>
    </details>
  </section>;
}

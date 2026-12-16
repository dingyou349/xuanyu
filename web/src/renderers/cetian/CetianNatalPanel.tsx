import { Table as SharedTable } from "@/components/ui/table";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useMemo, useState } from "react";
import { invokeCnyibuNativeResult } from "../cnyibuNativeRpc";
import type { CetianFullChart, CetianMissingSection, CetianPalace } from "./cetianTypes";
import "../shared/palace-workbench.css";

export type { CetianFullChart, CetianMissingSection, CetianPalace };

const fields = [
  ["lunar_year", "真实农历年", 1500, 3000],
  ["lunar_month", "真实农历月", 1, 12],
  ["lunar_day", "真实农历日", 1, 30],
  ["hour_branch", "真实时辰地支（子=0…亥=11）", 0, 11],
] as const;

const SOLAR_TERMS = [
  "立春", "雨水", "驚蟄", "春分", "清明", "穀雨", "立夏", "小滿", "芒種", "夏至",
  "小暑", "大暑", "立秋", "處暑", "白露", "秋分", "寒露", "霜降", "立冬", "小雪",
  "大雪", "冬至", "小寒", "大寒",
];

const SIHUA_TONE: Record<string, string> = {
  祿: "is-lu",
  權: "is-quan",
  科: "is-ke",
  忌: "is-ji",
};

const BRANCH_NAMES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

function branchName(index: number): string {
  return BRANCH_NAMES[((index % 12) + 12) % 12] ?? String(index);
}

export function CetianNatalPanel({ onComplete, onSourceDirty }: {
  onComplete: (result: CetianFullChart) => void;
  onSourceDirty: () => void;
}) {
  const [numbers, setNumbers] = useState<Record<string, string>>({});
  const [gender, setGender] = useState("男");
  const [method, setMethod] = useState("book");
  const [starOrder, setStarOrder] = useState("reverse");
  const [shenMode, setShenMode] = useState("yizheng");
  const [daxian, setDaxian] = useState("yiyu");
  const [brightness, setBrightness] = useState("yiyu");
  const [leapMonth, setLeapMonth] = useState(false);
  const [solarTerm, setSolarTerm] = useState("");
  const [result, setResult] = useState<CetianFullChart | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const dirty = () => { setResult(null); setError(""); onSourceDirty(); };
  const daXian = useMemo(
    () => result?.palaces ? result.palaces.toSorted((a, b) => a.da_xian_start - b.da_xian_start) : [],
    [result],
  );

  async function compute() {
    setError(""); setResult(null);
    const params: Record<string, unknown> = {
      gender,
      method,
      star_order: starOrder,
      shen_gong_mode: shenMode,
      daxian_mode: daxian,
      brightness_school: brightness,
      is_leap_month: leapMonth,
    };
    try {
      for (const [k, label, min, max] of fields) {
        const v = numbers[k]?.trim() || "";
        if (!/^\d+$/.test(v) || Number(v) < min || Number(v) > max || !Number.isSafeInteger(Number(v))) {
          throw Error(`${label}：必须提供真实数值，不能使用占位日历`);
        }
        params[k] = Number(v);
      }
      if (solarTerm.trim()) params.solar_term = solarTerm.trim();
      setBusy(true);
      const v = await invokeCnyibuNativeResult<CetianFullChart>("mingother/cetian/full-chart", params, {
        label: "策天完整命盘",
      });
      if (!v || typeof v.coreChartAvailable !== "boolean" || !Array.isArray(v.palaces)
        || (v.coreChartAvailable && (v.palaces.length !== 12
          || new Set(v.palaces.map(x => x.branch)).size !== 12
          || v.palaces.some(x => typeof x.name !== "string" || !Array.isArray(x.stars)
            || !Array.isArray(x.aux_stars) || typeof x.da_xian_start !== "number")))) {
        throw Error("策天十二宫结果不完整，请核实输入后重试");
      }
      setResult(v);
      if (v.coreChartAvailable) onComplete(v);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const complete = !!result?.completeCetianAvailable;
  return (
    <section aria-label="策天本命完整命盘" className="cetian-natal-section">
      <h4>策天十八飞星 · 完整命盘</h4>
      <p>排定命身宫、十二宫、正曜/副曜、四化/飞化、亮度、大限与古法格局。请填写已核实农历日期；节气可填写或留空。</p>
      {fields.map(([k, label, min, max]) => (
        <label key={k} className="cetian-natal-field">
          <span>{label}</span>
          <ShadcnInput
            aria-label={label}
            type="number"
            min={min}
            max={max}
            value={numbers[k] ?? ""}
            onChange={e => { dirty(); setNumbers(old => ({ ...old, [k]: e.target.value })); }}
          />
        </label>
      ))}
      <label className="cetian-natal-field">
        <span>性别</span>
        <ShadcnNativeSelect aria-label="策天性别" value={gender} onChange={e => { dirty(); setGender(e.target.value); }}>
          <option value="男">男</option>
          <option value="女">女</option>
        </ShadcnNativeSelect>
      </label>
      <label className="cetian-natal-check">
        <span>闰月</span>
        <Checkbox aria-label="策天闰月" checked={leapMonth} onCheckedChange={checked => { dirty(); setLeapMonth(checked); }} />
      </label>
      <label className="cetian-natal-field">
        <span>节气（可选，需真实核验）</span>
        <ShadcnNativeSelect aria-label="策天节气" value={solarTerm} onChange={e => { dirty(); setSolarTerm(e.target.value); }}>
          <option value="">暂不指定</option>
          {SOLAR_TERMS.map(name => <option key={name} value={name}>{name}</option>)}
        </ShadcnNativeSelect>
      </label>
      <label className="cetian-natal-field">
        <span>盘法</span>
        <ShadcnNativeSelect aria-label="策天盘法" value={method} onChange={e => { dirty(); setMethod(e.target.value); }}>
          <option value="book">策天本书法</option>
          <option value="kentang">旧南派嫁接法</option>
        </ShadcnNativeSelect>
      </label>
      {method === "kentang" && (
        <label className="cetian-natal-field">
          <span>正曜布法</span>
          <ShadcnNativeSelect aria-label="策天正曜布法" value={starOrder} onChange={e => { dirty(); setStarOrder(e.target.value); }}>
            <option value="reverse">逆布</option>
            <option value="forward">顺布</option>
          </ShadcnNativeSelect>
        </label>
      )}
      {method === "book" && (
        <>
          <label className="cetian-natal-field">
            <span>安身取整</span>
            <ShadcnNativeSelect aria-label="策天安身模式" value={shenMode} onChange={e => { dirty(); setShenMode(e.target.value); }}>
              <option value="yizheng">引证图：进一</option>
              <option value="literal">正文直读：舍去</option>
            </ShadcnNativeSelect>
          </label>
          <label className="cetian-natal-field">
            <span>大限起宫</span>
            <ShadcnNativeSelect aria-label="策天大限模式" value={daxian} onChange={e => { dirty(); setDaxian(e.target.value); }}>
              <option value="yiyu">移语：阳年命、阴年身</option>
              <option value="legacy">旧口径</option>
            </ShadcnNativeSelect>
          </label>
          <label className="cetian-natal-field">
            <span>亮度流派</span>
            <ShadcnNativeSelect aria-label="策天亮度流派" value={brightness} onChange={e => { dirty(); setBrightness(e.target.value); }}>
              <option value="yiyu">移语本诸星格</option>
              <option value="quanji">全集本卷三</option>
            </ShadcnNativeSelect>
          </label>
        </>
      )}
      <ShadcnButton type="button" variant="outline" disabled={busy} onClick={() => { void compute(); }}>
        {busy ? "正在排定完整命盘…" : "按实测农历起完整命盘并回填断诀"}
      </ShadcnButton>
      {error && <p role="alert" className="cetian-natal-alert">{error}</p>}
      {result && (
        <div aria-label="策天完整命盘" className="cetian-natal-result">
          {result.coreChartAvailable ? (
            <>
              <p>
                {complete
                  ? ((result.missing_sections || []).length > 0 ? "完整命盘已排定（部分辅助项暂缺）" : "完整命盘已排定")
                  : "核心十二宫已排定，部分辅助项暂缺"}：命宫 {branchName(result.ming_gong_branch)}，
                身宫 {branchName(result.shen_gong_branch)}，紫微 {branchName(result.ziwei_branch)}，
                五行局 {result.wu_xing_ju ? result.wu_xing_ju_name || result.wu_xing_ju : "书法不设"}，
                {result.yin_yang}命。农历 {result.lunar_year_ganzhi || ""}年
                {result.lunar_month_name || `${result.lunar_month}月`}{result.lunar_day_name || result.lunar_day}日
                {result.hour_branch_name ? ` ${result.hour_branch_name}` : ` ${branchName(result.hour_branch)}时`}。
              </p>
              <p>节气：{result.solar_term_influence || "暂无数据（需填写节气或太阳黄经）"}</p>
              <small>农历来源：已核实外部输入；节气来源：{
                result.solar_term_source === "input" ? "已核实节气名"
                  : result.solar_term_source === "sun_longitude" ? "已核实太阳黄经" : "未提供"
              }。</small>
            </>
          ) : <p>核心十二宫暂无数据：请补齐已核实农历年/月/日、时辰与性别后起盘。</p>}
          {(result.missing_sections || []).length > 0 && (
            <section aria-label="策天暂缺段">
              <strong>暂缺项目</strong>
              <ul>{(result.missing_sections || []).map(section => (
                <li key={section.section + section.reason}>{section.section}：{section.reason}</li>
              ))}</ul>
            </section>
          )}
          {result.coreChartAvailable && (
            <>
              <p>四化：{Object.entries(result.sihua || {}).length
                ? Object.entries(result.sihua || {}).map(([star, hua]) => (
                  <span key={star} className={`cetian-sihua-chip ${SIHUA_TONE[hua] || ""}`}>{star}化{hua}</span>
                ))
                : "本书法不设四化"}</p>
              <div aria-label="策天十二宫" className="cetian-natal-palaces">
                {result.palaces.map(row => {
                  const tone = row.branch === result.ming_gong_branch
                    ? "is-ming"
                    : row.branch === result.shen_gong_branch
                      ? "is-shen"
                      : "";
                  return (
                    <article key={row.branch} aria-label={`${row.name}·${row.branch_name}`} className={`cetian-natal-palace ${tone}`}>
                      <header className="cetian-natal-palace-head">
                        <strong>{row.stem_name}{row.branch_name} {row.name}</strong>
                        <small>{row.branch === result.ming_gong_branch ? "命" : ""}{row.branch === result.shen_gong_branch ? "身" : ""}</small>
                      </header>
                      <div>大限：{row.da_xian}（{row.da_xian_start}岁起）</div>
                      <div>正曜：{row.stars.length ? row.stars.map(star => (
                        <span key={star} className="cetian-natal-star">
                          {star}{(row.brightness || {})[star] ? `(${(row.brightness || {})[star]})` : ""}
                          {(row.sihua || {})[star] ? <em className={`cetian-sihua-tag ${SIHUA_TONE[(row.sihua || {})[star]] || ""}`}> 化{(row.sihua || {})[star]}</em> : null}
                          {(row.flying_stars || {})[star] ? <small> →{(row.flying_stars || {})[star]}</small> : null}
                        </span>
                      )) : "（空宫）"}</div>
                      <div>副曜：{row.aux_stars.length ? row.aux_stars.map(star => (
                        <span key={star} className="cetian-natal-star">
                          {star}{(row.brightness || {})[star] ? `(${(row.brightness || {})[star]})` : ""}
                          {(row.sihua || {})[star] ? <em className={`cetian-sihua-tag ${SIHUA_TONE[(row.sihua || {})[star]] || ""}`}> 化{(row.sihua || {})[star]}</em> : null}
                          {(row.flying_stars || {})[star] ? <small> →{(row.flying_stars || {})[star]}</small> : null}
                        </span>
                      )) : "无"}</div>
                      {(row.patterns || []).length > 0 && <div>格局：{(row.patterns || []).join("、")}</div>}
                    </article>
                  );
                })}
              </div>
              <section aria-label="策天大限">
                <h5>大限</h5>
                <ol>{daXian.map(row => <li key={row.branch}>{row.da_xian}：{row.name}（{row.branch_name}）</li>)}</ol>
              </section>
              <section aria-label="策天古法格局">
                <h5>古法格局</h5>
                {(result.active_patterns || []).length ? (
                  <ul>{(result.active_patterns || []).map((pattern, index) => (
                    <li key={`${pattern.name}-${pattern.palace_branch}-${index}`}>
                      <strong>{pattern.name}</strong>（{branchName(pattern.palace_branch)}宫）：
                      {pattern.stars.join("、")}。{pattern.meaning}
                    </li>
                  ))}</ul>
                ) : <p>{result.method === "book" ? "本书法不设四化/飞化/格局。" : "未检测到古法格局。"}</p>}
              </section>
              <section aria-label="策天飞星路线">
                <h5>飞星路线</h5>
                {Object.keys(result.star_flight || {}).length ? (
                  <SharedTable density="compact" containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }}>
                    <thead><tr><th>星曜</th><th>本宫</th><th>飞入</th><th>飞化性质</th></tr></thead>
                    <tbody>{Object.entries(result.star_flight || {}).map(([star, flight]) => (
                      <tr key={star}>
                        <td>{star}</td>
                        <td>{branchName(flight.from_branch)}</td>
                        <td>{branchName(flight.to_branch)}</td>
                        <td>{flight.nature}</td>
                      </tr>
                    ))}</tbody>
                  </SharedTable>
                ) : <p>{result.method === "book" ? "本书法不设飞化。" : "无飞星路线。"}</p>}
              </section>
            </>
          )}
        </div>
      )}
    </section>
  );
}

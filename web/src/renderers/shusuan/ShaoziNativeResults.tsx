import { Table as SharedTable } from "@/components/ui/table";
import {
  CATEGORIES,
  YAO_NAMES,
  categoryDetails,
  gridStyle,
  isInt,
  isRec,
  isStr,
  noteStyle,
  obj,
  paneStyle,
  show,
  yuanLabel,
  type FoundationsResult,
  type NatalReading,
  type ShaoziInputs,
  type Verses,
} from "./shaoziNativeModel";

export function ShaoziContractPan({ result }: { result: unknown }) {
  const r = obj(result);
  const basic = obj(r.basic);
  const pan = obj(r.shaozi);
  const full = obj(r.full), key = obj(full.key), fullInput = obj(full.input);
  const rows: [string, string][] = [
    ["年柱", show(basic.year_gz)],
    ["月柱", show(basic.month_gz)],
    ["日柱", show(basic.day_gz)],
    ["时柱", show(basic.hour_gz)],
    ["卦名", show(basic.gua_name)],
    ["集别", show(basic.collection)],
    ["条文号", show(pan.tiaowenId ?? basic.tiaowen_id)],
    ["条文", show(basic.tiaowen_text ?? pan.tiaowenText)],
    ["刻数", show(r.ke)],
    ["64钥匙细调", r.useKey === true ? "启用" : r.useKey === false ? "关闭" : "暂无数据"],
    ["时辰键", show(fullInput.ke)],
  ];
  const present = rows.some(([, value]) => value !== "暂无数据");
  if (!present) {
    return (
      <section aria-label="邵子盘结论" data-testid="shaozi-pan-degrade" style={paneStyle}>
        <h3 style={{ marginTop: 0 }}>盘面结论</h3>
        <p role="status">请完善下方生辰与父母年龄后起盘，下方将展示测算结果与对应条文。</p>
      </section>
    );
  }
  return (
    <section aria-label="邵子盘结论" data-testid="shaozi-pan-conclusion" style={paneStyle}>
      <h3 style={{ marginTop: 0 }}>盘面结论</h3>
      <dl style={gridStyle}>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt style={{ fontSize: 12 }}>{label}</dt>
            <dd style={{ margin: 0 }}>{value}</dd>
          </div>
        ))}
      </dl>
      {r.useKey === true && Object.keys(key).length > 0 && (
        <section aria-label="64钥匙实算">
          <h4>64钥匙</h4>
          {([["名称", key["名稱"]], ["说明", key["說明"]], ["时辰信息", key["時辰資訊"]], ["运限信息", key["運限資訊"]]] as [string, unknown][])
            .map(([label, value]) => <p key={label}><strong>{label}：</strong>{show(value)}</p>)}
        </section>
      )}
    </section>
  );
}

export function ShaoziNativeResultSections({
  inputs,
  foundations,
  reading,
  verses,
}: {
  inputs: ShaoziInputs;
  foundations: FoundationsResult | null;
  reading: NatalReading | undefined;
  verses: Verses | undefined;
}) {
  const benming = reading?.benming ?? null;
  return (
    <>
      {foundations && (
        <section aria-label="邵子神数五步基础盘" style={paneStyle}>
          <h3 style={{ marginTop: 0 }}>五步基础 · 本地实算</h3>
          <p>
            先天卦：{show(foundations.xianTian.gua)}；天数 {show(foundations.xianTian.tian)}，
            地数 {show(foundations.xianTian.di)}；天余 {show(foundations.xianTian.tianRem)}，
            地余 {show(foundations.xianTian.diRem)}；上卦 {show(foundations.xianTian.up)}，
            下卦 {show(foundations.xianTian.lo)}
          </p>
          <p>
            四柱：{inputs.pillars.map((p) => p || "暂无数据").join("　")}（{inputs.gender || "暂无数据"}）；
            父龄 {inputs.fatherAge || "暂无数据"}／母龄 {inputs.motherAge || "暂无数据"}；
            农历 {inputs.lunarMonth || "暂无数据"} 月 {inputs.lunarDay || "暂无数据"} 日
            {inputs.isLeapMonth === "yes" ? "（闰月）" : ""}；元运 {yuanLabel(inputs.yuan)}
          </p>
          <p>
            天命数：{foundations.tianMing.num}；地命数：{foundations.diMing.num}；
            人命数：{isInt(foundations.renMing.num) ? String(foundations.renMing.num) : "暂无数据"}
          </p>
          <p>
            人命细目：{show(foundations.renMing.monthKey)} · 月卦 {show(foundations.renMing.gua)} ·
            日音 {show(foundations.renMing.sound)} · {show(foundations.renMing.dayName)}
          </p>
          <p>
            后天卦：{foundations.houTian
              ? `${show(foundations.houTian.gua)}；动爻第 ${show(foundations.houTian.dongYao)} 爻；变卦 ${show(foundations.houTian.bianGua)}`
              : "暂无数据（三命数未全，暂不生成后天卦）"}
          </p>
          <p>
            纳甲：{foundations.najia
              ? foundations.najia.map((gz, i) => `${YAO_NAMES[i] || ""}${gz}`).join("　")
              : "暂无数据"}
          </p>
        </section>
      )}
      {reading && (
        <section aria-label="邵子神数本命装卦" style={paneStyle}>
          <h3 style={{ marginTop: 0 }}>本命装卦 · 六爻</h3>
          {reading.dress && Array.isArray(reading.dress.yaos) && reading.dress.yaos.length === 6 ? (
            <>
              <p>
                卦：{show(reading.dress.gua?.name)}；宫位：{show(reading.dress.palace)}
                {isStr(reading.dress.palaceType?.type) ? `（${reading.dress.palaceType.type}）` : ""}
              </p>
              <SharedTable density="compact" aria-label="邵子本命六爻装卦表" style={{ width: "100%" }}>
                <thead>
                  <tr>
                    <th>爻位</th><th>阴阳</th><th>六亲</th><th>地支</th><th>世应</th><th>动</th>
                    <th>纳甲</th><th>伏神</th>
                  </tr>
                </thead>
                <tbody>
                  {reading.dress.yaos.map((yao) => {
                    const pos = isInt(yao.pos) && yao.pos >= 1 && yao.pos <= 6 ? yao.pos : 0;
                    return (
                      <tr key={pos}>
                        <td>{pos ? YAO_NAMES[pos - 1] : ""}</td>
                        <td>{yao.yin === true ? "阴" : yao.yin === false ? "阳" : ""}</td>
                        <td>{show(yao.liuqin, "")}</td>
                        <td>{show(yao.zhi, "")}{isStr(yao.wuxing) ? `（${yao.wuxing}）` : ""}</td>
                        <td>{show(yao.shiYing, "")}</td>
                        <td>{yao.moving === true ? "动" : ""}</td>
                        <td>{show(yao.gz, "")}</td>
                        <td>{yao.fushen ? `${show(yao.fushen.liuqin, "")}${show(yao.fushen.zhi, "")}` : ""}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </SharedTable>
            </>
          ) : (
            <p>暂无数据：本命装卦暂未生成（详见下方说明）。</p>
          )}
        </section>
      )}
      {reading && (
        <section aria-label="邵子神数本命四类条文" style={paneStyle}>
          <h3 style={{ marginTop: 0 }}>本命四类 · 条文</h3>
          {benming && isRec(benming) ? (
            <div style={gridStyle}>
              {CATEGORIES.map((cat) => {
                const value = obj(benming[cat]);
                const verse = obj(verses?.[cat]);
                const isNull = benming[cat] === null || benming[cat] === undefined;
                const num = isNull ? null : value.num;
                const details = isNull ? [] : categoryDetails(cat, value);
                return (
                  <article key={cat} aria-label={`邵子本命${cat}`} style={paneStyle}>
                    <span style={{ fontSize: 12 }}>{cat}</span>
                    <strong style={{ display: "block" }}>{isInt(num) ? `【${num}】` : "暂无数据"}</strong>
                    <p style={{ lineHeight: 1.7 }}>
                      {isStr(verse.text) ? verse.text : isInt(num) ? "条文暂无数据" : "暂无数据"}
                    </p>
                    {details.length > 0 && <p style={noteStyle}>{details.join(" · ")}</p>}
                  </article>
                );
              })}
            </div>
          ) : (
            <p role="status">暂无数据：本命四类暂未生成（详见下方说明）。</p>
          )}
          {Array.isArray(reading.notes) && reading.notes.length > 0 && (
            <ul aria-label="邵子推算说明" style={noteStyle}>
              {reading.notes.map((n, i) => <li key={i}>{n}</li>)}
            </ul>
          )}
        </section>
      )}
    </>
  );
}

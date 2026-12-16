import { ZodiacGlyph } from "../astro/ZodiacGlyph";
import { Table as SharedTable } from "@/components/ui/table";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import * as Gods from "../../platform/zeri/egyptianGods.js";
import {
  EGYPT_EPAGOMENAL,
  EGYPT_PLANET_NAMES,
  EGYPT_SCHOOL_AXES,
  EGYPT_STAR_NAMES,
  HEMEROLOGY_MARKS,
  HEMEROLOGY_NOTE,
  HEMEROLOGY_PARTS,
  egyptChorographyRows,
  type EgyptGodInfo,
  type EgyptSchoolConfig,
  type EgyptView,
} from "./EgyptViewSource";
import { EGYPT_POINT_CN, EGYPT_POINT_SHORT, EgyptPlanetGlyph, egyptSignName } from "./EgyptPrimaryTabs";

export function EgyptHemerologyTab({ referenceLayout }: { referenceLayout: boolean }) {
  return (
    <section aria-label="埃及吉凶日历" className={referenceLayout ? "egypt-reference-card" : undefined}>
      <h4>吉凶日历</h4>
      <div style={{ fontSize: 13, lineHeight: 1.9 }}>
        <div>
          每民用日分 <b>{HEMEROLOGY_PARTS.join(" / ")}</b> 三段,各标:
          <span style={{ marginLeft: 6 }}>{HEMEROLOGY_MARKS.good}</span> ·
          <span style={{ marginLeft: 6 }}>{HEMEROLOGY_MARKS.neutral}</span> ·
          <span style={{ marginLeft: 6 }}>{HEMEROLOGY_MARKS.bad}</span>
        </div>
      </div>
      <h5>五闰余日神诞</h5>
      <SharedTable density="compact" aria-label="埃及五闰余日神诞">
        <thead><tr><th>闰余日</th><th>神诞</th></tr></thead>
        <tbody>{EGYPT_EPAGOMENAL.map((e) => (
          <tr key={e.day}><td>第 {e.day} 日</td><td>{e.deity}</td></tr>
        ))}</tbody>
      </SharedTable>
      <p style={{ fontSize: 11, opacity: 0.62 }}>{HEMEROLOGY_NOTE}</p>
    </section>
  );
}

export function EgyptStarNamesTab({ referenceLayout }: { referenceLayout: boolean }) {
  return (
    <section className={referenceLayout ? "egypt-reference-card" : undefined}>
      <h4>五星与恒星埃及名</h4>
      <SharedTable density="compact" containerProps={{ style: { overflowX: "auto" } }} aria-label="埃及五星埃及名">
        <thead><tr><th>星</th><th>埃及名</th><th>字面义</th><th>备注</th></tr></thead>
        <tbody>{EGYPT_PLANET_NAMES.map((p) => (
          <tr key={p.id || p.cn}><td><EgyptPlanetGlyph id={p.id || p.cn} reference={referenceLayout} /> {p.cn}</td><td>{p.egyptName}</td><td>{p.literal}</td><td>{p.note}</td></tr>
        ))}</tbody>
      </SharedTable>
      <SharedTable density="compact" containerProps={{ style: { overflowX: "auto", marginTop: referenceLayout ? 10 : undefined } }} aria-label="埃及恒星埃及名">
        <thead><tr><th>恒星</th><th>埃及名</th><th>字面义</th><th>备注</th></tr></thead>
        <tbody>{EGYPT_STAR_NAMES.map((s) => (
          <tr key={s.cn}><td>{s.cn}</td><td>{s.egyptName}</td><td>{s.literal}</td><td>{s.note}</td></tr>
        ))}</tbody>
      </SharedTable>
      <p style={{ fontSize: 11, opacity: 0.62 }}>火/木/土均以「荷鲁斯+修饰」命名,是埃及行星命名的显著特征。{!referenceLayout && "命名存在异写与学派分歧，逐条备注照原文。"}</p>
    </section>
  );
}

export function EgyptGodsTab({ view, school0, referenceLayout }: {
  view: EgyptView;
  school0: EgyptSchoolConfig;
  referenceLayout: boolean;
}) {
  const edition = school0.godEdition;
  const birth = view.birth;
  const otherEdition = edition === "seamless" ? "variant" : "seamless";
  const otherKey = birth ? Gods.egyptianGodSign(birth.month, birth.day, otherEdition) : null;
  const sameAcrossEditions = birth && otherKey === view.godKey;
  const god = view.god;
  const godKey = view.godKey;
  const godsList = Gods.EGYPT_GODS as EgyptGodInfo[];
  return (
    <section className={referenceLayout ? "egypt-reference-card" : undefined}>
      <h4>{referenceLayout ? "众神星座" : "众神星座（现代通俗体系）"}</h4>
      <p aria-label="埃及众神性质声明" style={{
        fontSize: 11.5, lineHeight: 1.75, padding: "7px 9px",
        border: "1px solid color-mix(in srgb, var(--xy-danger) 36%, var(--xy-border))",
        background: "color-mix(in srgb, var(--xy-danger) 8%, var(--xy-surface))", borderRadius: referenceLayout ? 6 : undefined,
      }}>
        {Gods.EGYPT_GODS_DISCLAIMER}
      </p>
      {birth ? (
        <div aria-label="埃及众神本盘判归" style={{ fontSize: 13, lineHeight: 1.9 }}>
          本盘出生日 {birth.year}-{birth.month}-{birth.day} →
          {god
            ? <span> 守护神 <b>{god.cn}（{god.name}）</b> · {god.keywords.join("·")}</span>
            : <span style={{ opacity: 0.7 }}> 当前版本在此日<b>无归属</b>（该版本本身留有缺口，未代为补洞）</span>}
        </div>
      ) : <p role="status">本盘无可用出生日期。</p>}
      {birth ? (
        <p style={{ fontSize: 11, opacity: 0.62 }}>
          {sameAcrossEditions
            ? "两版在本盘生日上判归相同 —— 换版本此处不会变（分歧只在少数日期段，见下表「日期段」列）。"
            : "本盘生日正落在两版的分歧段上：换版本会改判归。"}
        </p>
      ) : null}
      <SharedTable density="compact" containerProps={{ style: referenceLayout ? { overflowX: "auto", maxWidth: "100%" } : undefined }} aria-label="埃及众神星座表" className={referenceLayout ? "egypt-wrapping-table" : undefined}>
        <thead><tr><th>神</th><th>日期段</th><th>关键词</th><th>备注</th></tr></thead>
        <tbody>{godsList.map((g) => (
          <tr key={g.key} style={godKey === g.key ? { background: "var(--xy-accent-soft)" } : undefined}>
            <td><b>{g.cn}</b> {g.name}</td>
            <td>{Gods.egyptianGodSegmentText(g.key, edition) || "—"}</td>
            <td>{(g.keywords || []).join("·")}</td>
            <td>{g.note || ""}</td>
          </tr>
        ))}</tbody>
      </SharedTable>
      <p style={{ fontSize: 11, opacity: 0.62 }}>
        与西方十二星座「每座一段连续日期」不同，本体系每位神对应 2–4 段不连续日期，全年共 28 段。
        段界各读物略有出入，故按版本组织（改版见{referenceLayout ? "本页最末「设置」页" : "「设置」页签"} · 众神版本）。
      </p>
    </section>
  );
}

export function EgyptChorographyTab({ chartData, referenceLayout }: { chartData: unknown; referenceLayout: boolean }) {
  const rows = egyptChorographyRows(chartData);
  const signName = (id: string) => egyptSignName(id, referenceLayout);
  return (
    <section className={referenceLayout ? "egypt-reference-card" : undefined}>
      <h4>占星地理</h4>
      <SharedTable density="compact" containerProps={{ style: { overflowX: "auto" } }} aria-label="埃及占星地理表">
        <thead><tr><th>座</th><th>三分性</th><th>象限</th><th>代表地域(举要)</th><th>本盘</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.signId} style={r.here.length ? { background: "var(--xy-accent-soft)" } : undefined}>
            <td><ZodiacGlyph sign={r.signId} /> {signName(r.signId)}</td>
            <td>{r.element}</td>
            <td>{r.quarter}</td>
            <td>{r.region}</td>
            <td>{r.here.map((id) => (referenceLayout ? EGYPT_POINT_SHORT[id] : EGYPT_POINT_CN[id]) || id).join("")}</td>
          </tr>
        ))}</tbody>
      </SharedTable>
      <p style={{ fontSize: 11, opacity: 0.6 }}>
        四分法:世界按四三分性分四象限（西北火/东北土/东南风/西南水）。地域为浓缩举要,世运盘可据此叠加地理。高亮=本盘有星落此座。
      </p>
    </section>
  );
}

export function EgyptSettingsTab({
  view, school0, referenceLayout, setAxis,
}: {
  view: EgyptView;
  school0: EgyptSchoolConfig;
  referenceLayout: boolean;
  setAxis: (key: string, value: unknown) => void;
}) {
  const diff = view.diff || [];
  return (
    <section className={referenceLayout ? "egypt-reference-card" : undefined}>
      <h4>{referenceLayout ? "流派口径" : "七轴口径（流派切换）"}</h4>
      <div aria-label="埃及流派七轴口径">
        {referenceLayout && (
          <div style={{ display: "grid", gap: 6, margin: "8px 0" }}>
            {EGYPT_SCHOOL_AXES.map((axis) => (
              <label key={axis.key} style={{ display: "flex", alignItems: "center", gap: 6, margin: 0 }}>
                <span style={{ whiteSpace: "nowrap" }}>{axis.label}</span>
                <ShadcnNativeSelect aria-label={`埃及${axis.label}`} value={String(school0[axis.key])}
                  title={axis.options.find((option) => option.value === school0[axis.key])?.note || axis.note}
                  onChange={(event) => setAxis(axis.key, event.target.value)} className="m-0 min-h-[34px] min-w-0 flex-1">
                  {axis.options.map((option) => (
                    <option key={String(option.value)} value={String(option.value)} title={option.note}>{option.label}</option>
                  ))}
                </ShadcnNativeSelect>
              </label>
            ))}
          </div>
        )}
        {!referenceLayout && (
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 6 }}>
            {EGYPT_SCHOOL_AXES.map((ax) => {
              const current = school0[ax.key];
              const option = ax.options.find((o) => o.value === current);
              return (
                <li key={ax.key} style={{ fontSize: 12, lineHeight: 1.7 }}>
                  <b>{ax.label}</b>：{option ? option.label : `${String(current)}`}
                  <div style={{ opacity: 0.7 }}>{ax.note}</div>
                  <div style={{ opacity: 0.62 }}>· {ax.label}「{option ? option.label : String(current)}」：{option ? option.note : "—"}</div>
                </li>
              );
            })}
          </ul>
        )}
        <p style={{ fontSize: 11, opacity: 0.7, lineHeight: 1.7 }}>
          {view.isDefault
            ? "当前为默认档(各轴取最通行口径)，与未启用流派切换时的结果完全一致。"
            : `已改口径：${diff.map((d) => `${d.label}=${d.valueLabel}`).join("、")}。`}
          {!referenceLayout && <><br />口径随本机保存（安全存储），改档见页首控件。</>}
          {referenceLayout && diff.map((item) => {
            const axis = EGYPT_SCHOOL_AXES.find((entry) => entry.key === item.key);
            const option = axis?.options.find((entry) => entry.value === item.value);
            return option ? <span key={item.key} style={{ display: "block" }}>· {item.label}「{item.valueLabel}」：{option.note}</span> : null;
          })}
        </p>
      </div>
    </section>
  );
}

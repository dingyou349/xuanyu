import { Input as ShadcnInput } from "@/components/ui/input";
import { useState } from "react";
import { TNP_CALIBRE_NOTE, TNP_GROUP_LABEL, tnpReferenceList } from "../../ai/original/astro/uranianTnpReference";
import { matchesUserQuery } from "../../locale/scriptMode";
import { CLASSIC_PAIR_MEANINGS, FACTOR_MEANINGS, MEDICAL_MIDPOINTS, PAIR_MEANINGS, PICTURE_MEANINGS, factorLabel } from "../astroClassical/uranianMeanings.js";
import { tnpGlyph } from "./uranian/UranianGlyphs.jsx";
import { UranianReadingCard } from "./UranianReadingCard";

type Entry = { key: string; title: string; lines: string[] };
type Group = { name: string; rows: Entry[] };
interface TnpReferenceRow {
  id: string;
  label: string;
  group: keyof typeof TNP_GROUP_LABEL;
  keyword?: string;
  periodA: number;
  periodB: number;
  periodC: number | null;
  motionA: string;
  au: number;
  glyphDesc: string;
}

export function UranianReferencePanel({ openPanels, onPanelOpen }: {
  openPanels: string[]; onPanelOpen: (id: string, open: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const hit = (...texts: unknown[]) => !query.trim() || texts.some((text) => text && matchesUserQuery(String(text), query.trim(), { ci: false }));
  const pair = (key: string) => key.split("|").map(factorLabel).join("/");
  const groups: Group[] = [
    { name: "因子基义", rows: Object.keys(FACTOR_MEANINGS).filter((id) => hit(factorLabel(id), FACTOR_MEANINGS[id].keyword))
      .map((id) => ({ key: id, title: factorLabel(id), lines: [FACTOR_MEANINGS[id].keyword] })) },
    { name: "个人点轴义", rows: Object.keys(PAIR_MEANINGS).filter((key) => hit(pair(key), PAIR_MEANINGS[key]))
      .map((key) => ({ key, title: pair(key), lines: [PAIR_MEANINGS[key]] })) },
    { name: "经典中点判语", rows: Object.keys(CLASSIC_PAIR_MEANINGS).filter((key) => {
      const e = CLASSIC_PAIR_MEANINGS[key]; return hit(pair(key), e.principle, e.psych?.plus, e.psych?.minus, e.bio, e.socio);
    }).map((key) => {
      const e = CLASSIC_PAIR_MEANINGS[key];
      const lines = [`原理:${e.principle}`];
      if (e.psych) lines.push(`心理 ＋:${e.psych.plus} ／ −:${e.psych.minus}`);
      if (e.bio) lines.push(`生理:${e.bio}(仅为体质倾向参考,不替代医疗诊断)`);
      if (e.socio) lines.push(`社会:${e.socio}`);
      if (e.occupants) Object.keys(e.occupants).forEach((id) => lines.push(`＝${factorLabel(id)}:${e.occupants[id]}`));
      return { key, title: pair(key), lines };
    }) },
    { name: "含虚星图样例", rows: Object.keys(PICTURE_MEANINGS).filter((key) => hit(pair(key), PICTURE_MEANINGS[key]))
      .map((key) => ({ key, title: pair(key), lines: [PICTURE_MEANINGS[key]] })) },
    { name: "医学四液中点", rows: Object.keys(MEDICAL_MIDPOINTS).filter((key) => hit(pair(key), MEDICAL_MIDPOINTS[key].temperament, MEDICAL_MIDPOINTS[key].note))
      .map((key) => ({ key, title: `${pair(key)} · ${MEDICAL_MIDPOINTS[key].temperament}`, lines: [MEDICAL_MIDPOINTS[key].note] })) },
  ].filter((group) => group.rows.length);
  const count = groups.reduce((sum, group) => sum + group.rows.length, 0);
  const tnpRows = tnpReferenceList() as TnpReferenceRow[];
  return <>
    <UranianReadingCard id="tnpref" label="虚星参考" openPanels={openPanels} onOpen={onPanelOpen} summary="虚星参考 · 三套周期并列 8"><p>{TNP_CALIBRE_NOTE}</p>
      {tnpRows.map((row) => <div data-testid="tnp-reference-row" key={row.id} className="uranian-reference-row">
        <div>{tnpGlyph(row.id, 15)} <b>{row.label}</b> <small>{TNP_GROUP_LABEL[row.group]}</small></div>
        <div>{row.keyword}</div>
        <div>周期（年）甲 {row.periodA} · 乙 <b>{row.periodB}</b>{row.periodC != null && <> · 丙 {row.periodC}</>} ｜ {row.au} AU ｜ 年行 {row.motionA}</div>
        <div>字形：{row.glyphDesc}</div>
      </div>)}
    </UranianReadingCard>
    <UranianReadingCard id="lexicon" label="含义词典" openPanels={openPanels} onOpen={onPanelOpen} summary={<>含义词典 · 检索 {count}</>}>
      <ShadcnInput unstyled placeholder="检索因子 / 判语关键词" value={query} onChange={(e) => setQuery(e.target.value)} />
      {!count ? <p>无匹配词条</p> : groups.map((group) => <section key={group.name}>
        <h4>{group.name} · {group.rows.length}</h4>
        {group.rows.map((row) => <div key={row.key} className="uranian-reference-row"><b>{row.title}</b>
          {row.lines.map((line, index) => <div key={index}>{line}</div>)}
        </div>)}
      </section>)}
    </UranianReadingCard>
  </>;
}

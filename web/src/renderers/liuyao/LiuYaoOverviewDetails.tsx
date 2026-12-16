import { LIUYAO_LINE_NAMES } from "./LiuYaoCastControls";
import { InspectorSection } from "@/components/workbench/InspectorSection";

type Yao = { zhi: string; wuxing: string; liuqin: string };
type Move = { pos: number; ben: Yao; bian: Yao; huiTou?: Record<string, boolean | undefined> } & Record<string, unknown>;
type OverviewAnalysis = {
  shiYingRel?: { shiPos: number; yingPos: number; shiYao: Yao; yingYao: Yao; rel: string; note: string } | null;
  guaBianDuan?: { ben: string; bian: string; duan: string } | null;
  dongTai?: { tai: string; count: number; note: string };
  jianYao?: Array<Yao & { pos: number; moving: boolean; tags: string[] }>;
  dongBian?: { bianGua?: { name: string }; moves: Move[]; guaFuYin?: boolean; guaFanYin?: boolean;
    blindEffects?: Array<{ from: number; to: number; rel: string; toLiuqin: string }> } | null;
  shenSha?: { shaMap: Record<string, string[]>; perYao: Array<{ pos: number; shensha: string[] }> } | null;
};

const yaoName = (position: number) => `${LIUYAO_LINE_NAMES[position - 1]}爻`;
const yaoDetails = (yao: Yao) => `${yao.zhi}${yao.wuxing} ${yao.liuqin}`;
const MOVE_TAGS = { jinShen: "进神", tuiShen: "退神", fuYin: "伏吟", fanYin: "反吟", huaKong: "化空", huaPo: "化破", huaMu: "化墓", huaJue: "化绝" };
const RETURN_TAGS = { sheng: "回头生", ke: "回头克", chong: "回头冲", he: "回头合" };

export function LiuYaoOverviewDetails({ analysis }: { analysis: OverviewAnalysis }) {
  const { shiYingRel: relation, guaBianDuan: change, dongTai: state, jianYao: between = [], dongBian } = analysis;
  return <>
    <InspectorSection title="世应 · 卦变 · 动态 · 间爻" label="世应、卦变、动态与间爻">
      {relation && <div><strong>{relation.rel || "世应关系"}</strong>
        <p>世 {yaoName(relation.shiPos)} {yaoDetails(relation.shiYao)} · 应 {yaoName(relation.yingPos)} {yaoDetails(relation.yingYao)}</p>
        {relation.note && <p>{relation.note}</p>}
      </div>}
      {change && <p>卦变　{change.ben} → {change.bian} · <strong>{change.duan}</strong></p>}
      {state && <div><strong>{state.tai}</strong> · {state.count} 爻动{state.note && <p>{state.note}</p>}</div>}
      {!!between.length && <div><strong>间爻</strong>
        <ul className="xy-liuyao-overview-list">{between.map(yao => <li key={yao.pos}>
          {yaoName(yao.pos)} {yaoDetails(yao)}{yao.tags.length ? ` · ${yao.tags.join(" · ")}` : ""}
        </li>)}</ul>
        <p>间爻主中介、媒人、第三方。{between.some(yao => yao.moving) && "间爻发动，事多阻隔。"}</p>
      </div>}
    </InspectorSection>
    {dongBian && <InspectorSection title="动变" label="动变明细">
      {dongBian.bianGua ? <div><strong>{dongBian.bianGua.name}</strong>{dongBian.guaFuYin && " · 卦伏吟"}{dongBian.guaFanYin && " · 卦反吟"}</div>
        : <p>静卦 · 六爻皆静</p>}
      <ul className="xy-liuyao-overview-list">{dongBian.moves.map(move => {
        const tags = [...Object.entries(MOVE_TAGS).filter(([key]) => move[key]),
          ...Object.entries(RETURN_TAGS).filter(([key]) => move.huiTou?.[key])].map(([, label]) => label);
        return <li key={move.pos}><strong>{yaoName(move.pos)}</strong>　{yaoDetails(move.ben)} → {yaoDetails(move.bian)}
          {!!tags.length && <p>{tags.join(" · ")}</p>}
        </li>;
      })}</ul>
      {!!dongBian.blindEffects?.length && <div><strong>变爻作用他爻</strong>
        <ul className="xy-liuyao-overview-list">{dongBian.blindEffects.map(effect => <li key={`${effect.from}-${effect.to}-${effect.rel}`}>
          {yaoName(effect.from)}（变）{effect.rel}{yaoName(effect.to)} {effect.toLiuqin}
        </li>)}</ul>
      </div>}
    </InspectorSection>}
  </>;
}

export function LiuYaoBasicShenSha({ shenSha }: { shenSha: OverviewAnalysis["shenSha"] }) {
  if (!shenSha || !Object.keys(shenSha.shaMap).length) return null;
  return <InspectorSection title="基础神煞">
    <dl className="xy-liuyao-cast-facts">{Object.entries(shenSha.shaMap).map(([name, branches]) => {
      const positions = shenSha.perYao.filter(yao => yao.shensha.includes(name)).map(yao => yaoName(yao.pos));
      return <div key={name}><dt>{name}</dt><dd>{branches.join("、")} · {positions.length ? `临${positions.join("、")}` : "不上卦"}</dd></div>;
    })}</dl>
  </InspectorSection>;
}

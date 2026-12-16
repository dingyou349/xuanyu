import { object } from "../../utils/resultValue";

const text = (value: unknown): string => typeof value === "string" ? value : "";
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const ELEMENT: Record<string, string> = { Fire: "火", Air: "风", Water: "水", Earth: "土" };
const GRADE: Record<string, { label: string; mark: string; description: string }> = {
  full: { label: "最强", mark: "◎", description: "卦与位元素全同,此位最强,能全展此卦之力" },
  assist: { label: "辅助", mark: "○", description: "温度同而湿度异,作补充辅助而现,目标随时而移" },
  stall: { label: "停滞", mark: "◇", description: "湿度同而温度异,平衡而稳致行动停滞,他日有增长之潜力,须释放或引外力" },
  weak: { label: "无力", mark: "✕", description: "全不相同,于此位无力,不能(或不欲)完成其任" },
};
const SHIELD_MEANINGS = [
  "身体、事项、目的、目标、意识、灵魂、生命、初始生命",
  "处理金钱和所有形式的财务事项(购买、销售、接受、馈赠、结算、个人财务状况、赏金、抢劫、民生、收购、获奖、寻找宝藏失物等),表孩子的房子",
  "兄弟姐妹、短期旅行、交通、法律、亲密的举动、短距离运动、新闻记者",
  "事主的主题或焦点、父亲、母亲、产权、房地产、住宅、次要结果、丢失物品的交易、谋杀、小病、后代、母亲的合作者、存储的地方、地穴、珍品、耕作、农业、暗处",
  "儿童、礼物、衣服、好消息、活动庆典、需求、下雨、灵性、送信员、军队骑兵、死后灵魂状态",
  "疾病、焦虑、忧愁、悲伤、离婚、孤独、盗贼、监禁、指责、谎言、家畜、奴隶、奴隶主、表亲的半亲兄弟",
  "妇女、两性关系、伙伴关系、招待场所、人道主义目标和意向、当前的统治者、战士、原告、缺席者、祖母、中年人的评价、争论、某个国家",
  "死亡、恐惧、虚无、继承、债务、司法监狱、兄弟的婚姻、死亡前几年的生活、危险的处境、血、杀戮、受难、非法食品、赏金",
  "旅游、运动、科学、哲学、崇拜、朝圣、参观、梦想愿望、妻子的兄弟们、父亲的姐妹、堂兄弟",
  "事业、专业、荣耀、政府、权利、公务员、处理问题的能力、调解事务、羞辱、推广、纪念、来世的事项、不同伴侣的孩子、生存、高军衔、国家",
  "社团、团体、希望期望、目的地的描述、应酬、友谊、朋友、政府部长及其下属、统治阶级的财富、远距离运动",
  "敌人、对手、叛军、嫉妒或羡的人、弄虚作假、焦虑、困难、监狱、医院、不好的东西、佣人、墓地、长途或极远的旅行、坐骑、埋藏的宝藏",
  "调查者、隐秘的学识、忽略的线索、细节(加强一宫,与一宫含义相同)",
  "预防、障碍、期望、期望的事项(加强十宫)",
  "官、统治者、平衡、测量称量(加强七宫)",
  "空虚、失败、家庭、被国家流放、最终结果(加强四宫)",
];
const DIRECTION: Record<string, { label: string; description: string }> = {
  backward: { label: "后宫", description: "联合于对方后宫:其功成于对方背后,用对方不解之知" },
  forward: { label: "前宫", description: "联合于对方台面(前宫):用通识之知,或双方已有协议认可" },
};
const KNOWLEDGE: Record<string, string> = {
  third_party_hidden: "事主后宫与对象后宫传递:第三方背后做事",
  quesited_knows: "事主后宫与对象前宫传递:对象知晓第三方",
  querent_knows: "事主前宫与对象后宫传递:事主知晓第三方",
  both_know: "事主前宫与对象前宫传递:双方知晓第三方",
};

/** A badge is trustworthy only when the returned position and figure agree with the visible shield. */
export function TenancyMark({ entries, position, figureName }: { entries: unknown; position: number; figureName?: string }) {
  const matches = list(entries).map(object).filter((entry) => entry.position === position);
  if (matches.length !== 1 || !figureName || matches[0].figure !== figureName) return null;
  const entry = matches[0], grade = GRADE[text(entry.grade)];
  const figureElement = ELEMENT[text(entry.figure_element)], positionElement = ELEMENT[text(entry.position_element)];
  if (!grade || !figureElement || !positionElement) return null;
  const description = `得地：${grade.label}，${figureElement}入${positionElement}位`;
  return <span className="xy-geomancy-tenancy-mark" role="img" aria-label={description} title={`${description} · ${grade.description}`}>{grade.mark}</span>;
}

export function ShieldTenancy({ entries, figureName }: { entries: unknown; figureName: (figure: unknown) => string }) {
  const rows = list(entries).map(object).filter((entry) => typeof entry.position === "number" && Number.isInteger(entry.position) && entry.position >= 1 && entry.position <= 16);
  if (!rows.length) return null;
  return <details className="xy-geomancy-info-extra xy-geomancy-tenancy">
    <summary>盾位十六宫 · 占断含义与得地</summary>
    <p className="xy-geomancy-info-note">此为另一套判读角度 —— <strong>不要与法庭三角、地占三角合用,角度不同</strong>。十三宫加强一宫、十四宫加强十宫、十五宫加强七宫、十六宫加强四宫。</p>
    <ul aria-label="盾位十六宫">{rows.map((entry, index) => {
      const grade = GRADE[text(entry.grade)];
      const figElement = ELEMENT[text(entry.figure_element)], posElement = ELEMENT[text(entry.position_element)];
      return <li key={index}>
        <strong>{String(entry.position)} {text(entry.label)}</strong>
        <span>{figureName(entry.figure) || "—"}</span>
        {text(entry.figure) && grade && figElement && posElement && <small title={grade.description}>{grade.mark} {figElement}入{posElement}·{grade.label}</small>}
        <p>{SHIELD_MEANINGS[(entry.position as number) - 1]}</p>
      </li>;
    })}</ul>
  </details>;
}

export function OduTable({ figures }: { figures: unknown }) {
  const rows = list(figures).map(object).filter((figure) => Object.keys(object(figure.odu)).length > 0)
    .sort((a, b) => {
      const rank = (figure: Record<string, unknown>) => {
        const value = object(figure.odu).seniority;
        return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : Infinity;
      };
      return rank(a) - rank(b);
    });
  if (!rows.length) return null;
  return <details className="xy-geomancy-info-extra xy-geomancy-odu">
    <summary>十六图 ↔ 十六主形 · 线形对照</summary>
    <p className="xy-geomancy-info-note">独立圣传体系,与地占仅十六个四行二元图形外形同构。此处仅作结构与比特对照，不套用地占含义、不构成该体系之占断。</p>
    <ol aria-label="主形线形对照">{rows.map((figure, index) => {
      const odu = object(figure.odu), name = text(odu.name) || "—", marks = list(odu.marks);
      const validMarks = marks.length === 4 && marks.every((mark) => mark === "I" || mark === "II");
      return <li key={index}>
        <span>{typeof odu.seniority === "number" && Number.isFinite(odu.seniority) ? odu.seniority : "—"}</span>
        {validMarks ? <svg viewBox="0 0 26 34" role="img" aria-label={`${name} 线形：${marks.join(" ")}`}>
          {marks.map((mark, row) => mark === "I" ? <rect key={row} x="2" y={2 + row * 8} width="22" height="2" /> :
            <g key={row}><rect x="2" y={2 + row * 8} width="9" height="2" /><rect x="15" y={2 + row * 8} width="9" height="2" /></g>)}
        </svg> : <small>线形数据缺失</small>}
        <span><strong>{name}</strong><small>{text(figure.nameZh) || text(figure.nameEn) || "—"}</small></span>
      </li>;
    })}</ol>
  </details>;
}

export function PerfectionDirection({ direction, figureName }: { direction: unknown; figureName: (figure: unknown) => string }) {
  const data = object(direction), conjunctions = list(data.conjunctions_all).map(object).filter((entry) => Object.keys(entry).length > 0);
  const knowledge = text(data.knowledge_code), hint = text(data.hint_code);
  if (!conjunctions.length && !knowledge && !hint) return null;
  return <section className="xy-geomancy-info-extra" aria-label="精准相位 · 方向细则">
    <h5>精准相位 · 方向细则</h5>
    {conjunctions.map((entry, index) => {
      const mover = entry.mover === "querent" ? "事主→对象" : entry.mover === "quesited" ? "对象→事主" : "未识别动方";
      const detail = DIRECTION[text(entry.direction)];
      const house = typeof entry.house === "number" && Number.isInteger(entry.house) && entry.house >= 1 && entry.house <= 12 ? entry.house : "—";
      return <div className="xy-geomancy-direction-row" key={index}>
        <span>{mover}</span><div><strong>{figureName(entry.figure) || "—"}现于第 {house} 宫({detail?.label || "方向未识别"})</strong>
          {detail && <p className="xy-geomancy-info-note">{detail.description}</p>}</div>
      </div>;
    })}
    {knowledge && <div className="xy-geomancy-direction-row"><span>传递知晓</span><strong>{KNOWLEDGE[knowledge] || `未识别的传递知晓代码：${knowledge}`}</strong></div>}
    {hint && <div className="xy-geomancy-direction-row"><span>突变线索</span><div>{hint === "venue_clue" ? <><strong>两图所落之宫即完成之法与地之线索</strong><p className="xy-geomancy-info-note">偶然之意外事件使双方解决此事,非双方想象之完成方式</p></> : <strong>未识别的线索代码：{hint}</strong>}</div></div>}
    {conjunctions.some((entry) => entry.mover === "querent") && conjunctions.some((entry) => entry.mover === "quesited") && <p className="xy-geomancy-info-note">双方皆有联合:可由联合之多寡与卦形吉凶判何方付出多、起促进抑或反作用。</p>}
  </section>;
}

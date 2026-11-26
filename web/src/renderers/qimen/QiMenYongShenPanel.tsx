import { useId, type ReactNode } from "react";
import { FieldRow } from "@/components/shared/FieldLayout";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { computeShuziYongShenGong } from "../../platform/qimen/DunJiaCalc";
import { computeCareer, computeGuGua, computeRomance, computeWealth, computeYongShen } from "../../platform/qimen/DunJiaFaCalc";
import { NORMALIZE_PALACE, PALACES_LUOSHU, QIMEN_YONGSHEN_BASIC, QIMEN_YONGSHEN_LOOKUP, QIMEN_YONGSHEN_SHENGKE } from "./qimenConstants";

const TOPICS = [
  { value: "shexin", label: "识破人心" },
  { value: "wealth", label: "财富" },
  { value: "career", label: "事业" },
  { value: "romance", label: "婚恋" },
] as const;
export type QimenReadingTopic = (typeof TOPICS)[number]["value"];
const TOPIC_PREFERENCE = "qimenFaAskTopic";

export function readQimenReadingTopic(): QimenReadingTopic {
  try {
    const saved = window.localStorage.getItem(TOPIC_PREFERENCE);
    return TOPICS.find(({ value }) => value === saved)?.value ?? "shexin";
  } catch {
    return "shexin";
  }
}

type Position = { palaceNum: number; palaceName: string; direction: string; symbol?: string; hazards?: string[] };
type PositionItem = Position & { name: string; note?: string };

function positionLabel(position: Position) {
  if (!position.palaceNum) return "局中未现";
  const palace = PALACES_LUOSHU.find(({ key }) => key === NORMALIZE_PALACE[position.palaceName]);
  return `${position.palaceName}${palace?.number ?? ""}宫${position.direction ? ` · ${position.direction}` : ""}`;
}

function Location({ position, note }: { position: Position; note?: string }) {
  return <>
    <span>{position.symbol ? `${position.symbol} · ` : ""}{positionLabel(position)}</span>
    {position.hazards?.length ? <span className="block text-xy-danger">{position.hazards.join(" · ")}</span> : null}
    {note && <span className="block font-normal text-xy-text-secondary">{note}</span>}
  </>;
}

function Locations({ items }: { items: PositionItem[] }) {
  return <dl className="m-0">{items.map(item =>
    <KeyValueRow as="div" key={item.name} label={item.name} value={<Location position={item} note={item.note} />} />,
  )}</dl>;
}

function ReadingRows({ rows }: { rows: ReadonlyArray<readonly [string, ReactNode]> }) {
  return <dl className="m-0">{rows.map(([label, value]) =>
    <KeyValueRow as="div" key={label} label={label} value={value || "—"} />,
  )}</dl>;
}

type Pan = Parameters<typeof computeYongShen>[0];
type YongShen = NonNullable<ReturnType<typeof computeYongShen>>;

function TopicReading({ topic, pan, yong }: { topic: QimenReadingTopic; pan: Pan; yong: YongShen }) {
  switch (topic) {
    case "shexin": {
      const symbols = (position: Position) => {
        const cell = pan.cells.find((entry: { palaceNum: number }) => entry.palaceNum === position.palaceNum);
        return cell ? [cell.tianGan, cell.god, cell.door && `${cell.door.replace(/门$/, "")}门`, cell.tianXing, cell.diGan && `${cell.diGan}（地）`].filter(Boolean).join(" · ") : "局中未现";
      };
      return <InspectorSection title="识破人心" description={`日干${yong.dayRole} · 时干${yong.timeRole}`}>
        <ReadingRows rows={[[yong.dayRole, symbols(yong.dayGan)], [yong.timeRole, symbols(yong.timeGan)]]} />
      </InspectorSection>;
    }
    case "wealth": {
      const result = computeWealth(pan);
      if (!result) return null;
      return <InspectorSection title="财富七要">
        <Locations items={result.items} />
        <ReadingRows rows={[
          ["月令", [result.month.zhi, result.month.wuxing, result.month.relation].filter(Boolean).join(" · ")],
          ["干财", result.ganCai.map(item => `${item.src}${item.symbol}（${positionLabel(item)}）`).join("、")],
        ]} />
        <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">{result.industryHint}</p>
      </InspectorSection>;
    }
    case "career": {
      const result = computeCareer(pan);
      if (!result) return null;
      return <InspectorSection title="事业七要">
        <Locations items={[...result.items, ...[...result.fuShi, ...result.zhuGan].map(item => ({ ...item, name: item.rel }))]} />
        <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">{result.industryHint}</p>
      </InspectorSection>;
    }
    case "romance": {
      const result = computeRomance(pan);
      if (!result) return null;
      return <InspectorSection title="恋爱姻缘">
        <Locations items={result.zhengYuan} />
        <ReadingRows rows={[
          ["三奇 · 桃花", result.taoHua.sanQi.map(item => `${item.gan}（${positionLabel(item)}）`).join("、")],
          ["沐浴位", `${result.taoHua.muYu.zhi} · ${positionLabel(result.taoHua.muYu)}`],
          ["情感不顺", result.trouble.length ? result.trouble.join(" ") : "无明显凶象"],
        ]} />
        <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">{result.zhanTaoHua}</p>
      </InspectorSection>;
    }
  }
}

export function QiMenYongShenPanel({ pan, chartCategory, digits, onDigitsChange, topic, onTopicChange }: {
  pan: Pan;
  chartCategory: unknown;
  digits: string;
  onDigitsChange: (value: string) => void;
  topic: QimenReadingTopic;
  onTopicChange: (topic: QimenReadingTopic) => void;
}) {
  const numberId = useId();
  const hasPan = !pan?.isJinhan && Array.isArray(pan?.cells) && pan.cells.length === 9 && Boolean(pan.ganzhi?.day && pan.ganzhi?.time);
  const yong = hasPan ? computeYongShen(pan, { faceToFace: true, chartCategory }) : null;
  const report = computeShuziYongShenGong(digits);
  const guGua = hasPan ? computeGuGua(pan) : [];
  const selectTopic = (value: QimenReadingTopic) => {
    onTopicChange(value);
    try { window.localStorage.setItem(TOPIC_PREFERENCE, value); } catch { /* The choice remains usable in memory. */ }
  };
  return <div className="grid min-w-0 gap-2.5">
    <RadioGroup<QimenReadingTopic> className="grid-cols-2" aria-label="用神专题" value={topic} onValueChange={selectTopic}>
      {TOPICS.map(({ value, label }) => <RadioGroupItem key={value} variant="segment" nativeButton
        className="min-h-8 min-w-0 px-1.5 text-xs max-md:min-h-(--xy-touch)" value={value}
        render={<button type="button" />}>{label}</RadioGroupItem>)}
    </RadioGroup>
    <InspectorSection title="数字报数">
      <FieldRow htmlFor={numberId} label="所报数字" hint="各位数字求和后除以 9，余 0 取 9 宫。" density="compact">
        <Input id={numberId} value={digits} inputMode="numeric" autoComplete="off" placeholder="输入所报数字"
          className="w-full max-md:min-h-(--xy-touch) max-md:text-base" onChange={event => onDigitsChange(event.target.value)} />
      </FieldRow>
      {report && <p role="status" className="m-0 rounded-md bg-xy-accent-soft px-2.5 py-2 text-xy-text">
        <strong>{report.gua}{report.gong}宫 · {report.direction}</strong>
        <span className="ms-2 text-xs text-xy-text-secondary">数字和 {report.sum}</span>
      </p>}
    </InspectorSection>
    {yong ? <>
      <InspectorSection title="用神定位">
        <p className="m-0 text-xy-text">{yong.yongShenText}</p>
        <Locations items={[
          { name: `日干·${yong.dayRole}`, ...yong.dayGan },
          { name: `时干·${yong.timeRole}`, ...yong.timeGan },
          ...(yong.ganHe ? [{ name: "干合", ...yong.ganHe }] : []),
          { name: "值符", ...yong.zhiFu }, { name: "值使", ...yong.zhiShi },
        ]} />
        <ReadingRows rows={[["六亲", yong.liuQin.map(item => `${item.rel}（${item.symbol} · ${positionLabel(item)}）`).join("、")]]} />
      </InspectorSection>
      <TopicReading topic={topic} pan={pan} yong={yong} />
      {!!guGua.length && <InspectorSection title="解孤辰寡宿">
        <ReadingRows rows={guGua.map(item => [item.name, `${item.zhi} · ${item.jie}`] as const)} />
      </InspectorSection>}
    </> : <ResultFeedback compact empty={pan?.isJinhan ? "金函日家无本组用神定位所需的三盘数据。" : "本盘四柱或九宫资料不全，暂无本盘用神定位。"} />}
    <InspectorSection title="核心基本用神"><ReadingRows rows={QIMEN_YONGSHEN_BASIC} /></InspectorSection>
    <InspectorSection title="分类取用速查">
      <Table aria-label="分类取用速查" density="compact" wrap className="min-w-64">
        <TableHeader><TableRow>{["所测", "主用神", "辅看"].map(label => <TableHead key={label} scope="col">{label}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{QIMEN_YONGSHEN_LOOKUP.map(([name, main, auxiliary]) => <TableRow key={name}>
          <TableHead scope="row">{name}</TableHead><TableCell>{main}</TableCell><TableCell>{auxiliary}</TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </InspectorSection>
    <InspectorSection title="取用生克"><ReadingRows rows={QIMEN_YONGSHEN_SHENGKE} /></InspectorSection>
  </div>;
}

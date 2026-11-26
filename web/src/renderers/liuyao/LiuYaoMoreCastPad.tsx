import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useId, useState, type Dispatch, type SetStateAction } from "react";
import { DIRECTIONS, directionToGua, fourStatesToGua, numsToGua, type ManualLiuYaoCast } from "../../platform/liuyao/moreCast";
import { LiuYaoSelect } from "./LiuYaoSelect";

type Props = {
  defaultYaoState?: "shaoyang" | "shaoyin";
  onCast?: (cast: ManualLiuYaoCast) => void;
};

// The three inputs may be added together; keep every sum within exact integer range.
const MAX_COUNT = Math.floor(Number.MAX_SAFE_INTEGER / 3);
const YAO_NAMES = ["初", "二", "三", "四", "五", "上"];

function readCount(text: string, maximum = MAX_COUNT, blankAsOne = false): number | null {
  if (text === "" && blankAsOne) return 1;
  if (!/^[0-9]+$/.test(text)) return null;
  const value = Number(text);
  return Number.isSafeInteger(value) && value >= 1 && value <= maximum ? value : null;
}

function CountInput({ label, shortLabel, value, onChange, maximum, blankAsOne = false, errorId }: {
  label: string; shortLabel?: string; value: string; onChange: (value: string) => void; maximum?: number; blankAsOne?: boolean; errorId: string;
}) {
  const valid = readCount(value, maximum, blankAsOne) !== null;
  return <label className="xy-liuyao-more-field">
    <span>{shortLabel || label}</span>
    <ShadcnInput aria-label={label} inputMode="numeric" pattern="[0-9]*"
      value={value} aria-invalid={!valid} aria-describedby={valid ? undefined : errorId} onChange={event => onChange(event.target.value)} />
  </label>;
}

function CastButton({ method, value, onCast }: { method: string; value: ManualLiuYaoCast | null; onCast?: (cast: ManualLiuYaoCast) => void }) {
  return <ShadcnButton size="sm" className="justify-self-start" type="button" aria-label={`${method}成卦`} disabled={!value}
    onClick={() => { if (value) onCast?.(value); }}>成卦</ShadcnButton>;
}

export function LiuYaoMoreCastPad({ defaultYaoState = "shaoyang", onCast }: Props) {
  const id = useId();
  const [rice, setRice] = useState(["8", "8", "6"]);
  const [dice, setDice] = useState(["1", "1", "6"]);
  const [states, setStates] = useState(() => Array(6).fill(defaultYaoState === "shaoyin" ? 8 : 7) as number[]);
  const [strokes, setStrokes] = useState(["", ""]);
  const [sounds, setSounds] = useState(["1", "1"]);
  const [direction, setDirection] = useState("北");
  const [hour, setHour] = useState("1");
  useEffect(() => setStates(Array(6).fill(defaultYaoState === "shaoyin" ? 8 : 7)), [defaultYaoState]);

  const replace = (setter: Dispatch<SetStateAction<string[]>>, index: number, value: string) =>
    setter(previous => previous.map((item, position) => position === index ? value : item));
  const riceNumbers = rice.map(item => readCount(item));
  const diceNumbers = dice.map((item, index) => readCount(item, index === 2 ? 6 : 8));
  const strokeNumbers = strokes.map(item => readCount(item, MAX_COUNT, true));
  const soundNumbers = sounds.map(item => readCount(item));
  const numberCast = (values: Array<number | null>, move: (numbers: number[]) => number) => {
    if (values.some(value => value === null)) return null;
    const numbers = values as number[];
    return numsToGua(numbers[0], numbers[1], move(numbers));
  };
  const riceCast = numberCast(riceNumbers, values => values[2]);
  const diceCast = numberCast(diceNumbers, values => values[0] + values[1] + values[2]);
  const strokeCast = numberCast(strokeNumbers, values => values[0] + values[1]);
  const soundCast = numberCast(soundNumbers, values => values[0] + values[1]);
  const hourNumber = readCount(hour, 12);
  const directionCast = hourNumber === null ? null : directionToGua(direction, hourNumber);

  return <div className="xy-liuyao-more-casts" aria-label="更多起卦方式">
    <section className="xy-liuyao-more-method" aria-label="米卦 · 三撮粒数">
      <h5>米卦 · 三撮粒数</h5>
      <div className="xy-liuyao-more-row">
        {["米卦上卦粒数", "米卦下卦粒数", "米卦动爻粒数"].map((label, index) =>
          <CountInput key={label} label={label} shortLabel={["上卦", "下卦", "动爻"][index]} errorId={`${id}-rice-invalid`} value={rice[index]} onChange={value => replace(setRice, index, value)} />)}
        <CastButton method="米卦" value={riceCast} onCast={onCast} />
      </div>
      {!riceCast && <p id={`${id}-rice-invalid`} role="status">请填写有效的正整数，数字不能过大。</p>}
    </section>
    <section className="xy-liuyao-more-method" aria-label="掷骰 · 上下和定动">
      <h5>掷骰 · 上／下／和定动</h5>
      <p>上、下卦各取 1–8，第三骰取 1–6。</p>
      <div className="xy-liuyao-more-row">
        {["掷骰上卦数", "掷骰下卦数", "掷骰第三骰"].map((label, index) =>
          <CountInput key={label} label={label} shortLabel={["上卦", "下卦", "第三骰"][index]} errorId={`${id}-dice-invalid`} value={dice[index]} maximum={index === 2 ? 6 : 8} onChange={value => replace(setDice, index, value)} />)}
        <CastButton method="掷骰" value={diceCast} onCast={onCast} />
      </div>
      {!diceCast && <p id={`${id}-dice-invalid`} role="status">请按上述范围填写整数。</p>}
    </section>
    <section className="xy-liuyao-more-method" aria-label="逐爻四态 · 牙牌抽签">
      <h5>逐爻四态 · 牙牌／抽签</h5>
      <div className="xy-liuyao-four-states">
        {states.map((state, index) => <div className="xy-liuyao-more-field" key={index}>
          <span>{YAO_NAMES[index]}爻</span>
          <LiuYaoSelect aria-label={`${YAO_NAMES[index]}爻四态`} value={state}
            onChange={value => setStates(previous => previous.map((item, position) => position === index ? Number(value) : item))}>
            <option value={7}>少阳</option><option value={8}>少阴</option><option value={9}>老阳 ○</option><option value={6}>老阴 ×</option>
          </LiuYaoSelect>
        </div>)}
      </div>
      <CastButton method="逐爻四态" value={fourStatesToGua(states)} onCast={onCast} />
    </section>
    <section className="xy-liuyao-more-method" aria-label="测字 · 笔画">
      <h5>测字 · 前字画上卦／后字画下卦</h5>
      <div className="xy-liuyao-more-row">
        {["前字笔画", "后字笔画"].map((label, index) =>
          <CountInput key={label} label={label} shortLabel={["前字", "后字"][index]} errorId={`${id}-strokes-invalid`} value={strokes[index]} blankAsOne onChange={value => replace(setStrokes, index, value)} />)}
        <CastButton method="测字" value={strokeCast} onCast={onCast} />
      </div>
      <p>未填写时按一画起卦。</p>
      {!strokeCast && <p id={`${id}-strokes-invalid`} role="status">请填写有效的正整数，数字不能过大。</p>}
    </section>
    <section className="xy-liuyao-more-method" aria-label="声音外应">
      <h5>声音外应 · 闻声成卦</h5>
      <p>两次数定上下卦，其和定动爻。</p>
      <div className="xy-liuyao-more-row">
        {["上卦声数", "下卦声数"].map((label, index) =>
          <CountInput key={label} label={label} shortLabel={["上卦声数", "下卦声数"][index]} errorId={`${id}-sounds-invalid`} value={sounds[index]} onChange={value => replace(setSounds, index, value)} />)}
        <CastButton method="声音外应" value={soundCast} onCast={onCast} />
      </div>
      {!soundCast && <p id={`${id}-sounds-invalid`} role="status">请填写有效的正整数，数字不能过大。</p>}
    </section>
    <section className="xy-liuyao-more-method" aria-label="方位外应">
      <h5>方位外应</h5>
      <p>时辰数取 1–12。</p>
      <div className="xy-liuyao-more-row">
        <div className="xy-liuyao-more-field"><span>方位</span>
          <LiuYaoSelect aria-label="方位" value={direction} onChange={setDirection}>
            {DIRECTIONS.map(item => <option key={item.name} value={item.name}>{item.name}</option>)}
          </LiuYaoSelect>
        </div>
        <CountInput label="方位时辰数" shortLabel="时辰数" errorId={`${id}-direction-invalid`} value={hour} maximum={12} onChange={setHour} />
        <CastButton method="方位外应" value={directionCast} onCast={onCast} />
      </div>
      {!directionCast && <p id={`${id}-direction-invalid`} role="status">时辰数须为 1–12 的整数。</p>}
    </section>
  </div>;
}

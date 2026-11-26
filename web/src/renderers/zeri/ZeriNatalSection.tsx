import { useState } from "react";
import { IsoDateTimeField } from "../../components/time/IsoDateTimeField";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import type { ZeriScanSchemeRecord } from "./ZeriScanWorkbench";
import { DEFAULT_ZERI_ZONE, parseZeriTime } from "./zeriPanelBits";
import { ZeriButton, ZeriSelect } from "./zeriUi";

export type ZeriNatalInput = { date: string; time: string; zone: string; gender: number };
export type ZeriNatal = Record<string, unknown> & { label: string };
export type ZeriNatalOptions = { _natal?: ZeriNatal | null; _natalInput?: ZeriNatalInput | null };

const defaultInput: ZeriNatalInput = { date: "", time: "12:00", zone: DEFAULT_ZERI_ZONE, gender: 1 };
const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

export function restoreZeriNatalOptions(config: ZeriScanSchemeRecord["config"]) {
  const options = config?.options || {};
  const savedNatal = config && "natal" in config ? config.natal : options._natal;
  const savedInput = config && "natalInput" in config ? config.natalInput : options._natalInput;
  const natal = asRecord(savedNatal);
  const input = asRecord(savedInput);
  return {
    ...options,
    _natal: typeof natal.label === "string" && natal.label ? natal as ZeriNatal : null,
    _natalInput: typeof input.date === "string" ? {
      date: input.date,
      time: typeof input.time === "string" ? input.time.slice(0, 5) : defaultInput.time,
      zone: typeof input.zone === "string" && input.zone ? input.zone : defaultInput.zone,
      gender: input.gender === 0 ? 0 : 1,
    } : null,
  };
}

export function ZeriNatalSection({ title, options, onChange, resolve }: {
  title: string;
  options: ZeriNatalOptions;
  onChange: (patch: ZeriNatalOptions) => void;
  resolve: (input: ZeriNatalInput) => ZeriNatal | null;
}) {
  const input = options._natalInput || defaultInput;
  const natal = options._natal;
  const [error, setError] = useState<{ input: ZeriNatalInput; message: string } | null>(null);
  const edit = (patch: Partial<ZeriNatalInput>) => onChange({ _natalInput: { ...input, ...patch }, _natal: null });
  const parse = () => {
    const time = parseZeriTime(input.time);
    if (!parseCivilInputDate(input.date) || !time) {
      setError({ input, message: "请填写有效的本命出生日期和时间。" });
      return;
    }
    try {
      const result = resolve({ ...input, time: time.text });
      if (!result) throw new Error("无法解析本命，请检查出生资料。");
      onChange({ _natal: result, _natalInput: input });
      setError(null);
    } catch {
      onChange({ _natal: null });
      setError({ input, message: "无法解析本命，请检查出生资料。" });
    }
  };

  return <section className="zeri-natal" aria-label="用事人本命">
    <strong>{title}</strong>
    <div className="zeri-natal-fields">
      <IsoDateTimeField label="本命出生" date={input.date} time={input.time} zone={input.zone}
        placeholder="出生时间" onChange={edit} />
      <ZeriSelect label="本命性别" value={input.gender} onChange={gender => edit({ gender: Number(gender) })} width={92}
        options={[{ value: 1, label: "男" }, { value: 0, label: "女" }]} />
      <ZeriButton text="解析本命" disabled={!input.date} onClick={parse} />
      {natal && <ZeriButton text="清除本命" onClick={() => { onChange({ _natal: null }); setError(null); }} />}
    </div>
    <p>{natal ? natal.label : "未设，本命组条件不会命中。"}</p>
    {error?.input === input && <p role="alert">{error.message}</p>}
  </section>;
}

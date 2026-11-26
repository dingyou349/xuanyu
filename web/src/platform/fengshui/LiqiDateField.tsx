import { IsoDateTimeField } from "../../components/time/IsoDateTimeField";
import { astroYear, formatCivilDate, parseCivilInputDate } from "../calendar/civilCalendar";

export const DATE_TOGGLE_OPTIONS = [{ value: "off", label: "不用" }, { value: "on", label: "启用" }];

export function LiqiDateField({ label, year, month, day, onChange }: {
  label: string;
  year: number | string;
  month: number | string;
  day: number | string;
  onChange: (year: number, month: string, day: string) => void;
}) {
  const date = formatCivilDate(astroYear(Number(year)), Number(month), Number(day));
  return <div className="horosa-fengshui-liqi-field">
    <IsoDateTimeField label={label} date={date} showTime={false} showStep={false}
      onChange={next => {
        const parts = parseCivilInputDate(next.date);
        if (parts) onChange(parts.year, String(parts.month), String(parts.day));
      }} />
  </div>;
}

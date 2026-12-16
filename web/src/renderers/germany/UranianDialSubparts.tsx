import { useState } from "react";
import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { AppModal } from "../../components/shared";
import { IsoDateTimeField } from "../../components/time/IsoDateTimeField";
import { schoolComparisonRows } from "../../ai/original/astro/UranianSchools";
import {
  uranianName,
  type MidpointTreeRow,
  type SchoolComparisonRow,
  type SchoolOption,
} from "./uranianDialModel";

export function UranianTreeBranch({ id, rows, initiallyOpen, hub }: {
  id: string;
  rows: MidpointTreeRow[];
  initiallyOpen: boolean;
  hub: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <details open={open} onToggle={(event) => {
      if (event.target === event.currentTarget && event.currentTarget.open !== open) {
        setOpen(event.currentTarget.open);
      }
    }}>
      <summary>
        {uranianName(id)} · {rows.length} {hub && <span className="uranian-tree-hub" title="整合枢纽 Top3：占据中点最多">枢纽</span>}
      </summary>
      {rows.map((row, index) => (
        <div key={index}>{uranianName(row.a)} / {uranianName(row.b)} · {row.sep.toFixed(2)}°</div>
      ))}
    </details>
  );
}

export function LayerMomentInput({ label, value, zone, onChange }: {
  label: string;
  value: string;
  zone?: string;
  onChange: (value: string) => void;
}) {
  const [date = "", time = ""] = value.split("T");
  return (
    <div className="uranian-moment-input">
      <IsoDateTimeField label={label} date={date} time={time} zone={zone} placeholder="此刻" showStep={false}
        onChange={(next) => onChange(`${next.date}T${next.time}`)} />
      {value && (
        <ShadcnButton variant="outline" size="sm" type="button" aria-label={`${label}恢复此刻`} onClick={() => onChange("")}>
          此刻
        </ShadcnButton>
      )}
    </div>
  );
}

export function UranianSchoolComparisonModal({ open, onClose, schoolOptions }: {
  open: boolean;
  onClose: () => void;
  schoolOptions: SchoolOption[];
}) {
  const rows = schoolComparisonRows() as SchoolComparisonRow[];
  return (
    <AppModal open={open} onClose={onClose} width={620}
      title="四流派设置对照（随预设实值派生）" footer={null}>
      <SharedTable density="compact" containerProps={{ className: "uranian-school-table-scroll" }} className="uranian-school-table">
        <thead>
          <tr>
            <th scope="col">设置项</th>
            {schoolOptions.map((option) => <th scope="col" key={option.value}>{option.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.k}>
              <th scope="row">{row.k}</th>
              <td>{row.classic}</td>
              <td>{row.pure}</td>
              <td>{row.uranian}</td>
              <td>{row.cosmo}</td>
            </tr>
          ))}
        </tbody>
      </SharedTable>
      <p className="uranian-school-table-note">表值直接读自流派预设——选派即套用，之后参数可逐项覆盖；更详尽的方法说明见「帮助」。</p>
    </AppModal>
  );
}

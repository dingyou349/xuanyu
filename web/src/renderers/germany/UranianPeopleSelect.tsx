import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover";
import { CheckboxField } from "../../components/shared";

type Option = { id: string; label: string; group: "当前盘" | "命盘库" };

/** Multiple overlays keep their selection order: the first person supplies the composite and Davison layers. */
export function UranianPeopleSelect({ options, selected, onChange }: {
  options: Option[]; selected: string[]; onChange: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const labels = new Map(options.map(option => [option.id, option.label]));
  const filtered = options.filter(option => option.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const remove = (id: string) => onChange(selected.filter(value => value !== id));

  return <div className="uranian-people">
    <div className="uranian-people-label">合盘叠加（最多 4 人 · 当前盘/命盘库）</div>
    <div className="uranian-people-field">
      {selected.map(id => <span className="uranian-people-tag" key={id}>
        <span>{labels.get(id) || id}</span>
        <ShadcnButton unstyled type="button" aria-label={`移除叠盘人${labels.get(id) || id}`} onClick={() => remove(id)}>×</ShadcnButton>
      </span>)}
      <Popover open={open} onOpenChange={value => { setOpen(value); if (!value) setQuery(""); }}>
        <PopoverTrigger render={<button type="button" aria-label="合盘叠加" className="uranian-people-trigger" />}>
            {selected.length ? "▾" : options.length ? "选择叠盘人（当前盘 / 命盘库）" : "无可叠加的盘"}
        </PopoverTrigger>
        <PopoverContent unstyled className="uranian-people-popover" align="start" sideOffset={4} collisionPadding={12} aria-label="选择叠盘人">
          <ShadcnInput unstyled type="search" aria-label="查找叠盘人" placeholder="查找叠盘人" value={query} onChange={event => setQuery(event.target.value)} />
          <div className="uranian-people-options">
            {(["当前盘", "命盘库"] as const).map(group => {
              const groupOptions = filtered.filter(option => option.group === group);
              return groupOptions.length ? <div role="group" aria-label={group} key={group}>
                <div className="uranian-people-group">{group}</div>
                {groupOptions.map(option => {
                  const checked = selected.includes(option.id);
                  return <CheckboxField key={option.id} className="uranian-people-option" label={option.label}
                    checked={checked} disabled={!checked && selected.length >= 4}
                    onChange={() => onChange(checked ? selected.filter(id => id !== option.id) : [...selected, option.id])} />;
                })}
              </div> : null;
            })}
            {!filtered.length && <div className="uranian-people-empty">没有匹配的命盘</div>}
          </div>
        </PopoverContent>
      </Popover>
      {selected.length > 0 && <ShadcnButton unstyled type="button" className="uranian-people-clear" aria-label="清空叠盘人" onClick={() => onChange([])}>×</ShadcnButton>}
    </div>
  </div>;
}

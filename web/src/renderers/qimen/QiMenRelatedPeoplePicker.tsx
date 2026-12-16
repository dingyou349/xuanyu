import { Input as ShadcnInput } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useRef, useState } from "react";
import { archiveRepository } from "../../archive/repository";
import { relatedPersonFromArchive, type QimenRelatedPerson } from "../../platform/qimen/qimenRelatedPeople";

export function QiMenRelatedPeoplePicker({ people, onChange, disabled = false }: {
  people: QimenRelatedPerson[];
  onChange: (people: QimenRelatedPerson[]) => void;
  disabled?: boolean;
}) {
  const [available, setAvailable] = useState<QimenRelatedPerson[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [error, setError] = useState("");
  const sequence = useRef(0);
  useEffect(() => () => { sequence.current += 1; }, []);
  const load = async () => {
    const request = ++sequence.current;
    setStatus("loading");
    setError("");
    try {
      const rows = await archiveRepository.listLocal({ recordType: "chart" });
      if (request !== sequence.current) return;
      setAvailable(rows.map(relatedPersonFromArchive).filter((person): person is QimenRelatedPerson => Boolean(person)));
      setStatus("ready");
    } catch (reason) {
      if (request !== sequence.current) return;
      setError(reason instanceof Error ? reason.message : String(reason));
      setStatus("error");
    }
  };
  const byId = new Map(available.map((person) => [person.cid, person]));
  // The selection is a saved snapshot, not a live lookup: do not silently
  // change it when an archive is edited or removed later.
  for (const person of people) byId.set(person.cid, person);
  const options = Array.from(byId.values()).filter((person) =>
    `${person.name} ${person.yearGan}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const selected = new Set(people.map((person) => person.cid));
  return (
    <details className="xuanyu-dunjia-select-field is-wide" onToggle={(event) => {
      if (event.currentTarget.open) void load();
      else sequence.current += 1;
    }}>
      <summary>相关人员（已选 {people.length}）</summary>
      <div style={{ display: "grid", gap: 6 }}>
        <label>查找命盘
          <ShadcnInput unstyled aria-label="查找相关人员" className="xuanyu-dunjia-input" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        {status === "loading" && <span role="status">正在读取命盘库…</span>}
        {status === "error" && <div role="alert">命盘库读取失败：{error} <ShadcnButton unstyled type="button" onClick={() => void load()}>重试</ShadcnButton></div>}
        {status === "ready" && !options.length && <span>没有可选命盘</span>}
        <div role="group" aria-label="相关人员命盘" style={{ display: "grid", gap: 4, maxHeight: 180, overflowY: "auto" }}>
          {options.map((person) => (
            <label key={person.cid}>
              <Checkbox checked={selected.has(person.cid)} disabled={disabled} onCheckedChange={(checked) => {
                onChange(checked ? [...people, person] : people.filter((item) => item.cid !== person.cid));
              }} />
              {person.name || "未命名"} · {person.yearGan ? `${person.yearGan}年` : "生年干暂无数据"}
            </label>
          ))}
        </div>
        {people.length > 0 && <ShadcnButton unstyled type="button" disabled={disabled} onClick={() => onChange([])}>清空相关人员</ShadcnButton>}
        <small>按出生时刻的立春年柱取生年干；缺少完整出生时刻时不推算。</small>
      </div>
    </details>
  );
}

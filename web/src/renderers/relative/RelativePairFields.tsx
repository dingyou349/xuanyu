import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { AppModal } from "../../components/shared";
import { Icon } from "../../design/icons";
import { archiveRepository } from "../../archive/repository";
import { pairSourceChart } from "../../ai/pairSourceChart";
import { getStoredProfiles } from "../../profile/profileManager";
import { relativePersonFrom, type RelativePeople } from "../../platform/relative/pairPeople";
import "../../styles/modules/astro/astro-overlays-ios27.css";

const slots = [0, 1] as const;
type Slot = typeof slots[number];
const slotNames = ["星盘A", "星盘B"] as const;
type Preview = { name: string; detail: string };
type Option = Preview & { id: string; params?: unknown; localId?: string };

function preview(person: { name: string; date: string; time: string; cityName?: string }): Preview {
  return { name: person.name, detail: [`${person.date} ${person.time}`, person.cityName].filter(Boolean).join(" · ") };
}

function PairSlots({ people, active, compact = false, onSwap, swapDisabled = false, onSelect }: {
  people: [Preview | null, Preview | null];
  active?: Slot;
  compact?: boolean;
  onSwap?: () => void;
  swapDisabled?: boolean;
  onSelect: (slot: Slot, trigger: HTMLElement) => void;
}) {
  const id = useId();
  if (compact && active === undefined) {
    return (
      <div className="relative-pair-capsule" role="group" aria-label="合盘双方资料">
        {slots.map((slot) => {
          const person = people[slot];
          const label = slotNames[slot];
          return (
            <span key={slot} className="contents">
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`选择${label}`}
                aria-describedby={`${id}-${slot}`}
                aria-haspopup="dialog"
                title={person ? `${label}：${person.name}（${person.detail}）` : `选择${label}`}
                className={`relative-pair-chip${slot === 0 ? " is-a" : " is-b"}`}
                onClick={(event) => onSelect(slot, event.currentTarget)}
              >
                <span className={`relative-pair-badge${slot === 0 ? " is-a" : " is-b"}`} aria-hidden="true">
                  {slot === 0 ? "A" : "B"}
                </span>
                <span id={`${id}-${slot}`} className="relative-pair-chip-name">
                  {person?.name ?? `选${label}`}
                </span>
              </Button>
              {slot === 0 && onSwap ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="relative-pair-swap-btn"
                  aria-label="互换星盘A与星盘B"
                  title="互换星盘A与星盘B"
                  disabled={swapDisabled}
                  onClick={onSwap}
                >
                  <ArrowLeftRight size={13} aria-hidden="true" />
                </Button>
              ) : null}
            </span>
          );
        })}
      </div>
    );
  }
  return <div className="@container grid min-w-0 grid-cols-2 gap-(--xy-space-2)" role="group" aria-label="合盘双方资料">
    {slots.map(slot => {
      const person = people[slot];
      const label = slotNames[slot];
      return <Button key={slot} type="button" variant="outline"
        aria-label={active === undefined ? `选择${label}` : `为${label}选档`}
        aria-describedby={`${id}-${slot}`}
        aria-haspopup={active === undefined ? "dialog" : undefined}
        aria-pressed={active === undefined ? undefined : active === slot}
        className="h-auto min-w-0 justify-start gap-2.5 px-2.5 py-2 text-left aria-pressed:border-xy-accent aria-pressed:bg-xy-accent-soft md:px-3"
        onClick={event => onSelect(slot, event.currentTarget)}>
        <span className={`relative-pair-badge hidden size-7 shrink-0 place-items-center rounded-md text-xs font-semibold @xs:grid${slot === 0 ? " is-a" : " is-b"}`} aria-hidden="true">{slot === 0 ? "A" : "B"}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs text-xy-text-secondary">{label}</span>
          <span id={`${id}-${slot}`} className="block truncate font-semibold">{person?.name ?? "选择档案"}</span>
          {person && <span className="block whitespace-normal wrap-anywhere text-xs leading-tight font-normal tabular-nums text-xy-text-secondary">{person.detail}</span>}
        </span>
        {active === undefined && <Icon name="search" size={14} className="hidden shrink-0 text-xy-text-secondary @sm:block" />}
      </Button>;
    })}
  </div>;
}

function RelativeArchivePicker({ people, firstSlot, trigger, onClose, onChoose }: {
  people: RelativePeople;
  firstSlot: Slot;
  trigger: HTMLElement;
  onClose: () => void;
  onChoose: (changes: RelativePeople) => void;
}) {
  const [activeSlot, setActiveSlot] = useState(firstSlot);
  const [profiles] = useState<Option[]>(() => getStoredProfiles().map(profile => ({
    ...preview(profile), id: `profile:${profile.id}`, params: profile,
  })));
  const [local, setLocal] = useState<Option[]>([]);
  const [selected, setSelected] = useState<[string, string]>(["", ""]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const sequence = useRef(0);
  useEffect(() => {
    let active = true;
    archiveRepository.listLocal({ recordType: "chart" }).then(rows => {
      if (!active) return;
      setLocal(rows.filter(row => row.recordType === "chart" && row.chart).map(row => {
        const params = row.chart && "params" in row.chart ? row.chart.params : undefined;
        return { id: `local:${row.id}`, localId: row.id, name: row.name || "未命名",
          detail: [params?.date, params?.time, params?.cityName || params?.place].filter(Boolean).join(" ") };
      }));
    }).catch(() => { if (active) setLoadError("本地命盘暂时无法读取，仍可选择常用档案。"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; sequence.current++; };
  }, []);
  const options = [...profiles, ...local];
  const query = search.trim().toLocaleLowerCase();
  const visibleOptions = options.filter(option => `${option.name} ${option.detail}`.toLocaleLowerCase().includes(query));
  const choices = selected.map(id => options.find(option => option.id === id));
  const close = () => { sequence.current++; onClose(); };
  const confirm = async () => {
    if (busy || !selected.some(Boolean)) return;
    const token = ++sequence.current;
    setBusy(true);
    setError("");
    const read = async (option: Option | undefined, slot: Slot) => {
      if (!option) return null;
      let params = option.params;
      if (option.localId) {
        const record = await archiveRepository.getLocal(option.localId);
        if (!record || record.recordType !== "chart" || !record.chart) throw new Error(`${slotNames[slot]}需要一张完整的命盘。`);
        params = pairSourceChart(record.chart).params;
      }
      const person = relativePersonFrom(params, option.name);
      if (!person) throw new Error(`${slotNames[slot]}的命盘缺少有效的出生时间、时区、经纬度或性别。`);
      return person;
    };
    try {
      const changes = await Promise.all([read(choices[0], 0), read(choices[1], 1)]);
      if (sequence.current !== token) return;
      onChoose(changes);
      close();
    } catch (reason) {
      if (sequence.current === token) setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      if (sequence.current === token) setBusy(false);
    }
  };
  return <AppModal open title="星盘查找" onClose={close} finalFocus={() => trigger} footer={
    <div className="flex w-full justify-end gap-2 max-sm:[&>button]:flex-1">
      <Button variant="outline" type="button" onClick={close}>取消</Button>
      <Button type="button" loading={busy} disabled={!selected.some(Boolean)} onClick={() => void confirm()}>确定</Button>
    </div>
  }>
    <div className="grid min-w-0 gap-(--xy-space-3)">
      <PairSlots people={[choices[0] ?? (people[0] && preview(people[0])), choices[1] ?? (people[1] && preview(people[1]))]}
        active={activeSlot} onSelect={setActiveSlot} />
      <Input aria-label="搜索命盘" placeholder="搜索姓名、出生日期或地点" type="search"
        className="w-full" value={search} onChange={event => setSearch(event.target.value)} />
      <div className="flex items-center justify-between gap-2 text-xs text-xy-text-secondary">
        <span aria-live="polite">为 {slotNames[activeSlot]} 选择</span>
        <span>常用档案与本地命盘</span>
      </div>
      {loading && <p className="text-sm text-xy-text-secondary" role="status">正在读取本地命盘…</p>}
      {(error || loadError) && <p className="text-sm text-xy-danger" role="alert">{error || loadError}</p>}
      {visibleOptions.length > 0 ? <RadioGroup<string> aria-label="选择命盘" name="relative-partner" value={selected[activeSlot]} disabled={busy}
        onValueChange={id => {
          setError("");
          setSelected(previous => activeSlot === 0 ? [id, previous[1]] : [previous[0], id]);
        }} className="max-h-[min(36dvh,22rem)] content-start gap-1 overflow-y-auto overscroll-contain p-0.5">
        {visibleOptions.map(option => <Label key={option.id} data-selected={option.id === selected[activeSlot] ? "" : undefined}
          className="min-h-(--xy-touch) cursor-pointer gap-3 rounded-(--xy-radius-md) border border-xy-border px-3 py-2 leading-snug hover:bg-xy-surface-sunken data-[selected]:border-xy-accent data-[selected]:bg-xy-accent-soft">
          <RadioGroupItem value={option.id} />
          <span className="min-w-0 flex-1">
            <strong className="block wrap-anywhere text-sm font-semibold">{option.name}</strong>
            {option.detail && <span className="block wrap-anywhere text-xs tabular-nums text-xy-text-secondary">{option.detail}</span>}
          </span>
          {option.id === selected[1 - activeSlot] && <span className="shrink-0 text-xs text-xy-accent">{slotNames[1 - activeSlot]}</span>}
        </Label>)}
      </RadioGroup> : !loading && <p className="py-4 text-center text-sm text-xy-text-secondary">{query ? "没有匹配的档案" : "暂无可选档案"}</p>}
    </div>
  </AppModal>;
}

/** Both slots use the same local library and confirm their selections together. */
export function RelativePairFields({ people, onChoose, action, compact = false, onSwap, swapDisabled = false }: {
  people: RelativePeople;
  onChoose: (changes: RelativePeople) => void;
  action?: ReactNode;
  compact?: boolean;
  onSwap?: () => void;
  swapDisabled?: boolean;
}) {
  const [picker, setPicker] = useState<{ slot: Slot; trigger: HTMLElement } | null>(null);
  return <>
    {compact ? (
      <div className="relative-pair-compact-row">
        <PairSlots
          people={[people[0] && preview(people[0]), people[1] && preview(people[1])]}
          compact
          onSwap={onSwap}
          swapDisabled={swapDisabled}
          onSelect={(slot, trigger) => setPicker({ slot, trigger })}
        />
        {action}
      </div>
    ) : (
      <div className="@container">
        <div className={action ? "grid min-w-0 items-center gap-2 @md:grid-cols-[minmax(0,1fr)_auto]" : undefined}>
          <PairSlots people={[people[0] && preview(people[0]), people[1] && preview(people[1])]} onSelect={(slot, trigger) => setPicker({ slot, trigger })} />
          {(onSwap || action) && (
            <div className="relative-pair-full-actions">
              {onSwap && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="互换星盘A与星盘B"
                  disabled={swapDisabled}
                  onClick={onSwap}
                >
                  <ArrowLeftRight size={13} aria-hidden="true" />
                  <span>互换</span>
                </Button>
              )}
              {action}
            </div>
          )}
        </div>
      </div>
    )}
    {picker && <RelativeArchivePicker people={people} firstSlot={picker.slot} trigger={picker.trigger}
      onClose={() => setPicker(null)} onChoose={onChoose} />}
  </>;
}

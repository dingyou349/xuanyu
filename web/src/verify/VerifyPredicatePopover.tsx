import React, { useMemo, useState } from "react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { SegmentedControl } from "../components/ui/segmented-control";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger } from "../components/ui/select";
import {
  ALL_EVENT_TYPES,
  CASE_FIELDS,
  EVENT_SELECT_OPTIONS,
  eventTypeHits,
  eventTypeLabel,
  techniqueSpec,
  type VerifyPredicateSpec,
  type VerifyTechniqueOption,
} from "./claimDraft";
import { predKind, predPhrase, wordsOf, wordsOfRegex, wordsToRegex } from "./claimText";

const PRED_SOURCE_OPTIONS = [
  { value: "technique", label: "盘面文字" },
  { value: "event", label: "生平事件" },
  { value: "field", label: "资料" },
] as const;

const ALL_EVENT_VALUES = new Set(ALL_EVENT_TYPES.map((t) => t.value));

export function PredicatePopoverForm({
  spec,
  onChange,
  techOptions,
  done,
}: {
  spec: VerifyPredicateSpec;
  onChange: (next: VerifyPredicateSpec) => void;
  techOptions: readonly VerifyTechniqueOption[];
  done: () => void;
}) {
  const [eventSearch, setEventSearch] = useState("");
  const kind = predKind(spec) === "none" ? "technique" : predKind(spec);
  const ph = predPhrase(spec, techOptions);
  const fieldDef = CASE_FIELDS.find((f) => f.value === spec.field);
  const activeSource = kind === "event" || kind === "field" ? kind : "technique";

  const setSource = (nextKind: string) => {
    if (nextKind === "technique") onChange({ technique: "bazi", contains: "" });
    else if (nextKind === "event") onChange({ event: { type: "" } });
    else onChange({ field: "gender", eq: "" });
  };

  const curEvent = `${spec.event?.type || ""}`;
  const legacyEvent = Boolean(curEvent) && !ALL_EVENT_VALUES.has(curEvent);
  const legacyHits = useMemo(() => (legacyEvent ? eventTypeHits(curEvent) : []), [legacyEvent, curEvent]);

  const filteredEventGroups = useMemo(() => {
    const q = eventSearch.trim().toLowerCase();
    return EVENT_SELECT_OPTIONS.map((grp) => ({
      label: grp.label,
      options: q ? grp.options.filter((opt) => opt.label.toLowerCase().includes(q)) : grp.options,
    })).filter((grp) => grp.options.length > 0);
  }, [eventSearch]);

  const curTechLabel = techOptions.find((t) => t.value === spec.technique)?.label || spec.technique || "选择技法";
  const curFieldLabel = fieldDef?.label || spec.field || "选择资料字段";

  return (
    <div className="flex flex-col gap-2.5 text-xs">
      <div className="flex flex-col gap-1">
        <span className="text-[11px] font-medium text-xy-text-muted">从哪看</span>
        <SegmentedControl
          ariaLabel="判据来源"
          value={activeSource}
          options={PRED_SOURCE_OPTIONS}
          onValueChange={setSource}
          fullWidth
        />
      </div>

      {activeSource === "technique" && (
        <>
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-xy-text-muted">技法</span>
            <Select
              value={spec.technique || "bazi"}
              onValueChange={(v) => {
                if (v) onChange(techniqueSpec({ ...spec, technique: v }));
              }}
            >
              <SelectTrigger aria-label="看哪个技法" className="h-8 text-xs">
                <span>{curTechLabel}</span>
              </SelectTrigger>
              <SelectContent>
                {techOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="verify-pred-section" className="text-[11px] font-medium text-xy-text-muted">
              只看段名（空着看全文）
            </label>
            <Input
              id="verify-pred-section"
              value={spec.section || ""}
              onChange={(e) => onChange(techniqueSpec({ ...spec, section: e.target.value }))}
              placeholder="如：四柱与三元（空着表示全文）"
              className="h-8 text-xs"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="verify-pred-words" className="text-[11px] font-medium text-xy-text-muted">
              正文含有（空格分隔多个词，需同时出现）
            </label>
            <Input
              id="verify-pred-words"
              value={wordsOf(spec).join(" ")}
              onChange={(e) => {
                const words = e.target.value
                  .split(/[\s,，、]+/)
                  .map((w) => w.trim())
                  .filter(Boolean);
                onChange(techniqueSpec({ ...spec, contains: words.length > 1 ? words : (words[0] || "") }));
              }}
              placeholder="如：伤 或 伤官 偏印"
              className="h-8 text-xs"
            />
          </div>
        </>
      )}

      {activeSource === "event" && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="verify-event-search" className="text-[11px] font-medium text-xy-text-muted">
            筛选生平事件
          </label>
          <Input
            id="verify-event-search"
            value={eventSearch}
            onChange={(e) => setEventSearch(e.target.value)}
            placeholder="输入关键词筛事件（如：结婚、离婚、获奖）"
            className="h-7 text-xs"
          />
          <Select
            value={curEvent || undefined}
            onValueChange={(v) => onChange({ event: { type: v || "", flags: "i" } })}
          >
            <SelectTrigger aria-label="生平事件" className="h-8 text-xs">
              <span>{curEvent ? eventTypeLabel(curEvent) : "选一种生平事件"}</span>
            </SelectTrigger>
            <SelectContent>
              {legacyEvent && (
                <SelectGroup>
                  <SelectLabel>当前写法</SelectLabel>
                  <SelectItem value={curEvent}>{eventTypeLabel(curEvent)}</SelectItem>
                </SelectGroup>
              )}
              {filteredEventGroups.map((grp) => (
                <SelectGroup key={grp.label}>
                  <SelectLabel>{grp.label}</SelectLabel>
                  {grp.options.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
          {legacyHits.length > 1 && (
            <p className="m-0 text-[11px] text-xy-warning">
              当前写法会同时计入：{legacyHits.slice(0, 5).map((h) => h.label).join("、")}
              {legacyHits.length > 5 ? ` 等 ${legacyHits.length} 种` : ""}。重选一项即可精确到单一事件。
            </p>
          )}
        </div>
      )}

      {activeSource === "field" && (
        <>
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-xy-text-muted">资料字段</span>
            <Select
              value={spec.field || "gender"}
              onValueChange={(v) => {
                if (!v) return;
                onChange(v === "summary" ? { field: v, regex: "", flags: "i" } : { field: v, eq: "" });
              }}
            >
              <SelectTrigger aria-label="资料字段" className="h-8 text-xs">
                <span>{curFieldLabel}</span>
              </SelectTrigger>
              <SelectContent>
                {CASE_FIELDS.map((f) => (
                  <SelectItem key={f.value} value={f.value}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-xy-text-muted">{fieldDef?.op || "是"}</span>
            {fieldDef?.options ? (
              <Select
                value={typeof spec.eq === "string" && spec.eq ? spec.eq : undefined}
                onValueChange={(v) => onChange({ field: spec.field, eq: v || "" })}
              >
                <SelectTrigger aria-label="字段值" className="h-8 text-xs">
                  <span>{fieldDef.options.find((o) => o.value === spec.eq)?.label || "选一个"}</span>
                </SelectTrigger>
                <SelectContent>
                  {fieldDef.options.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : spec.field === "summary" ? (
              <Input
                aria-label="简介里含的词"
                defaultValue={wordsOfRegex(spec.regex)}
                onChange={(e) => onChange({ field: "summary", regex: wordsToRegex(e.target.value), flags: "i" })}
                placeholder="多个词用空格分隔"
                className="h-8 text-xs"
              />
            ) : (
              <Input
                aria-label="字段值"
                value={spec.eq === undefined ? "" : `${spec.eq}`}
                onChange={(e) => onChange({ field: spec.field, eq: e.target.value })}
                placeholder={fieldDef?.hint || "输入值"}
                className="h-8 text-xs"
              />
            )}
          </div>
        </>
      )}

      <div className="flex items-center justify-between gap-2 border-t border-xy-border pt-2">
        <span className="truncate text-[11px] text-xy-text-muted">
          {ph.empty ? "还没写完：句子里会保留虚线占位" : ph.text}
        </span>
        <Button size="xs" variant={ph.empty ? "outline" : "default"} onClick={done}>
          {ph.empty ? "先收起" : "完成"}
        </Button>
      </div>
    </div>
  );
}

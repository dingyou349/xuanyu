import { useState } from "react";
import { ChevronDown, UserPlus } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { FieldSelect } from "../../components/shared/FieldSelect";
import { CivilTimeStepper } from "../../components/time/CivilTimeControls";
import { chartZoneCurrentCivil, parseAstroCivilTime, shiftAstroCivilTime, type AstroCivilStep } from "../shared/civilTime";
import { DivinationTimeField } from "../shared/DivinationTimeField";
import { EVENT_CATEGORIES } from "../../platform/calendar/tongshuData.js";
import type { UserProfile } from "../../profile/profileManager";
import type { RiziPersonInput } from "./RiziDayPanel";
import { RIZI_ROLE_LABEL, type EventCategoryOption } from "./calendarTypes";

export function validBirthZone(value: string): boolean {
  const match = /^([+-]?)(\d{1,2})(?::([0-5]\d))?$/.exec(value.trim());
  if (!match) return false;
  const hours = Number(match[2]);
  return hours < 14 || (hours === 14 && Number(match[3] || 0) === 0);
}

export function normalizeBirthZone(value: string): string {
  const match = /^([+-]?)(\d{1,2})(?::([0-5]\d))?$/.exec(value.trim());
  if (!match || !validBirthZone(value)) throw new Error("出生时区无效，请使用 ±HH:MM");
  return `${match[1] === "-" ? "-" : "+"}${match[2].padStart(2, "0")}:${match[3] || "00"}`;
}

export function currentPersonMoment() {
  return { ...chartZoneCurrentCivil(new Date(), "+08:00"), zone: "+08:00" };
}

export interface RiziPersonWithBazi extends RiziPersonInput {
  bazi: unknown | null;
  baziError: string | null;
}

function PersonTimeControls({
  person,
  onChange,
}: {
  person: RiziPersonInput;
  onChange: (patch: Partial<RiziPersonInput>) => void;
}) {
  const [step, setStep] = useState<AstroCivilStep>("4m");
  const [timeError, setTimeError] = useState("");
  const label = RIZI_ROLE_LABEL[person.role] || person.role;
  const time = person.time ?? "";
  const change = (patch: Partial<RiziPersonInput>) => {
    setTimeError("");
    onChange(patch);
  };
  const shift = (direction: 1 | -1) => {
    try { change(shiftAstroCivilTime(person.date, time, step, direction)); }
    catch (error) { setTimeError(error instanceof Error ? error.message : "出生日期或时间无效"); }
  };
  const now = () => {
    try { change(chartZoneCurrentCivil(new Date(), normalizeBirthZone(person.zone ?? "+08:00"))); }
    catch (error) { setTimeError(error instanceof Error ? error.message : "出生时区无效"); }
  };
  let complete = true;
  try { parseAstroCivilTime(`${person.date} ${time}`); } catch { complete = false; }
  return (
    <>
      {complete ? (
        <DivinationTimeField
          presentation="inline"
          label={label}
          value={{ date: person.date, time, zone: person.zone ?? "+08:00" }}
          onCommit={change}
          step={step}
          onStepChange={setStep}
          stepOptions={["1y", "1mo", "1d", "1h", "4m"]}
          onShift={shift}
          onNow={now}
        />
      ) : (
        <>
          {/* 旧档案可能保存了不完整的日期或时间，保留原文供修复。 */}
          <ShadcnInput
            aria-label={`${label}出生日期`}
            placeholder="YYYY-MM-DD"
            value={person.date}
            onChange={(event) => change({ date: event.target.value })}
          />
          <ShadcnInput
            aria-label={`${label}出生时刻`}
            placeholder="HH:mm:ss"
            value={person.time || ""}
            onChange={(event) => change({ time: event.target.value })}
          />
          <label className="rizi-person-zone">
            <span className="pd-label">时区</span>
            <ShadcnInput
              aria-label={`${label}出生时区`}
              placeholder="+08:00"
              value={person.zone ?? "+08:00"}
              onChange={(event) => change({ zone: event.target.value })}
            />
          </label>
          <CivilTimeStepper
            label={label}
            step={step}
            onStepChange={setStep}
            stepOptions={["1y", "1mo", "1d", "1h", "4m"]}
            onShift={shift}
            onNow={now}
            nowAriaLabel={`${label}此刻`}
            onApply={() => change({ date: person.date, time: person.time, zone: person.zone })}
            applyAriaLabel={`${label}确定`}
          />
        </>
      )}
      {timeError && <span role="alert">{timeError}</span>}
    </>
  );
}

const EVENT_OPTIONS = ((EVENT_CATEGORIES || []) as EventCategoryOption[]).map((c) => ({
  value: c.key,
  label: c.label,
}));

export function RiziSetupPanel({
  event,
  year,
  initialYear,
  showAll,
  persons,
  personsWithBazi,
  missingBaziCount,
  savedProfiles,
  selectedImportId,
  onEventChange,
  onYearChange,
  onShowAllChange,
  onSelectImportId,
  onImportProfileAs,
  onPersonChange,
  onRemovePerson,
  onAddPerson,
}: {
  event: string;
  year: number;
  initialYear: number;
  showAll: boolean;
  persons: RiziPersonInput[];
  personsWithBazi: RiziPersonWithBazi[];
  missingBaziCount: number;
  savedProfiles: UserProfile[];
  selectedImportId: string;
  onEventChange: (next: string) => void;
  onYearChange: (next: number) => void;
  onShowAllChange: (next: boolean) => void;
  onSelectImportId: (id: string) => void;
  onImportProfileAs: (role: "self" | "spouse" | "family") => void;
  onPersonChange: (id: string, patch: Partial<RiziPersonInput>) => void;
  onRemovePerson: (id: string) => void;
  onAddPerson: (role: "spouse" | "family") => void;
}) {
  return (
    <section className="calendar-p4-board rizi-setup" aria-label="日子馆设置" data-workbench-settings="">
      <div className="rizi-setup-bar">
        <div className="rizi-filters" role="group" aria-label="吉日榜筛选">
          <div className="pd-tool-group">
            <span className="pd-label">事项</span>
            <FieldSelect ariaLabel="日子馆事项" value={event} onChange={onEventChange} options={EVENT_OPTIONS} />
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">年份</span>
            <ShadcnInput
              aria-label="日子馆年份"
              type="number"
              className="tabular-nums"
              value={year}
              onChange={(e) => onYearChange(Number(e.target.value) || initialYear)}
            />
          </div>
          <div className="pd-tool-group">
            <span className="pd-label">榜长</span>
            <FieldSelect
              ariaLabel="日子馆榜长"
              value={showAll ? "all" : "top20"}
              onChange={(value) => onShowAllChange(value === "all")}
              options={[
                { value: "top20", label: "前 20 名" },
                { value: "all", label: "全年候选" },
              ]}
            />
          </div>
        </div>

        <Collapsible className="rizi-people">
          <CollapsibleTrigger render={<ShadcnButton type="button" variant="outline" className="rizi-people-toggle" />}>
            当事人 · {persons.length} 位 <ChevronDown aria-hidden="true" />
          </CollapsibleTrigger>
          <CollapsibleContent keepMounted className="rizi-people-content">
            {savedProfiles.length > 0 && (
              <div className="rizi-profile-import-bar" role="group" aria-label="从档案库导入命主">
                <div className="rizi-profile-import-head">
                  <UserPlus size={13} aria-hidden="true" />
                  <span>从已保存档案一键导入</span>
                </div>
                <div className="rizi-profile-import-row">
                  <FieldSelect
                    className="flex-1 min-w-[200px]"
                    ariaLabel="选择已保存档案"
                    density="compact"
                    value={selectedImportId || savedProfiles[0]?.id || ""}
                    onChange={onSelectImportId}
                    options={savedProfiles.map((profile) => ({
                      value: profile.id,
                      label: `${profile.name}（${profile.date} · ${profile.gender === "female" ? "坤" : "乾"}）`,
                    }))}
                  />
                  <div className="rizi-profile-import-actions">
                    <ShadcnButton type="button" size="compact" variant="outline" onClick={() => onImportProfileAs("self")}>
                      设为本人
                    </ShadcnButton>
                    <ShadcnButton type="button" size="compact" variant="outline" onClick={() => onImportProfileAs("spouse")}>
                      添为配偶
                    </ShadcnButton>
                    <ShadcnButton type="button" size="compact" variant="outline" onClick={() => onImportProfileAs("family")}>
                      添为家人
                    </ShadcnButton>
                  </div>
                </div>
              </div>
            )}
            <div className="rizi-persons-grid">
              {personsWithBazi.map((p) => (
                <fieldset className="rizi-person" key={p.id}>
                  <legend>{RIZI_ROLE_LABEL[p.role] || p.role}</legend>
                  <ShadcnInput
                    aria-label={`${RIZI_ROLE_LABEL[p.role] || p.role}姓名`}
                    placeholder="姓名（可选）"
                    value={p.name || ""}
                    onChange={(e) => onPersonChange(p.id, { name: e.target.value })}
                  />
                  <FieldSelect
                    ariaLabel={`${RIZI_ROLE_LABEL[p.role] || p.role}性别`}
                    value={p.gender}
                    onChange={(gender) => onPersonChange(p.id, { gender })}
                    options={[
                      { value: 1, label: "男" },
                      { value: 0, label: "女" },
                    ]}
                  />
                  <PersonTimeControls person={p} onChange={(patch) => onPersonChange(p.id, patch)} />
                  {!p.bazi && p.baziError && (
                    <span className="xuanyu-huangli-muted" data-testid={`rizi-bazi-missing-${p.id}`}>
                      八字暂无数据（{p.baziError}）· 暂不参与评分
                    </span>
                  )}
                  {p.role !== "self" && (
                    <ShadcnButton
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="rizi-remove-person"
                      onClick={() => onRemovePerson(p.id)}
                    >
                      删除
                    </ShadcnButton>
                  )}
                </fieldset>
              ))}
            </div>
            <div className="rizi-people-actions">
              {!persons.some((p) => p.role === "spouse") && (
                <ShadcnButton type="button" size="sm" variant="outline" onClick={() => onAddPerson("spouse")}>
                  + 配偶
                </ShadcnButton>
              )}
              <ShadcnButton type="button" size="sm" variant="outline" onClick={() => onAddPerson("family")}>
                + 家人
              </ShadcnButton>
            </div>
          </CollapsibleContent>
        </Collapsible>
      </div>
      {missingBaziCount > 0 && (
        <p className="calendar-p4-context" role="status">
          已有 {missingBaziCount} 位当事人八字暂无数据；当前榜单按剩余命主与通书基线评分。
        </p>
      )}
    </section>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { RiziDetailCard } from "./RiziDetailCard";
import { RiziRankingTable } from "./RiziRankingTable";
import { RiziSetupPanel, currentPersonMoment, validBirthZone, type RiziPersonWithBazi } from "./RiziSetupPanel";
import {
  RIZI_ROLE_LABEL,
  type AlmanacDay,
  type RiziCandidateRow,
  type RiziPersonalizedResult,
  type RiziSkillPerson,
} from "./calendarTypes";
import { buildHuangliDay } from "../../platform/calendar/huangliDay.js";
import { buildPersonalizedDates, personBazi } from "../../platform/calendar/riziEngine.js";
import { buildRiziSnapshotText } from "../../platform/calendar/riziSnapshot.js";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveCalendarTabSnapshot } from "../../ai/original/misc/save";
import { invalidateTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { dayBoundaryToAfter23NewDay, lateZiHourModeToBit } from "../../platform/yizhangjing/dayBoundary.js";
import { GLOBAL_SETTINGS_EVENT, readGlobalSettings, type GlobalSettings } from "../../shell/globalSettings";
import { getActiveProfileId, getStoredProfiles, type UserProfile } from "../../profile/profileManager";
import { runTechnique, projectTechniqueText } from "../../techniques/client";
import { usesSkill, useTechniqueProviderFingerprint } from "../../techniques/settings";
import { techniqueSnapshotMeta } from "../../techniques/chartAdapter";
import type { TechniqueResult } from "../../techniques/protocol";
import "./calendar-p4.css";
import "./calendar-p4-hours.css";
import "./calendar-p4-rizi.css";
import "./calendar-p4-mobile.css";

export interface RiziPersonInput {
  id: string;
  role: "self" | "spouse" | "family";
  name?: string;
  date: string;
  time?: string;
  zone?: string;
  gender: 0 | 1;
}

export interface RiziDayPanelProps {
  /** 宿主注入的初值（测试/存档恢复用）。 */
  defaultEvent?: string;
  defaultYear?: number;
  defaultPersons?: RiziPersonInput[];
  active?: boolean;
}

function todayParts() {
  const now = new Date();
  return { year: now.getFullYear() };
}

export function RiziDayPanel({ defaultEvent, defaultYear, defaultPersons, active = true }: RiziDayPanelProps) {
  const providerFingerprint = useTechniqueProviderFingerprint();
  const skillMode = usesSkill("rizi");
  const [skillCalculation, setSkillCalculation] = useState<{ key: string; value: TechniqueResult } | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const initialYear = defaultYear || todayParts().year;

  const [savedProfiles, setSavedProfiles] = useState<UserProfile[]>(() => getStoredProfiles());
  const [selectedImportId, setSelectedImportId] = useState<string>(() => {
    const all = getStoredProfiles();
    const activeId = getActiveProfileId();
    return all.find((p) => p.id === activeId)?.id ?? all[0]?.id ?? "";
  });

  useEffect(() => {
    const syncProfiles = () => {
      const all = getStoredProfiles();
      setSavedProfiles(all);
      setSelectedImportId((prev) => (all.some((p) => p.id === prev) ? prev : all[0]?.id ?? ""));
    };
    window.addEventListener("storage", syncProfiles);
    window.addEventListener("xuanyu:profiles_changed", syncProfiles);
    return () => {
      window.removeEventListener("storage", syncProfiles);
      window.removeEventListener("xuanyu:profiles_changed", syncProfiles);
    };
  }, []);

  const [event, setEvent] = useState<string>(defaultEvent || "marriage");
  const [year, setYear] = useState<number>(initialYear);
  const [persons, setPersons] = useState<RiziPersonInput[]>(() => {
    if (defaultPersons && defaultPersons.length) return defaultPersons;
    const all = getStoredProfiles();
    const activeId = getActiveProfileId();
    const activeProfile = all.find((p) => p.id === activeId) ?? all[0];
    if (activeProfile?.date) {
      return [{
        id: "self",
        role: "self",
        name: activeProfile.name || "",
        date: activeProfile.date,
        time: activeProfile.time || "12:00:00",
        zone: activeProfile.zone || "+08:00",
        gender: activeProfile.gender === "female" ? 0 : 1,
      }];
    }
    return [{ id: "self", role: "self", name: "", ...currentPersonMoment(), gender: 1 }];
  });
  const [selectedYmd, setSelectedYmd] = useState<string | null>(null);
  const personSequence = useRef(0);
  const detailPanel = useRef<HTMLElement>(null);
  const [showAll, setShowAll] = useState(false);
  const [computing, setComputing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [boundary, setBoundary] = useState(() => {
    const settings = readGlobalSettings();
    return { dayBoundary: settings.dayBoundary, lateZiHourMode: settings.lateZiHourMode };
  });
  useEffect(() => {
    const update = (evt: Event) => {
      const settings = (evt as CustomEvent<GlobalSettings>).detail || readGlobalSettings();
      setBoundary((previous) =>
        previous.dayBoundary === settings.dayBoundary && previous.lateZiHourMode === settings.lateZiHourMode
          ? previous
          : { dayBoundary: settings.dayBoundary, lateZiHourMode: settings.lateZiHourMode },
      );
    };
    window.addEventListener(GLOBAL_SETTINGS_EVENT, update);
    return () => window.removeEventListener(GLOBAL_SETTINGS_EVENT, update);
  }, []);

  const recomputeKey = useMemo(
    () => JSON.stringify({ event, year, showAll, persons, boundary, providerFingerprint }),
    [event, year, showAll, persons, boundary, providerFingerprint],
  );

  const personsWithBazi = useMemo<RiziPersonWithBazi[]>(
    () =>
      persons.map((p) => {
        if (skillMode) {
          const skillPersons = skillCalculation?.key === recomputeKey
            ? (skillCalculation.value.data.persons as RiziSkillPerson[] | undefined)
            : undefined;
          const bazi = skillPersons?.find((person) => person.id === p.id)?.bazi ?? null;
          return { ...p, bazi, baziError: p.date ? null : "未填出生日期" };
        }
        if (!p.date) return { ...p, bazi: null, baziError: "未填出生日期" };
        try {
          const zone = String(p.zone ?? "+08:00").trim();
          if (!validBirthZone(zone)) throw new Error("出生时区无效，请使用 ±HH:MM");
          const bazi: unknown = personBazi({
            date: p.date,
            time: p.time || "12:00:00",
            zone,
            gender: p.gender,
            after23NewDay: dayBoundaryToAfter23NewDay(boundary.dayBoundary),
            lateZiHourUseNextDay: lateZiHourModeToBit(boundary.lateZiHourMode),
          });
          return { ...p, bazi, baziError: null };
        } catch (err) {
          return { ...p, bazi: null, baziError: err instanceof Error ? err.message : String(err) };
        }
      }),
    [persons, boundary, skillMode, skillCalculation, recomputeKey],
  );

  const [computedResult, setComputedResult] = useState<{ key: string; value: RiziPersonalizedResult | null } | null>(null);
  const skillResult = skillCalculation?.key === recomputeKey ? skillCalculation.value : null;
  const result: RiziPersonalizedResult | null = skillMode
    ? ((skillResult?.data.result as RiziPersonalizedResult | undefined) || null)
    : computedResult?.key === recomputeKey
      ? computedResult.value
      : null;
  const skillCurrent = !skillMode || (Boolean(skillResult) && (selectedYmd === skillResult?.data.selectedYmd || selectedYmd === null));

  useEffect(() => {
    if (skillMode) {
      if (skillResult && skillCurrent) return;
      const abort = new AbortController();
      setComputing(true);
      setError("");
      const input = {
        event,
        year,
        topN: showAll ? 366 : 20,
        selectedYmd: skillResult ? selectedYmd : null,
        after23NewDay: dayBoundaryToAfter23NewDay(boundary.dayBoundary),
        lateZiHourUseNextDay: lateZiHourModeToBit(boundary.lateZiHourMode),
        persons: persons.map((person) => ({ ...person, time: person.time || "12:00:00", zone: person.zone ?? "+08:00" })),
      };
      runTechnique("rizi", input, { signal: abort.signal })
        .then((value) => {
          if (abort.signal.aborted) return;
          setSkillCalculation({ key: recomputeKey, value });
          setSelectedYmd((value.data.selectedYmd as string | null) ?? null);
        })
        .catch((err) => {
          if (!abort.signal.aborted) setError(err instanceof Error ? err.message : String(err));
        })
        .finally(() => {
          if (!abort.signal.aborted) setComputing(false);
        });
      return () => abort.abort();
    }
    setComputing(true);
    setError("");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      try {
        const next = buildPersonalizedDates({
          event,
          persons: personsWithBazi.filter((p) => p.bazi),
          year,
          topN: showAll ? 366 : 20,
        }) as RiziPersonalizedResult | null;
        setComputedResult({ key: recomputeKey, value: next });
        setSelectedYmd((prev) => {
          const nextList: RiziCandidateRow[] = next?.list || [];
          if (prev && nextList.some((d) => d.ymd === prev)) return prev;
          return nextList[0] ? nextList[0].ymd : null;
        });
      } finally {
        setComputing(false);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, 16);
    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
      }
    };
  }, [recomputeKey, skillMode ? selectedYmd : null, retry]);

  const list: RiziCandidateRow[] = result?.list || [];
  const selected = list.find((d) => d.ymd === selectedYmd) || null;
  const missingBazi = personsWithBazi.filter((p) => !p.bazi);

  useEffect(() => {
    if (!active) return;
    if (!result || !skillCurrent) {
      invalidateTechniqueSnapshot("rizi");
      invalidateTechniqueSnapshot("calendar-rizi");
      return;
    }
    const omitted = personsWithBazi
      .filter((p) => !p.bazi)
      .map((p) => `${RIZI_ROLE_LABEL[p.role] || p.role}${p.name ? `（${p.name}）` : ""}八字暂无数据（${p.baziError}），暂不参与评分。`);
    const base = skillResult
      ? projectTechniqueText(skillResult)
      : buildRiziSnapshotText({ event, year, persons: personsWithBazi, result, selectedYmd });
    const text = omitted.length ? `${base}\n\n[未参与评分]\n${omitted.join("\n")}` : base;
    if (!text) return;
    saveCalendarTabSnapshot("rizi", text, {
      year,
      event,
      selectedYmd: selectedYmd || null,
      builder: "buildRiziSnapshotText",
      ...(skillResult ? techniqueSnapshotMeta(skillResult) : {}),
    });
    return registerAiSnapshot("calendar.rizi", () => ({
      id: "calendar.rizi",
      title: `日子馆·个性化择日（${result.label || event} · ${year}）`,
      text,
    }));
  }, [active, result, event, year, personsWithBazi, selectedYmd, skillResult, skillCurrent]);

  const day: Partial<AlmanacDay> | null = skillMode
    ? skillCurrent
      ? ((skillResult?.data.day as Partial<AlmanacDay> | undefined) ?? null)
      : null
    : selected
      ? (() => {
          const [y, m, d] = String(selected.ymd).split("-").map(Number);
          return buildHuangliDay(y, m, d) as Partial<AlmanacDay>;
        })()
      : null;

  const onPersonChange = (id: string, patch: Partial<RiziPersonInput>) => {
    setPersons((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  function addPerson(role: "spouse" | "family") {
    const id = `${role}-added-${++personSequence.current}`;
    const person: RiziPersonInput = { id, role, name: "", ...currentPersonMoment(), gender: role === "spouse" ? 0 : 1 };
    setPersons((previous) => [...previous, person]);
  }

  function importProfileAs(role: "self" | "spouse" | "family") {
    const profile = savedProfiles.find((p) => p.id === selectedImportId) ?? savedProfiles[0];
    if (!profile) return;
    const mapped: Omit<RiziPersonInput, "id" | "role"> = {
      name: profile.name || "",
      date: profile.date,
      time: profile.time || "12:00:00",
      zone: profile.zone || "+08:00",
      gender: profile.gender === "female" ? 0 : 1,
    };
    setPersons((previous) => {
      if (role === "self") {
        const hasSelf = previous.some((p) => p.role === "self");
        return hasSelf
          ? previous.map((p) => (p.role === "self" ? { ...p, ...mapped } : p))
          : [{ id: "self", role: "self", ...mapped }, ...previous];
      }
      if (role === "spouse") {
        const hasSpouse = previous.some((p) => p.role === "spouse");
        if (hasSpouse) {
          return previous.map((p) => (p.role === "spouse" ? { ...p, ...mapped } : p));
        }
        return [...previous, { id: `spouse-added-${++personSequence.current}`, role: "spouse", ...mapped }];
      }
      return [...previous, { id: `family-added-${++personSequence.current}`, role: "family", ...mapped }];
    });
  }

  return (
    <div className="rizi-day-panel">
      <div className="rizi-workbench">
        <RiziSetupPanel
          event={event}
          year={year}
          initialYear={initialYear}
          showAll={showAll}
          persons={persons}
          personsWithBazi={personsWithBazi}
          missingBaziCount={missingBazi.length}
          savedProfiles={savedProfiles}
          selectedImportId={selectedImportId}
          onEventChange={setEvent}
          onYearChange={setYear}
          onShowAllChange={setShowAll}
          onSelectImportId={setSelectedImportId}
          onImportProfileAs={importProfileAs}
          onPersonChange={onPersonChange}
          onRemovePerson={(id) => setPersons((prev) => prev.filter((x) => x.id !== id))}
          onAddPerson={addPerson}
        />
        <RiziRankingTable
          year={year}
          resultLabel={result?.label}
          list={list}
          selectedYmd={selectedYmd}
          hasSelected={Boolean(selected)}
          showAll={showAll}
          computing={computing}
          error={error}
          detailPanelRef={detailPanel}
          onSelectYmd={setSelectedYmd}
          onRetry={() => setRetry((value) => value + 1)}
        />
        <RiziDetailCard selected={selected} day={day} detailRef={detailPanel} />
      </div>
    </div>
  );
}

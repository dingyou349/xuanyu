import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../../api";
import { cloudArchivesEnabled, legacyAiJobsEnabled } from "../../cloudCapabilities";
import type { AiJob, Session } from "../../types";

export function useHubServerJobs(session: Session | null | undefined, open: boolean) {
  const jobsEnabled = legacyAiJobsEnabled() && cloudArchivesEnabled();
  const [jobs, setJobs] = useState<AiJob[]>([]);
  const [jobsState, setJobsState] = useState<"loading" | "ready" | "error" | "unavailable">(
    !jobsEnabled ? "unavailable" : session ? "loading" : "ready",
  );
  const [selectedJob, setSelectedJob] = useState<AiJob | null>(null);
  const accountId = session?.user?.id ?? "";
  const accountRef = useRef(accountId);
  const genRef = useRef(0);
  const openGenRef = useRef(0);

  useEffect(() => {
    accountRef.current = accountId;
    genRef.current += 1;
    openGenRef.current += 1;
    setJobs([]);
    setSelectedJob(null);
    setJobsState(!jobsEnabled ? "unavailable" : accountId ? "loading" : "ready");
  }, [accountId, jobsEnabled]);

  const refresh = useCallback(async () => {
    if (!jobsEnabled) {
      setJobsState("unavailable");
      return;
    }
    if (!accountId) {
      setJobsState("ready");
      return;
    }
    const reqGen = ++genRef.current;
    const reqAccount = accountId;
    setJobsState("loading");
    try {
      const list = await api<AiJob[]>("/ai/analyses", "GET", undefined, true);
      if (genRef.current !== reqGen || accountRef.current !== reqAccount) return;
      setJobs(Array.isArray(list) ? list : []);
      setJobsState("ready");
    } catch {
      if (genRef.current !== reqGen || accountRef.current !== reqAccount) return;
      setJobsState("error");
    }
  }, [accountId, jobsEnabled]);

  useEffect(() => {
    if (!accountId || !jobsEnabled) return;
    void refresh();
  }, [accountId, jobsEnabled, open, refresh]);

  const openJob = useCallback(
    async (id: string) => {
      if (!accountId) return;
      const reqAccount = accountId;
      const reqOpenGen = ++openGenRef.current;
      try {
        const detail = await api<AiJob>(`/ai/analyses/${encodeURIComponent(id)}`, "GET", undefined, true);
        if (accountRef.current !== reqAccount || openGenRef.current !== reqOpenGen) return;
        setSelectedJob(detail);
      } catch {
        const fallback = jobs.find((j) => j.id === id) ?? null;
        if (accountRef.current === reqAccount && openGenRef.current === reqOpenGen && fallback) {
          setSelectedJob(fallback);
        }
      }
    },
    [accountId, jobs],
  );

  return {
    jobs,
    jobsState,
    refresh: () => void refresh(),
    openJob: (id: string) => void openJob(id),
    selectedJob,
    closeJob: () => setSelectedJob(null),
  };
}

import { useCallback, useRef, useState } from "react";
import { customFinalRoute, streamChatCompletion, type ChatMessage, type ChatSession } from "../../aiModelService";
import type { Chart } from "../../types";
import type { AgentConversationTurn } from "../agent/types";
import {
  buildComparisonMessages, buildJudgePrompt, buildMergePrompt, loadComparisonSettings,
  parseComparisonJudge, planComparison, type ComparisonCandidate, type ComparisonPlan,
} from "../aiComparison";
import { buildReviewMessages, buildRewriteDirective, mainlineMessages, parseAnswerReview, questionBefore } from "../aiReview";
import { buildAiSendContext } from "../aiSendContext";
import { createAiWorkspaceId } from "../aiWorkspaceStore";
import {
  applyModelProfile, clearActiveModelProfile, readModelRouting, type ModelRouteSlot,
} from "../modelRouting";
import { runOrchestration, type OrchestrationCandidate, type OrchestrationData } from "../orchestration";
import { subjectFactsSendText } from "../subjectFacts";
import { messagesAfterCompact } from "../utilityTasks";
import { turnsFromChatSession } from "./hubChartAndGuide";
import type { useHubModelRuntime } from "./useHubModelRuntime";
import type { useHubTechniqueComputation } from "./useHubTechniqueComputation";
import type { useHubWorkspacePrefs } from "./useHubWorkspacePrefs";

type PendingMultiConfirm =
  | { kind: "compare"; question: string; plans: ComparisonPlan[] }
  | { kind: "orchestrate"; question: string; candidates: OrchestrationCandidate[]; scopeSig: string };

export function useHubMultiModes(params: {
  runtime: ReturnType<typeof useHubModelRuntime>;
  prefs: ReturnType<typeof useHubWorkspacePrefs>;
  techCompute: ReturnType<typeof useHubTechniqueComputation>;
  currentChart: Chart | null | undefined;
  activeStoredSession: ChatSession | null;
  effectivePersonalStyle: { text: string; enabled: boolean };
  setQuestion: (v: string) => void;
  setRestoredTurns: (next: AgentConversationTurn[]) => void;
  setActionFeedback: (v: string) => void;
  setErrorAlert: (v: string) => void;
}) {
  const {
    runtime, prefs, techCompute, currentChart, activeStoredSession,
    effectivePersonalStyle, setQuestion, setRestoredTurns, setActionFeedback, setErrorAlert,
  } = params;

  const [multiBusy, setMultiBusy] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [confirmNotice, setConfirmNotice] = useState("");
  const pendingConfirmRef = useRef<PendingMultiConfirm | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const finishStopRef = useRef<(() => void) | null>(null);

  const scopeSigNow = () => {
    const routing = readModelRouting();
    return JSON.stringify([runtime.aiMode, runtime.activeModelId, techCompute.effectiveKeys, routing.state.routes, currentChart?.id ?? ""]);
  };

  const commitSession = useCallback(
    (nextSession: ChatSession) => {
      runtime.saveConversationSession(nextSession);
      runtime.setActiveChatId(nextSession.id);
      setRestoredTurns(turnsFromChatSession(nextSession, currentChart?.name || "multi"));
    },
    [currentChart?.name, runtime, setRestoredTurns],
  );

  const ensureSession = useCallback(
    (titleFallback: string): ChatSession =>
      runtime.activeChatSession ?? activeStoredSession ?? {
        id: createAiWorkspaceId("conversation"),
        title: titleFallback.slice(0, 36) || "问策",
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: [],
      },
    [activeStoredSession, runtime.activeChatSession],
  );

  const callSlot = useCallback(
    async (
      slot: ModelRouteSlot,
      messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
      signal: AbortSignal,
      onChunk: (d: string) => void = () => {},
      modelOverride?: string,
    ) => {
      const routing = readModelRouting();
      const route = slot === "final"
        ? customFinalRoute(routing.state.routes.final, runtime.customSelection)
        : routing.state.routes[slot];
      return streamChatCompletion({
        mode: runtime.aiMode === "custom" ? "custom" : "server",
        serverModel: modelOverride || runtime.catalog.activeServerModel || undefined,
        customConfig: runtime.aiMode === "custom" ? (modelOverride ? { ...runtime.customConfig, model: modelOverride } : runtime.customConfig) : undefined,
        task: slot,
        routeOverride: route,
        sampling: {
          temperature: prefs.advancedSettings.temperature ?? null,
          topP: prefs.advancedSettings.topP ?? null,
          thinkingLevel: prefs.advancedSettings.thinkingLevel,
        },
        messages,
        signal,
        onChunk: (d) => onChunk(d),
      });
    },
    [prefs.advancedSettings, runtime],
  );

  const handleProfileCommand = useCallback((argsText: string) => {
    const read = readModelRouting();
    if (!read.valid) { setErrorAlert("模型方案数据损坏，原数据已保留。"); return; }
    const name = argsText.trim();
    const names = Object.keys(read.state.profiles);
    if (!name) {
      setActionFeedback(names.length ? `模型方案：${names.map((n) => (n === read.state.active ? `[${n}]` : n)).join(" · ")}` : "尚无方案，可在进阶的按任务用模型中另存。");
      setQuestion("");
      return;
    }
    if (name === "现状") {
      clearActiveModelProfile();
      setActionFeedback("已退出模型方案标记，保留当前模型设置");
      setQuestion("");
      return;
    }
    if (!applyModelProfile(name)) { setErrorAlert(`没有找到模型方案「${name}」，请检查名称后重试。`); return; }
    setActionFeedback(`已切换模型方案「${name}」`);
    setQuestion("");
  }, [setActionFeedback, setErrorAlert, setQuestion]);

  const reviewAnswer = useCallback(async (targetMsgId?: string) => {
    const sess = ensureSession("审阅");
    const msgs = sess.messages;
    const msg = targetMsgId
      ? msgs.find((m) => m.id === targetMsgId && m.role === "assistant" && m.content.trim())
      : [...msgs].reverse().find((m) => m.role === "assistant" && m.content.trim());
    if (!msg) { setErrorAlert("当前没有可审阅的回答。"); return; }
    if (!msg) { setErrorAlert("当前没有可审阅的回答。"); return; }
    const idx = msgs.findIndex((m) => m.id === msg.id);
    const q = questionBefore(msgs, idx);
    if (!q) { setErrorAlert("找不到这条回答对应的提问。"); return; }
    const routing = readModelRouting();
    const reviewModel =
      routing.state.routes.review?.model ||
      (runtime.aiMode === "custom" ? runtime.customConfig.utility?.model?.trim() : "") ||
      runtime.activeModelLabel;
    const hasData = Boolean(currentChart && prefs.advancedSettings.sourceContextInjectionEnabled && techCompute.techniqueContext?.fullText);
    const reviewObjCtx = buildAiSendContext({
      userPrompt: q.message.content,
      techniqueText: techCompute.techniqueContext?.fullText ?? "",
      materials: prefs.materials,
      template: prefs.activeTemplate,
      conversationMessages: messagesAfterCompact(msgs.slice(0, q.index), sess.compact ?? null),
      subjectFactsText: subjectFactsSendText(currentChart, techCompute.effectivePartnerChart),
      conversationSummary: sess.compact?.summary,
      personalStyle: effectivePersonalStyle.enabled ? effectivePersonalStyle.text : "",
      settings: prefs.advancedSettings,
      model: runtime.activeModelId || runtime.activeModelLabel,
    });
    const controller = new AbortController();
    activeAbortRef.current = controller;
    setReviewingId(msg.id);
    setMultiBusy(true);
    setErrorAlert("");
    try {
      const out = await callSlot("review", buildReviewMessages(reviewObjCtx.systemPrompt, q.message.content, msg.content, hasData), controller.signal);
      if (controller.signal.aborted) return;
      const latest = runtime.getLatestSessions().find((s) => s.id === sess.id);
      const parsed = parseAnswerReview(out);
      if (!parsed) { setErrorAlert("审阅结果格式无效，原回答已保留。"); return; }
      const reviewObj = { ...parsed, model: reviewModel, hasData, at: Date.now() };
      if (latest && latest.updatedAt !== sess.updatedAt) {
        const copy: ChatSession = {
          ...sess,
          id: createAiWorkspaceId("conversation"),
          title: `${sess.title || "审阅"}（审阅副本）`,
          updatedAt: Date.now(),
          messages: sess.messages.map((m) => (m.id === msg.id ? { ...m, review: reviewObj } : m)),
        };
        commitSession(copy);
      } else {
        commitSession({ ...sess, updatedAt: Date.now(), messages: msgs.map((m) => (m.id === msg.id ? { ...m, review: reviewObj } : m)) });
      }
      setQuestion("");
    } catch (err) {
      if (!controller.signal.aborted) setErrorAlert(err instanceof Error ? err.message : "审阅失败，原回答已保留。");
    } finally {
      if (activeAbortRef.current === controller) activeAbortRef.current = null;
      setReviewingId(null);
      setMultiBusy(false);
    }
  }, [callSlot, commitSession, currentChart, effectivePersonalStyle, ensureSession, prefs.advancedSettings, prefs.materials, runtime, setErrorAlert, setQuestion, techCompute]);

  const rewriteAnswer = useCallback(async (targetMsgId: string) => {
    const sess = ensureSession("重写");
    const msgs = sess.messages;
    const idx = msgs.findIndex((m) => m.id === targetMsgId && m.role === "assistant");
    const ans = msgs[idx];
    const q = questionBefore(msgs, idx);
    if (!ans || !q || !ans.review?.issues.length) return;
    const ctx = buildAiSendContext({
      userPrompt: q.message.content,
      techniqueText: techCompute.techniqueContext?.fullText ?? "",
      materials: prefs.materials,
      template: prefs.activeTemplate,
      conversationMessages: messagesAfterCompact(msgs.slice(0, q.index), sess.compact ?? null),
      subjectFactsText: subjectFactsSendText(currentChart, techCompute.effectivePartnerChart),
      conversationSummary: sess.compact?.summary,
      personalStyle: effectivePersonalStyle.enabled ? effectivePersonalStyle.text : "",
      settings: prefs.advancedSettings,
      model: runtime.activeModelId || runtime.activeModelLabel,
    });
    const payload = ctx.messages.map((m) => ({ ...m }));
    payload[0].content += `\n\n${buildRewriteDirective(ans.content, ans.review)}`;
    const controller = new AbortController();
    activeAbortRef.current = controller;
    setMultiBusy(true);
    try {
      let live = "";
      const out = await callSlot("final", payload, controller.signal, (d) => { live += d; });
      if (controller.signal.aborted) return;
      const content = (out || live).trim();
      if (!content) throw Error("重写没有返回正文");
      const rewriteMsg: ChatMessage = { id: createAiWorkspaceId("message"), role: "assistant", content, createdAt: Date.now(), rewriteOf: ans.id };
      const updatedMsgs = [...msgs.slice(0, idx), { ...ans, supersededBy: rewriteMsg.id }, rewriteMsg, ...msgs.slice(idx + 1)];
      commitSession({ ...sess, updatedAt: Date.now(), messages: updatedMsgs });
    } catch (err) {
      if (!controller.signal.aborted) setErrorAlert(err instanceof Error ? err.message : "重写失败");
    } finally {
      if (activeAbortRef.current === controller) activeAbortRef.current = null;
      setMultiBusy(false);
    }
  }, [callSlot, commitSession, currentChart, effectivePersonalStyle, ensureSession, prefs.advancedSettings, prefs.materials, runtime, setErrorAlert, techCompute]);

  const prepareCompare = useCallback((qText: string) => {
    const clean = qText.trim();
    if (!clean) { setErrorAlert("请输入要对比的问题，例如 /多模型 帮我看事业方向"); return; }
    const plans = planComparison(loadComparisonSettings(), runtime.aiMode, runtime.activeModelId || runtime.activeModelLabel);
    pendingConfirmRef.current = { kind: "compare", question: clean, plans };
    setQuestion(clean);
    setConfirmNotice(`将发起 ${plans.length} 次模型请求（确认后再次点击发送）`);
  }, [runtime.activeModelId, runtime.activeModelLabel, runtime.aiMode, setErrorAlert, setQuestion]);

  const prepareOrchestrate = useCallback((qText: string) => {
    const clean = qText.trim();
    if (!clean) { setErrorAlert("请输入要分析的问题，例如 /编排 请综合分析"); return; }
    const candidates: OrchestrationCandidate[] = (techCompute.previewLayers ?? [])
      .filter((l) => l.status === "ready" && l.content.trim())
      .map((l) => ({ key: l.key, label: l.title, context: l.content }));
    if (!candidates.length) { setErrorAlert("当前没有已就绪的技法结果可供分工。"); return; }
    pendingConfirmRef.current = { kind: "orchestrate", question: clean, candidates, scopeSig: scopeSigNow() };
    setQuestion(clean);
    setConfirmNotice(`最多 ${Math.min(candidates.length, 4) + 2} 次模型请求；不发送资料、历史和个人口径（再次点击发送确认）`);
  }, [setErrorAlert, setQuestion, techCompute.previewLayers]);

  const executePendingIfAny = useCallback(async (submittedText: string): Promise<boolean> => {
    const pending = pendingConfirmRef.current;
    if (!pending) return false;
    const clean = submittedText.trim();
    if (clean.length > 2000) {
      setErrorAlert(pending.kind === "orchestrate" ? "编排问题超过 2000 字，请缩短后重试" : "对比问题超过 2000 字");
      return true;
    }
    if (pending.kind === "orchestrate" && pending.scopeSig !== scopeSigNow()) {
      pendingConfirmRef.current = null;
      setConfirmNotice("");
      setErrorAlert("命盘、技法或模型配置已变化，请重新发起编排。");
      return true;
    }
    pendingConfirmRef.current = null;
    setConfirmNotice("");
    setQuestion("");

    const sess = ensureSession(clean);
    const userMsg: ChatMessage = { id: createAiWorkspaceId("message"), role: "user", content: clean, createdAt: Date.now() };
    const prevMsgs = mainlineMessages(sess.messages);
    const msgId = createAiWorkspaceId(pending.kind);
    const controller = new AbortController();
    activeAbortRef.current = controller;
    setMultiBusy(true);

    if (pending.kind === "compare") {
      let cands: ComparisonCandidate[] = pending.plans.map((p) => ({ ...p, status: "streaming", text: "" }));
      let done = false;
      const baseHistory = prevMsgs.map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));
      const saveCands = (adoptedId: string | null) => {
        const msg: ChatMessage = {
          id: msgId, role: "assistant", createdAt: Date.now(),
          content: cands.find((c) => c.id === adoptedId)?.text || "",
          comparison: { question: clean, candidates: cands, adoptedId },
        };
        commitSession({ ...sess, updatedAt: Date.now(), messages: [...sess.messages, userMsg, msg] });
      };
      finishStopRef.current = () => {
        if (done) return;
        done = true;
        controller.abort();
        cands = cands.map((c) => (c.status === "streaming" ? { ...c, status: "stopped" } : c));
        const picked = cands.find((c) => c.text.trim());
        saveCands(picked?.id || null);
      };
      saveCands(null);
      await Promise.all(pending.plans.map(async (plan, idx) => {
        try {
          let collected = "";
          const out = await callSlot("final", buildComparisonMessages([{ role: "system", content: "你是玄语灵枢命理分析助手。" }, ...baseHistory, { role: "user", content: clean }], plan), controller.signal, (d) => {
            collected += d;
            cands = cands.map((c, i) => (i === idx ? { ...c, text: collected } : c));
            if (!done) saveCands(null);
          }, plan.model);
          if (done || controller.signal.aborted) return;
          cands = cands.map((c, i) => (i === idx ? { ...c, status: "done", text: (out || collected).trim() } : c));
        } catch {
          if (!done && !controller.signal.aborted) cands = cands.map((c, i) => (i === idx ? { ...c, status: "error", error: "该候选请求失败" } : c));
        }
      }));
      if (!done) {
        done = true;
        const adopted = cands.find((c) => c.status === "done" && c.text.trim())?.id || null;
        saveCands(adopted);
      }
      finishStopRef.current = null;
      if (activeAbortRef.current === controller) activeAbortRef.current = null;
      setMultiBusy(false);
      return true;
    }

    // Orchestration
    let latestOrch: OrchestrationData = { question: clean, status: "planning", plan: null, subtasks: [], synthesis: null, content: "" };
    let orchDone = false;
    const saveOrch = (data: OrchestrationData) => {
      const msg: ChatMessage = { id: msgId, role: "assistant", createdAt: Date.now(), content: data.content, orchestration: data };
      commitSession({ ...sess, updatedAt: Date.now(), messages: [...sess.messages, userMsg, msg] });
    };
    finishStopRef.current = () => {
      if (orchDone) return;
      orchDone = true;
      controller.abort();
      latestOrch = { ...latestOrch, status: "stopped", subtasks: latestOrch.subtasks.map((s) => (s.status === "queued" || s.status === "running" ? { ...s, status: "stopped" } : s)) };
      saveOrch(latestOrch);
    };
    saveOrch(latestOrch);
    try {
      const res = await runOrchestration({
        question: clean,
        candidates: pending.candidates,
        signal: controller.signal,
        onProgress: (val) => { if (!orchDone && !controller.signal.aborted) { latestOrch = val; saveOrch(val); } },
        io: {
          plan: (q, items) => callSlot("planner", [{ role: "system", content: `把用户问题拆给适合的技法。候选：${items.map((i) => `${i.key}（${i.label}）`).join("、")}。只输出 JSON：{"subtasks":[{"technique":"key","question":"子问题","why":"依据"}],"note":"拆分"}` }, { role: "user", content: q }], controller.signal),
          subtask: (cand, q, onChunk) => callSlot("subagent", [{ role: "system", content: `只负责「${cand.label}」：\n${cand.context}` }, { role: "user", content: q }], controller.signal, onChunk),
          synthesize: (q, results) => callSlot("final", [{ role: "system", content: '综合各技法回答，只输出 JSON：{"answer":"综合回答","confidence":"high|medium|low","disagreements":[]}' }, { role: "user", content: `问题：${q}\n${results.map((r) => `### ${r.label}\n${r.text}`).join("\n\n")}` }], controller.signal),
        },
      });
      if (!orchDone) { orchDone = true; saveOrch(res); }
    } catch {
      if (!orchDone) { orchDone = true; saveOrch({ ...latestOrch, status: "error" }); }
    } finally {
      finishStopRef.current = null;
      if (activeAbortRef.current === controller) activeAbortRef.current = null;
      setMultiBusy(false);
    }
    return true;
  }, [callSlot, commitSession, ensureSession, setErrorAlert, setQuestion]);

  const adoptComparison = useCallback((msgId: string, candId: string) => {
    const sess = runtime.activeChatSession ?? activeStoredSession;
    if (!sess) return;
    const nextMsgs = sess.messages.map((m) => {
      if (m.id !== msgId || !m.comparison) return m;
      const cand = m.comparison.candidates.find((c) => c.id === candId);
      if (!cand?.text.trim()) return m;
      return { ...m, content: cand.text, comparison: { ...m.comparison, adoptedId: candId } };
    });
    commitSession({ ...sess, updatedAt: Date.now(), messages: nextMsgs });
  }, [activeStoredSession, commitSession, runtime.activeChatSession]);

  const followupComparison = useCallback(async (msgId: string, op: "judge" | "merge") => {
    const sess = runtime.activeChatSession ?? activeStoredSession;
    const msg = sess?.messages.find((m) => m.id === msgId);
    const cands = msg?.comparison?.candidates.filter((c) => c.id !== "merged" && c.status === "done" && c.text.trim()) ?? [];
    if (!sess || !msg?.comparison || cands.length < 2) return;
    const controller = new AbortController();
    activeAbortRef.current = controller;
    setMultiBusy(true);
    try {
      const prompt = op === "judge" ? buildJudgePrompt(msg.comparison.question, cands) : buildMergePrompt(msg.comparison.question, cands);
      const out = await callSlot(op === "judge" ? "judge" : "final", prompt, controller.signal);
      if (controller.signal.aborted) return;
      let nextMsg = msg;
      if (op === "judge") {
        const judge = parseComparisonJudge(out, cands.map((c) => c.id));
        if (!judge) { setErrorAlert("判官结果格式无效"); return; }
        const best = cands.find((c) => c.id === judge.best)!;
        nextMsg = { ...msg, content: best.text, comparison: { ...msg.comparison, adoptedId: best.id, judge } };
      } else {
        const merged: ComparisonCandidate = { id: "merged", label: "合并稿", model: runtime.activeModelLabel, angle: null, status: "done", text: out.trim() };
        nextMsg = { ...msg, content: merged.text, comparison: { ...msg.comparison, adoptedId: merged.id, candidates: [...msg.comparison.candidates.filter((c) => c.id !== "merged"), merged] } };
      }
      commitSession({ ...sess, updatedAt: Date.now(), messages: sess.messages.map((m) => (m.id === msgId ? nextMsg : m)) });
    } finally {
      if (activeAbortRef.current === controller) activeAbortRef.current = null;
      setMultiBusy(false);
    }
  }, [activeStoredSession, callSlot, commitSession, runtime.activeChatSession, runtime.activeModelLabel, setErrorAlert]);

  const abortMulti = useCallback(() => {
    finishStopRef.current?.();
    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
    setMultiBusy(false);
    setReviewingId(null);
  }, []);

  return {
    multiBusy, reviewingId, confirmNotice,
    clearConfirmNotice: () => { pendingConfirmRef.current = null; setConfirmNotice(""); },
    handleProfileCommand, reviewAnswer, rewriteAnswer, prepareCompare, prepareOrchestrate,
    executePendingIfAny, adoptComparison, followupComparison, abortMulti,
  };
}

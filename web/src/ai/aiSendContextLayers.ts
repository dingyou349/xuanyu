import { buildExpertSystemPrompt } from "../aiTechniqueContext";
import {
  anchorFromTechniqueRoute,
  resolveTechniqueRoute,
  type ContextLayerSummary,
} from "./provenanceContracts";
import type {
  AiTemplateInjectionReport,
  BuildAiSendContextInput,
  BuiltTemplateVariables,
} from "./aiSendContext";

function normalizeTechniqueLayerKey(rawKey: string): string {
  return rawKey
    .replace(/^technique:/, "")
    .replace(/^availability:/, "")
    .replace(/^source:/, "")
    .replace(/^relationship:/, "")
    .replace(/@partner$/, "")
    .trim();
}

export function buildSendContextLayers(
  input: BuildAiSendContextInput,
  built: BuiltTemplateVariables,
  template: AiTemplateInjectionReport | null,
  referenceTemplates: AiTemplateInjectionReport[],
  rawHistoryChars: number,
  sentHistoryChars: number,
): ContextLayerSummary[] {
  const layers: ContextLayerSummary[] = [];
  const sourceEnabled = built.settings.sourceContextInjectionEnabled;

  // 1. Expert role base prompt
  const expertBaseChars = buildExpertSystemPrompt("").length;
  layers.push({
    id: "layer:expert-base",
    kind: "expert-base",
    title: "灵枢角色与回答原则",
    status: "ready",
    rawChars: expertBaseChars,
    sentChars: expertBaseChars,
    excerpt: "定义排盘实算约束、禁用臆测边界与结构化回复准则",
  });

  // 2. Chart premise & technique layers
  const rawPrefix = (input.techniqueSource?.prefix ?? input.techniqueText ?? "").trim();
  const sourceBudget = built.sourceBudget;
  if (!sourceEnabled) {
    const disabledRaw =
      rawPrefix.length + (input.techniqueSource?.layers ?? []).reduce((s, l) => s + l.content.length, 0);
    layers.push({
      id: "layer:chart-premise",
      kind: "chart-premise",
      title: "命盘前提与技法上下文",
      status: "disabled",
      rawChars: disabledRaw,
      sentChars: 0,
      excerpt: "命盘与技法上下文注入已在进阶设置关闭",
    });
  } else {
    const prefixClipped = Boolean(sourceBudget?.clipped.includes("案例前提"));
    const prefixSentChars = rawPrefix
      ? prefixClipped
        ? Math.min(rawPrefix.length, built.sourceText.length)
        : rawPrefix.length
      : 0;
    layers.push({
      id: "layer:chart-premise",
      kind: "chart-premise",
      title: "起盘前提与约束",
      status: rawPrefix ? (prefixClipped ? "clipped" : "ready") : "missing",
      rawChars: rawPrefix.length,
      sentChars: prefixSentChars,
      excerpt: rawPrefix ? rawPrefix.slice(0, 160) : undefined,
    });

    const sourceLayers = input.techniqueSource?.layers ?? [];
    for (const layer of sourceLayers) {
      if (layer.key.startsWith("availability:") || layer.key.startsWith("source:")) continue;
      const stat = sourceBudget?.layerStats[layer.key];
      const rawChars = stat?.rawChars ?? layer.content.length;
      const sentChars = stat ? stat.keptChars : layer.content.length;
      const status: ContextLayerSummary["status"] = stat?.dropped
        ? "omitted"
        : stat?.clipped
          ? "clipped"
          : layer.content.trim()
            ? "ready"
            : "missing";
      const cleanKey = normalizeTechniqueLayerKey(layer.key);
      const route = resolveTechniqueRoute(cleanKey) || resolveTechniqueRoute(layer.title);
      const anchor = route
        ? anchorFromTechniqueRoute(route, { label: layer.title, techniqueKey: cleanKey })
        : undefined;
      layers.push({
        id: `layer:technique:${layer.key}`,
        kind: "technique",
        title: layer.title,
        techniqueKey: cleanKey || undefined,
        ...(anchor ? { anchor } : {}),
        status,
        rawChars,
        sentChars,
        excerpt: layer.content.trim().slice(0, 160) || undefined,
      });
    }
  }

  // 3. Subject facts
  const rawFacts = (input.subjectFactsText || "").trim();
  const factsClipped = Boolean(sourceBudget?.clipped.includes("命主事实"));
  const factsStatus: ContextLayerSummary["status"] = !rawFacts
    ? "omitted"
    : !sourceEnabled
      ? "disabled"
      : factsClipped
        ? "clipped"
        : built.sourceText.includes(rawFacts.slice(0, Math.min(40, rawFacts.length)))
          ? "ready"
          : "omitted";
  layers.push({
    id: "layer:facts",
    kind: "subject-facts",
    title: "命主实况",
    status: factsStatus,
    rawChars: rawFacts.length,
    sentChars:
      factsStatus === "ready"
        ? rawFacts.length
        : factsStatus === "clipped"
          ? Math.min(rawFacts.length, built.sourceText.length)
          : 0,
    excerpt: rawFacts ? rawFacts.slice(0, 140) : undefined,
  });

  // 4. Local materials
  layers.push({
    id: "layer:materials",
    kind: "materials",
    title: "本机资料库",
    status: built.material.disabledBySetting
      ? "disabled"
      : built.material.injectedCount === 0
        ? "omitted"
        : built.material.truncated || built.material.skippedByLimit > 0
          ? "clipped"
          : "ready",
    rawChars: built.material.rawChars,
    sentChars: built.material.injectedChars,
    excerpt:
      built.material.items
        .filter((item) => item.injectedChars > 0)
        .map((item) => `${item.name}(${item.injectedChars}字)`)
        .join("、") || undefined,
  });

  // 5. Confirmed memory
  const rawMemory = (input.memoryText || "").trim();
  const sentMemory = rawMemory ? rawMemory.slice(0, 1500) : "";
  layers.push({
    id: "layer:memory",
    kind: "memory",
    title: "已确认记忆",
    status: !rawMemory ? "omitted" : rawMemory.length > 1500 ? "clipped" : "ready",
    rawChars: rawMemory.length,
    sentChars: sentMemory.length,
    excerpt: sentMemory ? sentMemory.slice(0, 140) : undefined,
  });

  // 6. Personal style
  const rawStyle = (input.personalStyle || "").trim();
  const sentStyle = rawStyle ? rawStyle.slice(0, 6000) : "";
  layers.push({
    id: "layer:style",
    kind: "personal-style",
    title: "个人解读口径",
    status: !rawStyle ? "omitted" : rawStyle.length > 6000 ? "clipped" : "ready",
    rawChars: rawStyle.length,
    sentChars: sentStyle.length,
    excerpt: sentStyle ? sentStyle.slice(0, 140) : undefined,
  });

  // 7. Personalization directive (observation focus & handoff)
  const rawPersonalization = (input.personalizationDirective || "").trim();
  const sentPersonalization = rawPersonalization ? rawPersonalization.slice(0, 3000) : "";
  layers.push({
    id: "layer:personalization",
    kind: "personalization",
    title: "观象关注与偏重",
    status: !rawPersonalization ? "omitted" : rawPersonalization.length > 3000 ? "clipped" : "ready",
    rawChars: rawPersonalization.length,
    sentChars: sentPersonalization.length,
    excerpt: sentPersonalization ? sentPersonalization.slice(0, 140) : undefined,
  });

  // 8. Prompt template(s)
  const templateRawChars =
    (input.template?.content.length ?? 0) +
    (input.referenceTemplates ?? []).reduce((sum, item) => sum + item.content.length, 0);
  const templateSentChars =
    (template?.renderedChars ?? 0) +
    referenceTemplates.reduce((sum, item) => sum + item.renderedChars, 0);
  const templateNames = [template?.name, ...referenceTemplates.map((item) => item.name)].filter(Boolean);
  layers.push({
    id: "layer:template",
    kind: "template",
    title: templateNames.length ? `提示词模版 · ${templateNames.join("、")}` : "提示词模版",
    status: templateNames.length ? "ready" : "omitted",
    rawChars: templateRawChars,
    sentChars: templateSentChars,
    excerpt: templateNames.length ? templateNames.join("、") : undefined,
  });

  // 9. Bundle / session / skill directives
  const bundleParts: Array<{ raw: string; sent: string; label: string }> = [];
  if (input.bundlePrompt?.text.trim()) {
    const raw = input.bundlePrompt.text.trim();
    bundleParts.push({ raw, sent: raw.slice(0, 6000), label: input.bundlePrompt.name });
  }
  for (const prompt of input.referenceBundlePrompts || []) {
    if (
      prompt.text.trim() &&
      !(input.bundlePrompt?.name === prompt.name && input.bundlePrompt.text === prompt.text)
    ) {
      const raw = prompt.text.trim();
      bundleParts.push({ raw, sent: raw.slice(0, 6000), label: prompt.name });
    }
  }
  if (input.sessionSystemPrompt?.trim()) {
    const raw = input.sessionSystemPrompt.trim();
    bundleParts.push({ raw, sent: raw.slice(0, 6000), label: "本轮系统提示" });
  }
  if (input.skillDirective?.text.trim()) {
    const raw = input.skillDirective.text.trim();
    bundleParts.push({ raw, sent: raw.slice(0, 8200), label: input.skillDirective.name });
  }
  const bundleRawChars = bundleParts.reduce((s, p) => s + p.raw.length, 0);
  const bundleSentChars = bundleParts.reduce((s, p) => s + p.sent.length, 0);
  layers.push({
    id: "layer:bundle",
    kind: "bundle-prompt",
    title: "组合与本轮指令",
    status: bundleRawChars === 0 ? "omitted" : bundleSentChars < bundleRawChars ? "clipped" : "ready",
    rawChars: bundleRawChars,
    sentChars: bundleSentChars,
    excerpt: bundleParts.length ? bundleParts.map((p) => p.label).join("、") : undefined,
  });

  // 10. Compact summary
  const rawCompact = (input.conversationSummary || "").trim();
  const sentCompact = rawCompact ? rawCompact.slice(0, 8000) : "";
  layers.push({
    id: "layer:compact",
    kind: "history",
    title: "此前对话压缩摘要",
    status: !rawCompact ? "omitted" : rawCompact.length > 8000 ? "clipped" : "ready",
    rawChars: rawCompact.length,
    sentChars: sentCompact.length,
    excerpt: sentCompact ? sentCompact.slice(0, 140) : undefined,
  });

  // 11. Conversation history window
  layers.push({
    id: "layer:history",
    kind: "history",
    title: "近期对话历史",
    status:
      built.historyMessages.length === 0
        ? "omitted"
        : built.historySelection.droppedCount > 0
          ? "clipped"
          : "ready",
    rawChars: rawHistoryChars,
    sentChars: sentHistoryChars,
    excerpt:
      built.historyMessages.length > 0
        ? `保留 ${built.historyMessages.length} 条${built.historySelection.droppedCount > 0 ? `（裁剪 ${built.historySelection.droppedCount} 条）` : ""}`
        : undefined,
  });

  // 12. Software manual help (only injected for help topics / starter help)
  const rawHelp = (input.softwareHelp || "").trim();
  layers.push({
    id: "layer:help",
    kind: "expert-base",
    title: "软件使用手册",
    status: rawHelp ? "ready" : "omitted",
    rawChars: rawHelp.length,
    sentChars: rawHelp.length,
    excerpt: rawHelp ? rawHelp.slice(0, 120) : undefined,
  });

  return layers;
}

import type { MouseEvent } from "react";
import type { OracleProjectPayload } from "./oracleBridge";
import { resolveTechniqueRoute, type AnchoredEvidenceEntry, type ChartAnchorRef } from "./provenanceContracts";
import type { TurnEvidenceEntry } from "./turnEvidence";
import { COMBINED_REGEX, resolveMatchedEntity, type CitationRule } from "./celestialCitationRules";
import { resolveCelestialEntityTone, type CelestialEntityTone } from "./celestialCitationTones";

export interface CelestialCitationContext {
  /** 本轮实算已挂载技法键列表；传入时仅对确实计算或引用的技法生成微章。 */
  mountedTechniques?: readonly string[];
  /** 本轮溯源依据条目，用于动态实体匹配与绑定 `evidenceId`。 */
  evidence?: readonly (TurnEvidenceEntry | AnchoredEvidenceEntry)[];
  /** 本轮主盘面引擎 kind（无 mountedTechniques 时作为兜底域）。 */
  chartKind?: string;
}

export interface ResolvedCelestialChipPayload extends OracleProjectPayload {
  /** 结构化盘面锚点引用，供双向高亮与精准定位。 */
  anchorRef?: ChartAnchorRef;
  /** 若该实体命中了本轮某条依据，附带对应依据 id。 */
  evidenceId?: string;
  /** 五行/四化/星象彩墨语义色相。 */
  tone?: CelestialEntityTone;
  /** 中文术数语义分类标签（如「五行·火」「紫微·化忌」）。 */
  category?: string;
}

const MAX_CITATIONS_PER_ANSWER = 28;

function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

interface AllowedScope {
  restricted: boolean;
  menus: Set<string>;
  kinds: Set<string>;
  subtabs: Set<string>;
  techniques: Set<string>;
  evidenceList: readonly (TurnEvidenceEntry | AnchoredEvidenceEntry)[];
}

function buildAllowedScope(context?: CelestialCitationContext): AllowedScope {
  if (!context) {
    return {
      restricted: false,
      menus: new Set(),
      kinds: new Set(),
      subtabs: new Set(),
      techniques: new Set(),
      evidenceList: [],
    };
  }

  const menus = new Set<string>();
  const kinds = new Set<string>();
  const subtabs = new Set<string>();
  const techniques = new Set<string>();
  const evidenceList = context.evidence ?? [];

  const registerRoute = (token: string | undefined) => {
    if (!token) return;
    const route = resolveTechniqueRoute(token);
    if (!route) {
      techniques.add(token.trim().toLowerCase());
      return;
    }
    menus.add(route.menu);
    kinds.add(route.kind);
    techniques.add(route.key.toLowerCase());
    if (route.subtab) subtabs.add(route.subtab);
  };

  for (const key of context.mountedTechniques ?? []) {
    registerRoute(key);
  }

  for (const ev of evidenceList) {
    if (ev.anchor) {
      menus.add(ev.anchor.menuId);
      kinds.add(ev.anchor.kind);
      if (ev.anchor.subtabId) subtabs.add(ev.anchor.subtabId);
      if (ev.anchor.techniqueKey) techniques.add(ev.anchor.techniqueKey.toLowerCase());
    }
    if ("techniqueKey" in ev && ev.techniqueKey) {
      registerRoute(ev.techniqueKey);
    }
    if (ev.kind === "chart" && ev.label) {
      registerRoute(ev.label);
    }
  }

  if (menus.size === 0 && kinds.size === 0 && context.chartKind) {
    registerRoute(context.chartKind);
  }

  if (techniques.has("aspects") || techniques.has("dignities") || techniques.has("natal")) {
    techniques.add("natal");
    techniques.add("aspects");
    menus.add("astrochart");
    kinds.add("astrology");
  }
  if (techniques.has("dayun") || techniques.has("bazi")) {
    menus.add("bazi");
    kinds.add("bazi");
  }
  if (techniques.has("sihua") || techniques.has("ziwei")) {
    menus.add("ziwei");
    kinds.add("ziwei");
  }
  if (techniques.has("nakshatra") || techniques.has("dasha") || techniques.has("vedic")) {
    menus.add("indiachart");
    kinds.add("india");
  }

  return { restricted: true, menus, kinds, subtabs, techniques, evidenceList };
}

function isRuleAllowedInScope(rule: CitationRule, scope: AllowedScope): boolean {
  if (!scope.restricted) return true;
  if (scope.menus.size === 0 && scope.kinds.size === 0) return false;

  if (rule.menu === "direction") {
    if (rule.subtab) {
      return scope.subtabs.has(rule.subtab) || scope.techniques.has(rule.techniqueKey.toLowerCase());
    }
    return scope.menus.has("direction");
  }

  if (rule.menu === "calendar" && rule.subtab) {
    return scope.subtabs.has(rule.subtab) || scope.techniques.has(rule.techniqueKey.toLowerCase());
  }

  if (rule.menu === "auxchart" && rule.subtab) {
    return scope.subtabs.has(rule.subtab) || scope.techniques.has(rule.techniqueKey.toLowerCase());
  }

  if (rule.techniqueKey === "dayun" && !scope.techniques.has("dayun")) {
    return scope.evidenceList.some((ev) => (ev.fullText ?? ev.text).includes(rule.term));
  }
  if (rule.techniqueKey === "sihua" && !scope.techniques.has("sihua")) {
    return scope.evidenceList.some((ev) => (ev.fullText ?? ev.text).includes(rule.term));
  }

  return scope.menus.has(rule.menu) || scope.kinds.has(rule.kind) || scope.techniques.has(rule.techniqueKey.toLowerCase());
}

function findMatchingEvidenceId(rule: CitationRule, match: string, scope: AllowedScope): string | undefined {
  let fallbackId: string | undefined;
  for (const ev of scope.evidenceList) {
    const anchor = ev.anchor;
    const evTech = ("techniqueKey" in ev ? ev.techniqueKey : undefined) ?? anchor?.techniqueKey;
    const sameDomain =
      anchor?.menuId === rule.menu ||
      anchor?.kind === rule.kind ||
      (evTech && evTech.toLowerCase() === rule.techniqueKey.toLowerCase());
    if (!sameDomain) continue;
    if (rule.subtab && anchor?.subtabId && anchor.subtabId !== rule.subtab) continue;
    const haystack = ev.fullText ?? ev.text;
    if (haystack.includes(match)) return ev.id;
    if (!fallbackId) fallbackId = ev.id;
  }
  return fallbackId;
}

/**
 * Safely annotate rendered markdown HTML with clickable Celestial Citation Chips
 * (`.xy-celestial-chip`), skipping HTML tags and protected blocks (`<a>`, `<code>`,
 * `<pre>`, `<button>`, `<h1>`-`<h3>`).
 */
export function enhanceCelestialCitationsHtml(
  html: string,
  context?: CelestialCitationContext,
): string {
  if (!html) return html;
  const scope = buildAllowedScope(context);
  const seenGroups = new Set<string>();
  let total = 0;

  const tokens = html.split(/(<[^>]+>)/g);
  const skipStack: string[] = [];
  const SKIP_TAGS = new Set(["a", "code", "pre", "button", "h1", "h2", "h3", "summary", "script", "style"]);

  return tokens
    .map((token) => {
      if (!token) return token;
      if (token.startsWith("<")) {
        const closeMatch = token.match(/^<\/\s*([a-zA-Z0-9]+)/);
        if (closeMatch) {
          const tag = closeMatch[1]!.toLowerCase();
          const idx = skipStack.lastIndexOf(tag);
          if (idx >= 0) skipStack.splice(idx, 1);
          return token;
        }
        const openMatch = token.match(/^<\s*([a-zA-Z0-9]+)/);
        if (openMatch && !token.endsWith("/>")) {
          const tag = openMatch[1]!.toLowerCase();
          if (SKIP_TAGS.has(tag)) skipStack.push(tag);
        }
        return token;
      }

      if (skipStack.length > 0 || total >= MAX_CITATIONS_PER_ANSWER) {
        return token;
      }

      return token.replace(COMBINED_REGEX, (match) => {
        if (total >= MAX_CITATIONS_PER_ANSWER) return match;
        const rule = resolveMatchedEntity(match);
        if (!rule || seenGroups.has(rule.group)) return match;
        if (!isRuleAllowedInScope(rule, scope)) return match;

        seenGroups.add(rule.group);
        total += 1;

        const evidenceId = findMatchingEvidenceId(rule, match, scope);
        const { tone, category } = resolveCelestialEntityTone(match, rule);
        const subtabAttr = rule.subtab ? ` data-celestial-subtab="${escapeAttr(rule.subtab)}"` : "";
        const entityTypeAttr = rule.entityType ? ` data-celestial-entity-type="${escapeAttr(rule.entityType)}"` : "";
        const entityKeyAttr = rule.entityKey ? ` data-celestial-entity-key="${escapeAttr(rule.entityKey)}"` : "";
        const techniqueAttr = ` data-celestial-technique="${escapeAttr(rule.techniqueKey)}"`;
        const evidenceAttr = evidenceId ? ` data-celestial-evidence-id="${escapeAttr(evidenceId)}"` : "";
        const toneAttr = ` data-celestial-tone="${escapeAttr(tone)}" data-celestial-category="${escapeAttr(category)}"`;

        return `<button type="button" class="xy-celestial-chip" data-celestial-kind="${escapeAttr(rule.kind)}" data-celestial-menu="${escapeAttr(rule.menu)}"${subtabAttr}${entityTypeAttr}${entityKeyAttr}${techniqueAttr}${evidenceAttr}${toneAttr} data-celestial-anchor="${escapeAttr(match)}" title="悬停预览实盘 · 点击定位「${escapeAttr(match)}」"><span class="xy-celestial-chip-dot" aria-hidden="true"></span>${match}</button>`;
      });
    })
    .join("");
}

export function resolveCelestialChipFromElement(chip: Element | null): ResolvedCelestialChipPayload | null {
  if (!(chip instanceof HTMLButtonElement) || !chip.classList.contains("xy-celestial-chip")) return null;
  const rawKind = chip.getAttribute("data-celestial-kind");
  if (!rawKind) return null;

  const rawMenu = chip.getAttribute("data-celestial-menu") || undefined;
  const rawSubtab = chip.getAttribute("data-celestial-subtab") || undefined;
  const anchorText = chip.getAttribute("data-celestial-anchor") || undefined;
  const entityType = chip.getAttribute("data-celestial-entity-type") || undefined;
  const entityKey = chip.getAttribute("data-celestial-entity-key") || undefined;
  const techniqueKey = chip.getAttribute("data-celestial-technique") || undefined;
  const evidenceId = chip.getAttribute("data-celestial-evidence-id") || undefined;
  const tone = (chip.getAttribute("data-celestial-tone") as CelestialEntityTone | null) || undefined;
  const category = chip.getAttribute("data-celestial-category") || undefined;
  const label = chip.textContent?.trim() || anchorText || undefined;

  const resolved = resolveTechniqueRoute(techniqueKey || rawMenu || rawKind);
  const kind = resolved?.kind && (rawKind === "liureng" || rawKind === "liuyao") ? resolved.kind : rawKind;
  const menu =
    resolved?.menu && (rawMenu === "relative" || rawMenu === "india" || rawMenu === "liuyao")
      ? resolved.menu
      : rawMenu || resolved?.menu;
  const subtab = rawSubtab || resolved?.subtab;

  const anchorRef: ChartAnchorRef = {
    kind,
    menuId: menu || resolved?.menu || kind,
    ...(subtab ? { subtabId: subtab } : {}),
    ...(entityType ? { entityType } : {}),
    ...(entityKey ? { entityKey } : {}),
    ...(label ? { label } : {}),
    ...(techniqueKey ? { techniqueKey } : {}),
    ...(anchorText ? { highlightText: anchorText } : {}),
  };

  return {
    kind,
    menu,
    subtab,
    anchor: anchorText,
    label,
    anchorRef,
    ...(evidenceId ? { evidenceId } : {}),
    ...(tone ? { tone } : {}),
    ...(category ? { category } : {}),
  };
}

/**
 * Inspect a click event inside `.ai-markdown-body` and return the projection payload
 * (along with structured `anchorRef` and optional `evidenceId`) when the user clicked
 * a `.xy-celestial-chip` citation button.
 */
export function resolveCelestialChipClick(event: MouseEvent): ResolvedCelestialChipPayload | null {
  const target = event.target;
  if (!(target instanceof Element)) return null;
  return resolveCelestialChipFromElement(target.closest<HTMLButtonElement>("button.xy-celestial-chip"));
}

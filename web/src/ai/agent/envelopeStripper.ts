import type { AgentTurnEnvelope } from "./types";

export const AGENT_ENVELOPE_START_TAG = "<<<XUANYU_AGENT_JSON>>>";
export const AGENT_ENVELOPE_END_TAG = "<<<END_XUANYU_AGENT_JSON>>>";

export interface EnvelopeStripFinishResult {
  remainingMarkdown: string;
  envelope: AgentTurnEnvelope | null;
  rawEnvelopeJson: string | null;
  envelopeMalformed: boolean;
  envelopeTruncated: boolean;
}

export interface EnvelopeStreamStripper {
  push: (chunk: string) => string;
  finish: () => EnvelopeStripFinishResult;
}

function longestPrefixOverlap(text: string, target: string): number {
  const maxLen = Math.min(text.length, target.length - 1);
  for (let len = maxLen; len >= 1; len--) {
    if (target.startsWith(text.slice(text.length - len))) {
      return len;
    }
  }
  return 0;
}

/**
 * Sliding-buffer streaming stripper for `<<<XUANYU_AGENT_JSON>>>...<<<END_XUANYU_AGENT_JSON>>>`.
 * Guarantees raw envelope tags and partial JSON never leak into user-visible Markdown,
 * while preserving literal `<` / `<<` tokens in normal prose.
 */
export function createEnvelopeStreamStripper(): EnvelopeStreamStripper {
  let state: "markdown" | "in_envelope" | "after_envelope" = "markdown";
  let pending = "";
  let envelopeBuf = "";
  let rawEnvelopeJson: string | null = null;

  const consumeEnvelope = (): void => {
    const endIdx = envelopeBuf.indexOf(AGENT_ENVELOPE_END_TAG);
    if (endIdx >= 0) {
      rawEnvelopeJson = envelopeBuf.slice(0, endIdx);
      envelopeBuf = "";
      state = "after_envelope";
    }
  };

  return {
    push(chunk: string): string {
      if (!chunk || state === "after_envelope") return "";

      if (state === "in_envelope") {
        envelopeBuf += chunk;
        consumeEnvelope();
        return "";
      }

      pending += chunk;
      const startIdx = pending.indexOf(AGENT_ENVELOPE_START_TAG);
      if (startIdx >= 0) {
        const visible = pending.slice(0, startIdx);
        envelopeBuf = pending.slice(startIdx + AGENT_ENVELOPE_START_TAG.length);
        pending = "";
        state = "in_envelope";
        consumeEnvelope();
        return visible;
      }

      const overlap = longestPrefixOverlap(pending, AGENT_ENVELOPE_START_TAG);
      if (overlap === 0) {
        const visible = pending;
        pending = "";
        return visible;
      }
      const splitAt = pending.length - overlap;
      const visible = pending.slice(0, splitAt);
      pending = pending.slice(splitAt);
      return visible;
    },

    finish(): EnvelopeStripFinishResult {
      if (state === "markdown") {
        const remainingMarkdown = pending;
        pending = "";
        return {
          remainingMarkdown,
          envelope: null,
          rawEnvelopeJson: null,
          envelopeMalformed: false,
          envelopeTruncated: false,
        };
      }

      if (state === "in_envelope") {
        envelopeBuf = "";
        return {
          remainingMarkdown: "",
          envelope: null,
          rawEnvelopeJson: null,
          envelopeMalformed: false,
          envelopeTruncated: true,
        };
      }

      if (rawEnvelopeJson === null) {
        return {
          remainingMarkdown: "",
          envelope: null,
          rawEnvelopeJson: null,
          envelopeMalformed: false,
          envelopeTruncated: false,
        };
      }

      try {
        const parsed = JSON.parse(rawEnvelopeJson.trim());
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          return {
            remainingMarkdown: "",
            envelope: null,
            rawEnvelopeJson,
            envelopeMalformed: true,
            envelopeTruncated: false,
          };
        }
        return {
          remainingMarkdown: "",
          envelope: parsed as AgentTurnEnvelope,
          rawEnvelopeJson,
          envelopeMalformed: false,
          envelopeTruncated: false,
        };
      } catch {
        return {
          remainingMarkdown: "",
          envelope: null,
          rawEnvelopeJson,
          envelopeMalformed: true,
          envelopeTruncated: false,
        };
      }
    },
  };
}

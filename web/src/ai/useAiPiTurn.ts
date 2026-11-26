import { useRef, useState } from "react";
import type { AiAgentActivity } from "./AiAgentRun";
import { createPiRun, type PiRunOptions, type PiTurnResult } from "./piAgentRuntime";

type Generate = (signal: AbortSignal, onChunk: (text: string, reasoning?: string) => void) => Promise<string>;
type Flight = { signal: AbortSignal; showActivity: boolean; handle?: ReturnType<typeof createPiRun> };
type LiveAnswer = { text: string; reasoning: string };

/** Bind a Pi run to the conversation view. Durable history belongs to the workspace. */
export function useAiPiTurn() {
  const active = useRef<Flight | null>(null);
  const [live, setLive] = useState<LiveAnswer | null>(null);
  const [status, setStatus] = useState<"ready" | "submitted" | "streaming">("ready");
  const [activity, setActivity] = useState<{ id: string; state: AiAgentActivity } | null>(null);

  async function sendAgent(id: string, options: PiRunOptions): Promise<PiTurnResult> {
    if (options.signal.aborted) return { status: "aborted" };
    const flight: Flight = { signal: options.signal, showActivity: Boolean(options.tools?.length) };
    active.current = flight;
    setLive(null);
    setStatus("submitted");
    setActivity(options.tools?.length ? { id, state: { phase: "connecting", steps: [] } } : null);
    try {
      flight.handle = createPiRun({
        ...options,
        onText(text, reasoning) {
          if (active.current !== flight || flight.signal.aborted) return;
          options.onText?.(text, reasoning);
          setLive(text || reasoning ? { text, reasoning } : null);
          setStatus(text || reasoning ? "streaming" : "submitted");
        },
        onActivity(state) {
          if (active.current !== flight) return;
          options.onActivity?.(state);
          if (flight.showActivity) setActivity({ id, state });
        },
      });
      return await flight.handle.answer;
    } finally {
      if (active.current === flight) {
        active.current = null;
        setLive(null);
        setStatus("ready");
      }
    }
  }

  function send(question: { id: string; content: string }, signal: AbortSignal, generate: Generate) {
    return sendAgent(question.id, {
      messages: [{ role: "user", content: question.content }],
      signal,
      generate: async request => ({ text: await generate(request.signal, request.onChunk), toolCalls: [] }),
    });
  }

  return {
    send, sendAgent, live, status, activity,
    clearActivity: () => {
      if (active.current) active.current.showActivity = false;
      setActivity(null);
    },
    decide: (id: string, approved: boolean) => active.current?.handle?.decide(id, approved) ?? false,
    steer: (text: string) => active.current?.handle?.steer(text) ?? false,
  };
}

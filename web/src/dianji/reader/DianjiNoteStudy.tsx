import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, Copy, FlaskConical, Sparkles } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Textarea } from "../../components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
import { rareSafeText } from "../../platform/rareChars";
import { copyToClipboard } from "../../platform/tauriBridge";
import { claimVerdictText } from "../../verify/claimDraft";
import {
  __resetNoteStudyAnswers,
  DIANJI_ELSEWHERE_QUESTIONS,
  DIANJI_INPLACE_FREE_MAX,
  DIANJI_INPLACE_QUESTIONS,
  getCachedInPlaceAnswer,
  inPlaceAnswerParas,
  inPlaceErrorText,
  nextAskNonce,
  setCachedInPlaceAnswer,
} from "../dianjiAskInPlace";
import type { DianjiNoteEntry } from "../dianjiNotesStore";
import type { DianjiInPlaceQuoteCheck } from "../dianjiQuoteCheck";
import { ClaimList, NoteClaimForm, type NoteClaimDraft } from "./DianjiNoteClaimForm";
import type { NoteStudyAskResult, NoteStudyController } from "./useNoteStudy";

export { ClaimList, NoteClaimForm, nextAskNonce, __resetNoteStudyAnswers, type NoteClaimDraft };

export interface StudyOpenState {
  id: string;
  mode: "claim" | "ask";
  key?: string;
  ask?: number;
  back?: "claim";
}

export interface NoteStudyBarProps {
  note: DianjiNoteEntry;
  study: NoteStudyController;
  open: StudyOpenState | null;
  onOpen: (next: StudyOpenState | null) => void;
}

export function NoteStudyBar({ note, study, open, onOpen }: NoteStudyBarProps) {
  const claim = study.claimFor(note);
  const panelId = `xy-dj-study-${note.id}`;

  return (
    <div className="xy-dj-notecard-study" role="group" aria-label="研读操作">
      {claim ? (
        <Button size="xs" variant="outline" data-study="claim" onClick={() => study.openClaim(claim.id)} title="这一句已经起过断语，点击打开">
          <FlaskConical className="size-3" /> 断语 · {claimVerdictText(claim)} ↗
        </Button>
      ) : (
        <Button
          size="xs"
          variant={open?.mode === "claim" ? "secondary" : "outline"}
          data-study="claim"
          aria-expanded={open?.mode === "claim"}
          aria-controls={open?.mode === "claim" ? panelId : undefined}
          onClick={() => onOpen(open?.mode === "claim" ? null : { id: note.id, mode: "claim" })}
          title="用这一句起一条带出处的断语"
        >
          <FlaskConical className="size-3" /> 拿去验证
        </Button>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              size="xs"
              variant={open?.mode === "ask" ? "secondary" : "outline"}
              data-study="ask"
              aria-controls={open?.mode === "ask" ? panelId : undefined}
            />
          }
        >
          <Sparkles className="size-3" /> 问 AI <ChevronDown className="size-3" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-[236px]">
          <div className="xy-dj-menu-group-label">就在这里答（只带这一段）</div>
          {DIANJI_INPLACE_QUESTIONS.map((q) => (
            <DropdownMenuItem key={q.key} onClick={() => onOpen({ id: note.id, mode: "ask", key: q.key, ask: nextAskNonce() })}>
              {q.label}
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem onClick={() => onOpen({ id: note.id, mode: "ask", key: "free", ask: nextAskNonce() })}>
            自己问…
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <div className="xy-dj-menu-group-label">到 AI 分析问（需命盘 / 全库）</div>
          {DIANJI_ELSEWHERE_QUESTIONS.map((q) => (
            <DropdownMenuItem key={q.key} onClick={() => void study.askElsewhere(note, q.key)}>
              <span>{q.label}</span>
              <ArrowUpRight className="ml-auto size-3 text-xy-text-muted" />
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <Button size="xs" variant="ghost" onClick={() => void study.copy(note)} title="复制这几个字并附带出处">
        <Copy className="size-3" /> 复制带出处
      </Button>
    </div>
  );
}

const CHECK_TEXT = { ok: "逐字一致", bad: "原文里没找到", short: "太短，未核" } as const;
const CHECK_TIP = {
  ok: "这几个字在原文里逐字一致（简繁按同字核算）",
  bad: "这一卷原文里没找到这几个字，可能是模型改写或记忆偏差",
  short: "引号里的字太少，无法核对",
} as const;

const INPLACE_CHIPS = [
  ...DIANJI_INPLACE_QUESTIONS.map((q) => ({ key: q.key, label: q.label })),
  { key: "free", label: "自己问" },
];

export interface NoteAskPanelProps {
  note: DianjiNoteEntry;
  study: NoteStudyController;
  qkey: string;
  autoAsk?: number;
  onConsumed?: (nonce: number) => void;
  onClose: () => void;
  onOpenPara?: ((paraIdx: number) => void) | null;
  onSwitch?: (nextKey: string) => void;
  onToast?: (msg: string) => void;
}

export function NoteAskPanel({
  note, study, qkey, autoAsk = 0, onConsumed, onClose, onOpenPara, onSwitch, onToast,
}: NoteAskPanelProps) {
  const cached = getCachedInPlaceAnswer(note.id, qkey);
  const [free, setFree] = useState(cached?.free || "");
  const [state, setState] = useState<{ loading?: boolean; res?: NoteStudyAskResult }>(() =>
    cached?.res ? { res: { ...cached.res, question: cached.free || "" } } : {},
  );
  const [saving, setSaving] = useState(false);
  const ctlRef = useRef<AbortController | null>(null);
  const askSeqRef = useRef(0);
  const saveSeqRef = useRef(0);
  const label = qkey === "free" ? "自己问" : DIANJI_INPLACE_QUESTIONS.find((q) => q.key === qkey)?.label || "";

  useEffect(() => () => { askSeqRef.current += 1; saveSeqRef.current += 1; ctlRef.current?.abort(); }, []);

  const runAsk = useCallback(async (freeText: string) => {
    ctlRef.current?.abort();
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    ctlRef.current = ctrl;
    const seq = ++askSeqRef.current;
    setState({ loading: true });
    let res: NoteStudyAskResult;
    try { res = await study.ask(note, qkey, freeText, ctrl?.signal); } catch (e) {
      res = { ok: false, answer: "", model: "", error: e instanceof Error ? e.message : "error", checks: [], question: freeText };
    }
    if (seq !== askSeqRef.current) return;
    ctlRef.current = null;
    if (res.ok) setCachedInPlaceAnswer(note.id, qkey, { free: freeText, res });
    setState({ res });
  }, [note, qkey, study]);

  useEffect(() => {
    if (!autoAsk) return;
    onConsumed?.(autoAsk);
    if (qkey === "free" || state.loading || state.res?.ok) return;
    void runAsk("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qkey, autoAsk]);

  const res = state.res;
  const err = res && !res.ok ? res : null;
  const idle = !state.loading && !res && qkey !== "free";

  const handleCancel = () => {
    askSeqRef.current += 1;
    ctlRef.current?.abort();
    ctlRef.current = null;
    setState({ res: { ok: false, answer: "", model: "", error: "aborted", checks: [], question: "" } });
  };

  const handleSave = async () => {
    if (saving || !res?.ok) return;
    const seq = ++saveSeqRef.current;
    setSaving(true);
    try { await study.saveAnswer(note, res.answer, res.question); } finally {
      if (seq === saveSeqRef.current) setSaving(false);
    }
  };

  const handleJumpQuote = (c: DianjiInPlaceQuoteCheck) => {
    const at = study.locate(note, c.text, c.para);
    if (at >= 0 && onOpenPara) onOpenPara(at);
    else onToast?.("当前卷里暂时定位不到这几个字");
  };

  return (
    <section className="xy-dj-study-box" id={`xy-dj-study-${note.id}`} aria-label={`问 AI：${label}`} data-testid="dianji-note-ask-panel">
      <header className="xy-dj-study-head">
        <strong>问 AI</strong>
        <span className="xy-dj-study-meta">只带这一段原文 · 优先辅助模型</span>
        <Button size="xs" variant="ghost" onClick={onClose} aria-label="收起问 AI">收起</Button>
      </header>

      <div className="xy-dj-study-chips" role="group" aria-label="原地提问方式">
        {INPLACE_CHIPS.map((c) => (
          <button
            key={c.key}
            type="button"
            className={`xy-dj-chip${c.key === qkey ? " is-on" : ""}`}
            aria-pressed={c.key === qkey}
            onClick={() => { if (c.key !== qkey) onSwitch?.(c.key); }}
          >
            {c.label}
          </button>
        ))}
      </div>

      <p className="xy-dj-study-go">
        需结合命盘或全库时：
        {DIANJI_ELSEWHERE_QUESTIONS.map((q) => (
          <button key={q.key} type="button" className="xy-dj-link-btn ml-1.5" onClick={() => void study.askElsewhere(note, q.key)}>
            {q.label} ↗
          </button>
        ))}
      </p>

      {qkey === "free" && (
        <div className="xy-dj-study-free">
          <Textarea
            aria-label="想问什么"
            rows={2}
            maxLength={DIANJI_INPLACE_FREE_MAX}
            value={free}
            onChange={(e) => setFree(e.target.value)}
            placeholder="输入你想问这句的内容（只带上这一段原文）"
            className="xy-dj-textarea min-h-0"
          />
          <Button size="xs" disabled={!free.trim() || Boolean(state.loading)} onClick={() => void runAsk(free)}>问</Button>
        </div>
      )}

      {idle && (
        <div className="xy-dj-study-acts">
          <Button size="xs" onClick={() => void runAsk("")}>问</Button>
          <span className="xy-dj-side-hint">点击后仅携带这一段原文提问</span>
        </div>
      )}

      <div role="status" aria-live="polite" className="xy-dj-study-live">
        {state.loading && <span className="sr-only">正在思考回答…</span>}
        {err && <p className="xy-dj-warn">{inPlaceErrorText(err.error, err.timeoutMs)}</p>}
        {res?.ok && <span className="sr-only">回答已生成</span>}
      </div>

      {state.loading && (
        <div className="xy-dj-study-wait">
          <span className="text-xy-text-muted">正在思考回答…</span>
          <Button size="xs" variant="ghost" onClick={handleCancel}>取消</Button>
        </div>
      )}

      {err && (err.error === "no_model" || (err.error !== "lost" && err.error !== "gone" && qkey !== "free")) && (
        <div className="xy-dj-study-acts">
          {err.error === "no_model" ? (
            <Button size="xs" variant="outline" onClick={() => study.openAiSettings()}>去「AI 分析」配置模型 ↗</Button>
          ) : (
            <Button size="xs" variant="outline" onClick={() => void runAsk("")}>再问一次</Button>
          )}
        </div>
      )}

      {res?.ok && (
        <>
          <div className="xy-dj-study-ans" role="region" tabIndex={0} aria-label="AI 回答">
            {inPlaceAnswerParas(res.answer).map((p, i) => <p key={i}>{p}</p>)}
          </div>

          {res.checks.length > 0 && (
            <ul className="xy-dj-study-checks" aria-label="引文逐字核对">
              {res.checks.map((c) => {
                const tone = c.ok === true ? "ok" : c.ok === false ? "bad" : "short";
                const whereLabel = c.ok && c.para >= 0 && res.labels ? res.labels[c.para] || "" : "";
                return (
                  <li key={c.text} className={`xy-dj-check-row is-${tone}`}>
                    <span className="xy-dj-check-quote xuanyu-script-keep">「{rareSafeText(c.text)}」</span>
                    <span className="xy-dj-check-tag" title={CHECK_TIP[tone]}>{CHECK_TEXT[tone]}</span>
                    {whereLabel && (onOpenPara ? (
                      <button type="button" className="xy-dj-link-btn" onClick={() => handleJumpQuote(c)}>{whereLabel}</button>
                    ) : <span className="xy-dj-check-at">{whereLabel}</span>)}
                  </li>
                );
              })}
            </ul>
          )}

          <p className="xy-dj-side-hint">
            当前模型：{res.model || "默认模型"}；仅依据{res.label ? `${res.label}的` : "这一段"}原文作答。逐字核对仅验证是否出现，义理请自行辨析。
          </p>

          <div className="xy-dj-study-acts">
            <Button size="xs" disabled={saving} onClick={() => void handleSave()}>{saving ? "正在保存…" : "存回书上"}</Button>
            <Button size="xs" variant="outline" onClick={() => void study.askElsewhere(note, qkey, { question: res.question, answer: res.answer })}>
              到 AI 分析接着问 ↗
            </Button>
            {qkey !== "free" && <Button size="xs" variant="ghost" onClick={() => void runAsk("")}>再问一次</Button>}
            <Button size="xs" variant="ghost" onClick={async () => { await copyToClipboard(res.answer); onToast?.("已复制回答内容"); }}>
              复制
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

import { dispatchOracleAsk } from "../../ai/oracleBridge";
import { ensureScriptConverter, scriptMatchKey } from "../../locale/scriptMode.js";
import { copyToClipboard } from "../../platform/tauriBridge";
import {
  draftFromQuote,
  statementForKind,
  withQuoteCriteria,
  type QuoteCriteriaPatch,
} from "../../verify/claimDraft";
import { requestOpenVerifyClaim } from "../../verify/verifyNav";
import { matchClaimFromSource, saveClaim, VERIFY_CLAIMS_MAX, type VerifyClaimEntry } from "../../verify/verifyStore";
import {
  askInPlace,
  DIANJI_ASK_QUESTIONS,
  inPlaceAnswerParas,
  inPlaceQuestion,
  requestDianjiAsk,
  type DianjiInPlaceResult,
} from "../dianjiAskInPlace";
import {
  buildCitationText,
  citationName,
  citeErrorText,
  citeKeyOf,
  citeToAiAnalysis,
  quoteWithCitation,
  restoreAiAnswerLink,
  saveAiAnswerToNote,
  type DianjiCiteSource,
} from "../dianjiCite";
import { resolveAnchor, type DianjiNoteEntry } from "../dianjiNotesStore";
import { checkQuote } from "../dianjiQuoteCheck";
import type { CiteFormatKey } from "../dianjiText";
import type { DianjiBlock, DianjiBookDetail } from "../dianjiTypes";
import { buildNoteCiteSource, claimIndexOf, claimKeyOfNote, noteSourcePayload, resolveNotePassage } from "./noteStudyPassage";

const EMPTY_CLAIMS: VerifyClaimEntry[] = [];

export interface NoteStudyAskResult extends DianjiInPlaceResult {
  question: string;
  label?: string;
  labels?: string[];
}

export interface NoteStudyController {
  category: string;
  here: (n: DianjiNoteEntry | null | undefined) => boolean;
  claimFor: (n: DianjiNoteEntry | null | undefined) => VerifyClaimEntry | null;
  chapterClaims: (n: DianjiNoteEntry | null | undefined) => VerifyClaimEntry[];
  claimNote: (
    n: DianjiNoteEntry,
    kind: "association" | "implication" | "rate",
    go: boolean,
    crit?: QuoteCriteriaPatch | null,
  ) => { ok: boolean; existed?: boolean; id?: string };
  openClaim: (claimId: string) => void;
  ask: (n: DianjiNoteEntry, qkey: string, free: string, signal?: AbortSignal) => Promise<NoteStudyAskResult>;
  locate: (n: DianjiNoteEntry, text: string, para: number) => number;
  saveAnswer: (n: DianjiNoteEntry, answer: string, question: string) => Promise<boolean>;
  askElsewhere: (n: DianjiNoteEntry, qkey: string, carry?: { question?: string; answer?: string }) => Promise<void>;
  copy: (n: DianjiNoteEntry) => Promise<void>;
  openAiSettings: () => void;
}

export interface CreateNoteStudyArgs {
  book: DianjiBookDetail | null;
  chapter: number;
  ready: boolean;
  chapterTitle: string;
  sourceTexts: readonly string[];
  blocks?: readonly DianjiBlock[];
  plainTexts: readonly string[];
  verifyClaims: readonly VerifyClaimEntry[];
  citeFormat: CiteFormatKey;
  citeSrcAt: (para: number, srcOff?: number) => DianjiCiteSource;
  onJumpToVerify?: () => void;
  onHandoffAi?: (label: string, prompt: string) => void;
  onToast: (msg: string, undo?: () => void, actionLabel?: string) => void;
}

export function createNoteStudyController(args: CreateNoteStudyArgs): NoteStudyController {
  const {
    book, chapter, ready, chapterTitle, sourceTexts, blocks, plainTexts,
    verifyClaims, citeFormat, citeSrcAt, onJumpToVerify, onHandoffAi, onToast,
  } = args;

  const titleOf = (n: DianjiNoteEntry) => n.title || book?.title || "";
  const here = (n: DianjiNoteEntry | null | undefined) => Boolean(n && ready && n.chapter === chapter);
  const openClaim = (claimId: string) => { requestOpenVerifyClaim(claimId); onJumpToVerify?.(); };
  const inChapter = (n: DianjiNoteEntry) => claimIndexOf(verifyClaims).get(claimKeyOfNote(n)) || EMPTY_CLAIMS;
  const chapterClaims = (n: DianjiNoteEntry | null | undefined) => (n ? inChapter(n) : EMPTY_CLAIMS);

  const claimFor = (n: DianjiNoteEntry | null | undefined) => {
    if (!n?.anchor?.exact) return null;
    const list = inChapter(n);
    return list.length ? matchClaimFromSource(list, noteSourcePayload(n, book), n.anchor.exact, here(n) ? sourceTexts : undefined) : null;
  };

  const claimNote: NoteStudyController["claimNote"] = (n, kind, go, crit) => {
    const quote = n.anchor?.exact || "";
    if (!quote) return { ok: false };
    const source = noteSourcePayload(n, book);
    const existing = matchClaimFromSource(verifyClaims, source, quote, here(n) ? sourceTexts : undefined);
    if (existing) {
      if (go || crit) {
        onToast(crit ? "这一句已经有断语了：刚填的条件未覆盖，已为你打开原断语" : "这一句已经有断语了，已为你打开原断语");
        openClaim(existing.id);
      }
      return { ok: true, existed: true, id: existing.id };
    }
    const base = draftFromQuote({ quote, source });
    const claim = crit ? withQuoteCriteria(base, crit) : base;
    if (kind !== "association" && Array.isArray(claim.statements) && claim.statements[0]) {
      claim.statements = [statementForKind(claim.statements[0], kind)];
    }
    const saved = saveClaim({ title: claim.title, claim, source, quote });
    if (saved.full) { onToast(`断语库已满 ${VERIFY_CLAIMS_MAX} 条，请先到「验证」页清理后再试`); return { ok: false }; }
    if (!saved.ok || !saved.entry) { onToast(saved.error || "没能保存断语，请检查本机存储后再试"); return { ok: false }; }
    if (go) openClaim(saved.entry.id);
    else onToast("已存成断语，你可以稍后到「验证」页补充条件并运行");
    return { ok: true, existed: false, id: saved.entry.id };
  };

  const getPassage = (n: DianjiNoteEntry) =>
    resolveNotePassage({ note: n, isHere: here(n), book, chapterTitle, sourceTexts, blocks, plainTexts });

  const ask: NoteStudyController["ask"] = async (n, qkey, free, signal) => {
    const exact = n.anchor?.exact || "";
    const question = inPlaceQuestion(qkey, exact, free);
    let p;
    try { p = await getPassage(n); } catch (err) {
      return { ok: false, answer: "", model: "", error: err instanceof Error && err.message === "gone" ? "gone" : "chapter", checks: [], question };
    }
    if (!p) return { ok: false, answer: "", model: "", error: "lost", checks: [], question };
    let fold: ((s: string) => string) | null = null;
    try { await ensureScriptConverter(); fold = (s) => scriptMatchKey(s, { anyScript: true }); } catch { fold = null; }
    const res = await askInPlace({
      title: titleOf(n), chapterTitle: p.chapterTitle, paraNo: p.paraNo, label: p.label,
      paragraph: p.paragraph, exact, question, para: p.para, texts: p.texts, fold, signal,
      noteId: n.id, qkey, free, forceRefresh: true,
    });
    return { ...res, question, label: p.label, labels: p.labels };
  };

  const locate = (n: DianjiNoteEntry, text: string, para: number): number => {
    if (!here(n)) return -1;
    let fold: ((s: string) => string) | null = null;
    try { fold = (s) => scriptMatchKey(s, { anyScript: true }); } catch { fold = null; }
    const matches = (t: string | undefined) => { try { return checkQuote(text, t || "", fold).ok === true; } catch { return false; } };
    if (para >= 0 && matches(plainTexts[para])) return para;
    return plainTexts.findIndex(matches);
  };

  const saveAnswer = async (n: DianjiNoteEntry, answer: string, question: string): Promise<boolean> => {
    if (!n.anchor) return false;
    const clean = inPlaceAnswerParas(answer).join("\n\n") || answer;
    try {
      const res = await saveAiAnswerToNote({
        answer: clean,
        question,
        cite: {
          noteAnchor: { book: n.book, mine: Boolean(n.mine), chapter: n.chapter, title: titleOf(n), chapterTitle: n.chapterTitle, page: n.page, anchor: n.anchor, paraNo: n.paraNo },
          name: citationName({ title: titleOf(n), chapterTitle: n.chapterTitle }),
        },
        noteId: n.id,
      });
      if (res.duplicate) { onToast("这条笔记已经存着相同的 AI 解释了"); return true; }
      if (res.replaced) {
        onToast("已存回书上，替换了该条笔记原有的 AI 解释", () => {
          const u = restoreAiAnswerLink(res.note.id, res.replaced);
          onToast(u.ok ? "已恢复原有的 AI 解释" : "没能恢复原有的 AI 解释");
        }, "撤销");
        return true;
      }
      onToast("已存回书上：卡片下方已附上 AI 解释");
      return true;
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      onToast(code === "dianji.note.full" ? "批注已满 3000 条，请先清理后再试" : code === "dianji.note.gone" ? "这条笔记已被删除，未保存 AI 解释" : "没能保存：本机存储暂不可写");
      return false;
    }
  };

  const askElsewhere: NoteStudyController["askElsewhere"] = async (n, qkey, carry) => {
    let p;
    try { p = await getPassage(n); } catch (err) {
      onToast(err instanceof Error && err.message === "gone" ? "这一卷已不在书里，无法携原文提问" : "没取到那一卷的正文，请稍后再试");
      return;
    }
    if (!p || !n.anchor) { onToast("原处找不到这段原文了，无法带原文前往 AI 分析"); return; }
    const exact = n.anchor.exact;
    const t = titleOf(n);
    try {
      const cited = await citeToAiAnalysis({
        key: citeKeyOf({ book: n.book, mine: n.mine, chapter: n.chapter, from: p.para, to: p.para, span: [p.start, p.end] }),
        name: citationName({ title: t, chapterTitle: `${p.chapterTitle} ${p.label}`.trim() }),
        text: `${buildCitationText({
          title: t, author: book?.author, dynasty: book?.dynasty, chapterTitle: p.chapterTitle,
          paragraphs: [p.paragraph], ...(p.paraNo > 0 ? { from: p.paraNo - 1 } : {}),
          sourceName: book?.source?.name, license: book?.source?.license,
        })}\n\n【问到的是这几个字】「${exact}」`,
        noteAnchor: { book: n.book, mine: Boolean(n.mine), chapter: n.chapter, title: t, chapterTitle: p.chapterTitle, page: n.page, anchor: n.anchor, paraNo: p.paraNo },
        citeSrc: here(n) ? citeSrcAt(p.para, p.start) : buildNoteCiteSource(n, book, p),
      });
      const quote = `「${exact}」〔典${cited.citeNo}〕（《${t}》${p.chapterTitle} ${p.label}）`;
      const prompt = carry?.answer
        ? `关于${quote}，刚才在典籍里就地问过一次（只带了这一段原文）：\n问：${(carry.question || "").trim()}\n答：${carry.answer.trim().slice(0, 1200)}${carry.answer.trim().length > 1200 ? "…" : ""}\n\n接着问：`
        : (DIANJI_ASK_QUESTIONS.find((x) => x.key === qkey)?.text(quote) || `关于这段原文：${quote}\n`);
      const label = `典籍研读 · 《${t}》`;
      if (onHandoffAi) onHandoffAi(label, prompt);
      else dispatchOracleAsk({ label, prompt, autoSend: false });
      requestDianjiAsk(prompt);
    } catch (err) {
      onToast(citeErrorText(err, "这段原文"));
    }
  };

  const copy = async (n: DianjiNoteEntry) => {
    if (!n.anchor) return;
    const at = here(n) ? resolveAnchor(n.anchor, sourceTexts) : null;
    let src: DianjiCiteSource;
    if (at && at.status !== "lost") src = citeSrcAt(at.para, at.start);
    else {
      let p = null;
      try { p = await getPassage(n); } catch { p = null; }
      src = buildNoteCiteSource(n, book, p);
    }
    await copyToClipboard(quoteWithCitation(n.anchor.exact, src, citeFormat));
    onToast("已复制带出处的引文");
  };

  const openAiSettings = () => {
    if (onHandoffAi) onHandoffAi("配置 AI 模型", "");
    else requestDianjiAsk("");
  };

  return { category: book?.category || "", here, claimFor, chapterClaims, claimNote, openClaim, ask, locate, saveAnswer, askElsewhere, copy, openAiSettings };
}

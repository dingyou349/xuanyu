/**
 * Bidirectional navigation bridge between 「典籍」 (DianJi) and 「验证」 (Verify).
 * Allows readers to jump from any classical quote or note into a pre-filled or existing
 * verification claim, and jump back from a claim's source citation directly to the book/chapter/paragraph.
 */
import type { QuoteCriteriaPatch } from "./claimDraft";

export interface VerifySourceAnchor {
  para: number;
  start: number;
  end: number;
  exact: string;
  prefix: string;
  suffix: string;
}

export interface VerifyClaimBridgePayload {
  sourceBookId: string;
  sourceBookTitle: string;
  sourceChapter: number;
  sourceChapterTitle?: string;
  sourceParagraph?: number;
  sourceQuote: string;
  suggestedTitle?: string;
  /** Optional W3C TextQuote + TextPosition anchor for quote deduplication & exact return. */
  anchor?: VerifySourceAnchor | null;
  mine?: boolean;
  page?: string;
  bookCategory?: string;
  /** Optional inline criteria prefilled from Dianji NoteClaimForm. */
  criteria?: QuoteCriteriaPatch;
  kind?: "association" | "implication" | "rate";
  /** Optional chapter paragraph texts used to resolve moved anchors during deduplication. */
  chapterTexts?: string[];
  /** When set, open an existing claim directly instead of creating a new draft. */
  openClaimId?: string;
}

export interface DianjiJumpPayload {
  bookId: string;
  chapter: number;
  paragraph?: number;
  highlight?: string;
  mine?: boolean;
}

export const NAV_OPEN_VERIFY_EVENT = "xuanyu:open-verify-claim";
export const NAV_OPEN_DIANJI_EVENT = "xuanyu:open-dianji-at";

let pendingVerifyClaim: VerifyClaimBridgePayload | null = null;
let pendingDianjiJump: DianjiJumpPayload | null = null;

export function requestOpenVerifyFromDianji(payload: VerifyClaimBridgePayload): void {
  pendingVerifyClaim = payload;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NAV_OPEN_VERIFY_EVENT, { detail: payload }));
  }
}

export function requestOpenVerifyClaim(claimId: string): void {
  if (!claimId) return;
  const payload: VerifyClaimBridgePayload = {
    sourceBookId: "",
    sourceBookTitle: "",
    sourceChapter: 0,
    sourceQuote: "",
    openClaimId: claimId,
  };
  pendingVerifyClaim = payload;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NAV_OPEN_VERIFY_EVENT, { detail: payload }));
  }
}

export function consumePendingVerifyClaim(): VerifyClaimBridgePayload | null {
  const value = pendingVerifyClaim;
  pendingVerifyClaim = null;
  return value;
}

export function requestOpenDianjiAt(payload: DianjiJumpPayload): void {
  pendingDianjiJump = payload;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NAV_OPEN_DIANJI_EVENT, { detail: payload }));
  }
}

export function consumePendingDianjiJump(): DianjiJumpPayload | null {
  const value = pendingDianjiJump;
  pendingDianjiJump = null;
  return value;
}

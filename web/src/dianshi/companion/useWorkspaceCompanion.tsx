import React, { lazy, Suspense, useCallback, useEffect, useState } from "react";
import type { Session } from "../../types";
import { consumePendingDianShiJump, NAV_OPEN_DIANSHI_EVENT, type DianShiJumpPayload } from "../data/dianshiBridge";
import type { DianShiAiCompanionRequest } from "./companionTypes";

const LazyAiCompanion = lazy(() =>
  import("./DianShiAiCompanion").then((m) => ({ default: m.DianShiAiCompanion })),
);

export function buildDianjiCompanionRequest(opts: {
  bookId?: string;
  bookTitle?: string;
  chapter?: number;
  chapterTitle?: string;
  quote?: string;
  paraNo?: number;
}): DianShiAiCompanionRequest {
  if (opts.quote && opts.bookTitle) {
    const loc = [opts.chapterTitle, opts.paraNo && opts.paraNo > 0 ? `第 ${opts.paraNo} 段` : ""]
      .filter(Boolean)
      .join(" · ");
    return {
      label: `典籍释读 · 《${opts.bookTitle}》`,
      bookId: opts.bookId,
      bookTitle: opts.bookTitle,
      chapter: opts.chapter,
      chapterTitle: opts.chapterTitle,
      paraNo: opts.paraNo,
      quote: opts.quote,
      initialPerspective: "literal",
      prompt: `请为我逐层白话释读以下古籍原文，拆解核心术数义理、适用前提与今人实务参考：\n\n【出处】《${opts.bookTitle}》${loc ? `（${loc}）` : ""}\n「${opts.quote}」`,
      followups: [
        "这段话最容易误解的地方是什么？",
        "结合实际排盘举一个对照例子",
        "有没有其他典籍谈过类似观点？",
      ],
    };
  }
  if (opts.bookTitle) {
    return {
      label: `典籍伴读 · 《${opts.bookTitle}》`,
      bookId: opts.bookId,
      bookTitle: opts.bookTitle,
      chapter: opts.chapter,
      prompt: `我正在玄语「典籍书房」研读《${opts.bookTitle}》。请简明介绍这部典籍的核心体系、阅读切入点与最值得重点精读的篇章。`,
      followups: [
        "帮我梳理这部书的核心论断框架",
        "新手读这本书应该先看哪几卷？",
        "这本书和其他同门经典有什么异同？",
      ],
    };
  }
  return {
    label: "典籍书房 · 灵枢伴读",
    prompt: "我正在玄语「典籍书房」浏览 186 部古籍书目。请按八字、紫微、七政、六爻、奇门与堪舆等门类，给我推荐几部最值得先读的代表原典与阅读顺序。",
    followups: [
      "八字子平法先读《渊海子平》还是《子平真诠》？",
      "推荐几部适合入门的占卜与象数原典",
      "古籍里的专业术语怎么结合现代排盘理解？",
    ],
  };
}

export function buildXuanshiCompanionRequest(opts: {
  subpageLabel: string;
  detailTitle?: string;
}): DianShiAiCompanionRequest {
  const focus = opts.detailTitle ? `${opts.subpageLabel} · ${opts.detailTitle}` : opts.subpageLabel;
  return {
    label: `中国玄学史 · ${focus}`,
    initialPerspective: "history",
    prompt: `我正在玄语「中国玄学史」浏览「${focus}」。请结合正史记载、时代背景与术数源流，为我串讲这一脉络的关键人物、经典典籍与演变逻辑。`,
    followups: [
      "这段玄学脉络在唐宋明清是如何演变的？",
      "当时最具代表性的宗师与著作有哪些？",
      "这些历史天象与术数思想对今天排盘有何启发？",
    ],
  };
}

export function useStudyCompanion() {
  const [request, setRequest] = useState<DianShiAiCompanionRequest | null>(null);
  const openCompanion = useCallback((next: DianShiAiCompanionRequest) => {
    setRequest(next);
  }, []);
  const closeCompanion = useCallback(() => {
    setRequest(null);
  }, []);
  return { request, openCompanion, closeCompanion };
}

export function useXuanshiJumpBridge(onJump: (payload: DianShiJumpPayload) => void) {
  useEffect(() => {
    const initial = consumePendingDianShiJump();
    if (initial) onJump(initial);
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<DianShiJumpPayload>).detail;
      if (detail) onJump(detail);
    };
    window.addEventListener(NAV_OPEN_DIANSHI_EVENT, handler);
    return () => window.removeEventListener(NAV_OPEN_DIANSHI_EVENT, handler);
  }, [onJump]);
}

export function StudyCompanionHost({
  request,
  isPhone,
  session,
  onClose,
  onLogin,
  onNotice,
  onHandoffFullChat,
}: {
  request: DianShiAiCompanionRequest | null;
  isPhone: boolean;
  session?: Session | null;
  onClose: () => void;
  onLogin?: () => void;
  onNotice?: (msg: string) => void;
  onHandoffFullChat?: (label: string, prompt: string) => void;
}) {
  if (!request) return null;
  return (
    <Suspense fallback={null}>
      <LazyAiCompanion
        request={request}
        isPhone={isPhone}
        session={session}
        onClose={onClose}
        onLogin={onLogin}
        onNotice={onNotice}
        onHandoffFullChat={onHandoffFullChat}
      />
    </Suspense>
  );
}

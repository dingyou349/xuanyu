import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { Button as ShadcnButton } from "@/components/ui/button";
import { TabNavigation } from "@/components/ui/tab-navigation";
import { OverlayDialog } from "../../components/ui/adaptive-dialog";
import { useTarotPopupOrigin } from "./useTarotPopupOrigin";
import { resolveTarotArtSrc, sourceCardArtUrl } from "./starqueCardArt";
import { drawOrientation, nativeCardName } from "./tarotCardFields";
import { displayName, displayNameCn, isTrumpArcana } from "./engine/cardSchema.js";
import { personalMeaningOf, savePersonalMeaning } from "./decks/personalMeanings.js";
import type { SourceDeck } from "./starqueNativeContract";
import type { TarotCardRecord, TarotDraw } from "./tarotTypes";
import { TarotCardDetailGallery } from "./TarotCardDetailGallery";
import {
  computeCardScaleRow,
  TarotDetailEsotericSection,
  TarotDetailGuidanceSection,
  TarotDetailNotesSection,
  TarotDetailReadingSection,
  type TarotDetailReadingContext,
  type TarotDetailViewOptions,
} from "./TarotCardDetailSections";

type DetailChapter = "reading" | "esoteric" | "guidance" | "notes" | "all";

const CHAPTERS: { id: DetailChapter; label: string }[] = [
  { id: "reading", label: "本阵与牌义" },
  { id: "esoteric", label: "对应与符号" },
  { id: "guidance", label: "主题与自问" },
  { id: "notes", label: "图景与札记" },
  { id: "all", label: "全部" },
];

export interface TarotCardDetailDrawerProps {
  card: TarotCardRecord | null | undefined;
  deck: SourceDeck | null | undefined;
  visible: boolean;
  cardStyle?: "symbol" | "real";
  opener?: React.RefObject<HTMLElement | null>;
  onClose: () => void;
  onOpenReading?: () => void;
  onAskAi?: (prompt: string) => void;
  draws?: TarotDraw[];
  selectedIdx?: number;
  onSelectDraw?: (idx: number) => void;
  reading?: TarotDetailReadingContext;
  view?: TarotDetailViewOptions;
}

export function TarotCardDetailDrawer(props: TarotCardDetailDrawerProps) {
  const open = Boolean(props.visible && props.card);
  const [lastOpen, setLastOpen] = useState<TarotCardDetailDrawerProps | null>(null);
  useLayoutEffect(() => {
    if (open) setLastOpen(props);
  }, [open, props]);
  const content = open ? props : lastOpen;
  return content && content.card ? (
    <TarotCardDetailContent
      {...content}
      card={content.card}
      visible={open}
      onClose={props.onClose}
      onOpenChangeComplete={(shown) => {
        if (!shown) setLastOpen(null);
      }}
    />
  ) : null;
}

function TarotCardDetailContent({
  card,
  deck,
  visible,
  cardStyle = "real",
  opener,
  onOpenChangeComplete,
  onClose,
  onOpenReading,
  onAskAi,
  draws = [],
  selectedIdx = 0,
  onSelectDraw,
  reading,
  view = {},
}: Omit<TarotCardDetailDrawerProps, "card"> & {
  card: TarotCardRecord;
  onOpenChangeComplete: (open: boolean) => void;
}) {
  const [personalDraft, setPersonalDraft] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string>("");
  const [chapter, setChapter] = useState<DetailChapter>("reading");
  const [artFailed, setArtFailed] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [stepDir, setStepDir] = useState<"prev" | "next" | "none">("none");
  const popupRef = useTarotPopupOrigin(opener);
  const bodyScrollRef = useRef<HTMLDivElement>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const isMobileSheet = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone);

  const hasSpreadNav = Array.isArray(draws) && draws.length > 1 && typeof onSelectDraw === "function";
  const safeDrawIdx = hasSpreadNav ? Math.min(Math.max(0, selectedIdx), draws.length - 1) : 0;
  const currentDrawItem = draws[safeDrawIdx];
  const isSameDraw = currentDrawItem?.card === card;
  const previewOrientation = isSameDraw ? drawOrientation(currentDrawItem) : undefined;
  const isReversed = isSameDraw && currentDrawItem?.isReversed === true;
  const isCrossed = isSameDraw && currentDrawItem?.crossed === true;

  const navStateRef = useRef({ safeDrawIdx, count: draws.length, onSelectDraw, previewOpen });
  navStateRef.current = { safeDrawIdx, count: draws.length, onSelectDraw, previewOpen };

  useEffect(() => {
    setPersonalDraft(null);
    setArtFailed(false);
    if (bodyScrollRef.current) bodyScrollRef.current.scrollTop = 0;
  }, [card.sid, card.id]);

  useEffect(() => {
    if (!visible) setPreviewOpen(false);
  }, [visible]);

  // 键盘 ← / → 切换同牌阵前后牌位（捕获阶段监听，输入框或大图灯箱打开时不抢占）
  useEffect(() => {
    if (!visible || !hasSpreadNav) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "TEXTAREA" || target.tagName === "INPUT" || target.isContentEditable)) {
        return;
      }
      const nav = navStateRef.current;
      if (nav.previewOpen || nav.count <= 1 || !nav.onSelectDraw) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "ArrowLeft") {
        setStepDir("prev");
        nav.onSelectDraw((nav.safeDrawIdx - 1 + nav.count) % nav.count);
      } else {
        setStepDir("next");
        nav.onSelectDraw((nav.safeDrawIdx + 1) % nav.count);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [visible, hasSpreadNav]);

  const isMajor = Boolean(isTrumpArcana(card.arcana));
  const isCourt = Boolean(card.court);
  const scaleRow = computeCardScaleRow(card, isMajor);
  const personalSaved = (personalMeaningOf(card.sid) as string) || "";
  const personal = personalDraft === null ? personalSaved : personalDraft;

  const nameCn = (displayNameCn(card, deck) as string) || nativeCardName(card);
  const rawDisplayTitle = displayName(card, deck) as string | undefined;
  const fullDisplayTitle =
    rawDisplayTitle && !/\bundefined\b/.test(rawDisplayTitle) ? rawDisplayTitle : nameCn;
  const rawArtUrl =
    cardStyle === "real" && deck?.id ? resolveTarotArtSrc(sourceCardArtUrl(deck.id, card)) : null;
  const shownArtUrl = rawArtUrl && !artFailed ? rawArtUrl : null;
  const positionLabel = currentDrawItem?.position?.label || `牌位 ${safeDrawIdx + 1}`;

  const handleStepDraw = (delta: number) => {
    if (!onSelectDraw || draws.length <= 1) return;
    setStepDir(delta < 0 ? "prev" : "next");
    onSelectDraw((safeDrawIdx + delta + draws.length) % draws.length);
  };

  const handleSave = () => {
    if (savePersonalMeaning(card.sid, personal)) {
      setPersonalDraft(null);
      setToastMsg("个人牌义已存本机");
    }
  };

  const handleClear = () => {
    if (savePersonalMeaning(card.sid, "")) {
      setPersonalDraft("");
      setToastMsg("已清除个人牌义");
    }
  };

  const handleHeroTouchStart = (event: React.TouchEvent) => {
    if (!hasSpreadNav || event.touches.length !== 1) return;
    swipeStartRef.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  };

  const handleHeroTouchEnd = (event: React.TouchEvent) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || !hasSpreadNav || event.changedTouches.length !== 1) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      handleStepDraw(dx < 0 ? 1 : -1);
    }
  };

  const handleAskThisCard = onAskAi
    ? () => {
        const orientPart = previewOrientation ? `（${previewOrientation}）` : "";
        const posPart = isSameDraw ? `在当前牌阵「${positionLabel}」位置中的` : "";
        onClose();
        onAskAi(
          `请深入解读${posPart}「${nameCn}${orientPart}」的核心象征、对所问之事的具体启示，以及可执行的近期行动建议。`,
        );
      }
    : undefined;

  const showReading = chapter === "reading" || chapter === "all";
  const showEsoteric = chapter === "esoteric" || chapter === "all";
  const showGuidance = chapter === "guidance" || chapter === "all";
  const showNotes = chapter === "notes" || chapter === "all";

  return (
    <OverlayDialog
      open={visible}
      popupRef={popupRef}
      finalFocus={opener}
      onOpenChangeComplete={onOpenChangeComplete}
      label="单卡全景详情"
      className="tarot-card-detail-drawer"
      backdropClassName="tarot-card-detail-overlay"
      onClose={onClose}
    >
      <div className="tarot-detail-split-layout">
        <TarotCardDetailGallery
          card={card}
          deck={deck}
          nameCn={nameCn}
          fullDisplayTitle={fullDisplayTitle}
          shownArtUrl={shownArtUrl}
          artFailed={artFailed}
          stepDir={stepDir}
          previewOrientation={previewOrientation}
          isReversed={isReversed}
          isCrossed={isCrossed}
          dignity={reading?.dignity}
          scaleRow={scaleRow}
          hasSpreadNav={hasSpreadNav}
          isMobileSheet={isMobileSheet}
          safeDrawIdx={safeDrawIdx}
          drawsLength={draws.length}
          positionLabel={positionLabel}
          onArtFailed={() => setArtFailed(true)}
          onPreviewOpenChange={setPreviewOpen}
          onClose={onClose}
          onAskThisCard={handleAskThisCard}
          onStepDraw={handleStepDraw}
          onTouchStart={handleHeroTouchStart}
          onTouchEnd={handleHeroTouchEnd}
        />

        <div className="tarot-detail-codex">
          <header className="tarot-card-detail-header">
            <div className="tarot-detail-codex-head-left">
              <span className="tarot-detail-codex-eyebrow">
                {hasSpreadNav
                  ? `第 ${safeDrawIdx + 1}/${draws.length} 牌 · ${positionLabel}${
                      previewOrientation ? `（${previewOrientation}）` : ""
                    }`
                  : deck?.title || "单卡全景典籍"}
              </span>
              <h3 className="tarot-detail-codex-heading">{nameCn}</h3>
            </div>
            {!isMobileSheet ? (
              <ShadcnButton
                variant="ghost"
                size="icon-sm"
                type="button"
                className="tarot-card-detail-close-btn xy-ios-close-orb size-8 rounded-full border border-xy-border/65 bg-xy-text/[0.08] text-xy-text-secondary hover:bg-xy-text/[0.14] hover:text-xy-text"
                onClick={onClose}
                aria-label="关闭详情面板"
              >
                <X size={16} aria-hidden="true" />
              </ShadcnButton>
            ) : null}
          </header>

          <div className="tarot-drawer-section-tabs">
            <TabNavigation
              variant="segmented"
              shape="rounded"
              aria-label="单卡详情章节切换"
              value={chapter}
              onValueChange={(next) => {
                setChapter(next);
                if (bodyScrollRef.current) bodyScrollRef.current.scrollTop = 0;
              }}
              items={CHAPTERS.map((item) => ({ value: item.id, label: item.label }))}
            />
          </div>

          <div ref={bodyScrollRef} className="tarot-card-detail-body">
            <div
              key={`${card.sid || card.id}-${chapter}`}
              className="tarot-detail-body-flow"
              data-step-dir={stepDir}
            >
              {showReading ? (
                <TarotDetailReadingSection
                  card={card}
                  isMajor={isMajor}
                  reading={reading}
                  onOpenReading={onOpenReading}
                />
              ) : null}
              {showEsoteric ? (
                <TarotDetailEsotericSection
                  card={card}
                  deck={deck}
                  isMajor={isMajor}
                  isCourt={isCourt}
                  view={view}
                  scaleRow={scaleRow}
                />
              ) : null}
              {showGuidance ? <TarotDetailGuidanceSection card={card} /> : null}
              {showNotes ? (
                <TarotDetailNotesSection
                  card={card}
                  personal={personal}
                  personalSaved={personalSaved}
                  toastMsg={toastMsg}
                  onPersonalChange={setPersonalDraft}
                  onSave={handleSave}
                  onClear={handleClear}
                  onConsumeToast={() => setToastMsg("")}
                />
              ) : null}
            </div>
          </div>

          {hasSpreadNav && isMobileSheet ? (
            <footer className="tarot-drawer-mobile-footer" role="navigation" aria-label="同牌阵卡牌切换">
              <ShadcnButton variant="outline" size="sm" type="button" onClick={() => handleStepDraw(-1)}>
                <ChevronLeft size={14} aria-hidden="true" />
                <span>上一牌位</span>
              </ShadcnButton>
              <span className="tarot-drawer-mobile-counter">
                {`第 ${safeDrawIdx + 1}/${draws.length} 牌`}
              </span>
              <ShadcnButton variant="outline" size="sm" type="button" onClick={() => handleStepDraw(1)}>
                <span>下一牌位</span>
                <ChevronRight size={14} aria-hidden="true" />
              </ShadcnButton>
            </footer>
          ) : null}
        </div>
      </div>
    </OverlayDialog>
  );
}

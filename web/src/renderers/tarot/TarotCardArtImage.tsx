import React, { useEffect, useState } from "react";
import { resolveTarotArtSrc } from "./starqueCardArt";
import { TarotVectorCardFace } from "./TarotVectorCardFace";
import type { TarotCardRecord } from "./tarotTypes";

export interface TarotCardArtImageProps {
  card: TarotCardRecord;
  deckId?: string;
  artUrl: string | null;
  alt?: string;
  isReversed?: boolean;
  compact?: boolean;
  imgClassName?: string;
  loading?: "lazy" | "eager";
  decoding?: "async" | "sync" | "auto";
  onLoadError?: () => void;
}

/**
 * Resilient card artwork renderer:
 * - Resolves bundled public-domain artwork safely across nested Browser History routes
 * - Seamlessly falls back to bespoke esoteric vector card face on load failure
 *   so no broken `<img>` placeholder ever appears anywhere in Tarot Studio.
 */
export function TarotCardArtImage({
  card,
  deckId,
  artUrl,
  alt = "",
  isReversed = false,
  compact = false,
  imgClassName,
  loading = "lazy",
  decoding = "async",
  onLoadError,
}: TarotCardArtImageProps) {
  const resolvedSrc = resolveTarotArtSrc(artUrl);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    setFailedSrc(null);
  }, [resolvedSrc, deckId, card?.sid]);

  const canShowImg = Boolean(resolvedSrc && failedSrc !== resolvedSrc);
  if (!canShowImg) {
    return (
      <TarotVectorCardFace
        card={card}
        deckId={deckId}
        isReversed={isReversed}
        compact={compact}
      />
    );
  }

  const classes = [imgClassName, isReversed ? "is-reversed" : ""].filter(Boolean).join(" ") || undefined;

  return (
    <img
      src={resolvedSrc!}
      alt={alt}
      className={classes}
      loading={loading}
      decoding={decoding}
      draggable={false}
      onError={() => {
        setFailedSrc(resolvedSrc);
        onLoadError?.();
      }}
    />
  );
}

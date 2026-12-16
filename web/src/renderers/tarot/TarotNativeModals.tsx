import React from "react";
import { CityPickerModal } from "../../components/CityPickerModal";
import { parseCoordinateDegrees } from "../../platform/coordinateDegrees";
import { correspondenceView } from "./engine/cardSchema.js";
import { TarotCardDetailDrawer } from "./TarotCardDetailDrawer";
import { TarotDeckSpreadPicker } from "./TarotDeckSpreadPicker";
import type { NativeTarotContext } from "./starqueNativeArchive";
import type { NativeStarqueResult, SourceDeck, StarqueSettings } from "./starqueNativeContract";
import type { TarotCardRecord, TarotDraw } from "./tarotTypes";

export interface TarotNativeModalsProps {
  visualPicker: { open: boolean; tab: "spreads" | "decks" };
  onCloseVisualPicker: () => void;
  deck: SourceDeck;
  sourceSpread: string;
  onSelectDeck: (deckId: string) => void;
  onSelectSpread: (spreadId: string) => void;
  pickerOpen: boolean;
  onCancelCityPicker: () => void;
  castTime: string;
  coords: string;
  geo: { lat: string; lon: string };
  zone: string;
  draftPlace: () => NativeTarotContext;
  onCommitPlace: (next: NativeTarotContext) => void;
  detailCard: TarotCardRecord | null;
  detailOpener: React.RefObject<HTMLElement | null>;
  effectiveCardStyle: "symbol" | "real";
  onCloseDetail: () => void;
  onOpenReading: () => void;
  onAskAi: (prompt: string) => void;
  result: NativeStarqueResult | null;
  settings: StarqueSettings;
  drawsList: TarotDraw[];
  selectedIdx: number;
  onSelectDraw: (idx: number) => void;
}

export function TarotNativeModals({
  visualPicker,
  onCloseVisualPicker,
  deck,
  sourceSpread,
  onSelectDeck,
  onSelectSpread,
  pickerOpen,
  onCancelCityPicker,
  castTime,
  coords,
  geo,
  zone,
  draftPlace,
  onCommitPlace,
  detailCard,
  detailOpener,
  effectiveCardStyle,
  onCloseDetail,
  onOpenReading,
  onAskAi,
  result,
  settings,
  drawsList,
  selectedIdx,
  onSelectDraw,
}: TarotNativeModalsProps) {
  const detailDraw = result?.reading.draws?.[selectedIdx];
  const detailRow = result?.displayRows?.[selectedIdx];
  const detailDisplay = detailRow?.cardId === detailDraw?.cardId ? detailRow : undefined;

  return (
    <>
      <TarotDeckSpreadPicker
        open={visualPicker.open}
        initialTab={visualPicker.tab}
        deck={deck}
        spreadId={sourceSpread}
        onSelectDeck={onSelectDeck}
        onSelectSpread={onSelectSpread}
        onClose={onCloseVisualPicker}
      />

      <CityPickerModal
        staged
        isOpen={pickerOpen}
        resetOnReopen
        applySelectedZone
        timeZoneDate={castTime.split(" ")[0]}
        initialCityName={coords || "当前坐标"}
        initialLatitude={parseCoordinateDegrees(geo.lat, "latitude")}
        initialLongitude={parseCoordinateDegrees(geo.lon, "longitude")}
        initialZone={zone || undefined}
        onCancel={onCancelCityPicker}
        onConfirm={(location) => {
          onCancelCityPicker();
          onCommitPlace({
            ...draftPlace(),
            lat: String(location.latitude),
            lon: String(location.longitude),
            zone: location.zone,
            cityName: location.fullName || location.city,
          });
        }}
      />

      <TarotCardDetailDrawer
        card={detailCard}
        opener={detailOpener}
        deck={deck}
        cardStyle={effectiveCardStyle}
        visible={Boolean(detailCard)}
        onClose={onCloseDetail}
        onOpenReading={onOpenReading}
        onAskAi={onAskAi}
        reading={
          detailDraw?.card === detailCard
            ? {
                positionMeaning: detailDraw?.position?.meaning,
                meaning: detailDisplay?.meaning,
                correspondence: settings.showCorrespondences ? detailDisplay?.correspondence : undefined,
                dignity: detailDraw?.dignity?.strength,
              }
            : undefined
        }
        draws={drawsList}
        selectedIdx={selectedIdx}
        onSelectDraw={onSelectDraw}
        view={correspondenceView(deck, settings, deck.caps)}
      />
    </>
  );
}

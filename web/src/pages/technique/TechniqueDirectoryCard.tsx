import { Button } from "@/components/ui/button";
import { Compass, Star } from "lucide-react";
import { useId, useMemo, useRef, type MouseEvent } from "react";
import { IosContextMenuCard, type IosContextMenuAction } from "../../components/motion/IosContextMenuCard";
import { TechniqueCardSubtabs } from "../../components/TechniqueCardSubtabs";
import { Icon } from "../../design/icons";
import { armSharedMorphOrigin } from "../../design/sharedElementMorph";
import type { TechniqueDirectoryEntry } from "../../design/techniqueDirectory";
import { haptic } from "../../mobile/mobileHaptics";
import { prefetchTechniqueWorkspace } from "../../routes/routePrefetch";

export type SelectDirectoryTarget = (menu: string, subtab?: string, view?: string) => void;

const FAMILY_SUBTAB_PREVIEW_COUNT = 4;

export interface TechniqueDirectoryCardProps {
  entry: TechniqueDirectoryEntry;
  current: boolean;
  subtabId?: string;
  query: string;
  searching?: boolean;
  pinned?: boolean;
  onTogglePin?: () => void;
  onSelectTechnique: (kind: string) => void;
  onSelectTarget: SelectDirectoryTarget;
}

export function TechniqueDirectoryCard({
  entry,
  current,
  subtabId,
  query,
  searching = false,
  pinned,
  onTogglePin,
  onSelectTechnique,
  onSelectTarget,
}: TechniqueDirectoryCardProps) {
  const { kind, label, menu, description } = entry;
  const titleId = useId();
  const cardRef = useRef<HTMLElement>(null);
  const isFamily = Boolean(menu?.subtabs?.length);

  const launch = () => {
    haptic("selection");
    armSharedMorphOrigin(cardRef.current, ".xy-studio-stage-col");
    if (menu) onSelectTarget(menu.id);
    else onSelectTechnique(kind);
  };

  const warm = () => {
    const firstTab = menu?.subtabs?.[0];
    const targetKind = firstTab?.kind ?? menu?.kind ?? kind;
    const targetVariant = firstTab?.variant ?? (targetKind === "zeri" ? firstTab?.id : undefined);
    prefetchTechniqueWorkspace(targetKind, targetVariant, menu?.id);
  };

  const handleCardClick = (event: MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a, input")) return;
    launch();
  };

  const contextActions = useMemo<IosContextMenuAction[]>(() => {
    const list: IosContextMenuAction[] = [
      {
        id: "open",
        label: "进入排盘",
        icon: <Compass className="size-4" />,
        onSelect: launch,
      },
    ];
    if (onTogglePin) {
      list.push({
        id: "pin",
        label: pinned ? "取消置顶常用" : "置顶到常用",
        icon: <Star className="size-4" fill={pinned ? "currentColor" : "none"} />,
        onSelect: onTogglePin,
      });
    }
    return list;
  }, [pinned, onTogglePin]);

  return (
    <div
      className="catalog-tile-slot"
      data-catalog-entry={entry.id}
      data-catalog-family={isFamily || undefined}
    >
      <IosContextMenuCard
        title={label}
        subtitle={entry.plainSummary || description}
        actions={contextActions}
      >
      <article
        ref={cardRef}
        className="xy-ios-glass-card xy-ts-card is-directory mobile-technique-card xy-technique-card"
        data-active={current || undefined}
        onClick={handleCardClick}
        onPointerEnter={warm}
      >
        <div className="xy-wx-card-head">
          <Button
            unstyled
            type="button"
            data-slot="card-trigger"
            className={`mobile-vertical-technique-tile ${current ? "selected" : ""}`}
            onClick={launch}
            onFocus={warm}
            onPointerDown={warm}
            onTouchStart={warm}
            aria-current={current ? "true" : undefined}
            aria-labelledby={titleId}
            aria-description={description}
          >
            <span className={`xy-ts-icon-badge xy-technique-card-icon${current ? " is-active" : ""}`}>
              <Icon name={entry.menu?.icon ?? "sparkle"} size={17} className="tile-glyph" />
            </span>
            <span className="tile-name-label min-w-0 flex-auto" id={titleId}>{label}</span>
          </Button>
          <span className="xy-wx-card-meta">
            {isFamily ? (
              <span className="xy-wx-family-count" aria-hidden="true">{menu!.subtabs!.length} 项</span>
            ) : null}
            {onTogglePin && (
              <button
                type="button"
                className={`xy-wx-card-pin-btn${pinned ? " is-pinned" : ""}`}
                aria-label={pinned ? `取消置顶${label}` : `置顶${label}`}
                aria-pressed={Boolean(pinned)}
                title={pinned ? "取消置顶" : "置顶到常用"}
                onClick={() => {
                  haptic("light");
                  onTogglePin();
                }}
              >
                <Star className="size-3.5" fill={pinned ? "currentColor" : "none"} aria-hidden="true" />
              </button>
            )}
            <Icon name="chevron" size={14} className="catalog-tile-chevron" aria-hidden="true" />
          </span>
        </div>
        {entry.plainSummary ? <p className="xy-wx-card-summary">{entry.plainSummary}</p> : null}
        {menu?.subtabs ? (
          <TechniqueCardSubtabs
            label={label}
            tabs={menu.subtabs}
            query={query}
            searching={searching}
            maxVisible={FAMILY_SUBTAB_PREVIEW_COUNT}
            isCurrent={(tab) => current && tab.id === subtabId}
            onSelect={(id, view) => (view ? onSelectTarget(menu.id, id, view) : onSelectTarget(menu.id, id))}
          />
        ) : null}
      </article>
      </IosContextMenuCard>
    </div>
  );
}

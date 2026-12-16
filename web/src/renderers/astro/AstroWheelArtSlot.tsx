import React from "react";
import { Button } from "../../components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "../../components/ui/popover";
import { ASTRO_GLYPHS } from "./astroConstants";
import { hasPlanetGlyph, PlanetIcon } from "../../components/shared/PlanetIcon";
import { MotionIcon } from "../../components/shared/AspectIcon";
import { AstroMsg } from "./astroClassicalBridge";
import { pointLabel, type WheelArtPoint } from "./astroWheelArtGeometry";

export function HousePointList({
  houseNumber,
  signName,
  points,
  hiddenCount,
  onSelectObject,
}: {
  houseNumber: number;
  signName: string;
  points: WheelArtPoint[];
  hiddenCount: number;
  onSelectObject?: (obj: WheelArtPoint, trigger: HTMLElement) => unknown;
}) {
  const trigger = React.useRef<HTMLButtonElement>(null);
  const transferredFocus = React.useRef(false);
  const [open, setOpen] = React.useState(false);
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) transferredFocus.current = false;
        setOpen(next);
      }}
    >
      <PopoverTrigger
        ref={trigger}
        render={<Button variant="ghost" size="xs" />}
        className="wheelart-more-points"
        aria-label={`第${houseNumber}宫：查看全部${points.length}颗星体`}
      >
        +{hiddenCount}
      </PopoverTrigger>
      <PopoverContent
        className="max-h-[min(45dvh,24rem)] w-52 overflow-y-auto"
        finalFocus={() => (transferredFocus.current ? false : trigger.current)}
      >
        <PopoverTitle>
          第{houseNumber}宫 · {signName}座
        </PopoverTitle>
        <ul className="m-0 list-none space-y-0.5 p-0">
          {points.map((point, index) => (
            <li key={`${point.id}-${index}`}>
              {onSelectObject ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="field"
                  className="w-full justify-start px-2 text-left tabular-nums"
                  onClick={(event) => {
                    transferredFocus.current =
                      onSelectObject(point, trigger.current ?? event.currentTarget) === true;
                    setOpen(false);
                  }}
                >
                  {pointLabel(point)}
                </Button>
              ) : (
                <span className="block px-2 py-1 tabular-nums">{pointLabel(point)}</span>
              )}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

export function WheelArtObjectItem({
  obj,
  referenceAppearance,
  showDegrees,
  selectedId,
  onSelectObject,
  onPlanetHover,
  onPlanetMove,
  onPlanetLeave,
  onPlanetClick,
}: {
  obj: WheelArtPoint;
  referenceAppearance: boolean;
  showDegrees: boolean;
  selectedId?: string | null;
  onSelectObject?: (obj: WheelArtPoint, trigger: HTMLElement) => unknown;
  onPlanetHover?: (planetId: string, e: React.MouseEvent) => void;
  onPlanetMove?: (e: React.MouseEvent) => void;
  onPlanetLeave?: () => void;
  onPlanetClick?: (planetId: string, e: React.MouseEvent) => void;
}) {
  const label = pointLabel(obj);
  const pointAction = onSelectObject
    ? {
        role: "button" as const,
        tabIndex: 0,
        "aria-label": label,
        "aria-pressed": selectedId === obj.id,
        "data-wheelart-point": obj.id,
        onClick: (event: React.MouseEvent<HTMLElement>) => onSelectObject(obj, event.currentTarget),
        onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onSelectObject(obj, event.currentTarget);
          }
        },
      }
    : undefined;

  if (referenceAppearance) {
    const glyph = AstroMsg[obj.id] || "";
    const useVec = hasPlanetGlyph(obj.id);
    return (
      <span className={`wheelart-obj-item ${obj.isAngle ? "is-angle" : ""}`} title={label} {...pointAction}>
        <span className={`wheelart-obj-glyph${!useVec && glyph ? " is-glyph" : ""}`}>
          {useVec ? <PlanetIcon planet={obj.id} size="1em" /> : glyph || String(obj.zh).slice(0, 2)}
        </span>
        <span className="wheelart-obj-degree">
          {obj.deg}°{String(obj.min).padStart(2, "0")}′
        </span>
        {obj.isRetrograde && (
          <span className="wheelart-obj-retro">
            <MotionIcon motion="retrograde" size="0.9em" />
          </span>
        )}
      </span>
    );
  }

  const glyph = obj.isAngle ? "" : ASTRO_GLYPHS.planets[obj.id];
  const useVec = !obj.isAngle && hasPlanetGlyph(obj.id);
  const contents = (
    <>
      <span className={`wheelart-obj-glyph${!useVec && glyph ? " is-glyph" : ""}`}>
        {useVec ? (
          <PlanetIcon planet={obj.id} size="1em" />
        ) : (
          glyph || (obj.isAngle ? (obj.id === "Desc" ? "DSC" : obj.id.toUpperCase()) : obj.zh.slice(0, 2))
        )}
      </span>
      {showDegrees && (
        <span className="wheelart-obj-degree">
          {obj.deg}°<span className="wheelart-point-minute">{String(obj.min).padStart(2, "0")}′</span>
        </span>
      )}
      {obj.isRetrograde && (
        <span className="wheelart-obj-retro" aria-hidden="true">
          <MotionIcon motion="retrograde" size="0.9em" />
        </span>
      )}
    </>
  );
  const className = `wheelart-obj-item${obj.isAngle ? " is-angle" : ""}`;
  const hoverHandlers = {
    "data-touch-tooltip-trigger": "true",
    onMouseEnter: (event: React.MouseEvent) => onPlanetHover?.(obj.id, event),
    onMouseMove: onPlanetMove,
    onMouseLeave: onPlanetLeave,
  };
  return onSelectObject ? (
    <Button
      variant="ghost"
      size="xs"
      type="button"
      className={className}
      title={label}
      aria-label={label}
      aria-pressed={selectedId === obj.id}
      data-wheelart-point={obj.id}
      onClick={(event) => {
        if (!onSelectObject(obj, event.currentTarget)) onPlanetClick?.(obj.id, event);
      }}
      {...hoverHandlers}
    >
      {contents}
    </Button>
  ) : (
    <span className={className} title={label} onClick={(event) => onPlanetClick?.(obj.id, event)} {...hoverHandlers}>
      {contents}
    </span>
  );
}

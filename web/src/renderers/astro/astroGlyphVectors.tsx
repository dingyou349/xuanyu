import { ZodiacSvgIcon } from "../../components/shared/ZodiacIcon";
import { hasPlanetGlyph, PlanetSvgIcon } from "../../components/shared/PlanetIcon";
import { AspectSvgIcon, MotionSvgIcon } from "../../components/shared/AspectIcon";

/**
 * Horological astrolabe wheel vector glyph adapters.
 * All zodiac signs, celestial bodies (37), aspects (13), and motion states (3)
 * now delegate directly to the global bespoke Horological Engraved vector system.
 */
export function hasPlanetVectorGlyph(id: string): boolean {
  return hasPlanetGlyph(id);
}

export function AstrolabeSignGlyph({
  signId,
  x,
  y,
  size = 22,
  color,
  strokeWidth: _strokeWidth,
  rotation = 0,
}: {
  signId: string;
  x: number;
  y: number;
  size?: number;
  color: string;
  strokeWidth?: number;
  rotation?: number;
}) {
  return (
    <ZodiacSvgIcon
      sign={signId}
      x={x}
      y={y}
      size={size}
      color={color}
      rotation={rotation}
      pointerEvents="none"
    />
  );
}

export function AstrolabePlanetGlyph({
  planetId,
  x,
  y,
  size = 24,
  color,
  strokeWidth: _strokeWidth,
}: {
  planetId: string;
  x: number;
  y: number;
  size?: number;
  color: string;
  strokeWidth?: number;
}) {
  return (
    <PlanetSvgIcon
      planet={planetId}
      x={x}
      y={y}
      size={size}
      color={color}
      pointerEvents="none"
    />
  );
}

export function AstrolabeAspectGlyph({
  degree,
  x,
  y,
  size = 13,
  color,
  strokeWidth: _strokeWidth,
}: {
  degree: number;
  x: number;
  y: number;
  size?: number;
  color: string;
  strokeWidth?: number;
}) {
  return (
    <AspectSvgIcon
      aspect={degree}
      x={x}
      y={y}
      size={size}
      color={color}
      pointerEvents="none"
    />
  );
}

export function AstrolabeRetroGlyph({
  x,
  y,
  size = 11,
  color,
  strokeWidth: _strokeWidth,
}: {
  x: number;
  y: number;
  size?: number;
  color: string;
  strokeWidth?: number;
}) {
  return (
    <MotionSvgIcon
      motion="retrograde"
      x={x}
      y={y}
      size={size}
      color={color}
      pointerEvents="none"
    />
  );
}

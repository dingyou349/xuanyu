import { Icon } from "@/design/icons";
import {
  AspectIcon,
  ElementIcon,
  MoonPhaseIcon,
  PlanetIcon,
  ZodiacIcon,
} from "../components/shared";

export function renderDirectionTechniqueIcon(key: string, size = 18) {
  const minor = Math.max(14, size - 1);
  switch (key) {
    case "lunationphase":
      return <MoonPhaseIcon elongation={270} size={size} />;
    case "prenatalsyzygy":
      return <MoonPhaseIcon elongation={0} size={size} />;
    case "solararc":
      return <PlanetIcon planet="Sun" size={size} />;
    case "solarreturn":
      return <PlanetIcon planet="Sun" variant="medallion" size={size} />;
    case "lunarreturn":
      return <PlanetIcon planet="Moon" variant="medallion" size={size} />;
    case "planetaryarc":
      return <PlanetIcon planet="Saturn" size={size} />;
    case "extrareturns":
      return <PlanetIcon planet="Jupiter" size={size} />;
    case "zodialrelease":
      return <PlanetIcon planet="Pars Fortuna" size={size} />;
    case "triplicityrulers":
      return <ElementIcon element="fire" size={minor} />;
    case "jaynesprog":
      return <AspectIcon aspect="parallel" size={minor} />;
    case "keypoints":
      return <AspectIcon aspect={60} size={minor} />;
    case "vedicprog":
      return <PlanetIcon planet="North Node" size={size} />;
    case "primarydirsphere":
      return <Icon name="celestialSphere" size={size} />;
    case "primarydirchart":
    case "bezzafigure":
    case "michon":
      return <Icon name="technique" size={size} />;
    case "primarydirect":
      return <PlanetIcon planet="Ascendant" size={size} />;
    case "distributions":
      return <PlanetIcon planet="Midheaven" size={size} />;
    case "agepoint":
      return <Icon name="location" size={size} />;
    case "progressions":
    case "firdaria":
    case "neroman":
    case "timelords":
    case "planetaryages":
      return <Icon name="clock" size={size} />;
    case "ephemeris":
      return <Icon name="scrollTools" size={size} />;
    case "returntimeline":
      return <Icon name="calendar" size={size} />;
    case "profection":
    case "jayprofection":
      return <ZodiacIcon sign="Aries" size={minor} />;
    case "givenyear":
      return <Icon name="planetariumDome" size={size} />;
    default:
      return <ElementIcon element="spirit" size={minor} />;
  }
}

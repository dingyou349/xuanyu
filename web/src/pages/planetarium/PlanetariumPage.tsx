import { PlanetariumMain } from "../../planetarium/PlanetariumMain";
import type { PlanetariumChartParams, PlanetariumFields } from "../../planetarium/planetariumTypes";
import type { UserProfile } from "../../profile/profileManager";

export interface PlanetariumPageProps {
  theme: string;
  activeProfile: UserProfile;
  onBack: () => void;
}

/**
 * Standalone planetarium route (`#planetarium`).
 *
 * The 3D sky used to be reachable only as a `planetarium` chart result; the
 * original 30-menu entry points at a page, so give it a real, responsive host.
 */
export function PlanetariumPage({ theme, activeProfile }: PlanetariumPageProps) {
  const chartParams: PlanetariumChartParams = {
    date: activeProfile.date,
    time: activeProfile.time,
    zone: activeProfile.zone,
    latitude: activeProfile.latitude,
    longitude: activeProfile.longitude,
    cityName: activeProfile.cityName,
    place: activeProfile.cityName,
  };
  const fields: PlanetariumFields = {
    date: { value: activeProfile.date },
    time: { value: activeProfile.time },
    zone: { value: activeProfile.zone },
    lat: { value: activeProfile.latitude },
    lon: { value: activeProfile.longitude },
    pos: { value: activeProfile.cityName ?? null },
  };

  return (
    <div className="xy-page xy-page-wide xy-planetarium-page">
      <h1 className="xy-sr-only">天文馆</h1>
      <section className="xy-planetarium-stage" aria-label="实时天象舞台">
        <PlanetariumMain
          active
          height="100%"
          chartParams={chartParams}
          fields={fields}
          theme={theme}
        />
      </section>
    </div>
  );
}

import type { ComponentType } from 'react';
import { resultWorkspace } from '../components/workbench/resultWorkspace';

const preloaders = new Map<string, () => Promise<unknown>>();

function panel<Props extends object>(keys: string[], load: () => Promise<ComponentType<Props>>) {
  const { Component, preload } = resultWorkspace(load);
  for (const key of keys) preloaders.set(key, preload);
  return Component;
}

// Keep the preload and the actual selection on the same responsive renderer.
export async function preloadDirectionTechnique(tab: string, desktop: boolean, compact: boolean) {
  const key = !desktop && (tab === 'progressions' || tab === 'vedicprog' || tab === 'ephemeris')
    ? `${tab}.mobile` : tab;
  const extra = tab === 'returntimeline' && compact ? preloaders.get('returntimeline.extra') : undefined;
  await Promise.all([preloaders.get(key)?.(), extra?.()]);
}

export const AstroPrimaryDirectionTable = panel(['primarydirect'], () => import('./AstroPrimaryDirectionTable').then(module => module.AstroPrimaryDirectionTable));
export const AstroGivenYearOriginalPanel = panel(['givenyear'], () => import('./AstroGivenYearOriginalPanel').then(module => module.AstroGivenYearOriginalPanel));
export const AstroSolarArcOriginalPanel = panel(['solararc'], () => import('./AstroSolarArcOriginalPanel').then(module => module.AstroSolarArcOriginalPanel));
export const AstroLunationPhasePanel = panel(['lunationphase'], () => import('./AstroLunationPhasePanel').then(module => module.AstroLunationPhasePanel));
export const AstroDecennialsOriginalPanel = panel(['decennials'], () => import('./AstroDecennialsOriginalPanel').then(module => module.AstroDecennialsOriginalPanel));
export const AstroPrenatalSyzygyOriginalPanel = panel(['prenatalsyzygy'], () => import('./AstroPredictiveOriginalPanels').then(module => module.AstroPrenatalSyzygyOriginalPanel));
export const AstroExtraReturnsOriginalPanel = panel(['extrareturns'], () => import('./AstroPredictiveOriginalPanels').then(module => module.AstroExtraReturnsOriginalPanel));
export const AstroTriplicityOriginalPanel = panel(['triplicityrulers'], () => import('./AstroClassicalTimeLordsOriginalPanels').then(module => module.AstroTriplicityOriginalPanel));
export const AstroBalbillusOriginalPanel = panel(['balbillus'], () => import('./AstroClassicalTimeLordsOriginalPanels').then(module => module.AstroBalbillusOriginalPanel));
export const AstroYearSystem129OriginalPanel = panel(['yearsystem129'], () => import('./AstroYearSystem129OriginalPanel').then(module => module.AstroYearSystem129OriginalPanel));
export const AstroDeclinationOriginalPanel = panel(['jaynesprog'], () => import('./AstroDeclinationOriginalPanel').then(module => module.AstroDeclinationOriginalPanel));
export const AstroMichonPanel = panel(['michon'], () => import('./AstroMichonPanel').then(module => module.AstroMichonPanel));
export const AstroTimeLordsPanel = panel(['timelords'], () => import('./AstroTimeLordsPanel').then(module => module.AstroTimeLordsPanel));
export const AstroDirectedFiguresPanel = panel(['neroman','bezzafigure','jayprofection'], () => import('./AstroDirectedFiguresPanel').then(module => module.AstroDirectedFiguresPanel));
export const AstroAgePointOriginalPanel = panel(['agepoint'], () => import('./AstroAgePointOriginalPanel').then(module => module.AstroAgePointOriginalPanel));
export const AstroPlanetaryAgesOriginalPanel = panel(['planetaryages'], () => import('./AstroClassicalDerivedOriginalPanels').then(module => module.AstroPlanetaryAgesOriginalPanel));
export const AstroKeypointsOriginalPanel = panel(['keypoints'], () => import('./AstroClassicalDerivedOriginalPanels').then(module => module.AstroKeypointsOriginalPanel));
export const AstroProfectionOriginalPanel = panel(['profection'], () => import('./AstroClassicalDerivedOriginalPanels').then(module => module.AstroProfectionOriginalPanel));
export const AstroPersianOriginalPanel = panel(['persiandirected'], () => import('./AstroPersianOriginalPanel').then(module => module.AstroPersianOriginalPanel));
export const AstroSiderealProgressionPanel = panel(['vedicprog.mobile'], () => import('./AstroSiderealProgressionPanel').then(module => module.AstroSiderealProgressionPanel));
export const AstroUnifiedProgressionPanel = panel(['vedicprog'], () => import('./AstroUnifiedProgressionPanel').then(module => module.AstroUnifiedProgressionPanel));
export const DesktopProgressionPanel = panel(['progressions'], () => import('./AstroUnifiedProgressionPanel').then(module => module.SecondaryProgressionPanel));
export const AstroReturnTimelineOriginalPanel = panel(['returntimeline'], () => import('./AstroReturnTimelineOriginalPanel').then(module => module.AstroReturnTimelineOriginalPanel));
export const AstroEphemerisOriginalPanel = panel(['ephemeris'], () => import('./AstroEphemerisOriginalPanel').then(module => module.AstroEphemerisOriginalPanel));
export const AstroMobileEphemerisPanel = panel(['ephemeris.mobile'], () => import('./AstroMobileEphemerisPanel').then(module => module.AstroMobileEphemerisPanel));
export const AstroTermDistributionsPanel = panel(['distributions'], () => import('./AstroTermDistributionsPanel').then(module => module.AstroTermDistributionsPanel));
export const AstroPlanetaryArcNativePanel = panel(['planetaryarc'], () => import('./AstroPlanetaryArcNativePanel').then(module => module.AstroPlanetaryArcNativePanel));
export const AstroSolarLunarReturnOriginalPanel = panel(['solarreturn','lunarreturn'], () => import('./AstroSolarLunarReturnOriginalPanel').then(module => module.AstroSolarLunarReturnOriginalPanel));
export const SecondaryProgressionPanel = panel(['progressions.mobile'], () => import('./panels/progressionPanels').then(module => module.SecondaryProgressionPanel));
export const ReturnTimelinePanel = panel(['returntimeline.extra'], () => import('./panels/ephemerisReturnPanels').then(module => module.ReturnTimelinePanel));
export const PrimaryDirChartPanel = panel(['primarydirchart'], () => import('./AstroPrimarySkyOriginalPanels').then(module => module.PrimaryDirChartPanel));
export const PrimaryDirSpherePanel = panel(['primarydirsphere'], () => import('./AstroPrimarySkyOriginalPanels').then(module => module.PrimaryDirSpherePanel));
export const WesternTimeLordsPanel = panel(['firdaria'], () => import('../components/result/WesternTimeLordsPanel').then(module => module.WesternTimeLordsPanel));
export const AstroZodiacalReleaseOriginalPanel = panel(['zodialrelease'], () => import('./AstroZodiacalReleaseOriginalPanel').then(module => module.AstroZodiacalReleaseOriginalPanel));

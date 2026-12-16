export interface IndiaSelectOption {
  value: string | number;
  label: string;
  shortLabel?: string;
  group?: string;
  desc?: string;
}

/** 印度占星默认星曜集合（独立于西洋占星 xuanyu.astro.visibleStars，避免西占隐藏星体暗中影响印占）。 */
export const VEDIC_DEFAULT_OBJECTS: readonly string[] = [
  "Sun",
  "Moon",
  "Mercury",
  "Venus",
  "Mars",
  "Jupiter",
  "Saturn",
  "North Node",
  "South Node",
  "Pars Fortuna",
  "Asc",
  "MC",
];

/** 印度占星默认虚点集合。 */
export const VEDIC_DEFAULT_LOTS: readonly string[] = [];

export const INDIA_AYANAMSA_OPTIONS: IndiaSelectOption[] = [
  { value: "fagan_bradley", label: "Fagan / Bradley" },
  { value: "lahiri", label: "Lahiri / Chitrapaksha" },
  { value: "deluce", label: "De Luce" },
  { value: "raman", label: "B.V. Raman" },
  { value: "ushashashi", label: "Usha / Shashi" },
  { value: "krishnamurti", label: "Krishnamurti (KP)" },
  { value: "djwhal_khul", label: "Djwhal Khul" },
  { value: "yukteshwar", label: "Sri Yukteshwar" },
  { value: "jn_bhasin", label: "J.N. Bhasin" },
  { value: "babyl_kugler1", label: "Babylonian Kugler 1" },
  { value: "babyl_kugler2", label: "Babylonian Kugler 2" },
  { value: "babyl_kugler3", label: "Babylonian Kugler 3" },
  { value: "babyl_huber", label: "Babylonian Huber" },
  { value: "babyl_etpsc", label: "Babylonian Eta Piscium" },
  { value: "aldebaran_15tau", label: "Aldebaran 15° Tau" },
  { value: "hipparchos", label: "Hipparchos" },
  { value: "sassanian", label: "Sassanian" },
  { value: "galcent_0sag", label: "Galactic Center 0° Sagittarius" },
  { value: "j2000", label: "J2000" },
  { value: "j1900", label: "J1900" },
  { value: "b1950", label: "B1950" },
  { value: "suryasiddhanta", label: "Surya Siddhanta" },
  { value: "suryasiddhanta_msun", label: "Surya Siddhanta Mean Sun" },
  { value: "aryabhata", label: "Aryabhata" },
  { value: "aryabhata_msun", label: "Aryabhata Mean Sun" },
  { value: "ss_revati", label: "SS Revati" },
  { value: "ss_citra", label: "SS Citra" },
  { value: "true_citra", label: "True Citra (真实角宿)" },
  { value: "true_revati", label: "True Revati" },
  { value: "true_pushya", label: "True Pushya" },
  { value: "galcent_rgilbrand", label: "Galactic Center Gil Brand" },
  { value: "galequ_iau1958", label: "Galactic Equator IAU 1958" },
  { value: "galequ_true", label: "Galactic Equator True" },
  { value: "galequ_mula", label: "Galactic Equator Mid Mula" },
  { value: "galalign_mardyks", label: "Galactic Alignment Mardyks" },
  { value: "true_mula", label: "True Mula / Chandra Hari" },
  { value: "galcent_mula_wilhelm", label: "Galactic Center Mula Wilhelm" },
  { value: "aryabhata_522", label: "Aryabhata 522" },
  { value: "babyl_britton", label: "Babylonian Britton" },
  { value: "true_sheoran", label: "True Sheoran" },
  { value: "galcent_cochrane", label: "Galactic Center Cochrane" },
  { value: "galequ_fiorenza", label: "Galactic Equator Fiorenza" },
  { value: "valens_moon", label: "Vettius Valens" },
  { value: "lahiri_1940", label: "Lahiri 1940" },
  { value: "lahiri_vp285", label: "Lahiri VP285" },
  { value: "krishnamurti_vp291", label: "Krishnamurti VP291" },
  { value: "lahiri_icrc", label: "Lahiri ICRC" },
];

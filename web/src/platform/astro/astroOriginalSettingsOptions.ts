/** Exact Windows perchart hsys mapping and local Rust chart_parameters.rs indexes.
 * No unsupported menu selection is offered. */
export const ASTRO_FULL_HOUSE_SYSTEMS = [
  { value: 0, label: 'Whole Sign' }, // Swiss W
  { value: 1, label: 'Alcabitus (Alcabitius · 阿尔卡比特制 · 默认)', shortLabel: 'Alcabitus (Alcabitius)' }, // Swiss B
  { value: 2, label: 'Regiomontanus' }, // Swiss R
  { value: 3, label: 'Placidus' }, // Swiss P
  { value: 4, label: 'Koch' }, // Swiss K
  { value: 5, label: 'Vehlow Equal' }, // Swiss V
  { value: 6, label: 'Polich Page' }, // Swiss T
  { value: 7, label: 'Sripati' }, // Swiss S
  { value: 8, label: 'Equal_MC_Middle' }, // Swiss B
  { value: 9, label: 'Porphyrius' }, // Swiss O
  { value: 10, label: 'Campanus' }, // Swiss C
  { value: 11, label: 'Equal' }, // Swiss A
  { value: 12, label: 'Equal MC' }, // Swiss D
  { value: 13, label: 'Meridian' }, // Swiss X
  { value: 14, label: 'Azimuthal' }, // Swiss H
  { value: 15, label: 'Morinus' }, // Swiss M
  { value: 16, label: 'Carter Poli-Equatorial' }, // Swiss F
  { value: 17, label: 'Sunshine' }, // Swiss I
  { value: 18, label: 'Sunshine Alternate' }, // Swiss i
  { value: 19, label: 'Krusinski-Pisa-Goelzer' }, // Swiss U
  { value: 20, label: 'Pullen SD' }, // Swiss L
  { value: 21, label: 'Pullen SR' }, // Swiss Q
  { value: 22, label: 'APC Houses' }, // Swiss Y
  { value: 23, label: 'Savard-A' }, // Swiss J
  { value: 24, label: 'Fortuna_Whole' }, // Swiss W
] as const;
export const ASTRO_SIDEREAL_AYANAMSA_KEYS = [
  'fagan_bradley',
  'lahiri',
  'deluce',
  'raman',
  'ushashashi',
  'krishnamurti',
  'djwhal_khul',
  'yukteshwar',
  'jn_bhasin',
  'babyl_kugler1',
  'babyl_kugler2',
  'babyl_kugler3',
  'babyl_huber',
  'babyl_etpsc',
  'aldebaran_15tau',
  'hipparchos',
  'sassanian',
  'galcent_0sag',
  'j2000',
  'j1900',
  'b1950',
  'suryasiddhanta',
  'suryasiddhanta_msun',
  'aryabhata',
  'aryabhata_msun',
  'ss_revati',
  'ss_citra',
  'true_citra',
  'true_revati',
  'true_pushya',
  'galcent_rgilbrand',
  'galequ_iau1958',
  'galequ_true',
  'galequ_mula',
  'galalign_mardyks',
  'true_mula',
  'galcent_mula_wilhelm',
  'aryabhata_522',
  'babyl_britton',
  'true_sheoran',
  'galcent_cochrane',
  'galequ_fiorenza',
  'valens_moon',
  'lahiri_1940',
  'lahiri_vp285',
  'krishnamurti_vp291',
  'lahiri_icrc',
] as const;
// Swiss SIDM_USER (255) is request-level, not part of the 47 indexed SIDM keys.
export const ASTRO_SIDEREAL_AYANAMSA_OPTIONS = [
  ...ASTRO_SIDEREAL_AYANAMSA_KEYS.map(key => ({ value: key, label: key.replaceAll("_", " ") })),
  {value:'user',label:'User · 自定义历元和岁差角'},
];

export type QizhengRecord = Record<string, unknown>;

export interface QizhengBody {
  id?: string;
  name?: string;
  label?: string;
  fullName?: string;
  lon?: number | string | null;
  longitude?: number | string | null;
  degree?: number | string | null;
  ra?: number | string | null;
  lat?: number | string | null;
  lonspeed?: number | string | null;
  raspeed?: number | string | null;
  speed?: number | string | null;
  dailySpeed?: number | string | null;
  signlon?: number | string | null;
  sign?: string;
  signChinese?: string;
  branch?: string;
  house?: number | string;
  mansionName?: string;
  mansionText?: string;
  mansionDegree?: number | string | null;
  xiu?: string;
  suName?: string;
  status?: string;
  dignity?: string;
  retrograde?: boolean;
  [key: string]: unknown;
}

export interface QizhengFixedStarSu28 {
  name?: string;
  ra?: number | string | null;
  lon?: number | string | null;
  longitude?: number | string | null;
  degree?: number | string | null;
  [key: string]: unknown;
}

export interface QizhengHouseItem {
  id?: string;
  index?: number;
  name?: string;
  branchName?: string;
  lon?: number | string | null;
  longitude?: number | string | null;
  [key: string]: unknown;
}

export interface QizhengBaziPillar {
  ganzi?: string;
  gan?: string;
  zhi?: string;
  [key: string]: unknown;
}

export interface QizhengNongli {
  birth?: string;
  text?: string;
  nongli?: string;
  lunar?: string;
  lunarText?: string;
  year?: string;
  month?: string;
  day?: string;
  time?: string;
  bazi?: {
    year?: QizhengBaziPillar | string;
    month?: QizhengBaziPillar | string;
    day?: QizhengBaziPillar | string;
    time?: QizhengBaziPillar | string;
    [key: string]: unknown;
  };
  jieqi?: QizhengRecord;
  solarTerms?: QizhengRecord;
  [key: string]: unknown;
}

export interface QizhengParams {
  date?: string;
  time?: string;
  zone?: string;
  zoneHours?: number | string;
  lat?: number | string | null;
  lon?: number | string | null;
  gpsLat?: number | string | null;
  gpsLon?: number | string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  gender?: string | number | boolean;
  doubingSu28?: number | string;
  guolaoZhengSidereal?: number | string;
  guolaoLifeMode?: string;
  guolaoBodyMode?: string;
  guolaoAscRaMode?: string;
  guolaoTrueSolarTime?: string;
  trueSolarTime?: string;
  guolaoNodeType?: string;
  guolaoLilithType?: string;
  guolaoAyanamsa?: string | number;
  siderealAyanamsa?: string | number;
  lifeMasterMode?: string;
  minorLimitType?: string;
  tongxianBase?: string;
  sunriseMode?: string;
  planetaryHourMethod?: string;
  after23NewDay?: number | string | boolean;
  lateZiHourUseNextDay?: number | string | boolean;
  guolaoTuibianMethod?: string;
  guolaoGufaPrecess?: number | string | boolean;
  guolaoEqTropicalAnchor?: string;
  fuOrb?: number;
  combustOrb?: number;
  dynMode?: string;
  adjNorth?: boolean;
  options?: QizhengRecord;
  [key: string]: unknown;
}

export interface QizhengChartData {
  displayCoord?: string;
  objects?: QizhengBody[];
  planets?: QizhengBody[];
  houses?: QizhengHouseItem[];
  fixedStarSu28?: QizhengFixedStarSu28[];
  mansions?: QizhengRecord[];
  nongli?: QizhengNongli;
  params?: QizhengParams;
  qizheng?: QizhengChartData;
  ascendant?: number | string | null;
  ascLon?: number | string | null;
  asc?: { lon?: number | string | null; [key: string]: unknown };
  ascGong?: string;
  liming?: number | string | null;
  lifeMaster?: string;
  bodyMaster?: string;
  sunAltitude?: number | string | null;
  sunAlt?: number | string | null;
  mingGongBranchName?: string;
  mingDuMansion?: string;
  mingDuDegree?: number | string | null;
  shenGongBranchName?: string;
  shenDuMansion?: string;
  shenDuDegree?: number | string | null;
  lifeLongitude?: number | string | null;
  shenLongitude?: number | string | null;
  [key: string]: unknown;
}

export interface QizhengRootResult {
  chart?: QizhengChartData;
  qizheng?: QizhengChartData & {
    chart?: QizhengChartData;
    planets?: QizhengBody[];
    houses?: QizhengHouseItem[];
    mansions?: QizhengRecord[];
    transit?: QizhengRecord;
    dasha?: QizhengRecord;
    mingGong?: QizhengRecord;
    zhangguo?: QizhengRecord;
    electional?: unknown;
    [key: string]: unknown;
  };
  planets?: QizhengBody[];
  sections?: Array<{ title: string; rows: Array<{ label: string; value: unknown }> }>;
  nongli?: QizhengNongli;
  params?: QizhengParams;
  guolaoSource?: string;
  qizhengkinContract?: QizhengRecord;
  [key: string]: unknown;
}

export interface QizhengDisplayConfig {
  dignity?: boolean;
  showAspects?: boolean;
  aspects?: string[];
  aspectOrbs?: Partial<Record<string, number | string>>;
  hiddenPlanets?: string[];
  hiddenGodsBirth?: string[];
  hiddenGodsTransit?: string[];
  tenGodSeq?: string;
  ageRing?: boolean;
  transitRing?: boolean;
  birthGods?: boolean;
  westernHouseGrid?: boolean;
  showMingGong?: boolean;
  showShensha?: boolean;
  showZhangguo?: boolean;
  ascRaMode?: string;
  mode?: string;
  rotation?: number;
  [key: string]: unknown;
}

export interface QizhengElectionConfig {
  eleLifeMode?: string;
  eleLifeCustomTime?: string;
  dynMode?: string;
  hsys?: string;
  ziZheng?: string;
  plate?: string;
  showFixstar?: boolean;
  adjNorth?: boolean;
  declination?: number | string;
  wuxingMode?: string;
  compassMode?: string;
  mountainWuxing?: string;
  globalRot?: number;
  [key: string]: unknown;
}

export interface QizhengTooltipInfo {
  x: number;
  y: number;
  text: string;
}

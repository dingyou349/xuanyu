// v3.14.0 transformCharts.js SHA-256: 051eda2910d1731cbea3cff60412de7ce6969fcd096eb6c47d8b3852703351de
// Labels and groups follow the reference; the declination-back description is
// corrected to match its subtraction formula. No runtime reference dependency.
export const TRANSFORM_GROUPS = [
  {
    "label": "旋转与翻转",
    "kinds": [
      {
        "value": "inverted",
        "label": "倒置盘",
        "desc": "星和宫头转 180°。改进档四轴一起转;经典档四轴留在本命。",
        "options": [
          "variant"
        ]
      },
      {
        "value": "sunRise",
        "label": "日升盘",
        "desc": "星和宫头一起旋转「上升 − 太阳」的度数,太阳落到本命上升的黄经上。改进档四轴也转,星与四轴的相对位置不变;经典档四轴留在本命。",
        "options": [
          "variant"
        ]
      },
      {
        "value": "superimposed",
        "label": "叠置盘",
        "desc": "全盘旋转,让所选星落到上升点;缺省宫位与四轴不动,可选宫位同转。",
        "options": [
          "planet",
          "shift"
        ]
      },
      {
        "value": "antiscia",
        "label": "映点盘",
        "desc": "各星取 180° − 黄经(至点轴的镜像),四轴不动。"
      },
      {
        "value": "contraAntiscia",
        "label": "反映点盘",
        "desc": "各星取 360° − 黄经(分点轴的镜像),四轴不动。"
      }
    ]
  },
  {
    "label": "分度重排",
    "kinds": [
      {
        "value": "decanate",
        "label": "旬盘",
        "desc": "每座分三旬,第 k 旬取本座后第 4k 座为头,旬内度放大三倍。四轴同样变换,宫头不动,所以上升可能不在一宫头上。"
      },
      {
        "value": "novien",
        "label": "九分盘",
        "desc": "黄经 × 9 − 90°;一宫头取月亮的九分位置,等宫。改进档四轴落在新宫头上;经典档四轴留在本命。",
        "options": [
          "variant"
        ]
      },
      {
        "value": "nodeHouses",
        "label": "北交宫盘",
        "desc": "星不动,一宫从北交点起逆着黄经走 30°,以下逐宫同向。改进档上升落北交点;经典档四轴留在本命。",
        "options": [
          "variant"
        ]
      },
      {
        "value": "vertical",
        "label": "垂直黄道盘",
        "desc": "由赤纬反推黄经:赤纬相同的两个黄经按赤纬增减取其一;赤纬超过黄赤交角的星出黄道带。南交对冲北交,福点、小行星不动。"
      }
    ]
  },
  {
    "label": "地方盘",
    "kinds": [
      {
        "value": "geodeticLong",
        "label": "地理盘 · 经度作中天赤经",
        "desc": "星不动。地理经度直接当中天赤经,由此算四轴与宫位。"
      },
      {
        "value": "geodeticRa",
        "label": "地理盘 · 经度作中天黄经",
        "desc": "星不动。地理经度直接当中天黄经,由此反算四轴与宫位。"
      },
      {
        "value": "localityArmc",
        "label": "地方盘 · 中天赤经(经典)",
        "desc": "传统写法:基值 = 固定点 + |太阳 − |地理经度||,当中天赤经。东经西经给出同一张盘、又依赖出生太阳,与「地方固定」的本意不合,仅作对照。"
      },
      {
        "value": "localityMc",
        "label": "地方盘 · 中天黄经(经典)",
        "desc": "同上,基值当中天黄经。仅作对照。"
      }
    ]
  },
  {
    "label": "换中心与换时刻",
    "kinds": [
      {
        "value": "planetCentered",
        "label": "行星中心盘",
        "desc": "以所选星为中心取十星的黄经;选太阳即日心盘。位置表不列中心星;盘上中心星、交点和小行星留在地心位置作参照。",
        "options": [
          "planet"
        ]
      },
      {
        "value": "persona",
        "label": "人格盘",
        "desc": "出生后太阳首次走到所选星本命黄经的时刻,在出生地起盘。选太阳就是出生那一刻,与本命盘相同。",
        "options": [
          "planet"
        ]
      },
      {
        "value": "epoch",
        "label": "受孕盘",
        "desc": "出生前约 270 日,找上升点等于本命月亮的时刻,月亮尽量靠近所选本命宫头。",
        "options": [
          "house"
        ]
      }
    ]
  },
  {
    "label": "行星根数",
    "kinds": [
      {
        "value": "planetNodes",
        "label": "行星升交点",
        "desc": "十星的地心平均升交点。交点、凯龙、福点等留在本命位置。"
      },
      {
        "value": "planetNodesSouth",
        "label": "行星降交点",
        "desc": "十星的地心平均降交点。交点、凯龙、福点等留在本命位置。"
      },
      {
        "value": "perihelion",
        "label": "近日点",
        "desc": "十星的地心平均近日点;月亮取近地点,太阳取地球过近日点那一刻太阳的地心黄经(与地球近日点方向相反,当代约在摩羯 13°,随近日点进动缓慢前移)。交点、凯龙、福点等留在本命位置。"
      },
      {
        "value": "aphelion",
        "label": "远日点",
        "desc": "十星的地心平均远日点;月亮取远地点,太阳取地球过远日点那一刻太阳的地心黄经(与地球远日点方向相反,当代约在巨蟹 13°,随远日点进动缓慢前移)。交点、凯龙、福点等留在本命位置。"
      },
      {
        "value": "secondFocus",
        "label": "第二焦点",
        "desc": "十星椭圆轨道的第二焦点。交点、凯龙、福点等留在本命位置。"
      }
    ]
  },
  {
    "label": "坐标类比",
    "kinds": [
      {
        "value": "analogLatitude",
        "label": "黄纬类比",
        "desc": "把黄纬当黄经画。四轴固定、宫头 30° 一格。"
      },
      {
        "value": "analogRightAscension",
        "label": "赤经类比",
        "desc": "把赤经当黄经画。"
      },
      {
        "value": "analogDeclination",
        "label": "赤纬类比",
        "desc": "把赤纬当黄经画。"
      },
      {
        "value": "analogDeclinationFold",
        "label": "赤纬折叠",
        "desc": "按黄经所在象限的起点加 |赤纬|:象限起点依次是 0°、90°、180°、270°。"
      },
      {
        "value": "analogDeclinationBack",
        "label": "赤纬反折",
        "desc": "按黄经所在象限的基底减去 |赤纬|；基底依次为 180°、90°、360°、270°。"
      },
      {
        "value": "analogAzimuth",
        "label": "方位角类比",
        "desc": "把方位角当黄经画。"
      },
      {
        "value": "analogAzimuthLocal",
        "label": "本地地平类比",
        "desc": "取 90° − 方位角。"
      },
      {
        "value": "analogAltitude",
        "label": "高度类比",
        "desc": "把地平高度当黄经画。"
      },
      {
        "value": "housePlacidus",
        "label": "宫位类比 · Placidus",
        "desc": "30° × (宫位值 − 1)。"
      },
      {
        "value": "houseRegiomontanus",
        "label": "宫位类比 · Regiomontanus",
        "desc": "30° × (宫位值 − 1)。"
      },
      {
        "value": "houseCampanus",
        "label": "宫位类比 · Campanus",
        "desc": "30° × (宫位值 − 1)。"
      },
      {
        "value": "houseTopocentric",
        "label": "宫位类比 · Topocentric",
        "desc": "30° × (宫位值 − 1)。"
      }
    ]
  }
] as const;
export const ZODIAC_VERSIONS = [
  {
    "value": "z13a",
    "label": "十三星座 · 甲本"
  },
  {
    "value": "z13iau",
    "label": "十三星座 · 官方边界"
  },
  {
    "value": "z13true",
    "label": "十三星座 · 官方边界实测"
  },
  {
    "value": "z13b",
    "label": "十三星座 · 乙本"
  },
  {
    "value": "z13c",
    "label": "十三星座 · 丙本"
  },
  {
    "value": "z13ab",
    "label": "十三星座 · 甲乙均值"
  },
  {
    "value": "z13ac",
    "label": "十三星座 · 甲丙均值"
  },
  {
    "value": "z13bc",
    "label": "十三星座 · 乙丙均值"
  },
  {
    "value": "z13cancer",
    "label": "十三星座 · 巨蟹零度起"
  },
  {
    "value": "z13cancerClassic",
    "label": "十三星座 · 巨蟹零度起(旧排法)"
  },
  {
    "value": "z13mid",
    "label": "十三星座 · 中点"
  },
  {
    "value": "z14",
    "label": "十四星座 · 等分"
  },
  {
    "value": "z12a",
    "label": "十二段 · 甲本"
  },
  {
    "value": "z12b",
    "label": "十二段 · 乙本"
  },
  {
    "value": "z12c",
    "label": "十二段 · 丙本"
  },
  {
    "value": "z12d",
    "label": "十二段 · 丁本"
  },
  {
    "value": "z12e",
    "label": "十二段 · 戊本"
  },
  {
    "value": "z12f",
    "label": "十二段 · 综合本"
  },
  {
    "value": "z12g",
    "label": "十二段 · 己本"
  }
] as const;

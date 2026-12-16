const TECHNIQUE_SHORT_NAMES: Record<string, string> = {
  shusuan: "数算",
  sanshi: "三式",
  zeri: "择日",
  shaozi: "邵子",
  shaoshi: "邵子",
  tieban: "铁板",
  fendjing: "鬼谷",
  beiji: "北极",
  nanji: "南极",
  chunzi: "蠢子",
  canping: "参评",
  heluo: "河洛",
  zhengchuan: "正传",
  astrology: "星盘",
  bazi: "八字",
  ziwei: "紫微",
  qimen: "奇门",
  guazhan: "六爻",
  tarot: "塔罗",
  fengshui: "风水",
  taiyi: "太乙",
  jinkou: "金口诀",
  huangji: "皇极经世",
  lingqijing: "灵棋经",
  fenzhi: "节气分至",
  nongli: "时宪历法",
  planetarium: "天文馆",
};

export function getTechniqueShortName(label: string, kind: string): string {
  return (
    TECHNIQUE_SHORT_NAMES[kind] ??
    (label.replace(/星盘|神数|易数|神算|二十四山|神秘学/g, "").slice(0, 4) || label.slice(0, 4))
  );
}

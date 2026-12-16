// @ts-nocheck
/**
 * 离线引擎"严禁造假"守卫。
 *
 * 只有真正移植了原版算法的引擎（八字 / 紫微 / 奇门 JS 源移植）才允许在离线环境返回结果。
 * 任何以近似公式、硬编码常量或测试夹具冒充计算结果的路径，一律 fail-closed 抛出本错误，
 * 不允许把"算不出来"伪装成"算出来了"。
 */

const OFFLINE_KIND_LABELS: Record<string, string> = {
  astrology: "西洋占星",
  natal: "本命星盘",
  "pc-astro-natal": "本命星盘",
  india: "印度占星",
  qizheng: "七政四余",
  qizhengkin: "七政四余",
  tarot: "塔罗",
  fengshui: "风水",
  fenzhi: "节气分至",
  lingqijing: "灵棋经",
  planetarium: "天文馆",
  jinkou: "大六壬金口诀",
  wangji: "皇极经世",
  wuzhao: "五兆",
  taixuan: "太玄",
  jingjue: "荆诀",
  shenyishu: "神易数",
  geomancy: "地占",
  xianqin: "演禽",
  shusuan: "数算",
  shaozi: "邵子神数",
  tieban: "铁板神数",
  fendjing: "鬼谷分定经",
  beiji: "北极神数",
  nanji: "南极神数",
  chunzi: "蠢子数",
  heluo: "河洛理数",
  zhengchuan: "铁板正传",
  chart3d: "三维天象",
  synastry: "合盘",
  composite: "组合盘",
  germany: "汉堡学派辅盘",
  analysis: "星盘综合分析",
  harmonic: "谐波盘",
  draconic: "龙首盘",
  relocation: "移居盘",
  secondary: "次限推运",
  profection: "小限推运",
  solararc: "太阳弧推运",
  solarreturn: "太阳返照",
  lunarreturn: "太阴返照",
  planetaryarc: "行星弧推运",
  zodiacalrelease: "黄道释放",
  "pc.astro.chart": "西洋占星",
  "pc.calendar.jdn-date": "儒略日历法换算",
};

class OfflineTechniqueUnavailableError extends Error {
  constructor(readonly kind: string, readonly detail?: string) {
    const label = OFFLINE_KIND_LABELS[kind] || kind;
    super(
      `当前离线状态暂不支持「${label}」` +
        `${detail ? `：${detail}` : ""}，` +
        `请联网或在桌面客户端中使用。`
    );
    this.name = "OfflineTechniqueUnavailableError";
  }
}

export function offlineTechniqueUnavailable(kind: string, detail?: string): never {
  throw new OfflineTechniqueUnavailableError(kind, detail);
}

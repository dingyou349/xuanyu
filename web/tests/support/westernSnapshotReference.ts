const pointNames: Record<string, string> = {
  Sun: '日', Moon: '月', Mercury: '水', Venus: '金', Mars: '火', Jupiter: '木', Saturn: '土',
  Uranus: '天', Neptune: '海', Pluto: '冥', 'Pars Fortuna': '福点', Asc: '上升', MC: '中天', Desc: '下降', IC: '天底',
};
const signNames: Record<string, string> = {
  Aries: '牡羊', Taurus: '金牛', Gemini: '双子', Cancer: '巨蟹', Leo: '狮子', Virgo: '室女',
  Libra: '天秤', Scorpio: '天蝎', Sagittarius: '射手', Capricorn: '摩羯', Aquarius: '宝瓶', Pisces: '双鱼',
};

// These full and raw-body goldens require the historical core's grouping rules.
export const historicalWesternGateway = process.env.XUANYU_AI_REFERENCE_VERSION === 'v3.14.0'
  ? process.env.XUANYU_MOUNT_TEST_URL : undefined;

// Preserve the recorded values and lineup of pre-v3.15 fixtures. The v3.15
// reference uses Chinese point and sign names in these specialty rows.
export function v315DerivedSnapshotExpected(body: string): string {
  return body
    .replace(/^(.+?)(：本命黄经 \d+\.\d{2}° → (?:调波|龙盘) )([A-Za-z]+)(\d+\.\d{2}°)$/gm,
      (_, point, change, sign, degree) => `${pointNames[point] ?? point}${change}${signNames[sign] ?? sign} ${degree}`)
    .replace(/^同频：(.+?) 合 (.+?)(（误差 \d+\.\d{3}）)$/gm,
      (_, a, b, orb) => `同频：${pointNames[a] ?? a} 合 ${pointNames[b] ?? b}${orb}`)
    .replace(/^(Asc|MC|Desc|IC)：本命 ([A-Za-z]+)(\d+\.\d{2}°) → 重置后 ([A-Za-z]+)(\d+\.\d{2}°)$/gm,
      (_, angle, before, beforeDegree, after, afterDegree) =>
        `${pointNames[angle]}：本命 ${signNames[before] ?? before} ${beforeDegree} → 重置后 ${signNames[after] ?? after} ${afterDegree}`);
}

const v315EphemerisPrecision = '精度：留的时刻取到分钟(留 = 黄经停止变化的那一刻,由位置求黄经的极值);入座、朔望弦、食相到秒。';

export function v315EphemerisExpected(body: string): string {
  return body.replace(/\n*$/, tail => `\n${v315EphemerisPrecision}${tail}`);
}

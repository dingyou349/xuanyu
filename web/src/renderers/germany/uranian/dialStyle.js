// 盘基显示格式，与参考端 dialBaseDegText 一致。
export function dialBaseDegText(b){
  if (`${b}`.length <= 9) return `${b}°`;
  const d = Math.floor(b), m = Math.floor((b-d)*60), s = Math.round(((b-d)*60-m)*60);
  return `${d}°${m || s ? `${m}′` : ''}${s ? `${s}″` : ''}`;
}

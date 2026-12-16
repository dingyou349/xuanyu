// 盘基显示格式，采用统一总角秒进位避免 60″ 与截断。
export function dialBaseDegText(b){
  if (`${b}`.length <= 9) return `${b}°`;
  const totalSec = Math.round(b * 3600);
  const d = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${d}°${m || s ? `${m}′` : ''}${s ? `${s}″` : ''}`;
}

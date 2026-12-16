// 天球壳两极抹平的高度（占贴图高的比例；1024×512 的天空贴图约 31 行 ≈ 天顶周围 11°）
export const SKY_POLE_SEAL = 0.06;

/**
 * 天球壳的两极：贴图最上 / 最下一行在球面上收成天顶 / 天底一点，但上面的辉光与暗角随方位（贴图横向）变化，
 * 两极处各方位的颜色挤在一起 —— 抬头看天顶有一道亮暗分界线。
 * 每极取那几行的平均色，从极点的纯色渐变回原样，极点四周各方位同色、接缝消失。
 */
export function sealSkyPoles(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  if (!ctx || typeof ctx.getImageData !== 'function') {
    return;
  }
  const band = Math.max(2, Math.round(height * SKY_POLE_SEAL));
  const avgRows = (y0: number, rows: number): number[] | null => {
    let data: Uint8ClampedArray | null = null;
    try {
      data = ctx.getImageData(0, y0, width, rows).data;
    } catch {
      return null;
    }
    if (!data || !data.length) {
      return null;
    }
    const sum = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      sum[0] += data[i];
      sum[1] += data[i + 1];
      sum[2] += data[i + 2];
    }
    const n = data.length / 4;
    return sum.map((v) => Math.round(v / n));
  };
  const rows = Math.max(1, Math.round(band / 3));
  const top = avgRows(0, rows);
  const bottom = avgRows(height - rows, rows);
  const paint = (rgb: number[] | null, y0: number, y1: number): void => {
    if (!rgb) {
      return;
    }
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 1)`);
    g.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, Math.min(y0, y1), width, Math.abs(y1 - y0));
  };
  paint(top, 0, band);
  paint(bottom, height, height - band);
}

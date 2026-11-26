/** 合成完整果老盘：模拟 /chart 结构，不含任何用户资料。 */
export const guolaoTestBasis = {
  date: '2000-01-01', time: '12:00:00', zone: '+08:00', longitude: 116.4, latitude: 39.9, gender: 1,
};

export function guolaoFullFixture(extraObjects: any[] = []) {
  return {
    params: guolaoTestBasis,
    chart: {
      displayCoord: 'equatorial',
      fixedStarSu28: Array.from({ length: 28 }, (_, i) => ({
        name: i === 0 ? '胃土' : `宿${i}`, ra: i * 360 / 28, lon: i * 360 / 28,
      })),
      objects: [
        { id: 'Asc', lon: 0, ra: 7 },
        { id: 'LifeMasterDeg74', lon: 120, ra: 122 },
        ...extraObjects,
      ],
    },
  };
}

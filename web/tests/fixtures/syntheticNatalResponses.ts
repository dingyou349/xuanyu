import pcFixture from '../../../pc-contract/fixtures/complete-natal.json';
import moduleResults from './module-results.json';
import indiaNatal from './ai-india-natal-synthetic.json';

type Params = Record<string, any>;

// These are synthetic position fixtures for orchestration tests, not new
// astronomical calculations. Echo each request's source fields so those tests
// exercise routing independently of the source-validation regression tests.
function bindSource(result: any, params: Params) {
  const lat = Number(params.lat ?? params.latitude);
  const lon = Number(params.lon ?? params.longitude);
  result.params = { ...result.params, birth: `${params.date} ${params.time}`, ad: params.ad ?? 1,
    zone: params.zone, lat, lon };
  result.chart.geo = { ...result.chart.geo, lat, lon };
  return result;
}

export function syntheticAstrology(params: Params) {
  const result = bindSource(structuredClone(pcFixture.result.primary.response.Result), params);
  Object.assign(result.params, { hsys: params.hsys ?? 1, zodiacal: params.zodiacal ?? 0 });
  return result;
}

export function syntheticIndia(params: Params) {
  const result = bindSource(structuredClone({ ...moduleResults.india, ...indiaNatal }), params);
  Object.assign(result.params, { chartnum: params.chartnum ?? params.fractal ?? 1, hsys: params.indiaHsys ?? 0,
    ayanamsa: params.indiaAyanamsa ?? 'lahiri', nodeType: params.indiaNodeType ?? 'mean', zodiacal: 'Sidereal' });
  return result;
}

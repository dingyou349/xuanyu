// The headless primaryDirection builder in Starque 3.13, consuming a verified
// native directed chart. Its setting rows differ from the interactive page.
// @ts-nocheck
import * as AstroConst from '../../../renderers/astroClassical/astroConst';
import {buildStarAndLotPositionLines,buildHouseCuspLines} from './astroAiSnapshot';
import {getPdTimeKeyLabel,PD_FRAME_LABELS,pdProjectionLabelWithGeometry} from './primaryMountDirectionSync';

function degreeText(value){
  const n=Number(value);if(!Number.isFinite(n))return `${value||''}`;
  const sign=n<0?'-':'',abs=Math.abs(n),d=Math.floor(abs+1e-12),m=Math.round((abs-d)*60);
  return m>=60?`${sign}${d+1}度0分`:`${sign}${d}度${m}分`;
}
export function buildPrimaryDirChartMountSnapshotText(chartObj,datetime,arc,dirChart,opts){
  const params=chartObj.params||{},chart=chartObj.chart||{},o=opts||{};
  const projection=o.pdProjection||params.pdProjection||'ptolemy',frame=o.pdFrame||params.pdFrame||'alcabitius';
  const lines=['[出生时间]',`出生时间：${params.birth||'无'}`,'','[星盘信息]',
    `经纬度：${`${params.lon||''} ${params.lat||''}`.trim()||'无'}`,`时区：${params.zone||'无'}`];
  const zodiacal=chart.zodiacal||AstroConst.ZODIACAL[`${params.zodiacal}`];
  if(zodiacal)lines.push(`黄道：${AstroConst.zodiacalDisplayText(zodiacal,params.siderealAyanamsa||chart.siderealAyanamsa||'')}`);
  const hsys=AstroConst.HouseSys[`${params.hsys}`]||chart.hsys;
  if(hsys)lines.push(`宫制：${hsys}`);
  lines.push('','[主限法盘设置]',`时间选择：${datetime}`,
    `弧算法（主限法表用）：${pdProjectionLabelWithGeometry({...params,pdProjection:projection,pdFrame:frame},o.pdGeometry)||'Ptolemy（半弧）'}`,
    `盘面宫制（外圈宫头）：${PD_FRAME_LABELS[frame]||frame}`,
    `度数换算：${getPdTimeKeyLabel(o.pdTimeKey||params.pdTimeKey)}`,
    `向运方向：${o.direction==='converse'?'逆向 Converse':'顺向 Direct'}`,
    `日期年长：${Number(o.pdYearDays)===1?'365 / 366':'实际天数'}`,
    `当前Arc：${degreeText(arc)}`,'','[本命盘配置]');
  for(const [name,co] of [['natal',chartObj],['directed',dirChart]]){
    if(name==='directed')lines.push('','[主限法盘配置]');
    const stars=buildStarAndLotPositionLines(co)||[],houses=buildHouseCuspLines(co)||[];
    if(stars.length)lines.push('星与虚点',...stars);
    if(houses.length)lines.push('宫位宫头',...houses);
    if(!stars.length&&!houses.length)lines.push(name==='directed'?'无（推导盘获取失败或后端不可用）':'无');
  }
  lines.push('','[主限法盘说明]','左侧双盘内圈为本命盘，外圈为按当前主限法设置和所选时间推导出的主限法盘位置。',
    '当前页面会先将所选时间换算为主限年龄弧，再按后台主限法算法推进各星曜与虚点，最后统一投影回黄道后与本命盘套盘显示。');
  return lines.join('\n');
}

import { Table as SharedTable } from "@/components/ui/table";
// 移动端 shim：地图图层的可读表格与文字图例，数据来自真实响应及同源纬度函数。
import React, { useState } from 'react';
import { Button } from '../../components/ui/button';
import { climesLines, climesSummaryLines, eclipseSummaryLines } from './acgLayers.js';
import './acg-layer-data.css';

const latitude = value => `${Math.abs(value).toFixed(4)}°${value < 0 ? 'S' : 'N'}`;
const longitude = value => `${Math.abs(value).toFixed(4)}°${value < 0 ? 'W' : 'E'}`;

function EclipseSamples({ eclipse }) {
  const [open, setOpen] = useState(false);
  const groups = [[eclipse.central ? '中心线' : '最大食分点轨迹', eclipse.track], ['北界', eclipse.north], ['南界', eclipse.south]];
  return <details onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>查看日食路径采样坐标</summary>
    {open && 
      <SharedTable density="compact" containerProps={{"className":"acg-layer-table","role":"region","aria-label":"日食路径采样坐标","tabIndex":0}} aria-label="日食路径采样坐标"><thead><tr><th scope="col">轨迹</th><th scope="col">纬度</th><th scope="col">经度</th></tr></thead>
        <tbody>{groups.flatMap(([name, points]) => (points || []).map((point, index) => <tr key={`${name}-${index}`}>
          <th scope="row">{name} {index + 1}</th><td>{latitude(point.lat)}</td><td>{longitude(point.lon)}</td>
        </tr>))}</tbody>
      </SharedTable>
    }
  </details>;
}

/** A text and keyboard alternative to the two geographic overlays, using their actual values. */
export default function AcgLayerData({ data, eclipseMode, climes, climesObliquity, pending, error, onRetry }) {
  const [open, setOpen] = useState(false);
  const eclipse = data?.eclipse;
  const unavailable = eclipseMode !== 'off' && !pending && data && !eclipse;
  const obliquity = data?.meta?.obliquity;
  const missingObliquity = climes !== 'off' && climesObliquity !== 'ptolemy' && !(Number.isFinite(obliquity) && obliquity > 0 && obliquity < 90);
  const climateRows = open && !missingObliquity ? climesLines(climes, climesObliquity, obliquity) : [];
  return <div className="acg-layer-data">
    {(error || unavailable) && <p role="status">{error || '本次未取得日食路径，基础地图仍可使用。'}{' '}
      <Button unstyled type="button" onClick={onRetry}>重试日食路径</Button>
    </p>}
    <details onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>查看日食与气候带数据</summary>
      {open && <>
        {eclipse ? <>
          {eclipseSummaryLines(eclipse).map((line, index) => <p key={index}>{line}</p>)}
          <p className="acg-layer-legend"><span className={eclipse.central ? 'acg-layer-swatch' : 'acg-layer-swatch dashed'} aria-hidden="true" />
            {eclipse.central ? '实线：日食中心线；虚线：食带北界、南界。' : '虚线：最大食分点轨迹。'}</p>
          {eclipse.central && (!eclipse.north?.length || !eclipse.south?.length) && <p>本次未取得完整食带边界，无法给出地面带宽。</p>}
          <EclipseSamples eclipse={eclipse} />
        </> : <p>{eclipseMode === 'off' ? '日食路径已关闭。' : pending ? '正在计算日食路径…' : '暂无可用日食路径。'}</p>}
        {climateRows.length ? <>
          <p>{climesSummaryLines(climes, climesObliquity, data?.meta?.obliquity)[0]}</p>
          <p className="acg-layer-legend"><span className={`acg-layer-swatch climate${climes === 'parallels' ? ' dashed' : ''}`} aria-hidden="true" />
            {climes === 'klimata' ? '实线：七带中线；虚线：最长昼相差 ¼ 时的边界。七带取北半球。' : '虚线：最长昼纬圈，南北半球对称。'}</p>
          
            <SharedTable density="compact" containerProps={{"className":"acg-layer-table","role":"region","aria-label":"气候带纬度","tabIndex":0}} aria-label="气候带纬度"><thead><tr><th scope="col">纬线</th><th scope="col">最长昼（时）</th><th scope="col">纬度</th></tr></thead>
              <tbody>{climateRows.map((row, index) => <tr key={index}><th scope="row">{row.label}{row.kind === 'center' ? ' · 中线' : ''}</th><td>{row.hours}</td><td>{latitude(row.lat)}</td></tr>)}</tbody>
            </SharedTable>
          
        </> : <p>{missingObliquity ? '本次未取得出生时刻黄赤交角，改进纬度暂不可用。' : '气候带与纬圈已关闭。'}</p>}
      </>}
    </details>
  </div>;
}

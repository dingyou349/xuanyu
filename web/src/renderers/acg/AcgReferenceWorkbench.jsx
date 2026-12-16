import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useContext, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { select, zoomIdentity } from 'd3';
import AstroAcg from '../../platform/acg/AstroAcg.jsx';
import AcgD3Map from '../../platform/acg/AcgD3Map.jsx';
import moment from '../../platform/acg/moment.js';
import { acgMissingInputs, buildAcgFields, isRealAcgData, isRealAcgEclipse, isRealAcgPointReport } from '../../platform/acg/acgPanelModel';
import { setAcgSnapshot, clearAcgSnapshot, buildAcgSectionText } from '../../platform/acg/acgSnapshot.js';
import { markPanelReady } from '../../platform/acg/perfMark.js';
import { invokeUniversalBackendRpc } from '../../platform/tauriBridge';
import { registerAiSnapshot } from '../../ai/snapshotRegistry';
import { sourceSignature } from '../../ai/sourceIdentity';
import { buildAstroSnapshotTextForChart } from '../../ai/original/astro/astroSnapshotPersist';
import { useCompactViewport } from '../../hooks/useCompactViewport';
import { RESPONSIVE_QUERIES } from '../../design/breakpoints';
import { TechniqueVisibility } from '../../pages/technique/TechniqueVisibility';
import { AppModal } from '../../components/shared';
import { WorkbenchCanvas } from '../../components/workbench/WorkbenchCanvas';
import { ViewportControls } from '../../components/shared/ViewportControls';
import '../../components/workbench/responsive-workbench.css';
import './acg-reference-layout.css';

const unpack = (response) => response && typeof response === 'object' && response.Result !== undefined ? response.Result : response;
const reasonText = (reason) => {
  const message = reason instanceof Error ? reason.message : String(reason);
  return /Failed to fetch|NetworkError|fetch failed|本地预测服务不可达/i.test(message)
    ? '无法连接计算服务，请检查本机服务或网络后重试。' : message;
};
const validEvent = (value) => !!value && typeof value === 'object' && typeof value.kind === 'string'
  && /^\d{4}\/\d{1,2}\/\d{1,2}$/.test(value.date || '') && /^\d{2}:\d{2}:\d{2}$/.test(value.time || '')
  && typeof value.jd === 'number' && Number.isFinite(value.jd);

/* Retain the original page and its full set of controls; adapt only the local
   transport and lifecycle so real responses, errors and request races are safe. */
class AcgReferencePage extends AstroAcg {
  constructor(props) {
    super(props);
    this.state = { ...this.state, mapPending: false, mapError: '', eclipseError: '', pointError: '', eventPending: false, eventError: '', mobileQuickOpen: false };
    this._acgSeq = 0;
    this._pointSeq = 0;
    this._eventSeq = 0;
    this._needsAcgRequest = false;
    this.mobileMore = React.createRef();
    this.mobileMap = React.createRef();
    this.mobileZoomApplied = false;
  }

  componentDidMount() {
    this.detachSnapshot = registerAiSnapshot('acg.map', () => {
      if (!this.props.active || !this.state.acgData || this._readyAcgInputKey !== this.props.inputKey) return null;
      const ui = this.snapshotUiState(this.state.pointReport);
      const eps = this.state.acgData.meta?.obliquity;
      const missingObliquity = ui.climes !== 'off' && ui.climesObliquity !== 'ptolemy' && !(Number.isFinite(eps) && eps > 0 && eps < 90);
      setAcgSnapshot(this.state.acgData, missingObliquity ? { ...ui, climes: 'off' } : ui);
      const mapText = buildAcgSectionText();
      const notices = [this.state.eclipseError && `◆ 日食路径：${this.state.eclipseError}`,
        missingObliquity && '◆ 气候带：本次未取得出生时刻黄赤交角，改进纬度暂不可用。'].filter(Boolean);
      const text = [mapText, ...notices].join('\n');
      clearAcgSnapshot();
      const natal = buildAstroSnapshotTextForChart(this.props.chart);
      return text ? { id: 'acg.map', title: '占星地图（ACG）', text: [natal, text].filter(Boolean).join('\n\n'), sourceSignature: this.props.sourceSignature } : null;
    });
    super.componentDidMount();
    this.initMobileZoom();
  }

  componentDidUpdate(prevProps, prevState) {
    super.componentDidUpdate(prevProps, prevState);
    this.initMobileZoom();
    if (!this.props.active && prevProps.active) {
      this._needsAcgRequest ||= this.state.mapPending;
      ++this._acgSeq;
      ++this._pointSeq;
      ++this._eventSeq;
      if (this._ccgTimer) { clearInterval(this._ccgTimer); this._ccgTimer = null; }
      this.setState({ mobileQuickOpen: false, drawerVisible: false, layersOpen: false, refOpen: false, pointOpen: false,
        ccgPlay: false, mapPending: false, pointLoading: false, eventPending: false });
    } else if (!this.props.phone && this.state.mobileQuickOpen) this.setState({ mobileQuickOpen: false });
    if (prevProps.inputKey !== this.props.inputKey) {
      ++this._acgSeq;
      ++this._pointSeq;
      ++this._eventSeq;
      this.setState({ acgData: null, pointReport: null, pointLoading: false, pointOpen: false,
        clickMarker: null, pointError: '', eclipseError: '', eventPending: false, eventError: '' }, () => this.requestAcg(this.genParams()));
    } else if (this.props.active && !prevProps.active && this._needsAcgRequest) this.requestAcg(this.genParams());
  }

  componentWillUnmount() {
    ++this._acgSeq;
    ++this._pointSeq;
    ++this._eventSeq;
    this.detachSnapshot?.();
    super.componentWillUnmount();
  }

  initMobileZoom() {
    if (this.props.phone && this.props.active && !this.mobileZoomApplied) {
      this.mobileZoomApplied = this.zoomMap(2);
    }
  }

  zoomMap(factor) {
    const map = this.mobileMap.current;
    if (!map?.svgRef?.current || !map.zoomBehavior) return false;
    select(map.svgRef.current).call(map.zoomBehavior.scaleBy, factor);
    return true;
  }

  resetMapZoom() {
    const map = this.mobileMap.current;
    if (map?.svgRef?.current && map.zoomBehavior) select(map.svgRef.current).call(map.zoomBehavior.transform, zoomIdentity);
  }

  async requestAcg(params) {
    if (!this.props.active) { this._needsAcgRequest = true; return; }
    this._needsAcgRequest = false;
    const seq = ++this._acgSeq;
    ++this._pointSeq;
    this.setState({ acgData: null, mapPending: true, mapError: '', eclipseError: '', pointReport: null, pointLoading: false, pointError: '' });
    try {
      const received = unpack(await invokeUniversalBackendRpc('/location/acg', params));
      if (this.unmounted || !this.props.active || seq !== this._acgSeq) return;
      const requestedEclipse = params.eclipse && params.eclipse !== 'off';
      const validEclipse = requestedEclipse && isRealAcgEclipse(received?.eclipse, params.eclipse, params.eclipseFilter || 'any');
      const data = received && { ...received, eclipse: validEclipse ? received.eclipse : null };
      if (!isRealAcgData(data)) throw new Error('未收到完整的地图结果');
      this._readyAcgInputKey = this.props.inputKey;
      this.setState({ acgData: data, mapPending: false, eclipseError: requestedEclipse && !validEclipse ? '本次未取得日食路径，基础地图仍可使用。' : '' }, () => {
        markPanelReady('auxchart');
        // A changed calculation makes an existing point report stale. Refresh it
        // unless another handler has already done so with the current options.
        const marker = this.state.clickMarker;
        if (marker && !this.state.pointLoading && !this.state.pointReport) this.onMapClick(marker.lat, marker.lon);
      });
    } catch (error) {
      if (!this.unmounted && seq === this._acgSeq) this.setState({ acgData: null, mapPending: false, mapError: reasonText(error) });
    }
  }

  async onMapClick(lat, lon) {
    if (!this.props.active) return;
    const seq = ++this._pointSeq;
    const params = { ...this.genParams(), clickLat: lat, clickLon: lon, orb: this.state.orb, hsys: this.state.hsys };
    this.setState({ clickMarker: { lat, lon }, pointOpen: true, pointLoading: true, pointReport: null, pointError: '' });
    try {
      const report = unpack(await invokeUniversalBackendRpc('/location/acgpoint', params));
      if (this.unmounted || !this.props.active || seq !== this._pointSeq) return;
      if (!isRealAcgPointReport(report)) throw new Error('未收到完整的落点结果');
      this.setState({ pointReport: report, pointLoading: false });
    } catch (error) {
      if (!this.unmounted && seq === this._pointSeq) this.setState({ pointReport: null, pointLoading: false, pointError: reasonText(error) });
    }
  }

  changeCcg(patch) {
    ++this._eventSeq;
    this.setState({ eventPending: false, eventError: '' });
    super.changeCcg(patch);
  }

  toggleCcgPlay() {
    ++this._eventSeq;
    this.setState({ eventPending: false, eventError: '' });
    super.toggleCcgPlay();
  }

  async pickMundane(kind) {
    if (!kind || !this.props.active) return;
    const seq = ++this._eventSeq;
    const source = this.genParams();
    this.setState({ eventPending: true, eventError: '' });
    try {
      const event = unpack(await invokeUniversalBackendRpc('/location/acgevent', {
        kind, direction: 'next', fromDate: source.date, zone: source.zone,
        ...(Number(source.ad) !== 1 ? { ad: source.ad } : {}),
      }));
      if (this.unmounted || seq !== this._eventSeq) return;
      if (!validEvent(event)) throw new Error(event?.err ? '未找到该事件' : '未收到完整的事件时刻');
      const date = moment(event.date);
      if (!date.isValid()) throw new Error('事件日期无效');
      this.setState({ ccgDate: date, ccgTime: event.time, ccgMix: 'transit', eventPending: false }, () => {
        if (!this.unmounted && seq === this._eventSeq) this.requestAcg(this.genParams());
      });
    } catch (error) {
      if (!this.unmounted && seq === this._eventSeq) this.setState({ eventPending: false, eventError: reasonText(error) });
    }
  }

  render() {
    const { mapPending, mapError, pointError, eventPending, eventError, mobileQuickOpen } = this.state;
    const original = super.render();
    const [toolbar, mapRow, ...content] = React.Children.toArray(original.props.children);
    const mapColumn = React.Children.only(mapRow.props.children);
    const mapChildren = React.Children.toArray(mapColumn.props.children).map(child =>
      child.type === AcgD3Map && this.props.phone ? React.cloneElement(child, { ref: this.mobileMap }) : child);
    const mapZoom = this.props.phone && <div className="acg-mobile-map-zoom" data-canvas-glass="dense">
      <ViewportControls subject="地图" fitLabel="显示地图全图"
        onZoom={factor => this.zoomMap(factor > 1 ? 1.5 : 1 / 1.5)} onFit={() => this.resetMapZoom()} />
    </div>;
    const workbenchMapRow = React.cloneElement(mapRow, {}, React.cloneElement(mapColumn, {
      style: { ...mapColumn.props.style, display: 'flex', flexDirection: 'column', minWidth: 0 },
    }, mapZoom, <WorkbenchCanvas fit="flow" className="acg-reference-canvas">{mapChildren}</WorkbenchCanvas>));
    let pageToolbar = toolbar;
    if (this.props.phone) {
      // Reuse the reference toolbar's original controls and handlers while keeping
      // its map and dialogs mounted; only the phone presentation is rearranged.
      const [date, actionsColumn] = React.Children.toArray(toolbar.props.children);
      const [lines, layers, reference, ...quickActions] = React.Children.toArray(actionsColumn.props.children);
      const dock = this.props.active && createPortal(<div className="xy-mobile-workbench-dock acg-mobile-dock" role="group" aria-label="占星地图操作">
        {React.cloneElement(lines, { 'aria-label': '行星线选择' }, '选线')}
        {React.cloneElement(layers, { 'aria-label': '图层与设置' }, '图层')}
        {React.cloneElement(reference, { 'aria-label': '含义速查' }, '速查')}
        <ShadcnButton unstyled ref={this.mobileMore} type="button" aria-label="更多地图操作" aria-haspopup="dialog" aria-expanded={mobileQuickOpen}
          onClick={() => this.setState({ mobileQuickOpen: true })}>更多</ShadcnButton>
      </div>, document.body);
      const quick = <AppModal key="quick" title="地图快捷操作" phoneSheet snapPoints={[0.5, 0.88]} open={this.props.active && mobileQuickOpen}
        onClose={() => this.setState({ mobileQuickOpen: false })} finalFocus={() => this.props.active ? this.mobileMore.current : null}
        className="xy-mobile-workbench-overlay acg-mobile-quick">
        <div className="acg-mobile-quick-actions">{quickActions}</div>
      </AppModal>;
      pageToolbar = React.cloneElement(toolbar, { key: 'toolbar' }, date, dock, quick);
    }
    const page = React.cloneElement(original, {}, pageToolbar, workbenchMapRow, ...content);
    return <div className="acg-reference-workbench">
      {(mapPending || eventPending) && <div className="acg-reference-status" role="status">{eventPending ? '正在查询事件时刻…' : '正在计算地图…'}</div>}
      {mapError && <div className="acg-reference-status" role="alert"><span>地图计算失败：{mapError}</span><ShadcnButton size="xs" variant="outline" type="button" onClick={() => this.requestAcg(this.genParams())}>重试</ShadcnButton></div>}
      {pointError && <div className="acg-reference-status" role="alert"><span>落点计算失败：{pointError}</span><ShadcnButton size="xs" variant="outline" type="button" onClick={() => { const m = this.state.clickMarker; if (m) this.onMapClick(m.lat, m.lon); }}>重试落点</ShadcnButton></div>}
      {eventError && <div className="acg-reference-status" role="alert"><span>事件查询失败：{eventError}</span></div>}
      {page}
    </div>;
  }
}

export function AcgReferenceWorkbench(props) {
  const { chart, dateStr, timeStr, zone, lon, lat, active = true } = props;
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const visible = useContext(TechniqueVisibility);
  const key = JSON.stringify([dateStr, timeStr, zone, lon, lat, chart?.params?.ad, chart?.params?.gpsLat, chart?.params?.gpsLon, chart?.params?.name, chart?.params?.pos]);
  const input = { chart, dateStr, timeStr, zone, lon, lat };
  const fields = useMemo(() => buildAcgFields(input), [key]);
  const missing = acgMissingInputs(input);
  if (missing.length) return <p role="alert">缺少出生资料：{missing.join('、')}，无法计算占星地图。</p>;
  return <AcgReferencePage fields={fields} chart={chart} sourceSignature={sourceSignature(props.sourceChart || chart)} inputKey={key} active={active && visible} phone={phone} />;
}

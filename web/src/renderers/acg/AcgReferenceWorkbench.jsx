import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useContext, useMemo } from 'react';
import AstroAcg from '../../platform/acg/AstroAcg.jsx';
import AcgD3Map from '../../platform/acg/AcgD3Map.jsx';
import AcgPointPanel from '../../platform/acg/AcgPointPanel.jsx';
import AcgReferencePanel from '../../platform/acg/AcgReferencePanel.jsx';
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
import { AcgFloatingMapControls, AcgMapSearchPill, AcgThemeFilterBar } from './AcgMapHud';
import { AcgPointSheet } from './AcgPointSheet';
import { AcgReferenceSheet } from './AcgReferenceSheet';
import { filterAcgLinesByTheme, findNearestAcgCity } from './acgThemePresets';
import { flyMapToLonLat, resetMapTransform, syncAcgCityOverlay, zoomMapByFactor } from './acgMapViewportHelper';
import '../../components/workbench/responsive-workbench.css';
import './acg-reference-layout.css';
import './acg-ios27.css';
import './acg-drawers-ios27.css';

const unpack = (response) => response && typeof response === 'object' && response.Result !== undefined ? response.Result : response;
const reasonText = (reason) => {
  const message = reason instanceof Error ? reason.message : String(reason);
  return /Failed to fetch|NetworkError|fetch failed|本地预测服务不可达/i.test(message)
    ? '无法连接计算服务，请检查本机服务或网络后重试。' : message;
};
const validEvent = (value) => !!value && typeof value === 'object' && typeof value.kind === 'string'
  && /^\d{4}\/\d{1,2}\/\d{1,2}$/.test(value.date || '') && /^\d{2}:\d{2}:\d{2}$/.test(value.time || '')
  && typeof value.jd === 'number' && Number.isFinite(value.jd);

function parseCoordNum(value, fallback) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const raw = String(value ?? '').trim();
  const num = Number(raw);
  if (raw !== '' && Number.isFinite(num)) return num;
  const m = raw.match(/^(\d+(?:\.\d+)?)([nsweNSWE])(\d+(?:\.\d+)?)?/);
  if (!m) return fallback;
  const deg = Number(m[1]) + (m[3] ? Number(m[3]) / 60 : 0);
  const dir = m[2].toLowerCase();
  return (dir === 's' || dir === 'w') ? -deg : deg;
}

/* Retain the original AstroAcg calculation/settings contract intact while elevating
   the presentation into an Apple Maps-grade floating HUD + real-curve exploration shell. */
class AcgReferencePage extends AstroAcg {
  constructor(props) {
    super(props);
    const bLat = parseCoordNum(props.birthLat, 30);
    const bLon = parseCoordNum(props.birthLon, 116);
    this.state = {
      ...this.state,
      mapPending: false,
      mapError: '',
      eclipseError: '',
      pointError: '',
      eventPending: false,
      eventError: '',
      mobileQuickOpen: false,
      selectedCity: null,
      globeRotate: [-bLon, -Math.max(-35, Math.min(35, bLat))],
    };
    this._acgSeq = 0;
    this._pointSeq = 0;
    this._eventSeq = 0;
    this._needsAcgRequest = false;
    this._overlayRaf = 0;
    this.mobileMore = React.createRef();
    this.mapRef = React.createRef();
    this.mobileZoomApplied = false;
  }

  componentDidMount() {
    this.bindController();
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
    this.emitLiveState();
    this.scheduleOverlaySync();
  }

  componentDidUpdate(prevProps, prevState) {
    super.componentDidUpdate(prevProps, prevState);
    this.bindController();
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
        clickMarker: null, selectedCity: null, pointError: '', eclipseError: '', eventPending: false, eventError: '' }, () => this.requestAcg(this.genParams()));
    } else if (this.props.active && !prevProps.active && this._needsAcgRequest) this.requestAcg(this.genParams());

    if (
      prevState.acgData !== this.state.acgData ||
      prevState.mapPending !== this.state.mapPending ||
      prevState.linesSet !== this.state.linesSet ||
      prevState.clickMarker !== this.state.clickMarker ||
      prevState.selectedCity !== this.state.selectedCity ||
      prevState.pointReport !== this.state.pointReport ||
      prevState.pointLoading !== this.state.pointLoading ||
      prevState.pointError !== this.state.pointError ||
      prevProps.themeFilter !== this.props.themeFilter
    ) {
      this.emitLiveState();
    }

    if (
      prevState.acgData !== this.state.acgData ||
      prevState.selectedCity !== this.state.selectedCity ||
      prevState.clickMarker !== this.state.clickMarker ||
      prevState.projection !== this.state.projection ||
      prevState.globeRotate !== this.state.globeRotate ||
      prevState.linesSet !== this.state.linesSet ||
      prevProps.themeFilter !== this.props.themeFilter ||
      prevProps.phone !== this.props.phone
    ) {
      this.scheduleOverlaySync();
    }
  }

  componentWillUnmount() {
    ++this._acgSeq;
    ++this._pointSeq;
    ++this._eventSeq;
    if (this._overlayRaf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this._overlayRaf);
    if (this.props.controllerRef) this.props.controllerRef.current = null;
    this.detachSnapshot?.();
    super.componentWillUnmount();
  }

  bindController() {
    if (!this.props.controllerRef) return;
    this.props.controllerRef.current = {
      selectCity: (city) => this.selectCity(city),
      retryPoint: () => {
        const m = this.state.clickMarker;
        if (m) this.requestPointAt(m.lat, m.lon, { openDrawer: this.props.viewMode === 'pro', city: this.state.selectedCity });
      },
      focusBirth: () => this.focusBirth(),
    };
  }

  effectiveLinesSet() {
    return filterAcgLinesByTheme(this.state.linesSet, this.props.themeFilter || 'all');
  }

  emitLiveState() {
    if (typeof this.props.onLiveStateChange !== 'function') return;
    const eff = this.effectiveLinesSet();
    this.props.onLiveStateChange({
      acgData: this.state.acgData,
      acgPending: Boolean(this.state.mapPending || this.state.acgLoading),
      visibleLineCount: eff.size,
      totalLineCount: this.state.linesSet.size,
      themeFilter: this.props.themeFilter || 'all',
      userLinesSet: this.state.linesSet,
      clickMarker: this.state.clickMarker,
      selectedCity: this.state.selectedCity,
      pointReport: this.state.pointReport,
      pointLoading: Boolean(this.state.pointLoading),
      pointError: this.state.pointError || '',
    });
  }

  scheduleOverlaySync() {
    const run = () => {
      this._overlayRaf = 0;
      const b = this.birthCoord();
      const sel = this.state.selectedCity || (this.state.clickMarker ? {
        name: findNearestAcgCity(this.state.clickMarker.lat, this.state.clickMarker.lon, 180)?.name || '所选落点',
        lat: this.state.clickMarker.lat,
        lon: this.state.clickMarker.lon,
      } : null);
      syncAcgCityOverlay(this.mapRef.current, { selectedCity: sel, birthCoord: b, compact: this.props.phone });
    };
    if (typeof requestAnimationFrame === 'function') {
      if (this._overlayRaf) cancelAnimationFrame(this._overlayRaf);
      this._overlayRaf = requestAnimationFrame(run);
    } else {
      run();
    }
  }

  birthCoord() {
    const b = this.state.acgData?.meta?.birth;
    if (b && Number.isFinite(b.lat) && Number.isFinite(b.lon)) {
      return { lat: b.lat, lon: b.lon, name: this.props.birthCityName };
    }
    const lat = parseCoordNum(this.props.birthLat, NaN);
    const lon = parseCoordNum(this.props.birthLon, NaN);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      return { lat, lon, name: this.props.birthCityName };
    }
    return null;
  }

  initMobileZoom() {
    if (this.props.phone && this.props.active && !this.mobileZoomApplied) {
      this.mobileZoomApplied = this.zoomMap(2);
    }
  }

  zoomMap(factor) {
    return zoomMapByFactor(this.mapRef.current, factor, this.props.phone);
  }

  resetMapZoom() {
    resetMapTransform(this.mapRef.current, this.props.phone);
  }

  focusBirth() {
    const b = this.birthCoord();
    if (!b) return;
    if (this.state.projection === 'orthographic') {
      this.setState({ globeRotate: [-b.lon, -Math.max(-55, Math.min(55, b.lat))] });
    } else {
      flyMapToLonLat(this.mapRef.current, b.lon, b.lat, this.props.phone ? 2.4 : 2.6, this.props.phone);
    }
  }

  selectCity(city) {
    if (!city) return;
    const picked = { name: city.name, region: city.region, lat: city.lat, lon: city.lng };
    if (this.state.projection === 'orthographic') {
      this.setState({ globeRotate: [-city.lng, -Math.max(-55, Math.min(55, city.lat))] });
    } else {
      flyMapToLonLat(this.mapRef.current, city.lng, city.lat, this.props.phone ? 2.8 : 3.0, this.props.phone);
    }
    this.requestPointAt(city.lat, city.lng, { openDrawer: this.props.viewMode === 'pro', city: picked });
  }

  clearSelectedCity() {
    this.setState({ clickMarker: null, selectedCity: null, pointReport: null, pointError: '', pointOpen: false });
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
        const marker = this.state.clickMarker;
        if (marker && !this.state.pointLoading && !this.state.pointReport) this.onMapClick(marker.lat, marker.lon);
      });
    } catch (error) {
      if (!this.unmounted && seq === this._acgSeq) this.setState({ acgData: null, mapPending: false, mapError: reasonText(error) });
    }
  }

  async requestPointAt(lat, lon, { openDrawer = true, city = null } = {}) {
    if (!this.props.active) return;
    const seq = ++this._pointSeq;
    const near = city || (() => {
      const hit = findNearestAcgCity(lat, lon, 180);
      return hit ? { name: hit.name, region: hit.region, lat, lon } : null;
    })();
    const params = { ...this.genParams(), clickLat: lat, clickLon: lon, orb: this.state.orb, hsys: this.state.hsys };
    this.setState({
      clickMarker: { lat, lon },
      selectedCity: near,
      pointOpen: openDrawer,
      pointLoading: true,
      pointReport: null,
      pointError: '',
    });
    try {
      const report = unpack(await invokeUniversalBackendRpc('/location/acgpoint', params));
      if (this.unmounted || !this.props.active || seq !== this._pointSeq) return;
      if (!isRealAcgPointReport(report)) throw new Error('未收到完整的落点结果');
      this.setState({ pointReport: report, pointLoading: false });
    } catch (error) {
      if (!this.unmounted && seq === this._pointSeq) this.setState({ pointReport: null, pointLoading: false, pointError: reasonText(error) });
    }
  }

  async onMapClick(lat, lon) {
    return this.requestPointAt(lat, lon, { openDrawer: true });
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
    const { mapPending, mapError, pointError, eventPending, eventError, mobileQuickOpen, selectedCity, projection, globeRotate } = this.state;
    const original = super.render();
    const [toolbar, mapRow, ...content] = React.Children.toArray(original.props.children);
    const [dateCol, actionsColumn] = React.Children.toArray(toolbar.props.children);
    const actionNodes = React.Children.toArray(actionsColumn.props.children);
    const effectiveLines = this.effectiveLinesSet();
    const birth = this.birthCoord();

    const mapColumn = React.Children.only(mapRow.props.children);
    const mapChildren = React.Children.toArray(mapColumn.props.children).map((child) =>
      child.type === AcgD3Map
        ? React.cloneElement(child, {
            ref: this.mapRef,
            lines: effectiveLines,
            height: '100%',
            globeRotate,
          })
        : child,
    );

    const searchPill = (
      <AcgMapSearchPill
        acgData={this.state.acgData}
        effectiveLines={effectiveLines}
        selectedCity={selectedCity}
        onSelectCity={(city) => this.selectCity(city)}
        onClearSelectedCity={() => this.clearSelectedCity()}
        compact={this.props.phone}
      />
    );

    const themeBar = (
      <AcgThemeFilterBar
        themeFilter={this.props.themeFilter || 'all'}
        onThemeChange={(next) => this.props.onThemeChange?.(next)}
        compact={this.props.phone}
      />
    );

    const floatingControls = (
      <AcgFloatingMapControls
        phone={this.props.phone}
        projection={projection}
        onSetProjection={(next) => {
          this.setState({ projection: next }, () => {
            if (next === 'orthographic') this.resetMapZoom();
          });
        }}
        globeRotate={globeRotate}
        onGlobeRotate={(next) => this.setState({ globeRotate: next })}
        birthCoord={birth}
        onFocusBirth={() => this.focusBirth()}
        onZoomIn={() => this.zoomMap(1.5)}
        onZoomOut={() => this.zoomMap(1 / 1.5)}
        onResetZoom={() => this.resetMapZoom()}
      />
    );

    const mobileZoom = this.props.phone ? (
      <div className="acg-mobile-map-zoom" data-canvas-glass="dense">
        <ViewportControls
          subject="地图"
          fitLabel="显示地图全图"
          onZoom={(factor) => this.zoomMap(factor > 1 ? 1.5 : 1 / 1.5)}
          onFit={() => this.resetMapZoom()}
        />
      </div>
    ) : null;

    let mobileDock = null;
    let mobileQuick = null;
    if (this.props.phone) {
      const [lines, layers, reference, ...quickActions] = actionNodes;
      mobileDock = this.props.active ? (
        <div className="acg-mobile-inline-dock" role="group" aria-label="占星地图操作">
          {React.cloneElement(lines, { 'aria-label': '行星线选择' }, '选线')}
          {React.cloneElement(layers, { 'aria-label': '图层与设置' }, '图层')}
          {React.cloneElement(reference, { 'aria-label': '含义速查' }, '速查')}
          <ShadcnButton
            unstyled
            ref={this.mobileMore}
            type="button"
            aria-label="更多地图操作"
            aria-haspopup="dialog"
            aria-expanded={mobileQuickOpen}
            onClick={() => this.setState({ mobileQuickOpen: true })}
          >
            更多
          </ShadcnButton>
        </div>
      ) : null;
      mobileQuick = (
        <AppModal
          key="quick"
          title="地图快捷操作"
          phoneSheet
          snapPoints={[0.5, 0.88]}
          open={this.props.active && mobileQuickOpen}
          onClose={() => this.setState({ mobileQuickOpen: false })}
          finalFocus={() => (this.props.active ? this.mobileMore.current : null)}
          className="xy-mobile-workbench-overlay acg-mobile-quick"
        >
          <div className="acg-mobile-quick-actions">{quickActions}</div>
        </AppModal>
      );
    }

    const topHud = (
      <div className={`acg-stage-hud-bar${this.props.phone ? ' is-phone' : ''}`} key="acg-hud-bar">
        {searchPill}
        {!this.props.phone ? themeBar : null}
      </div>
    );

    const desktopUtilityRibbon = !this.props.phone ? (
      <div className="acg-utility-ribbon" key="acg-utility-ribbon" aria-label="占星地图图层与参数栏">
        <div className="acg-utility-actions">{actionNodes}</div>
      </div>
    ) : null;

    const mapTimePill = (
      <div className="acg-map-time-pill" key="acg-map-time-pill">{dateCol.props.children}</div>
    );

    const mobileSubBar = this.props.phone ? (
      <div className="acg-mobile-sub-bar" key="acg-mobile-sub-bar">
        {themeBar}
        {mobileDock}
        {mobileQuick}
      </div>
    ) : null;

    const workbenchMapRow = React.cloneElement(
      mapRow,
      {
        className: `${mapRow.props.className || ''} acg-map-stage-row`.trim(),
        style: { ...mapRow.props.style, width: '100%' },
      },
      React.cloneElement(
        mapColumn,
        {
          className: `${mapColumn.props.className || ''} acg-map-stage-col`.trim(),
          style: { ...mapColumn.props.style, width: '100%', flex: '1 1 100%', display: 'flex', flexDirection: 'column', minWidth: 0, position: 'relative' },
        },
        <WorkbenchCanvas fit="flow" className="acg-reference-canvas">{mapChildren}</WorkbenchCanvas>,
        mapTimePill,
        floatingControls,
        mobileZoom,
      ),
    );

    const enhancedContent = content.map((child) => {
      if (React.isValidElement(child) && child.type === AcgPointPanel) {
        return (
          <AcgPointSheet
            key="acg-point-sheet"
            open={Boolean(child.props.open)}
            loading={Boolean(child.props.loading)}
            report={child.props.report}
            placeName={selectedCity?.name || null}
            placeRegion={selectedCity?.region || null}
            onClose={child.props.onClose}
          />
        );
      }
      if (React.isValidElement(child) && child.type === AcgReferencePanel) {
        return (
          <AcgReferenceSheet
            key="acg-reference-sheet"
            open={Boolean(child.props.open)}
            activeLines={child.props.activeLines}
            planets={child.props.planets}
            onClose={child.props.onClose}
          />
        );
      }
      return child;
    });

    const page = React.cloneElement(
      original,
      { className: `${original.props.className || ''} acg-ios27-shell` },
      topHud,
      workbenchMapRow,
      desktopUtilityRibbon,
      mobileSubBar,
      ...enhancedContent,
    );

    return (
      <div className={`acg-reference-workbench${this.props.viewMode === 'pro' ? ' is-pro' : ' is-plain'}`}>
        {(mapPending || eventPending) && (
          <div className="acg-reference-status" role="status">
            {eventPending ? '正在查询事件时刻…' : '正在计算地图…'}
          </div>
        )}
        {mapError && (
          <div className="acg-reference-status" role="alert">
            <span>地图计算失败：{mapError}</span>
            <ShadcnButton size="xs" variant="outline" type="button" onClick={() => this.requestAcg(this.genParams())}>重试</ShadcnButton>
          </div>
        )}
        {pointError && (
          <div className="acg-reference-status" role="alert">
            <span>落点计算失败：{pointError}</span>
            <ShadcnButton
              size="xs"
              variant="outline"
              type="button"
              onClick={() => {
                const m = this.state.clickMarker;
                if (m) this.onMapClick(m.lat, m.lon);
              }}
            >
              重试落点
            </ShadcnButton>
          </div>
        )}
        {eventError && (
          <div className="acg-reference-status" role="alert">
            <span>事件查询失败：{eventError}</span>
          </div>
        )}
        {page}
      </div>
    );
  }
}

export function AcgReferenceWorkbench(props) {
  const { chart, dateStr, timeStr, zone, lon, lat, active = true, viewMode = 'plain', themeFilter, onThemeChange, controllerRef, onLiveStateChange } = props;
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const visible = useContext(TechniqueVisibility);
  const key = JSON.stringify([dateStr, timeStr, zone, lon, lat, chart?.params?.ad, chart?.params?.gpsLat, chart?.params?.gpsLon, chart?.params?.name, chart?.params?.pos]);
  const input = { chart, dateStr, timeStr, zone, lon, lat };
  const fields = useMemo(() => buildAcgFields(input), [key]);
  const missing = acgMissingInputs(input);
  if (missing.length) return <p role="alert">缺少出生资料：{missing.join('、')}，无法计算占星地图。</p>;
  return (
    <AcgReferencePage
      fields={fields}
      chart={chart}
      birthLat={lat ?? chart?.params?.lat}
      birthLon={lon ?? chart?.params?.lon}
      birthCityName={chart?.params?.cityName || chart?.params?.pos || ''}
      sourceSignature={sourceSignature(props.sourceChart || chart)}
      inputKey={key}
      active={active && visible}
      phone={phone}
      viewMode={viewMode}
      themeFilter={themeFilter}
      onThemeChange={onThemeChange}
      controllerRef={controllerRef}
      onLiveStateChange={onLiveStateChange}
    />
  );
}

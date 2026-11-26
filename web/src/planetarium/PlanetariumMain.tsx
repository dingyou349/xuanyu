import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Button as ShadcnButton } from "@/components/ui/button";
import React, { Component, createRef, type ReactNode } from "react";
import { DateTime } from "./dateTime";
import { parseCivilInputDate } from "../platform/calendar/civilCalendar";
import { PlanetariumLayersPanel } from "../renderers/planetarium/PlanetariumLayersPanel";
import "./planetarium.css";

export interface PlanetariumMainProps {
	active?: boolean;
	height?: number | string;
	fields?: Record<string, any>;
	fieldsAry?: any[];
	chartParams?: {
		date?: string;
		time?: string;
		latitude?: number;
		longitude?: number;
		zone?: string;
		[key: string]: any;
	};
	theme?: string;
	[key: string]: any;
}

interface PlanetariumMainState {
	LoadedComponent: any;
	loadError: string | null;
	runtimeLoadMs: number;
	/** 视图：原版 3D 场景（默认）／七图层 2D 天图（真实数据面板，见 renderers/planetarium） */
	viewMode: "scene" | "layers";
}

// Multiple mounted entrances share the same in-flight script request.
let babylonRuntimeInFlight: Promise<void> | null = null;

export class PlanetariumMain extends Component<PlanetariumMainProps, PlanetariumMainState> {
	private mounted = false;
	private sceneRef = createRef<any>();
	private normalizedKey: string | null = null;
	private normalizedFields: Record<string, any> | null = null;
	private observationSnapshot: { key: string; time: any; observerOverride: any; magLimit: number } | null = null;

	constructor(props: PlanetariumMainProps) {
		super(props);
		this.state = {
			LoadedComponent: null,
			loadError: null,
			runtimeLoadMs: 0,
			viewMode: "scene",
		};
	}

	componentDidMount() {
		this.mounted = true;
		if (this.props.active !== false) {
			this.ensureLoaded();
		}
	}

	componentDidUpdate(prevProps: PlanetariumMainProps) {
		if (!prevProps.active && this.props.active) {
			this.ensureLoaded();
		}
		if (prevProps.active && !this.props.active) {
			this.setState({
				LoadedComponent: null,
			});
		}
	}

	ensureLoaded() {
		if (this.state.LoadedComponent) {
			return;
		}
		const started = Date.now();
		if (this.state.loadError) this.setState({ loadError: null });
		Promise.all([this.loadBabylonRuntime(), import("./PlanetariumBabylon")])
			.then(([, mod]: [void, any]) => {
				if (!this.mounted || this.props.active === false) {
					return;
				}
				this.setState({
					LoadedComponent: mod.default || mod.PlanetariumBabylon || mod,
					loadError: null,
					runtimeLoadMs: Date.now() - started,
				});
			})
			.catch((err) => {
				if (!this.mounted || this.props.active === false) {
					return;
				}
				console.error("[Planetarium] 渲染核心载入失败:", err);
				this.setState({
					loadError: "天文馆三维渲染核心载入失败，请重试或检查网络环境",
				});
			});
	}

	loadBabylonRuntime(): Promise<void> {
		if (typeof window !== "undefined" && (window as any).BABYLON) {
			return Promise.resolve();
		}
		if (babylonRuntimeInFlight) return babylonRuntimeInFlight;
		const pending = new Promise<void>((resolve, reject) => {
			const existing = document.querySelector<HTMLScriptElement>('script[data-horosa-babylon="1"]');
			const script = existing || document.createElement("script");
			const cleanup = () => {
				script.removeEventListener("load", onLoad);
				script.removeEventListener("error", onError);
			};
			const onError = () => {
				cleanup();
				script.remove();
				reject(new Error("Failed to load /vendor/babylon/babylon.js"));
			};
			const onLoad = () => {
				if (!(window as any).BABYLON) return onError();
				cleanup();
				resolve();
			};
			script.addEventListener("load", onLoad);
			script.addEventListener("error", onError);
			if (!existing) {
				const base = (import.meta as any).env?.BASE_URL || "./";
				script.src = `${base.replace(/\/$/, "")}/vendor/babylon/babylon.js`;
				script.async = true;
				script.defer = true;
				script.setAttribute("data-horosa-babylon", "1");
				document.head.appendChild(script);
			}
		});
		babylonRuntimeInFlight = pending.then(
			() => { babylonRuntimeInFlight = null; },
			(error) => { babylonRuntimeInFlight = null; throw error; },
		);
		return babylonRuntimeInFlight;
	}

	componentWillUnmount() {
		this.mounted = false;
	}

	// Normalize incoming chartParams or fields to standard fields expected by Babylon
	getNormalizedFields(): Record<string, any> {
		const { fields, chartParams } = this.props;
		const cp = chartParams || {};
		const lat = cp.latitude !== undefined ? cp.latitude : (fields?.lat?.value ?? 39.9042);
		const lon = cp.longitude !== undefined ? cp.longitude : (fields?.lon?.value ?? 116.4074);
		const dateStr = cp.date || (typeof fields?.date?.value === "string" ? fields.date.value : "2026-10-07");
		const timeStr = cp.time || (typeof fields?.time?.value === "string" ? fields.time.value : "12:00:00");
		const zoneStr = cp.zone || fields?.zone?.value || "+08:00";
		const name = cp.name || fields?.name?.value || "观测地";
		const pos = cp.pos || cp.cityName || cp.place || fields?.pos?.value || "北京";
		const hsys = cp.hsys !== undefined ? cp.hsys : (fields?.hsys?.value ?? 1);
		const key = JSON.stringify([lat, lon, dateStr, timeStr, zoneStr, name, pos, hsys]);
		if (key === this.normalizedKey && this.normalizedFields) return this.normalizedFields;

		const civilDate = parseCivilInputDate(dateStr) ?? {year:2026, month:10, day:7};
		const [hh, mm, ss] = timeStr.split(":").map(Number);

		const dt = new DateTime({
			ad: civilDate.year < 0 ? -1 : 1,
			year: Math.abs(civilDate.year),
			month: civilDate.month,
			date: civilDate.day,
			hour: Number.isFinite(hh) ? hh : 12,
			minute: mm || 0,
			second: ss || 0,
			zone: zoneStr,
		});
		dt.calcJdn();

		this.normalizedKey = key;
		this.normalizedFields = {
			lat: { value: lat },
			lon: { value: lon },
			gpsLat: { value: lat },
			gpsLon: { value: lon },
			name: { value: name },
			pos: { value: pos },
			hsys: { value: hsys },
			date: {
				value: {
					year: dt.year,
					month: dt.month,
					date: dt.date,
					ad: dt.ad,
				},
			},
			time: { value: dt },
			zone: { value: zoneStr },
		};
		return this.normalizedFields;
	}

	private changeView = (viewMode: "scene" | "layers") => {
		if (viewMode === "layers" && this.state.viewMode === "scene") {
			const scene = this.sceneRef.current;
			if (scene?.state?.time) {
				this.getNormalizedFields();
				this.observationSnapshot = {
					key: this.normalizedKey!,
					time: scene.state.time.clone ? scene.state.time.clone() : scene.state.time,
					observerOverride: scene.state.observerOverride ? { ...scene.state.observerOverride } : null,
					magLimit: scene.state.magLimit,
				};
			}
		}
		this.setState({ viewMode });
	};

	private currentObservation() {
		this.getNormalizedFields();
		return this.observationSnapshot?.key === this.normalizedKey ? this.observationSnapshot : null;
	}

	/** 视图切换：3D 星空（原版场景）／七图层天图（真实数据 2D 面板）。 */
	renderViewSwitch(): ReactNode {
		const mode = this.state.viewMode;
		return (
			<RadioGroup<"scene" | "layers"> liquidTabs className="planetarium-view-switch flex" aria-label="天文馆视图"
				value={mode} onValueChange={this.changeView}>
				<RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
					value="scene"
					className={mode === "scene" ? "is-on" : ""}
				>
					3D 星空
				</RadioGroupItem>
				<RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
					value="layers"
					className={mode === "layers" ? "is-on" : ""}
				>
					七图层天图
				</RadioGroupItem>
			</RadioGroup>
		);
	}

	/** 七图层 2D 天图：真实数据来自 Rust（chart3d/命盘/派生盘）+ 原版图层代码；缺来源显式未取数。 */
	renderLayersView(): ReactNode {
		const effectiveFields = this.getNormalizedFields();
		const observation = this.currentObservation();
		const time = observation?.time ?? effectiveFields.time.value;
		const location = observation?.observerOverride;
		const chartParams = {
			...this.props.chartParams,
			date: time.format("YYYY-MM-DD"),
			time: time.format("HH:mm:ss"),
			zone: time.zone,
			latitude: location?.gpsLat ?? effectiveFields.gpsLat.value,
			longitude: location?.gpsLon ?? effectiveFields.gpsLon.value,
			pos: location?.label ?? effectiveFields.pos.value,
			name: effectiveFields.name.value,
			hsys: effectiveFields.hsys.value,
		};
		const panelHeight =
			typeof this.props.height === "number" && Number.isFinite(this.props.height)
				? this.props.height
				: 520;
		return (
			<div className="horosa-planetarium-page planetarium-layers-view" data-theme={this.props.theme}>
				{this.renderViewSwitch()}
				<PlanetariumLayersPanel
					active={this.props.active !== false}
					chartParams={chartParams}
					fields={effectiveFields}
					magLimit={observation?.magLimit}
					theme={this.props.theme}
					height={panelHeight}
				/>
			</div>
		);
	}

	render(): ReactNode {
		if (this.props.active === false) {
			return null;
		}
		if (this.state.viewMode === "layers") {
			return this.renderLayersView();
		}
		const LoadedComponent = this.state.LoadedComponent;
		if (this.state.loadError) {
			return (
				<div className="horosa-planetarium-page horosa-planetarium-loading" data-theme={this.props.theme}>
					{this.renderViewSwitch()}
					<div className="planetarium-error-card" role="alert">
						<div>{this.state.loadError}</div>
						<ShadcnButton unstyled type="button" onClick={() => this.ensureLoaded()}>
							重新加载三维场景
						</ShadcnButton>
					</div>
				</div>
			);
		}
		if (!LoadedComponent) {
			return (
				<div className="horosa-planetarium-page horosa-planetarium-loading" data-theme={this.props.theme}>
					{this.renderViewSwitch()}
					<div className="planetarium-loading-indicator">
						<div className="planetarium-spinner" />
						<div>正在载入 3D 真实星空天文馆核心...</div>
						<small style={{ opacity: 0.65, marginTop: "6px" }}>初始化天球坐标系与恒星星表</small>
					</div>
				</div>
			);
		}

		const effectiveFields = this.getNormalizedFields();
		return (
			<div className="horosa-planetarium-wrapper" data-theme={this.props.theme}>
				{this.renderViewSwitch()}
				<LoadedComponent
					{...this.props}
					ref={this.sceneRef}
					fields={effectiveFields}
					initialObservation={this.currentObservation()}
					active={true}
					runtimeLoadMs={this.state.runtimeLoadMs}
				/>
			</div>
		);
	}
}

export default PlanetariumMain;

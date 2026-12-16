import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import React, { useId, useRef, useState, type ReactNode } from "react";
import { OverlayDialog } from "../components/ui/adaptive-dialog";

export interface GeoLocationRecord {
	lat: number;
	lng: number;
	name: string;
	zone?: string;
	gpsLat?: number;
	gpsLng?: number;
}

export interface GeoCoordModalProps {
	children: ReactNode;
	lat?: number;
	lng?: number;
	onOk: (rec: GeoLocationRecord) => void;
}

const PRESET_OBSERVATORIES: { name: string; lat: number; lng: number; zone: string }[] = [
	{ name: "北京 · 国家天文台", lat: 40.003, lng: 116.381, zone: "+08:00" },
	{ name: "兴隆 · 郭守敬望远镜(LAMOST)", lat: 40.394, lng: 117.575, zone: "+08:00" },
	{ name: "南京 · 紫金山天文台", lat: 32.067, lng: 118.825, zone: "+08:00" },
	{ name: "贵州 · 中国天眼(FAST)", lat: 25.653, lng: 106.857, zone: "+08:00" },
	{ name: "上海 · 佘山天文台", lat: 31.096, lng: 121.192, zone: "+08:00" },
	{ name: "西藏 · 阿里天文观测基地", lat: 32.326, lng: 80.052, zone: "+08:00" },
	{ name: "成都", lat: 30.572, lng: 104.066, zone: "+08:00" },
	{ name: "西安", lat: 34.341, lng: 108.939, zone: "+08:00" },
	{ name: "广州", lat: 23.129, lng: 113.264, zone: "+08:00" },
	{ name: "东京 · 国立天文台", lat: 35.674, lng: 139.538, zone: "+09:00" },
	{ name: "格林威治皇家天文台", lat: 51.476, lng: -0.0005, zone: "+00:00" },
	{ name: "夏威夷 · 莫纳克亚天文台", lat: 19.823, lng: -155.469, zone: "-10:00" },
];

function GeoCoordModal({ children, lat, lng, onOk }: GeoCoordModalProps) {
	const formId = useId();
	const trigger = useRef<HTMLSpanElement>(null);
	const fullscreen = typeof document === "undefined" ? null : document.fullscreenElement
		|| (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement;
	const portalContainer = fullscreen && typeof HTMLElement !== "undefined" && fullscreen instanceof HTMLElement
		&& trigger.current && fullscreen.contains(trigger.current)
		? fullscreen : undefined;
	const [open, setOpen] = useState(false);
	const [customName, setCustomName] = useState("自定义观测地");
	const [customLatText, setCustomLatText] = useState<string>(String(Number.isFinite(lat) ? lat : 39.9042));
	const [customLngText, setCustomLngText] = useState<string>(String(Number.isFinite(lng) ? lng : 116.4074));
	const [customZone, setCustomZone] = useState("+08:00");
	const [coordError, setCoordError] = useState("");

	const parseCoord = (raw: string, min: number, max: number): number | null => {
		const trimmed = raw.trim();
		if (!trimmed) return null;
		const num = Number(trimmed);
		return Number.isFinite(num) && num >= min && num <= max ? num : null;
	};

	const handleSelectPreset = (p: typeof PRESET_OBSERVATORIES[0]) => {
		onOk({
			lat: p.lat,
			lng: p.lng,
			name: p.name,
			zone: p.zone,
		});
		setOpen(false);
	};

	const handleConfirmCustom = () => {
		const parsedLat = parseCoord(customLatText, -90, 90);
		if (parsedLat === null) { setCoordError("请输入 -90 到 90 之间的有效纬度（南纬填负数）。"); return; }
		const parsedLng = parseCoord(customLngText, -180, 180);
		if (parsedLng === null) { setCoordError("请输入 -180 到 180 之间的有效经度（西经填负数）。"); return; }
		setCoordError("");
		onOk({
			lat: parsedLat,
			lng: parsedLng,
			name: customName.trim() || "自定义观测地",
			zone: customZone,
		});
		setOpen(false);
	};

	return (
		<>
			<span ref={trigger} onClick={() => setOpen(true)} style={{ display: "inline-block" }}>
				{children}
			</span>
				<OverlayDialog open={open} label="观测地与经纬度选择" className="planetarium-modal-dialog" backdropClassName="planetarium-modal-overlay" onClose={() => setOpen(false)} container={portalContainer}>
						<div className="modal-header">
							<h3>观测地与经纬度选择</h3>
							<ShadcnButton unstyled type="button" className="close-btn" aria-label="关闭观测地选择" onClick={() => setOpen(false)}>
								✕
							</ShadcnButton>
						</div>

						<div className="modal-body">
							<div className="preset-section">
								<div className="section-subtitle">知名天文观测站 / 城市预设</div>
								<div className="preset-grid">
									{PRESET_OBSERVATORIES.map((p) => (
										<ShadcnButton unstyled
											key={p.name}
											type="button"
											className="preset-btn"
											onClick={() => handleSelectPreset(p)}
										>
											<strong>{p.name}</strong>
											<small>
												{Math.abs(p.lat).toFixed(2)}°{p.lat < 0 ? "S" : "N"}, {Math.abs(p.lng).toFixed(2)}°{p.lng < 0 ? "W" : "E"} ({p.zone})
											</small>
										</ShadcnButton>
									))}
								</div>
							</div>

							<div className="custom-section">
								<div className="section-subtitle">精确自定义经纬度</div>
								<div className="custom-form-grid">
									<label htmlFor={`${formId}-name`}>地点名称：</label>
									<ShadcnInput unstyled id={`${formId}-name`}
										type="text"
										value={customName}
										onChange={(e) => setCustomName(e.target.value)}
									/>

									<label htmlFor={`${formId}-lat`}>纬度 (°N / -S)：</label>
									<ShadcnInput unstyled id={`${formId}-lat`}
										type="text"
										inputMode="decimal"
										value={customLatText}
										placeholder="-90 ~ 90"
										onChange={(e) => { setCustomLatText(e.target.value); setCoordError(""); }}
									/>

									<label htmlFor={`${formId}-lng`}>经度 (°E / -W)：</label>
									<ShadcnInput unstyled id={`${formId}-lng`}
										type="text"
										inputMode="decimal"
										value={customLngText}
										placeholder="-180 ~ 180"
										onChange={(e) => { setCustomLngText(e.target.value); setCoordError(""); }}
									/>

									<label htmlFor={`${formId}-zone`}>时区：</label>
									<ShadcnInput unstyled id={`${formId}-zone`}
										type="text"
										value={customZone}
										onChange={(e) => setCustomZone(e.target.value)}
										placeholder="+08:00"
									/>
								</div>
								{coordError && <p role="alert" className="mt-2 text-xs text-xy-danger">{coordError}</p>}
								<div className="custom-actions">
									<ShadcnButton unstyled type="button" className="btn-confirm" onClick={handleConfirmCustom}>
										应用此观测地
									</ShadcnButton>
								</div>
							</div>
						</div>
				</OverlayDialog>
		</>
	);
}

export default GeoCoordModal;

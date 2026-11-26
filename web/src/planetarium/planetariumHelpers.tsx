import React, { type ReactNode } from "react";
import { DateTime } from "./dateTime";

export function splitDegree(deg: number): [number, number, number] {
	const d = Math.floor(deg);
	const minTotal = (deg - d) * 60;
	const m = Math.floor(minTotal);
	const s = Math.round((minTotal - m) * 60);
	return [d, m, s];
}

export function convertLatToStr(degree: number | string): string {
	const v = parseFloat(degree + "");
	const dir = Number.isFinite(v) && v < 0 ? "s" : "n";
	const deg = splitDegree(Math.abs(Number.isFinite(v) ? v : 0));
	const min = Math.abs(deg[1] || 0);
	return `${Math.abs(deg[0] || 0)}${dir}${min >= 10 ? min : "0" + min}`;
}

export function convertLonToStr(degree: number | string): string {
	const v = parseFloat(degree + "");
	const dir = Number.isFinite(v) && v < 0 ? "w" : "e";
	const deg = splitDegree(Math.abs(Number.isFinite(v) ? v : 0));
	const min = Math.abs(deg[1] || 0);
	return `${Math.abs(deg[0] || 0)}${dir}${min >= 10 ? min : "0" + min}`;
}

export function formatLonDms(lng: number | string): string {
	const v = parseFloat(lng + "");
	if (!Number.isFinite(v)) return "";
	const dir = v < 0 ? "W" : "E";
	const dms = splitDegree(Math.abs(v));
	return `${dms[0]}°${dms[1]}′${dms[2]}″${dir}`;
}

export function dstAwareZoneAt(lat: number, lon: number, _dateStr?: string): { offset: string } {
	// Standard timezone by longitude (each 15 degrees = 1 hour)
	const hourOffset = Math.round(lon / 15);
	const sign = hourOffset >= 0 ? "+" : "-";
	const absH = String(Math.abs(hourOffset)).padStart(2, "0");
	return { offset: `${sign}${absH}:00` };
}

// Performance and timing flags
export const planetariumRenderGatingEnabled = () => true;
export const planetariumOnDemandRenderEnabled = () => true;
export const planetariumMetricsThrottleEnabled = () => true;
export const planetariumTimeEditDebounceEnabled = () => true;
export const markPanelReady = (_key?: string) => {};

// Zoom domain helpers
export function fixedPopupFrame() {
	const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
	const vh = typeof window !== "undefined" ? window.innerHeight : 800;
	return {
		scale: 1,
		viewportWidth: vw,
		viewportHeight: vh,
		toFixed(px: number) {
			return px;
		},
	};
}

export function pointerLocalRatio(_el?: HTMLElement | null, _rect?: DOMRect | null) {
	return 1;
}

// Page settings persistence store
export function definePageSettings(pageKey: string, schema: Record<string, any>) {
	const storageKey = `horosa_settings_${pageKey}`;
	return {
		load() {
			try {
				const defaults = this.getDefaults();
				const raw = localStorage.getItem(storageKey);
				if (!raw) return defaults;
				const parsed = JSON.parse(raw);
				const merged: Record<string, any> = { ...defaults };
				Object.keys(defaults).forEach((k) => {
					if (schema[k]?.type === "map" && parsed[k] && typeof parsed[k] === "object") {
						merged[k] = { ...defaults[k], ...parsed[k] };
					} else if (parsed[k] !== undefined && parsed[k] !== null) {
						merged[k] = parsed[k];
					}
				});
				return merged;
			} catch {
				return this.getDefaults();
			}
		},
		save(values: Record<string, any>) {
			try {
				const current = this.load();
				localStorage.setItem(storageKey, JSON.stringify({ ...current, ...values }));
			} catch {
				// ignore
			}
		},
		saveMapEntry(field: string, subKey: string, val: any) {
			const current = this.load();
			if (!current[field]) current[field] = {};
			current[field][subKey] = val;
			this.save(current);
		},
		getDefaults() {
			const defaults: Record<string, any> = {};
			Object.entries(schema).forEach(([k, spec]) => {
				if (spec.def !== undefined) {
					defaults[k] = spec.def;
				} else if (spec.type === "map" && spec.keys) {
					defaults[k] = {};
					Object.entries(spec.keys).forEach(([subK, subSpec]: [string, any]) => {
						defaults[k][subK] = subSpec.def !== undefined ? subSpec.def : null;
					});
				} else {
					defaults[k] = null;
				}
			});
			return defaults;
		},
	};
}

// Icons
export function XQIcon({ name, className }: { name: string; className?: string }) {
	if (name === "prev") {
		return (
			<svg
				className={className}
				viewBox="0 0 24 24"
				width="14"
				height="14"
				stroke="currentColor"
				fill="none"
				strokeWidth="2"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<polyline points="15 18 9 12 15 6" />
			</svg>
		);
	}
	return <span className={className}>✦</span>;
}

// Quick time display text
export function QuickTimeText({
	children,
	className,
	role,
	title,
	onClick,
	innerRef,
}: {
	children?: ReactNode;
	className?: string;
	role?: string;
	title?: string;
	onClick?: () => void;
	value?: DateTime;
	onQuickCommit?: (val: string) => void;
	innerRef?: any;
}) {
	return (
		<div
			ref={innerRef}
			className={className}
			role={role}
			title={title}
			onClick={onClick}
			style={{ cursor: "pointer", userSelect: "none" }}
		>
			{children}
		</div>
	);
}

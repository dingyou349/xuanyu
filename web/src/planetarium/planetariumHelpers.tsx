import React, { type ReactNode, type Ref } from "react";
import { DateTime } from "./dateTime";

function splitDegree(deg: number): [number, number, number] {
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

export function dstAwareZoneAt(_lat: number, lon: number, _dateStr?: string): { offset: string } {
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

export function pointerLocalRatio(_el?: HTMLElement | null, _rect?: DOMRect | null): { kx: number; ky: number } {
	return { kx: 1, ky: 1 };
}

export interface PageSettingFieldSpec {
	def?: unknown;
	type?: "map" | "number" | "boolean" | "string";
	min?: number;
	max?: number;
	oneOf?: readonly string[];
	keys?: Record<string, { def?: unknown }>;
}

export type PageSettingsSchema = Record<string, PageSettingFieldSpec>;

export interface PageSettingsStore<T extends Record<string, unknown> = Record<string, unknown>> {
	load(): T;
	save(values: Partial<T>): void;
	saveMapEntry(field: string, subKey: string, val: unknown): void;
	getDefaults(): T;
}

// Page settings persistence store
export function definePageSettings<T extends Record<string, unknown> = Record<string, unknown>>(
	pageKey: string,
	schema: PageSettingsSchema,
): PageSettingsStore<T> {
	const storageKey = `xuanyu_settings_${pageKey}`;
	return {
		load(): T {
			try {
				const defaults = this.getDefaults();
				const raw = localStorage.getItem(storageKey);
				if (!raw) return defaults;
				const parsed = JSON.parse(raw) as Record<string, unknown>;
				const merged: Record<string, unknown> = { ...defaults };
				Object.keys(defaults).forEach((k) => {
					const defVal = defaults[k];
					const parsedVal = parsed[k];
					if (
						schema[k]?.type === "map"
						&& parsedVal
						&& typeof parsedVal === "object"
						&& defVal
						&& typeof defVal === "object"
					) {
						merged[k] = { ...(defVal as Record<string, unknown>), ...(parsedVal as Record<string, unknown>) };
					} else if (parsedVal !== undefined && parsedVal !== null) {
						merged[k] = parsedVal;
					}
				});
				return merged as T;
			} catch {
				return this.getDefaults();
			}
		},
		save(values: Partial<T>): void {
			try {
				const current = this.load();
				localStorage.setItem(storageKey, JSON.stringify({ ...current, ...values }));
			} catch {
				// ignore
			}
		},
		saveMapEntry(field: string, subKey: string, val: unknown): void {
			const current = this.load() as Record<string, unknown>;
			const prevMap = current[field] && typeof current[field] === "object"
				? (current[field] as Record<string, unknown>)
				: {};
			current[field] = { ...prevMap, [subKey]: val };
			this.save(current as Partial<T>);
		},
		getDefaults(): T {
			const defaults: Record<string, unknown> = {};
			Object.entries(schema).forEach(([k, spec]) => {
				if (spec.def !== undefined) {
					defaults[k] = spec.def;
				} else if (spec.type === "map" && spec.keys) {
					const mapDef: Record<string, unknown> = {};
					Object.entries(spec.keys).forEach(([subK, subSpec]) => {
						mapDef[subK] = subSpec.def !== undefined ? subSpec.def : null;
					});
					defaults[k] = mapDef;
				} else {
					defaults[k] = null;
				}
			});
			return defaults as T;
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
	innerRef?: Ref<HTMLDivElement>;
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

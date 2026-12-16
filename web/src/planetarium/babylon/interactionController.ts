// Search suggestions/selection, quick-ask prompt construction, keyboard shortcuts,
// and re-exports of lifecycle/fullscreen helpers for PlanetariumBabylon.

import { requestQuickAsk } from "../../ai/quickAskBridge";
import { suggestStars } from "../planetariumStarSearch";
import { BODY_ENGLISH_LABELS, BODY_LABELS } from "../planetariumConstants";
import {
	bodyName,
	eclipticText,
	skyPositionText,
	zodiacPositionText,
} from "../planetariumFormatters";
import type { SearchSuggestion } from "../planetariumTypes";
import { SKY_MODE_CN, type BabylonHost } from "./babylonConstants";

export {
	applyRenderActivityImpl,
	mountBabylonLifecycleImpl,
	toggleFullscreenImpl,
	unmountBabylonLifecycleImpl,
	updateBabylonLifecycleImpl,
} from "./lifecycleController";

export function getSearchSuggestionsImpl(host: BabylonHost): SearchSuggestion[] {
	const query = `${host.state.searchQuery || ""}`.trim().toLowerCase();
	if (!query) return [];
	const suggestions: SearchSuggestion[] = [];
	const seen = new Set<string>();
	const pushItem = (entry: SearchSuggestion) => {
		if (!entry || seen.has(entry.id)) return;
		seen.add(entry.id);
		suggestions.push(entry);
	};
	const bodies = host.state.data && Array.isArray(host.state.data.bodies) ? host.state.data.bodies : [];
	const bodyLabels: Record<string, string> = BODY_LABELS;
	const bodyEnLabels: Record<string, string> = BODY_ENGLISH_LABELS;
	const bodyIds = bodies.length ? bodies.map((b) => b.id || "").filter(Boolean) : Object.keys(bodyLabels);
	bodyIds.forEach((id) => {
		const zh = bodyLabels[id] || id;
		const en = bodyEnLabels[id] || id;
		if (zh.toLowerCase().includes(query) || en.toLowerCase().includes(query) || id.toLowerCase().includes(query)) {
			pushItem({ id: `body:${id}`, label: zh, sub: en !== zh ? en : "太阳系天体", tag: "天体", flyKey: id });
		}
	});
	const su28 = host.state.data?.traditions && Array.isArray(host.state.data.traditions.su28) ? host.state.data.traditions.su28 : [];
	su28.forEach((s) => {
		const name = s.name || s.id || "";
		if (!name) return;
		if (name.toLowerCase().includes(query) || `${name}宿`.toLowerCase().includes(query)) {
			pushItem({
				id: `su28:${s.id || name}`,
				label: `${name}宿`,
				sub: s.distanceStar ? `距星 ${s.distanceStar}` : "二十八宿",
				tag: "星宿",
				flyKey: s.id || name,
			});
		}
	});
	const beidou = host.state.data?.traditions && Array.isArray(host.state.data.traditions.beidou) ? host.state.data.traditions.beidou : [];
	beidou.forEach((s) => {
		const name = s.name || s.id || "";
		if (!name) return;
		if (name.toLowerCase().includes(query) || "北斗七星".includes(query) || "beidou".includes(query)) {
			pushItem({ id: `beidou:${s.id || name}`, label: name, sub: "北斗七星", tag: "星官", flyKey: s.id || name });
		}
	});
	if (host.renderer?.starIndex && suggestions.length < 8) {
		const starHits = suggestStars(host.renderer.starIndex, query, 8 - suggestions.length);
		starHits.forEach((hit) => {
			const star = hit.star || {};
			const magText = Number.isFinite(Number(hit.mag)) && hit.mag < 90 ? ` · ${Number(hit.mag).toFixed(1)}m` : "";
			pushItem({
				id: `star:${star.id || hit.label}`,
				label: hit.label || star.name || star.id || "",
				sub: `${star.constellation || "恒星"}${magText}`,
				tag: "恒星",
				flyKey: star.id || hit.zh || hit.proper || star.name || "",
			});
		});
	}
	return suggestions.slice(0, 8);
}

export function selectSearchResultImpl(host: BabylonHost, entry: SearchSuggestion | null | undefined): void {
	if (!entry) return;
	host.setState({ searchFocused: false, searchHighlightIdx: -1, searchQuery: entry.label });
	if (!host.renderer) return;
	const picked = host.renderer.flyTo(entry.flyKey);
	if (picked && picked !== true) {
		host.setState({
			selected: picked,
			activeDrawer: "telemetry",
			trackingLocked: true,
			searchMessage: `已定位：${bodyName(picked)}`,
		});
	} else if (picked) {
		host.setState({ activeDrawer: "telemetry", trackingLocked: true, searchMessage: `已定位：${entry.label}` });
	} else {
		host.setState({ searchMessage: "没有找到匹配天体" });
	}
}

export function searchTargetImpl(host: BabylonHost): void {
	const suggestions = host.getSearchSuggestions();
	const idx = host.state.searchHighlightIdx;
	if (idx >= 0 && suggestions[idx]) {
		host.selectSearchResult(suggestions[idx]);
		return;
	}
	const query = `${host.state.searchQuery || ""}`.trim();
	if (!query) {
		host.setState({ searchMessage: "输入天体、宿名或北斗星名" });
		return;
	}
	if (!host.renderer) return;
	const picked = host.renderer.flyTo(query);
	if (picked && picked !== true) {
		host.setState({
			selected: picked,
			activeDrawer: "telemetry",
			trackingLocked: true,
			searchFocused: false,
			searchMessage: `已定位：${bodyName(picked)}`,
		});
		return;
	}
	if (suggestions[0]) {
		host.selectSearchResult(suggestions[0]);
		return;
	}
	host.setState({ searchMessage: "没有找到匹配天体", searchFocused: false });
}

export function askAboutSelectedImpl(host: BabylonHost): void {
	const item = host.state.selected;
	const effectiveFields = host.getEffectiveFields();
	const observerName = host.state.observerOverride
		? host.state.observerOverride.label
		: host.state.data?.observer?.locationName || (effectiveFields.pos?.value ? String(effectiveFields.pos.value) : "") || "当前观测地";
	const timeStr = host.state.time ? `${host.state.time.format("YYYY-MM-DD HH:mm:ss")} (${host.state.time.zone})` : "";
	const sky = host.state.data?.sky || {};
	const skyCn = (sky.mode && SKY_MODE_CN[sky.mode]) || sky.mode || "观测时刻";
	let prompt = "";
	if (item) {
		const name = bodyName(item);
		const posText = skyPositionText(item);
		const eclText = eclipticText(item);
		const zodiac = Number.isFinite(Number(item.lon)) ? zodiacPositionText(item) : "";
		const parts = [
			`观测时刻：${timeStr}，地点：${observerName}（${skyCn}）。`,
			`当前聚焦天体：${name}`,
			zodiac ? `黄道落座：${zodiac}` : "",
			eclText ? `黄经黄纬：${eclText}` : "",
			posText ? `地平坐标：${posText}` : "",
		].filter(Boolean);
		prompt = `${parts.join(" ")} 请结合实时天象与星曜寓意为我解读此星象。`;
	} else {
		prompt = `观测时刻：${timeStr}，地点：${observerName}（${skyCn}）。请简析此时天象重心与主要星曜天时气象。`;
	}
	requestQuickAsk({ origin: "workbench", prompt });
}

export function handleKeyDownImpl(host: BabylonHost, e: KeyboardEvent): void {
	if (!e || e.defaultPrevented) return;
	if (e.metaKey || e.ctrlKey || e.altKey) return;
	if (typeof document !== "undefined" && document.querySelector('.planetarium-modal-dialog, [role="dialog"]')) return;
	const target = e.target as HTMLElement | null;
	const isTextInput =
		target && typeof target.closest === "function"
			? Boolean(target.closest('input, textarea, select, [contenteditable="true"], [role="slider"]'))
			: false;

	if (e.key === "Escape") {
		if (host.state.searchFocused) {
			host.setState({ searchFocused: false, searchHighlightIdx: -1 });
			return;
		}
		if (host.state.activeDrawer) {
			host.setState({ activeDrawer: null });
			return;
		}
		if (host.state.trackingLocked || host.state.selected) {
			host.setState({ trackingLocked: false, selected: null });
			host.renderer?.setTargetTracking(false);
			host.renderer?.setSelectionHighlight(null, null);
			return;
		}
		if (host.state.fullscreen) {
			host.toggleFullscreen();
			return;
		}
		if (host.state.immersive) {
			host.toggleImmersive();
		}
		return;
	}
	if (isTextInput) return;
	if (e.key === "/") {
		e.preventDefault();
		if (host._searchInputRef.current) {
			host._searchInputRef.current.focus();
			host._searchInputRef.current.select?.();
		}
		host.setState({ searchFocused: true });
		return;
	}
	if (e.code === "Space" || e.key === " ") {
		e.preventDefault();
		host.changeSpeed(host.state.speed === 0 ? 60 : 0);
		return;
	}
	const lower = `${e.key || ""}`.toLowerCase();
	if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown") {
		const cam = host.renderer?.camera;
		if (cam && cam.alpha !== undefined && cam.beta !== undefined) {
			e.preventDefault();
			const step = e.shiftKey ? 0.14 : 0.05;
			if (e.key === "ArrowLeft") cam.alpha -= step;
			else if (e.key === "ArrowRight") cam.alpha += step;
			else if (e.key === "ArrowUp") cam.beta = Math.max(0.08, cam.beta - step);
			else if (e.key === "ArrowDown") cam.beta = Math.min(Math.PI - 0.08, cam.beta + step);
			host.markInteraction();
		}
	} else if (e.key === "+" || e.key === "=" || e.key === "-" || e.key === "_") {
		if (host.renderer?.zoomBy) {
			e.preventDefault();
			host.renderer.zoomBy(e.key === "+" || e.key === "=" ? 1 : -1);
		}
	} else if (lower === "r") {
		e.preventDefault();
		host.renderer?.resetView?.();
		host.setState({ trackingLocked: false });
	} else if (lower === "h") {
		e.preventDefault();
		host.toggleImmersive();
	} else if (lower === "f") {
		e.preventDefault();
		host.toggleFullscreen();
	} else if (lower === "m") {
		e.preventDefault();
		host.toggleMeasureMode();
	}
}

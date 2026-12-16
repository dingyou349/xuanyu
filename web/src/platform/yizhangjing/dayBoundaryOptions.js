import { defaultAfter23NewDay, defaultLateZiHourUseNextDay } from "./dayBoundary.js";

function resolveSwitch(value, fallback) {
	if (value === 1 || value === "1" || value === true) return 1;
	if (value === 0 || value === "0" || value === false) return 0;
	return fallback();
}

export function resolveDayBoundaryOptions(options) {
	return {
		after23NewDay: resolveSwitch(options?.after23NewDay, defaultAfter23NewDay),
		lateZiHourUseNextDay: resolveSwitch(options?.lateZiHourUseNextDay, defaultLateZiHourUseNextDay),
	};
}

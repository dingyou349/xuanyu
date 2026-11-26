// Lightweight, self-contained DateTime implementation for celestial calendar and planetarium simulation.

export interface DateTimeOptions {
	ad?: number;
	year?: number;
	month?: number;
	date?: number;
	hour?: number;
	minute?: number;
	second?: number;
	zone?: string;
}

export class DateTime {
	ad: number;
	year: number;
	month: number;
	date: number;
	hour: number;
	minute: number;
	second: number;
	zone: string;
	jdn: number;

	static parseZoneOffsetMinutes(zone: string): number {
		if (typeof zone !== "string") return 480; // default UTC+8
		const match = /^([+-])(\d{1,2}):?(\d{2})?$/.exec(zone.trim());
		if (!match) return 480;
		const sign = match[1] === "-" ? -1 : 1;
		const hours = parseInt(match[2], 10);
		const mins = match[3] ? parseInt(match[3], 10) : 0;
		return sign * (hours * 60 + mins);
	}

	static formatZoneOffset(mins: number): string {
		const sign = mins < 0 ? "-" : "+";
		const abs = Math.abs(mins);
		const h = String(Math.floor(abs / 60)).padStart(2, "0");
		const m = String(abs % 60).padStart(2, "0");
		return `${sign}${h}:${m}`;
	}

	static nowInZone(zone?: string): DateTime {
		const z = typeof zone === "string" && /^[+-]\d{2}:\d{2}$/.test(zone) ? zone : "+08:00";
		const offsetMins = DateTime.parseZoneOffsetMinutes(z);
		const now = new Date();
		// Convert UTC time to specified zone
		const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
		const zoneDate = new Date(utcMs + offsetMins * 60000);
		const dt = new DateTime({
			ad: 1,
			zone: z,
			year: zoneDate.getFullYear(),
			month: zoneDate.getMonth() + 1,
			date: zoneDate.getDate(),
			hour: zoneDate.getHours(),
			minute: zoneDate.getMinutes(),
			second: zoneDate.getSeconds(),
		});
		dt.calcJdn();
		return dt;
	}

	constructor(opt?: DateTimeOptions) {
		this.ad = opt && opt.ad !== undefined ? opt.ad : 1;
		this.zone = opt && opt.zone ? opt.zone : "+08:00";

		if (opt && opt.year !== undefined) {
			this.year = opt.year;
			this.month = opt.month || 1;
			this.date = opt.date || 1;
			this.hour = opt.hour || 0;
			this.minute = opt.minute || 0;
			this.second = opt.second || 0;
		} else {
			const now = DateTime.nowInZone(this.zone);
			this.year = now.year;
			this.month = now.month;
			this.date = now.date;
			this.hour = now.hour;
			this.minute = now.minute;
			this.second = now.second;
		}
		this.jdn = 0;
		this.calcJdn();
	}

	clone(): DateTime {
		const res = new DateTime({
			ad: this.ad,
			year: this.year,
			month: this.month,
			date: this.date,
			hour: this.hour,
			minute: this.minute,
			second: this.second,
			zone: this.zone,
		});
		res.jdn = this.jdn;
		return res;
	}

	getJulianDay(): number {
		return this.jdn;
	}

	getOnlyDateNum(): number {
		const a = Math.floor((14 - this.month) / 12);
		let y = this.ad * this.year + 4800 - a;
		if (this.ad < 0) {
			y = y + 1;
		}
		const m = this.month + 12 * a - 3;
		let isGrego = true;
		if (
			this.ad * this.year < 1582 ||
			(this.ad * this.year === 1582 && this.month < 10) ||
			(this.ad * this.year === 1582 && this.month === 10 && this.date < 15)
		) {
			isGrego = false;
		}

		if (isGrego) {
			return (
				this.date +
				Math.floor((153 * m + 2) / 5) +
				365 * y +
				Math.floor(y / 4) -
				Math.floor(y / 100) +
				Math.floor(y / 400) -
				32045
			);
		} else {
			return this.date + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
		}
	}

	getZoneJdn(): number {
		const offsetMins = DateTime.parseZoneOffsetMinutes(this.zone);
		return offsetMins / (24 * 60);
	}

	getTimeNum(): number {
		const n = this.hour + this.minute / 60.0 + this.second / 3600.0;
		return n / 24.0;
	}

	calcJdn(): number {
		const jdn = this.getOnlyDateNum();
		const zonejdn = this.getZoneJdn();
		const tmjdn = this.getTimeNum();
		this.jdn = jdn + tmjdn - zonejdn - 0.5;
		return this.jdn;
	}

	getTimePartsFromJdnTime(jdn: number): [number, number, number, number] {
		const day = Math.floor(Math.abs(jdn));
		const sym = jdn < 0 ? -1 : 1;
		const jdntm = Math.abs(jdn) - day;
		let n = jdntm * 24;
		const h = Math.floor(n);
		n = (n - h) * 60;
		const m = Math.floor(n);
		n = (n - m) * 60;
		let s = Math.floor(n);
		if (n - s >= 0.5) s += 1;
		return [day * sym, h, m, s];
	}

	calDateFromJdn(jdn: number): [number, number, number] {
		const jd = Math.floor(jdn);
		let a = 0;
		let b = 0;
		let c = 0;
		if (jd >= 2299161) {
			a = jd + 32044;
			b = Math.floor((4 * a + 3) / 146097);
			c = a - Math.floor((146097 * b) / 4);
		} else {
			b = 0;
			c = jd + 32082;
		}
		const d = Math.floor((4 * c + 3) / 1461);
		const e = Math.floor(c - Math.floor((1461 * d) / 4));
		const m = Math.floor((5 * e + 2) / 153);
		const day = Math.floor(e + 1 - Math.floor((153 * m + 2) / 5));
		const mon = Math.floor(m + 3 - 12 * Math.floor(m / 10));
		let y = Math.floor(100 * b + d - 4800 + Math.floor(m / 10));
		if (y <= 0) {
			y = y - 1;
		}
		return [y, mon, day];
	}

	calcDateTime(): void {
		const zonejdn = this.getZoneJdn();
		const locjdn = this.jdn + zonejdn + 0.5;
		// 先把本地时刻四舍五入到整秒，再拆日期/时分秒；否则 23:59:59.6
		// 会出现 second=60，播放跨秒/跨日时会显示非法时间。
		let dayJdn = Math.floor(locjdn);
		let secondsOfDay = Math.round((locjdn - dayJdn) * 86400);
		if (secondsOfDay >= 86400) {
			dayJdn += 1;
			secondsOfDay -= 86400;
		} else if (secondsOfDay < 0) {
			dayJdn -= 1;
			secondsOfDay += 86400;
		}
		const dt = this.calDateFromJdn(dayJdn);

		this.ad = dt[0] < 0 ? -1 : 1;
		this.year = Math.abs(dt[0]);
		this.month = dt[1];
		this.date = dt[2];
		this.hour = Math.floor(secondsOfDay / 3600);
		this.minute = Math.floor((secondsOfDay % 3600) / 60);
		this.second = secondsOfDay % 60;
	}

	getMonthDays(year: number, month: number): number {
		if (month === 2) {
			const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
			return isLeap ? 29 : 28;
		}
		if ([4, 6, 9, 11].includes(month)) return 30;
		return 31;
	}

	setYear(y: number): void {
		if (y <= 0) {
			this.ad = -1;
			this.year = Math.abs(y) || 1;
		} else {
			this.ad = 1;
			this.year = y;
		}
		const maxDays = this.getMonthDays(this.year, this.month);
		if (this.date > maxDays) this.date = maxDays;
		this.calcJdn();
	}

	setMonth(m: number): void {
		this.month = Math.max(1, Math.min(12, m));
		const maxDays = this.getMonthDays(this.year, this.month);
		if (this.date > maxDays) this.date = maxDays;
		this.calcJdn();
	}

	setDate(d: number): void {
		const maxDays = this.getMonthDays(this.year, this.month);
		this.date = Math.max(1, Math.min(maxDays, d));
		this.calcJdn();
	}

	setHour(h: number): void {
		this.hour = Math.max(0, Math.min(23, h));
		this.calcJdn();
	}

	setMinute(min: number): void {
		this.minute = Math.max(0, Math.min(59, min));
		this.calcJdn();
	}

	setSecond(s: number): void {
		this.second = Math.max(0, Math.min(59, s));
		this.calcJdn();
	}

	setZone(z: string): void {
		if (typeof z === "string" && z.trim()) {
			this.zone = z.trim();
			this.calcJdn();
		}
	}

	/**
	 * 播放帧推进：按秒（可为负数/小数/极大值）平移儒略日。
	 * 直接用 jdn 累加而不是 calcJdn()，否则每帧的亚秒小数会被字段取整吞掉，
	 * 1x 播放会永远原地不动；日/月/年进档也依赖同一路径跨月跨年。
	 */
	addSecond(seconds: number): void {
		if (!Number.isFinite(seconds) || seconds === 0) return;
		const base = Number.isFinite(this.jdn) && this.jdn !== 0 ? this.jdn : this.calcJdn();
		this.jdn = base + seconds / 86400;
		this.calcDateTime();
	}

	format(fmt?: string): string {
		const m = String(this.month).padStart(2, "0");
		const d = String(this.date).padStart(2, "0");
		const h = String(this.hour).padStart(2, "0");
		const min = String(this.minute).padStart(2, "0");
		const sec = String(this.second).padStart(2, "0");
		const yStr = this.ad < 0 ? `-${this.year}` : String(this.year);

		const fmtstr = (fmt || "YYYY-MM-DD HH:mm:ss").toUpperCase();
		if (fmtstr === "YYYY") return yStr;
		if (fmtstr === "YYYY-MM-DD") return `${yStr}-${m}-${d}`;
		if (fmtstr === "YYYY-MM") return `${yStr}-${m}`;
		if (fmtstr === "HH:MM") return `${h}:${min}`;
		if (fmtstr === "HH:MM:SS" || fmtstr === "HH:MM:SS.S") return `${h}:${min}:${sec}`;
		if (fmtstr === "YYYYMMDDHHMMSS") return `${yStr}${m}${d}${h}${min}${sec}`;
		if (fmtstr === "YYYYMMDD") return `${yStr}${m}${d}`;
		if (fmtstr === "HHMMSS") return `${h}${min}${sec}`;
		return `${yStr}-${m}-${d} ${h}:${min}:${sec}`;
	}
}

export default DateTime;

/* [vendored-acg · 移动端 shim] 原版依赖 moment（仅 CCG 时间地图/日期选择用）。
 * 移动端未随包 moment：这里实现 ACG 实际用到的极小 API 面（构造 / format / clone / add / isValid）。
 * **不参与任何 ACG 线数值计算**；也不移植 moment 的时区语义（时刻一律按钟面原样交给后端）。
 * 移动端实现，不是原版逐字副本。
 */
const pad = (v) => String(v).padStart(2, '0');

class AcgMomentShim {
	constructor(input) {
		if (input instanceof AcgMomentShim) { this.date = new Date(input.date.getTime()); return; }
		if (input instanceof Date) { this.date = new Date(input.getTime()); return; }
		const text = String(input === undefined ? '' : input).trim().replace(/\//g, '-');
		// A date-only value is a civil date, not midnight UTC. Parse it in local
		// time so browsers west of UTC do not send the previous day to CCG.
		const civil = /^(-?\d{1,6})-(\d{2})-(\d{2})$/.exec(text);
		if (civil) {
			const d = new Date(0); d.setHours(0, 0, 0, 0);
			d.setFullYear(Number(civil[1]), Number(civil[2]) - 1, Number(civil[3]));
			this.date = d.getFullYear() === Number(civil[1]) && d.getMonth() === Number(civil[2]) - 1 && d.getDate() === Number(civil[3]) ? d : new Date(NaN);
		} else this.date = text ? new Date(text) : new Date(NaN);
	}
	isValid() { return !Number.isNaN(this.date.getTime()); }
	clone() { return new AcgMomentShim(this.date); }
	add(n, unit) {
		const d = new Date(this.date.getTime());
		if (unit === 'month' || unit === 'months' || unit === 'year' || unit === 'years') {
			// Match Moment's end-of-month clamping for CCG playback.
			const day = d.getDate();
			d.setDate(1);
			d.setMonth(d.getMonth() + n * (unit === 'year' || unit === 'years' ? 12 : 1));
			const last = new Date(d.getTime());
			last.setMonth(last.getMonth() + 1, 0);
			d.setDate(Math.min(day, last.getDate()));
		} else if (unit === 'day' || unit === 'days') d.setDate(d.getDate() + n);
		else d.setTime(d.getTime() + n * 3600000);
		this.date = d;
		return this;
	}
	format(fmt) {
		if (Number.isNaN(this.date.getTime())) return '';
		const d = this.date;
		const map = {
			YYYY: `${d.getFullYear() < 0 ? '-' : ''}${String(Math.abs(d.getFullYear())).padStart(4, '0')}`, MM: pad(d.getMonth() + 1), DD: pad(d.getDate()),
			HH: pad(d.getHours()), mm: pad(d.getMinutes()), ss: pad(d.getSeconds()),
		};
		return String(fmt).replace(/YYYY|MM|DD|HH|mm|ss/g, (k) => map[k]);
	}
	valueOf() { return this.date.getTime(); }
	toDate() { return new Date(this.date.getTime()); }
}

export default function moment(input) { return new AcgMomentShim(input); }
export { AcgMomentShim };

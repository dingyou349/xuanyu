/* [vendored-acg · 移动端 shim] 原版 components/comp/DateTimeInfo.js（出生日期时刻条）。
 * 原版经 antd Row/Col + DateTime 格式化同一行文本；移动端去掉 antd 依赖，直接渲染格式化文本。
 * 移动端实现，不是原版逐字副本。
 */
import { Component } from 'react';

class DateTimeInfo extends Component {
	render() {
		const dt = this.props.value;
		return <div className="acg-datetime-info">{dt && typeof dt.format === 'function' ? dt.format('YYYY-MM-DD HH:mm:ss') : null}</div>;
	}
}

export default DateTimeInfo;

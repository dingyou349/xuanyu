/* [vendored-acg · 移动端 shim] 原版 utils/request.js（后端 HTTP 客户端）。
 * ACG 线数据来自后端 /location/acg（Python astrostudy/acg/ACGraph.py + Swiss Ephemeris），
 * 本仓未移植该引擎、也未接入该通道 → 本 shim **一律 fail-closed 抛错**，
 * 绝不以近似算法、示例或估算数据冒充后端响应。移动端实现，不是原版逐字副本。
 */
export class AcgBackendUnavailableError extends Error {
	constructor(url) {
		super('占星地图需要后端 /location/acg（原版 Python ACGraph.py + Swiss Ephemeris）计算线数据；'
			+ '本仓未接入该通道 → 未取数，拒绝以近似算法冒充。请求地址: ' + url);
		this.name = 'AcgBackendUnavailableError';
		this.url = url;
	}
}

export default async function request(url) {
	throw new AcgBackendUnavailableError(url);
}

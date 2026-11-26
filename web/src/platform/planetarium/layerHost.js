// 天文馆七图层宿主（BABYLON-free）：让原版 PlanetariumBabylon.js 的图层构形代码
// 在无 Babylon 引擎环境（node 测试 / 移动端 SVG 渲染）中真实执行。
//
// 契约（与原版 renderer 实例一致的最小面）：
//   this.layers / this.viewMode / this.showBelowHorizon()
//   makeGroup / material / createTextPlane / registerProjectableMesh / registerProjectableLine
//   BABYLON.MeshBuilder.CreateLines|CreateSphere / BABYLON.Mesh.BILLBOARDMODE_ALL
//
// vendored/planetariumLayers.js 里提取的图层方法以 host 为第一参数（原 `this`）；本宿主的
// record 是「原版会画出什么」的规范记录（线几何/标签/球体/颜色/alpha/可见性），
// 金标冻结（scripts/generate-planetarium-oracle.cjs）与 parity 测试共用同一份记录语义。

export class Color3 {
	constructor(r, g, b) { this.r = r; this.g = g; this.b = b; }
}

export class Vector3 {
	constructor(x, y, z) { this.x = x; this.y = y; this.z = z; }
}

export function createBabylonStub(record) {
	const stub = {
		Color3,
		Vector3,
		Mesh: { BILLBOARDMODE_ALL: 7 },
		MeshBuilder: {
			CreateLines(name, options) {
				const line = {
					name,
					points: (options.points || []).map((p) => ({ x: p.x, y: p.y, z: p.z })),
					color: null,
					alpha: 1,
					parent: null,
					isPickable: true,
					metadata: null,
					enabled: true,
					setEnabled(value) { this.enabled = !!value; },
				};
				record.lines.push(line);
				return line;
			},
			CreateSphere(name, options) {
				const mesh = {
					name,
					diameter: options.diameter,
					position: null,
					material: null,
					parent: null,
					metadata: null,
					enabled: true,
					setEnabled(value) { this.enabled = !!value; },
				};
				record.spheres.push(mesh);
				return mesh;
			},
		},
	};
	return stub;
}

export function createLayerHost(options) {
	const { layers, viewMode = 'ground', belowHorizon = false } = options || {};
	const record = {
		groups: [],
		lines: [],
		spheres: [],
		texts: [],
		materials: [],
		projectableMeshes: [],
		projectableLines: [],
	};
	const host = {
		record,
		layers: Object.assign({}, layers || {}),
		viewMode,
		pickMeshes: [],
		bodyMeshes: {},
		projectableLines: [],
		showBelowHorizon() { return !!belowHorizon; },
		makeGroup(name) { record.groups.push(name); return { name }; },
		material(name, color, alpha) { record.materials.push({ name, color, alpha }); return { name, color, alpha }; },
		createTextPlane(text, size, color, bg) {
			const plane = {
				name: '', text, size, color, bg, position: null, parent: null, metadata: null, enabled: true,
				billboardMode: null,
				setEnabled(value) { this.enabled = !!value; },
			};
			record.texts.push(plane);
			return plane;
		},
		registerProjectableMesh(mesh, source, radius, extra) {
			record.projectableMeshes.push({ name: mesh.name, source, radius, options: toJson(extra === undefined ? null : extra) });
		},
		registerProjectableLine(line, sources, radius, innerRadius) {
			record.projectableLines.push({ name: line.name, radius, innerRadius: innerRadius === undefined ? null : innerRadius });
		},
	};
	const BABYLON = createBabylonStub(record);
	host.BABYLON = BABYLON;
	return host;
}

function toJson(value) {
	return value === undefined ? null : JSON.parse(JSON.stringify(value));
}

/** 规范记录快照（金标冻结与 parity 测试共用；整数/浮点逐位 JSON 化）。 */
export function snapshotLayerRecord(record) {
	return {
		groups: record.groups.slice(),
		lines: record.lines.map((line) => ({
			name: line.name,
			color: toJson(line.color),
			alpha: line.alpha,
			enabled: line.enabled,
			metadata: toJson(line.metadata),
			points: line.points.map((p) => ({ x: p.x, y: p.y, z: p.z })),
		})),
		spheres: record.spheres.map((mesh) => ({
			name: mesh.name,
			diameter: mesh.diameter,
			position: toJson(mesh.position),
			metadata: toJson(mesh.metadata),
		})),
		texts: record.texts.map((text) => ({
			name: text.name,
			text: text.text,
			size: text.size,
			color: text.color,
			enabled: text.enabled,
			metadata: toJson(text.metadata),
			position: text.position ? { x: text.position.x, y: text.position.y, z: text.position.z } : null,
			parentName: text.parent ? text.parent.name || null : null,
		})),
		materials: record.materials.map((m) => ({ name: m.name, color: toJson(m.color), alpha: m.alpha })),
		projectableMeshes: record.projectableMeshes.map((m) => ({ name: m.name, radius: m.radius, options: m.options })),
		projectableLines: record.projectableLines.map((l) => ({ name: l.name, radius: l.radius, innerRadius: l.innerRadius })),
	};
}

/**
 * 把图层方法挂到宿主实例上，使宿主内部互调（如 createOverlayLines → this.createLine /
 * this.createHouseLabels）成立。
 *   hostFirst=true（默认）：vendored 归一化方法（第一参数为 host）→ 包一层转发；
 *   hostFirst=false：原版类方法切片（this 绑定）→ 直接挂载（金标生成脚本执行未改动原版时用）。
 */
export function attachLayerMethods(host, methods, options) {
  const hostFirst = !options || options.hostFirst !== false;
  for (const name of ["createLine", "createShortRadialLine", "createHouseLabels", "createZodiacSectors"]) {
    if (methods && typeof methods[name] === "function") {
      host[name] = hostFirst ? (...args) => methods[name](host, ...args) : methods[name];
    }
  }
  return host;
}

/** 清空记录（多例复用时保持每例记录自洽）。 */
export function resetLayerRecord(record) {
	record.groups.length = 0;
	record.lines.length = 0;
	record.spheres.length = 0;
	record.texts.length = 0;
	record.materials.length = 0;
	record.projectableMeshes.length = 0;
	record.projectableLines.length = 0;
}

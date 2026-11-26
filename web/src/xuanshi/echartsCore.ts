// echartsCore.ts —— echarts 模块化按需注册(1:1 对齐星阙原版，并强化 SVG/Canvas 双渲染器支持)
import * as echarts from 'echarts/core';
import { LineChart, EffectScatterChart, ScatterChart } from 'echarts/charts';
import {
	GridComponent,
	TooltipComponent,
	AxisPointerComponent,
	LegendComponent,
	LegendScrollComponent,
	GeoComponent,
} from 'echarts/components';
import { CanvasRenderer, SVGRenderer } from 'echarts/renderers';
import { LabelLayout } from 'echarts/features';

echarts.use([
	LineChart,
	ScatterChart,
	EffectScatterChart,
	GridComponent,
	TooltipComponent,
	AxisPointerComponent,
	LegendComponent,
	LegendScrollComponent,
	GeoComponent,
	CanvasRenderer,
	SVGRenderer,
	LabelLayout,
]);

export default echarts;
export type { EChartsType } from 'echarts/core';

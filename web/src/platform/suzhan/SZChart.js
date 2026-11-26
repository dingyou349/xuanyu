/* [vendored-suzhan] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: components/suzhan/SZChart.js
 * 原版 sha256: 75707adfd6cd794f857b260c9c2b64fda3115a9eadc9dbda8498156ac85be811
 * 归一化 18 处声明变更（import 路径 / require→import / JSX 扩展名），逐条见
 *   web/tests/fixtures/suzhan-original-source-oracle.json（meta.files["SZChart.js"].normalizations）
 * 正文与原版逐字一致；还原校验: web/tests/suzhan-vendored-sha256.test.ts
 */// ── vendored-body-begin ──
import * as d3 from 'd3';
import * as AstroConst from '../../renderers/astroClassical/astroConst.js';
import Su28ChartCircle from './Su28ChartCircle.js';
import Su28Chart from './Su28Chart.js';
import SZSignChart from './SZSignChart.js';
import SZSignChartCircle from './SZSignChartCircle.js';
import SZBaGuaChart from './SZBaGuaChart.js';
import SZDunJiaChart from './SZDunJiaChart.js';
import SZTaiYiChart from './SZTaiYiChart.js';
import SZFangWeiChart from './SZFangWeiChart.js';
import SZFengYeChart from './SZFengYeChart.js';
import SZNiXiangChart from './SZNiXiangChart.js';
import SZFengYeChartCircle from './SZFengYeChartCircle.js';
import SZFangWeiChartCircle from './SZFangWeiChartCircle.js';
import SZNiXiangChartCircle from './SZNiXiangChartCircle.js';
import SZBaGuaChartCircle from './SZBaGuaChartCircle.js';
import SZDunJiaChartCircle from './SZDunJiaChartCircle.js';
import SZTaiYiChartCircle from './SZTaiYiChartCircle.js';
import * as SZConst from './SZConst.js';

class SZChart {
	constructor(chartid, chartObj, fields, tooltipId, onTipClick){
		this.fields = fields;
		this.chartId = chartid;
		this.chartObj = chartObj;
		this.tooltipId = tooltipId;
		this.onTipClick = onTipClick;
		this.aspectsObj = null;

		this.margin = 20;
		this.svgTopgroup = null;
		this.svg = null;

		this.su28chart = null;

		this.planetDisp = new Set();
		this.chartDisp = 0;

	}

	set chart(chartobj){
		this.chartObj = chartobj;
	}

	draw(){
		if(this.chartObj === undefined || this.chartObj === null ||
			this.chartObj.fixedStarSu28 === undefined || this.chartObj.fixedStarSu28 === null){
			return null;
		}
		let svgdom = document.getElementById(this.chartId); 
		if(svgdom === undefined || svgdom === null){
			return null;
		}
		let width = svgdom.clientWidth;
		let height = svgdom.clientHeight;
		if(width === 0 || height === 0){
			return null;
		}

		let realW = width - this.margin * 2;
		let realH = height - this.margin * 2;

		let svgid = '#' + this.chartId;
		this.svg = d3.select(svgid);
		this.svg.html('');
		this.svg.attr('stroke', AstroConst.AstroColor.Stroke).attr("stroke-width", 1);
	
		this.svgTopgroup = this.svg.append('g');

		let option = {
			x: this.margin,
			y: this.margin,
			width: realW,
			height: realH,
			chartId: this.chartId,
			owner: this.svgTopgroup,
			chartObj: this.chartObj,
			fields: this.fields,
			divTooltip: d3.select('#' + this.tooltipId),
			chartDisp: this.chartDisp,
			planetDisp: this.planetDisp,
			onTipClick: this.onTipClick,
		};

		if(SZConst.SZChart.shape === SZConst.SZChart_Circle){
			if(SZConst.SZChart.chart === SZConst.SZChart_NoExternChart){
				this.su28chart = new Su28ChartCircle(option);
			}else if(SZConst.SZChart.chart === SZConst.SZChart_SignChart){
				this.su28chart = new SZSignChartCircle(option);
			}else if(SZConst.SZChart.chart === SZConst.SZChart_BaGuaChart){
				this.su28chart = new SZBaGuaChartCircle(option);
			}else if(SZConst.SZChart.chart === SZConst.SZChart_DunJiaChart){
				this.su28chart = new SZDunJiaChartCircle(option);
			}else if(SZConst.SZChart.chart === SZConst.SZChart_TaiYiChart){
				this.su28chart = new SZTaiYiChartCircle(option);
			}else if(SZConst.SZChart.chart === SZConst.SZChart_FangWeiChart){
				this.su28chart = new SZFangWeiChartCircle(option);
			}else if(SZConst.SZChart.chart === SZConst.SZChart_FengYeChart){
				this.su28chart = new SZFengYeChartCircle(option);
			}else if(SZConst.SZChart.chart === SZConst.SZChart_NiXiangChart){
				this.su28chart = new SZNiXiangChartCircle(option);
			}else{
				this.su28chart = new Su28ChartCircle(option);
			}	
		}else{
			if(SZConst.SZChart.chart === SZConst.SZChart_NoExternChart){
				this.su28chart = new Su28Chart(option);
			}else if(SZConst.SZChart.chart === SZConst.SZChart_SignChart){
				this.su28chart = new SZSignChart(option);
			}else if(SZConst.SZChart.chart === SZConst.SZChart_BaGuaChart){
				this.su28chart = new SZBaGuaChart(option);
			}else if(SZConst.SZChart.chart === SZConst.SZChart_DunJiaChart){
				this.su28chart = new SZDunJiaChart(option);
			}else if(SZConst.SZChart.chart === SZConst.SZChart_TaiYiChart){
				this.su28chart = new SZTaiYiChart(option);
			}else if(SZConst.SZChart.chart === SZConst.SZChart_FangWeiChart){
				this.su28chart = new SZFangWeiChart(option);
			}else if(SZConst.SZChart.chart === SZConst.SZChart_FengYeChart){
				this.su28chart = new SZFengYeChart(option);
			}else if(SZConst.SZChart.chart === SZConst.SZChart_NiXiangChart){
				this.su28chart = new SZNiXiangChart(option);
			}else{
				this.su28chart = new Su28Chart(option);
			}	
		}

		
		this.su28chart.draw();
	}

}

export default SZChart;

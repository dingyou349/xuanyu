/* [vendored-suzhan] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: components/szdunjia/SZDunJiaChartCircle.js
 * 原版 sha256: f74d6601625ccb0cc8afdeebdb0e31466d687bccc7062456c7b670d8f6dd09c9
 * 归一化 5 处声明变更（import 路径 / require→import / JSX 扩展名），逐条见
 *   web/tests/fixtures/suzhan-original-source-oracle.json（meta.files["SZDunJiaChartCircle.js"].normalizations）
 * 正文与原版逐字一致；还原校验: web/tests/suzhan-vendored-sha256.test.ts
 */// ── vendored-body-begin ──
import * as d3 from 'd3';
import * as AstroConst from '../../renderers/astroClassical/astroConst.js';
import * as SZConst from './SZConst.js';
import {randomStr,} from './helper.js';
import Su28ChartCircle from './Su28ChartCircle.js';
import * as AstroText from '../../renderers/astroClassical/astroText.js';

class SZDunJiaChartCircle extends Su28ChartCircle{
	constructor(option){
		super(option);	
	}

	draw(){
		if(this.chartObj === null || this.chartObj === undefined){
			return;
		}
		this.initDraw();

		let outR = this.or;
		let outStep = 35;
		this.drawOuterChart(outR, outStep);
		let innerR = this.or - outStep;
		this.drawInnerChart(innerR);

		this.drawBirthInfo();
	}

	drawOuterChart(r, rStep){
		let eastRa = this.getEastRa();
		let innerR = r - rStep;
		let txtPosR = r - rStep / 2 - this.TxtOffsetTop;

		let suRA = SZConst.SZDunJiaSu;
		let signs = this.svg.append('g');
		for(let key in suRA){
			let su = suRA[key];
			let suobj = this.houseMap.get(su.su[0]);
			let sucolor = su.color;
			let sufillcolor = su.fillColor;
			let nxt = this.houseMap.get(su.next);
			let deg = (nxt.ra - suobj.ra + 360) % 360;
			let sigsz = deg * Math.PI / 180;
			let a = suobj.ra * Math.PI / 180;
			let arc = d3.arc();
			let arcd = arc({
				innerRadius: innerR,
				outerRadius: r,
				startAngle: -a,
				endAngle: -(a + sigsz),
			});
			let siggroup = signs.append('g');
			siggroup.append('path')
				.attr('d', arcd).attr('stroke', sucolor)
				.attr('fill', sufillcolor);
	
			let lblgroup = siggroup.append('g').attr("text-anchor", "middle");
			
			let txts = key.split('');
			let fz = this.fontSize;
			let rotAngle = this.rotateAng;
			lblgroup.selectAll('text').data(txts).enter().append('text')
				.attr("dominant-baseline","central")
				.attr("text-anchor", "middle")
				.attr('font-family', function(d, idx){
					return AstroConst.NormalFont;
				})
				.attr('font-size', function(d, idx){
					return fz;
				})
				.attr('stroke', function(d, idx){
					return sucolor;
				})
				.attr('transform', function(d, idx){
					let posx = 0;
					let posy = 0;
					let angle = suobj.ra + deg / 2 - 2;
					let rad = angle * Math.PI / 180;
					let centeridx = txts.length / 2;
					if(idx === centeridx){
						posx = -txtPosR * Math.sin(rad);
						posy = -txtPosR * Math.cos(rad);
					}else{
						let deltaIdx = centeridx - idx;
						angle = angle + deltaIdx * fz / 3;
						rad = angle * Math.PI / 180;
						posx = -txtPosR * Math.sin(rad);
						posy = -txtPosR * Math.cos(rad);
					}
					let rotang = rotAngle - eastRa;
					let trans = 'translate(' + posx + ', ' + posy + ') rotate(' + rotang + ')';
					return trans;	
				})
				.text(function(d){return d});
		}

	}


}

export default SZDunJiaChartCircle;




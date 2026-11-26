/* [vendored-suzhan] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: components/su28/HouseSuCenter.js
 * 原版 sha256: 45bb52537b21d67333063cc9864d84e32e1d31fbaa24b3ebd1404c367de13a9b
 * 归一化 5 处声明变更（import 路径 / require→import / JSX 扩展名），逐条见
 *   web/tests/fixtures/suzhan-original-source-oracle.json（meta.files["HouseSuCenter.js"].normalizations）
 * 正文与原版逐字一致；还原校验: web/tests/suzhan-vendored-sha256.test.ts
 */// ── vendored-body-begin ──
import * as d3 from 'd3';
import * as AstroConst from '../../renderers/astroClassical/astroConst.js';
import * as Su28Helper from './Su28Helper.js';
import HouseSu from './HouseSu.js';
import { drawPath, drawTextH, drawTextV} from './GraphHelper.js';
import {randomStr, genHtml} from './helper.js';

class HouseSuCenter extends HouseSu{
	constructor(option){
		super(option);

		this.fontSize = 14;
	}

	draw(){
		super.draw();
		
		this.drawHouse();
		this.drawTitle();
	}

	drawHouse(){
		let w = this.width ;
		let h = this.height ;
		let x1 = this.x;
		let y1 = this.y;
		let x2 = x1 + w;
		let y2 = y1;
		let x3 = x2;
		let y3 = y1 + h;
		let x4 = x1;
		let y4 = y3;

		let points = [[x1, y1], [x2, y2], [x3, y3], [x4, y4]]
		drawPath(this.svg, points, this.color);
	}

	drawTitle(){
		let nongli = this.su28chart.chartObj.nongli;
		let bazi = nongli.bazi;
		let leap = nongli.leap ? '闰' : '';
		let nonglistr = `${nongli.year}年${leap}${nongli.month}${nongli.day}${nongli.time.substr(1)}时`;
		let baziganzi = `${bazi.year.ganzi},${bazi.month.ganzi},${bazi.day.ganzi},${bazi.time.ganzi}时`;
		let realtm = nongli.birth.split(' ');
		let data = [
			'时区：' + this.fields.zone.value,
			'经度：' + this.fields.lon.value,
			'纬度：' + this.fields.lat.value,
			'真太阳日：' + realtm[0],
			'真太阳时：' + realtm[1],
			'农历:' + nonglistr,
			'四柱:' + baziganzi,
		];
		if(this.fields.name.value && this.fields.name.value !== ''){
			data.push('姓名：' + this.fields.name.value)
		}

		let zutips = {
			title: '四柱纳音',
			tips: [
				'年：'+ bazi.year.ganzi + '-' + bazi.year.naying,
				'月：'+ bazi.month.ganzi + '-' + bazi.month.naying,
				'日：'+ bazi.day.ganzi + '-' + bazi.day.naying,
				'时：'+ bazi.time.ganzi + '-' + bazi.time.naying,
			]
		}

		let fz = this.fontSize;
		let evlfz = this.height / (data.length+2) - this.margin * 2;
		if(evlfz < fz){
			fz = evlfz;
		}
		let x = this.x + fz;
		let y = this.y + fz*2;
		let h = fz + this.margin * 2;

		let txtgrp = [];
		let txtsvg = this.svg.append('g');
		for(let i=0; i<data.length; i++){
			let txt = data[i];
			txtgrp[i] = txtsvg.append('text')
				.attr("dominant-baseline","middle")
				.attr("text-anchor", "left")
				.attr('font-weight', 100)
				.attr('stroke', this.color)
				.attr('font-size', `${fz}px`)
				.attr('x', x).attr('y', y)
				.text(txt);

			if(txt.indexOf('四柱') >= 0){
				this.genTooltipByTips(txtgrp[i], zutips)
			}
			y = y + h;
		}

	}

}

export default HouseSuCenter;

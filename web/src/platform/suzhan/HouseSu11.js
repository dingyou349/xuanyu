/* [vendored-suzhan] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: components/su28/HouseSu11.js
 * 原版 sha256: 66d93fab703706a2ae9b10e513fc52a0d7d0b7e3cf01e6e68f47e413c56412c4
 * 归一化 5 处声明变更（import 路径 / require→import / JSX 扩展名），逐条见
 *   web/tests/fixtures/suzhan-original-source-oracle.json（meta.files["HouseSu11.js"].normalizations）
 * 正文与原版逐字一致；还原校验: web/tests/suzhan-vendored-sha256.test.ts
 */// ── vendored-body-begin ──
import * as d3 from 'd3';
import * as AstroConst from '../../renderers/astroClassical/astroConst.js';
import * as Su28Helper from './Su28Helper.js';
import HouseSu from './HouseSu.js';
import { drawPath, drawTextH, drawTextV} from './GraphHelper.js';
import {randomStr,} from './helper.js';

class HouseSu11 extends HouseSu{
	constructor(option){
		super(option)
	}

	draw(){
		super.draw();
		
		this.drawHouse();
		this.drawTitle();
		this.drawStar();
	}

	drawHouse(){
		let houseH = this.height;
		let houseW = this.width;
		let x = this.x;
		let y = this.y;

		this.svg.append('rect')
			.attr('fill', AstroConst.AstroColor.ChartBackgroud)
			.attr('x', x).attr('y', y)
			.attr('width', houseW).attr('height', houseH);
	}

	drawTitle(){
		let houseH = this.height;
		let x = this.x + this.width/2 - this.fontSize/2 - this.margin;
		let y = this.y + houseH - this.fontSize - this.margin;
		let w = this.fontSize + this.margin*2;
		let h = this.fontSize + this.margin;

		let data = [this.houseObj.name];
		this.titleSvg = drawTextH(this.svg, data, x, y, w, h, this.margin, Su28Helper.getSu28Color(11));	
		this.genTooltip();	
	}

	drawStar(){
		let startxts = this.getStarText();
		if(startxts.length === 0){
			return;
		}
		let fz = this.starFontSize;
		let w = fz + this.margin;
		let cntw = this.width / w;
		let colcnt = startxts.length > cntw ? cntw : startxts.length;
		let orgx = this.x + this.width / 2 - w*colcnt/2;
		let y = this.y + this.margin;
		let x = orgx;
		for(let i=0; i<startxts.length; i++){
			let obj = startxts[i];
			let fontfamily = obj.fontFamily;
			let data = obj.data;
			let h = (fz + this.margin)*data.length;
			let lblsvg = drawTextV(this.svg, data, x, y, w, h, this.margin, this.color, null, null, null, null, fontfamily);	
			this.genTooltip(lblsvg, obj.planet);
			x = x + w;
			if(i === colcnt){
				y = y + h + this.margin;
				x = orgx;
			}
		}

	}
}

export default HouseSu11;

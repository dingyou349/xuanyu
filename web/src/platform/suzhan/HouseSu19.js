/* [vendored-suzhan] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: components/su28/HouseSu19.js
 * 原版 sha256: a6c79d4069677c0caaf1a18a1ee488d999c944c0ce50c7d9e95ff86d8c3bad0d
 * 归一化 5 处声明变更（import 路径 / require→import / JSX 扩展名），逐条见
 *   web/tests/fixtures/suzhan-original-source-oracle.json（meta.files["HouseSu19.js"].normalizations）
 * 正文与原版逐字一致；还原校验: web/tests/suzhan-vendored-sha256.test.ts
 */// ── vendored-body-begin ──
import * as d3 from 'd3';
import * as AstroConst from '../../renderers/astroClassical/astroConst.js';
import * as Su28Helper from './Su28Helper.js';
import HouseSu from './HouseSu.js';
import { drawPath, drawTextH, drawTextV} from './GraphHelper.js';
import {randomStr,} from './helper.js';

class HouseSu19 extends HouseSu{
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
		let h = this.height ;
		let w = this.width ;
		let x1 = this.x;
		let y1 = this.y;
		let x2 = x1 - w/2;
		let y2 = y1 + h;
		let x3 = x2 + w;
		let y3 = y2;
		let x4 = x3;
		let y4 = y1;

		let points = [[x1, y1], [x2, y2], [x3, y3], [x4, y4]];
		drawPath(this.svg, points, this.color);
	}

	drawTitle(){
		let houseH = this.height;
		let x = this.x + this.width/2 - this.fontSize - this.margin*2;
		let y = this.y + houseH/2 - this.fontSize/2;
		let w = this.fontSize + this.margin*2;
		let h = this.fontSize + this.margin;

		let data = [this.houseObj.name];
		this.titleSvg = drawTextH(this.svg, data, x, y, w, h, this.margin, Su28Helper.getSu28Color(19));	
		this.genTooltip();	
	}

	drawStar(){
		let startxts = this.getStarText();
		if(startxts.length === 0){
			return;
		}
		let fz = this.starFontSize;
		let h = fz + this.margin;
		let cnth = this.height / h;
		let rowcnt = startxts.length > cnth ? cnth : startxts.length;

		let orgy = this.y + this.height / 2 - h*rowcnt / 2;
		let orgx = this.x + this.width/2 - this.fontSize - this.margin*2;
		let y = orgy;
		for(let i=0; i<startxts.length; i++){
			let obj = startxts[i];
			let fontfamily = obj.fontFamily;
			let data = obj.data;	
			let w = (fz + this.margin)*data.length;
			let x = orgx - w - this.margin;
			let lblsvg = drawTextH(this.svg, data, x, y, w, h, this.margin, this.color, null, null, null, null, fontfamily);	
			this.genTooltip(lblsvg, obj.planet);
			y = y + h;
			if(i === rowcnt){
				x = x + w + this.margin;
				y = orgy;
			}
		}

	}
}

export default HouseSu19;

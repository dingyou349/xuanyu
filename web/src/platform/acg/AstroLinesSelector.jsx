/* [vendored-acg] 星阙原版逐字移植（Windows Horosa-Web）
 * 原版路径: components/acg/AstroLinesSelector.js
 * 原版 sha256: 6caea26051709dfee0533eddc82aedb7f2d30bcc7e4c0ce96659cdfe87e4f1e5
 * 归一化 4 处声明变更（import 路径 / 模块格式 .js→.jsx），逐条见
 *   web/tests/fixtures/acg-original-source-oracle.json（meta.files["AstroLinesSelector.jsx"].normalizations）
 * 正文与原版逐字一致；还原校验: web/tests/acg-original-source-parity.test.ts
 */
// ── vendored-body-begin ──
import { Button } from "@/components/ui/button";
import { Component } from 'react';
import * as AstroConst from '../../renderers/astroClassical/astroConst.js';
import * as AstroText from '../../renderers/astroClassical/astroText.js';
import { getAllLines, getAsteroidLines } from './AcgHelper.js';
import { XQCheckItem, XQCheckList, XQToolbar } from './xq-ui.jsx';



class AstroLinesSelector extends Component{

	constructor(props) {
		super(props);

		this.lines = getAllLines();
		this.asteroidLines = getAsteroidLines();

		this.onChange = this.onChange.bind(this);
		this.removeAll = this.removeAll.bind(this);
		this.selectAll = this.selectAll.bind(this);
		this.toggleLine = this.toggleLine.bind(this);

	}

	selectAll(){
		if(this.props.onChange){
			this.props.onChange(this.lines);
		}
	}

	removeAll(){
		if(this.props.onChange){
			this.props.onChange([]);
		}
	}

	onChange(checkedValues){
		if(this.props.onChange){
			this.props.onChange(checkedValues);
		}
	}

	toggleLine(line){
		const current = Array.isArray(this.props.value) ? this.props.value.slice(0) : [];
		const idx = current.indexOf(line);
		if(idx >= 0){
			current.splice(idx, 1);
		}else{
			current.push(line);
		}
		this.onChange(current);
	}

	renderItem(itm, activeLines, withCn){
		let parts = itm.split(':');
		let planet = parts[0];
		let ang = parts[1];
		return (
			<XQCheckItem
				key={itm}
				checked={activeLines.includes(itm)}
				onClick={()=>this.toggleLine(itm)}
			>
				<span style={{fontFamily: AstroConst.AstroFont, fontSize:'135%'}}>
					{AstroText.AstroMsg[planet]}&nbsp;
					{AstroText.AstroMsg['Asp0']}&nbsp;
					{AstroText.AstroMsg[ang]}
				</span>
				{withCn ? <span style={{fontSize:'11px', opacity:0.7, marginLeft:6}}>{AstroText.AstroMsgCN[planet]}</span> : null}
			</XQCheckItem>
		);
	}

	render(){
		const activeLines = Array.isArray(this.props.value) ? this.props.value : [];

		return (
			<div className="horosa-selector-drawer horosa-acg-lines-selector">
				<XQToolbar className="horosa-acg-lines-toolbar">
					<Button size="sm" onClick={this.selectAll} variant="outline" type="button">全选</Button>
					<Button size="sm" onClick={this.removeAll} variant="outline" type="button">全部清除</Button>
				</XQToolbar>
				<XQCheckList columns={2}>
					{this.lines.map((itm)=> this.renderItem(itm, activeLines, false))}
				</XQCheckList>
				<div style={{ fontSize: 12, opacity: 0.6, fontWeight: 600, letterSpacing: '0.03em', margin: '14px 0 6px', paddingTop: 10, borderTop: '1px solid rgba(215,173,105,0.18)' }}>小行星（勾选即启用）</div>
				<XQCheckList columns={2}>
					{this.asteroidLines.map((itm)=> this.renderItem(itm, activeLines, true))}
				</XQCheckList>
			</div>
		);
	}

}

export default AstroLinesSelector;
